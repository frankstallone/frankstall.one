import {
  MathUtils,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  TextureLoader,
  type Texture,
} from 'three'
import { approachScale, jumpProgress, type FlightLane } from './skyway-lanes'

// Depth in car widths, measured back from the bumper. The reference shows the
// roof, sloping windshield, hood, vertical fascia and the underside in order.
const profile = [
  [0, -1.05],
  [0.06, -0.97],
  [0.25, -0.68],
  [0.28, -0.62],
  [0.4, -0.08],
  [0.42, -0.035],
  [0.56, -0.025],
  [0.59, 0],
  [0.69, 0],
  [0.75, -0.045],
  [0.86, -0.095],
  [1, -0.72],
]

function frontGeometry(aspect: number) {
  const geometry = new PlaneGeometry(1, aspect, 60, 44)
  const position = geometry.attributes.position
  const uv = geometry.attributes.uv
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const row = 1 - uv.getY(i)
    const j = profile.findIndex(([end]) => end >= row)
    const [a, za] = profile[Math.max(0, j - 1)]
    const [b, zb] = profile[j]
    const z = a === b ? za : MathUtils.lerp(za, zb, (row - a) / (b - a))
    const fender = MathUtils.smoothstep(Math.abs(x), 0.28, 0.46)
    const tire = fender * MathUtils.smoothstep(row, 0.61, 0.8)
    // Recess the wings and both folded tires behind the squared-off nose.
    position.setZ(i, MathUtils.lerp(z - fender * 0.12, -0.38, tire))
  }
  geometry.computeVertexNormals()
  return geometry
}

const vertexShader = `
  uniform float approach;
  varying vec2 art;
  varying vec3 surfaceNormal;
  void main() {
    art = uv;
    surfaceNormal = normal;
    // The source photograph is registered at the jump. Vary focal distance
    // during approach so the grille overtakes the glass and axles in parallax.
    vec3 p = position;
    p.xy *= (1.0 - p.z * 0.24) / (1.0 - p.z * 0.24 * approach);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  }`

const fragmentShader = `
  uniform sampler2D bodyMap, sky;
  uniform float approach, charge;
  varying vec2 art;
  varying vec3 surfaceNormal;
  void main() {
    vec4 body = texture2D(bodyMap, art);
    if (body.a < .035) discard;
    float row = 1. - art.y;
    float x = abs(art.x - .505);
    vec3 n = normalize(surfaceNormal);
    float glass = smoothstep(.045,.08,row) * (1.-smoothstep(.215,.26,row))
                 * (1.-smoothstep(.204+.98*row,.22+.98*row,x));
    float hood = smoothstep(.248,.292,row) * (1.-smoothstep(.38,.416,row))
               * (1.-smoothstep(.333,.408,x));
    float bumper = smoothstep(.56,.59,row) * (1.-smoothstep(.66,.69,row))
                 * (1.-smoothstep(.38,.43,x));
    // Reflect the sky plate into the sloped glass and brushed steel as the
    // viewing distance changes. The photographed grille, rubber and trim stay matte.
    vec2 reflected = vec2(.49 + .45*n.x + (art.x-.5)*.68,
                          .60 + .19*n.y + .12*approach + .16*(row-.3));
    vec3 clouds = texture2D(sky, clamp(reflected,.01,.99)).rgb;
    vec3 albedo = body.rgb + clouds * (glass*.23 + hood*.28 + bumper*.09);
    float lens = length(vec2(x-.307,(row-.476)*.441) * vec2(.94,1.));
    float highlight = exp(-lens*lens/.00016);
    albedo += vec3(.32,.19,.10)*highlight;
    // The charge glints off the steel bumper and the edges of the glass.
    float rim = smoothstep(.23,.43,x);
    albedo += vec3(.030,.088,.21) * charge * (bumper*.40 + hood*.14 + glass*rim*.45);
    gl_FragColor = vec4(albedo, body.a);
    #include <colorspace_fragment>
  }`

export async function createSkywayFlight(
  lane: FlightLane,
  width: number,
  height: number,
  sky: Texture,
) {
  const bodyMap = await new TextureLoader().loadAsync(
    '/media/skyway/delorean-front.webp',
  )
  bodyMap.colorSpace = SRGBColorSpace
  const geometry = frontGeometry(bodyMap.image.height / bodyMap.image.width)
  const uniforms = {
    bodyMap: { value: bodyMap },
    sky: { value: sky },
    approach: { value: 0 },
    charge: { value: 0 },
  }
  const material = new ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
  })
  const car = new Mesh(geometry, material)
  car.visible = false
  return {
    car,
    update(progress: number) {
      car.visible = progress >= 0 && progress < jumpProgress
      if (!car.visible) return
      const scale = approachScale(progress)
      const [vx, vy] = lane.vanishing
      const [jx, jy] = lane.jump
      car.position.set(
        width * (vx + (jx - vx) * scale),
        height * (1 - (vy + (jy - vy) * scale)),
        width * 0.5,
      )
      car.scale.setScalar(width * lane.width * scale)
      uniforms.approach.value = scale
      uniforms.charge.value = MathUtils.smoothstep(
        progress,
        jumpProgress - 0.14,
        jumpProgress,
      )
    },
    dispose() {
      geometry.dispose()
      material.dispose()
      bodyMap.dispose()
    },
  }
}
