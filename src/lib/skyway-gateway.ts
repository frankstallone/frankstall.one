import {
  MathUtils,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
} from 'three'

// Dimensions and landmarks in the approved sign crop, measured at half size.
// The color map retains its original resolution independently of the relief.
export const gatewaySize = { width: 540, height: 527 }
type Point = [number, number]
type Panel = { outline: Point[]; depth: number }

const panels: Panel[] = [
  // Lightbox, welcome arch, 4-H, Neighborhood Watch, VFW and tree shield.
  {
    outline: [
      [95, 145],
      [372, 65],
      [402, 290],
      [100, 344],
    ],
    depth: 12,
  },
  {
    outline: [
      [171, 74],
      [221, 43],
      [265, 28],
      [318, 18],
      [370, 20],
      [369, 60],
      [297, 65],
      [239, 82],
      [184, 109],
    ],
    depth: 9,
  },
  {
    outline: [
      [364, 22],
      [430, 6],
      [447, 86],
      [376, 103],
    ],
    depth: 21,
  },
  {
    outline: [
      [34, 284],
      [91, 269],
      [99, 356],
      [39, 370],
    ],
    depth: 15,
  },
  {
    outline: [
      [172, 328],
      [231, 318],
      [239, 408],
      [175, 418],
    ],
    depth: 20,
  },
  {
    outline: [
      [406, 192],
      [449, 182],
      [470, 207],
      [457, 289],
      [437, 310],
      [413, 297],
      [394, 217],
    ],
    depth: 21,
  },
]

function panelRelief(x: number, y: number, { outline, depth }: Panel) {
  let inside = false
  let closestSquared = Infinity
  for (let i = 0; i < outline.length; i++) {
    const [ax, ay] = outline[i]
    const [bx, by] = outline[(i + 1) % outline.length]
    const dx = bx - ax
    const dy = by - ay
    if (ay > y !== by > y && x < ax + (dx * (y - ay)) / dy) inside = !inside
    const t = MathUtils.clamp(
      ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy),
      0,
      1,
    )
    closestSquared = Math.min(
      closestSquared,
      (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2,
    )
  }
  const inset = Math.sqrt(closestSquared) * (inside ? 1 : -1)
  return depth * MathUtils.smoothstep(inset, -4, 5)
}

const medallions = [
  [46, 200, 36, 42],
  [425, 135, 46, 44],
  [118, 372, 41, 41],
  [332, 339, 36, 34],
]

function dome(
  x: number,
  y: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
) {
  return Math.sqrt(Math.max(0, 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2))
}

// Each lamp has a mounting neck, a broad lens and a tapered base. Its profile
// is revolved in depth while its tilt and lens markings stay in registration.
function lamp(x: number, y: number, cx: number, cy: number, scale: number) {
  const dx = (x - cx) / scale,
    dy = (y - cy) / scale
  const u = dx * 0.993 - dy * 0.118,
    v = dx * 0.118 + dy * 0.993
  if (v < -57 || v > 55) return 0
  const crown = MathUtils.smoothstep(v, -57, -21)
  const foot = MathUtils.smoothstep(v, 3, 55)
  const radius = 18 + 51 * crown - 47 * foot
  const section = Math.sqrt(Math.max(0, radius * radius - u * u))
  return (
    section *
    0.77 *
    MathUtils.smoothstep(v, -57, -49) *
    (1 - MathUtils.smoothstep(v, 48, 55))
  )
}

export function createGatewayRelief(image: HTMLImageElement) {
  const texture = new Texture(image)
  texture.colorSpace = SRGBColorSpace
  texture.needsUpdate = true
  const { width, height } = gatewaySize
  const geometry = new PlaneGeometry(width, height, 160, 156)
  const positions = geometry.attributes.position
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i) + width / 2
    const y = height / 2 - positions.getY(i)
    let depth = 0
    for (const panel of panels)
      depth = Math.max(depth, panelRelief(x, y, panel))
    for (const [cx, cy, rx, ry] of medallions) {
      const curve = dome(x, y, cx, cy, rx, ry)
      depth = Math.max(
        depth,
        19 * MathUtils.smoothstep(curve, 0, 0.42) + 4 * curve,
      )
    }
    positions.setZ(
      i,
      Math.max(depth, lamp(x, y, 209, 452, 1), lamp(x, y, 399, 411, 1.09)) - 10,
    )
  }
  geometry.computeVertexNormals()
  const material = new ShaderMaterial({
    uniforms: { artwork: { value: texture }, signal: { value: 0 } },
    transparent: true,
    vertexShader: `
      varying vec2 artUV;
      varying float glint;
      void main() {
        artUV = uv;
        vec3 sun = normalize(vec3(.78,.34,.52));
        // Preserve the photographed illumination at rest; reflect only the
        // difference as the relief turns relative to the fixed sunset.
        glint = dot(normalize(normalMatrix * normal) - normal, sun);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D artwork;
      uniform float signal;
      varying vec2 artUV;
      varying float glint;
      void main() {
        vec4 texel = texture2D(artwork, artUV);
        if (texel.a < .015) discard;
        vec2 p = vec2(artUV.x * 540., (1.-artUV.y) * 527.);
        float lens = min(length((p-vec2(209.,452.))/vec2(67.,37.)),
                         length((p-vec2(399.,411.))/vec2(74.,42.)));
        float amber = (1.-smoothstep(.8,1.,lens)) * smoothstep(.18,.60,texel.r-texel.b);
        texel.rgb *= 1. + .14*glint + .32*amber*signal;
        gl_FragColor = texel;
        #include <colorspace_fragment>
      }
    `,
  })
  return {
    mesh: new Mesh(geometry, material),
    signal: material.uniforms.signal,
    dispose() {
      geometry.dispose()
      texture.dispose()
      material.dispose()
    },
  }
}
