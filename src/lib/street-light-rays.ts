import {
  Color,
  DepthTexture,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  ShaderMaterial,
  UnsignedIntType,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type DirectionalLight,
  type Scene,
  type WebGLRenderer,
} from 'three'

const canopyLayer = 1
const mapSize = 320
const volumeRadius = 149
const center = new Vector3(380, -281, 0)
const aperturePoints = [
  new Vector3(429, -194, 55),
  new Vector3(474, -255, 67),
  new Vector3(496, -326, 52),
]

const vertexShader = /* glsl */ `
  varying vec2 streetPosition;
  varying vec2 volumeUV;

  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    streetPosition = world.xy;
    volumeUV = uv;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

const fragmentShader = /* glsl */ `
  uniform sampler2D canopyDepth;
  uniform mat4 lightProjection;
  uniform vec2 apertures[3];
  uniform vec3 sunlight;
  varying vec2 streetPosition;
  varying vec2 volumeUV;

  float shaft(vec2 uv, vec2 center, vec2 inverseRadius) {
    vec2 delta = (uv - center) * inverseRadius;
    float core = max(0.0, 1.0 - dot(delta, delta));
    return core * core;
  }

  void main() {
    // Confine the haze to the crown and feather it into the photograph.
    float edge = length(volumeUV * 2.0 - 1.0);
    if (edge >= 1.0) discard;

    float light = 0.0;
    for (int i = 0; i < 18; ++i) {
      float z = mix(-114.0, 84.0, (float(i) + 0.5) / 18.0);
      vec3 samplePoint = vec3(streetPosition, z);
      vec3 uv = 0.5 + 0.5 * (lightProjection * vec4(samplePoint, 1.0)).xyz;
      // At dusk the canopy receives a broad patch of sky through each gap.
      float density = shaft(uv.xy, apertures[0], vec2(13., 21.))
                    + shaft(uv.xy, apertures[1], vec2(11., 17.)) * .89
                    + shaft(uv.xy, apertures[2], vec2(14., 24.)) * .66;
      if (density < 0.001) continue;
      float nearestLeaf = texture2D(canopyDepth, uv.xy).r;
      float lit = smoothstep(-0.003, 0.005, nearestLeaf - uv.z);
      float fade = smoothstep(-114.0, -76.0, z) * (1.0 - smoothstep(38.0, 84.0, z));
      light += density * lit * fade;
    }

    float opacity = light * .011 * (1.0 - smoothstep(0.52, 1.0, edge));
    if (opacity < 0.002) discard;
    gl_FragColor = vec4(sunlight, min(opacity, 0.26));
    #include <colorspace_fragment>
  }
`

export function createStreetLightRays(
  foreground: readonly Mesh[],
  dusk: DirectionalLight,
) {
  const lightCamera = new OrthographicCamera(-192, 192, 192, -192, 1, 750)
  const towardLight = dusk.position
    .clone()
    .sub(dusk.target.position)
    .normalize()
  lightCamera.position.copy(center).addScaledVector(towardLight, 365)
  lightCamera.lookAt(center)
  lightCamera.updateMatrixWorld()
  lightCamera.layers.set(canopyLayer)
  for (const mesh of foreground) mesh.layers.enable(canopyLayer)

  const target = new WebGLRenderTarget(mapSize, mapSize, {
    depthTexture: new DepthTexture(mapSize, mapSize, UnsignedIntType),
  })
  const material = new ShaderMaterial({
    uniforms: {
      canopyDepth: { value: target.depthTexture },
      lightProjection: {
        value: lightCamera.projectionMatrix
          .clone()
          .multiply(lightCamera.matrixWorldInverse),
      },
      apertures: {
        value: aperturePoints.map((point) => {
          const { x, y } = point.clone().project(lightCamera)
          return new Vector2(x * 0.5 + 0.5, y * 0.5 + 0.5)
        }),
      },
      sunlight: { value: new Color('#ffd295') },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
  })
  const geometry = new PlaneGeometry(volumeRadius * 2, volumeRadius * 2)
  const mesh = new Mesh(geometry, material)
  // Above the repaired photograph and behind the foreground leaves and brickwork.
  mesh.position.set(center.x, center.y, -76)

  return {
    mesh,
    capture(renderer: WebGLRenderer, scene: Scene, camera: OrthographicCamera) {
      mesh.visible =
        camera.left < center.x + volumeRadius &&
        camera.right > center.x - volumeRadius
      if (!mesh.visible) return
      renderer.setRenderTarget(target)
      renderer.render(scene, lightCamera)
      renderer.setRenderTarget(null)
    },
    dispose() {
      target.dispose()
      geometry.dispose()
      material.dispose()
    },
  }
}
