import {
  AdditiveBlending,
  BufferGeometry,
  CatmullRomCurve3,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  LineCurve3,
  Mesh,
  Path,
  PlaneGeometry,
  ShaderMaterial,
  Shape,
  SRGBColorSpace,
  Texture,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Landmarks are in the front elevation of the approved sign. The camera looks
// along -Z. Positive Z brings a fitting forward of the welded frame.
export const gatewaySize = { width: 540, height: 527 }
type Point = [number, number]
type PipePoint = [number, number, number?]

function outline(points: Point[]) {
  return new Shape(points.map(([x, y]) => new Vector2(x, -y)))
}

function oval(cx: number, cy: number, rx: number, ry: number, angle = 0) {
  const shape = new Shape()
  shape.absellipse(cx, -cy, rx, ry, 0, Math.PI * 2, false, angle)
  return shape
}

function arch() {
  const shape = new Shape()
  shape.moveTo(173, -73)
  shape.bezierCurveTo(234, -31, 305, -12, 367, -22)
  shape.lineTo(362, -63)
  shape.bezierCurveTo(303, -61, 245, -74, 192, -106)
  shape.closePath()
  return shape
}

function world(x: number, y: number, z: number) {
  return new Vector3(x - gatewaySize.width / 2, gatewaySize.height / 2 - y, z)
}

function setArtwork(geometry: BufferGeometry, weights: number[]) {
  geometry.setAttribute('paint', new Float32BufferAttribute(weights, 1))
}

// A casting has a printed front, a closed back and a beveled metal rim. The
// small offset to the rear records the three-quarter view in the source photo.
function casting(shape: Shape, front: number, thickness: number) {
  const geometry = new ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.7,
    bevelThickness: 0.7,
    curveSegments: 20,
  })
  const positions = geometry.attributes.position
  const uv = geometry.attributes.uv
  const paint: number[] = []
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = -positions.getY(i),
      z = positions.getZ(i)
    const behind = thickness - z
    uv.setXY(i, x / gatewaySize.width, 1 - y / gatewaySize.height)
    const p = world(x + behind * 0.31, y + behind * 0.18, front - behind)
    positions.setXYZ(i, p.x, p.y, p.z)
    paint.push(geometry.attributes.normal.getZ(i) > 0.65 ? 1 : 0)
  }
  setArtwork(geometry, paint)
  geometry.computeVertexNormals()
  return geometry
}

// Round stock forms the open trusses, mounting brackets and bent conduit.
// Short straight pieces and bent pipes share the same rolled-steel finish.
function pipe(points: PipePoint[], radius: number, z: number) {
  const path = points.map(([x, y, depth = z]) => world(x, y, depth))
  const straight = path.length === 2
  const curve = straight
    ? new LineCurve3(path[0], path[1])
    : new CatmullRomCurve3(path)
  const geometry = new TubeGeometry(
    curve,
    straight ? 1 : (points.length - 1) * 5,
    radius,
    8,
    false,
  )
  // Close the two cut ends of each length of stock.
  const { radialSegments, tubularSegments } = geometry.parameters
  const last = tubularSegments * (radialSegments + 1)
  const indices = Array.from(geometry.index!.array)
  for (let i = 1; i < radialSegments - 1; i++) {
    indices.push(0, i, i + 1, last, last + i + 1, last + i)
  }
  geometry.setIndex(indices)
  setArtwork(geometry, new Array(geometry.attributes.position.count).fill(0))
  return geometry
}

function frame() {
  const rails: BufferGeometry[] = []
  const add = (points: PipePoint[], r: number, z = -14) =>
    rails.push(pipe(points, r, z))
  for (const [x1, y1, x2, y2, steps] of [
    [90, 157, 381, 75, 14],
    [97, 343, 407, 289, 16],
    [92, 159, 96, 332, 9],
  ]) {
    const dx = x2 - x1,
      dy = y2 - y1,
      length = Math.hypot(dx, dy)
    const nx = -dy / length,
      ny = dx / length
    const point = (t: number, offset: number): Point => [
      x1 + dx * t + nx * offset,
      y1 + dy * t + ny * offset,
    ]
    for (const offset of [-5, 5]) add([point(0, offset), point(1, offset)], 2.3)
    for (let i = 0; i < steps; i++)
      add(
        [
          point(i / steps, i % 2 ? 5 : -5),
          point((i + 1) / steps, i % 2 ? -5 : 5),
        ],
        1.55,
      )
  }
  // Each row is a tube radius followed by its bend and mounting points.
  // prettier-ignore
  const supports: [number, ...PipePoint[]][] = [
    [3.6, [49, 139], [57, 155], [69, 159], [103, 150]],
    [2.8, [76, 195], [66, 229], [64, 255], [50, 280]],
    [4, [87, 291], [102, 284]],
    [3.8, [135, 375], [154, 382], [180, 371]],
    [2.9, [122, 398], [125, 428], [136, 432], [154, 428]],
    [3.2, [228, 378], [251, 377]],
    [4, [334, 339], [369, 337]],
    [4, [428, 105], [474, 101], [486, 91], [485, 76], [479, 60], [471, 58], [448, 65]],
    [4, [455, 221], [493, 213], [504, 220], [515, 256], [525, 294], [520, 306], [487, 315], [472, 316], [450, 299]],
    [5.2, [396, 284], [396, 321], [400, 365]],
    [4, [428, 288], [432, 332], [438, 360]],
    [2.5, [436, 304], [435, 341], [452, 364]],
    [4.5, [154, 379], [157, 395], [155, 418]],
    [4, [231, 386], [237, 415]],
    [6, [257, 98], [260, 65]],
    [4, [350, 79], [353, 56]],
    [4, [140, 99], [170, 95], [180, 101], [183, 124]],
  // Socket welds and stand-offs bridge the depth from the rear lattice to
  // each casting. Continue them under the enamel where the photo hides them.
    [3.5, [89, 179, -14], [55, 193, -14], [47, 198, 14]],
    [2.8, [64, 258, -14], [53, 282, -10], [55, 299, 13]],
    [4.3, [103, 338, -14], [120, 365, -14], [119, 370, 13]],
    [4, [198, 323, -14], [202, 356, -14], [202, 361, 15]],
    [3.5, [327, 302, -14], [332, 330, -14], [333, 338, 14]],
    [4.5, [380, 77, -14], [401, 60, -14], [403, 55, 8]],
    [4, [451, 65, -14], [431, 73, -9], [425, 72, 9]],
    [4.2, [391, 138, -14], [422, 137, -12], [426, 135, 16]],
    [4.2, [404, 254, -14], [433, 250, -14], [435, 240, 14]],
    [5, [254, 96, -14], [258, 64, -14], [258, 56, 5]],
    [3, [92, 153, -14], [97, 326, -14], [109, 327, 0]],
  // Discreet ties on the rear keep the lightbox square.
    [2.4, [117, 159, -14], [371, 274, -14]],
    [2.4, [377, 91, -14], [115, 317, -14]],
  ]
  for (const [radius, ...points] of supports) add(points, radius)
  // One draw call for the welded assembly. The gaps between the bars are open.
  const geometry = mergeGeometries(rails)!
  for (const rail of rails) rail.dispose()
  return geometry
}

// Closed, turned lamp housings. Profile rows run from the bottom cap to the
// mounting boss. The radii cover the bezel, cage belt and stepped metal crown.
const leftLamp: Point[] = [
  [0, -53],
  [13, -52],
  [22, -48],
  [26, -45],
  [32, -42],
  [34, -38],
  [39, -33],
  [53, -24],
  [65, -18],
  [66, -15],
  [64, -12],
  [65, -7],
  [72, 0],
  [72, 7],
  [69, 11],
  [65, 20],
  [60, 31],
  [56, 37],
  [47, 43],
  [32, 46],
  [25, 48],
  [23, 53],
  [16, 55],
  [0, 55],
]
const rightLamp: Point[] = [
  [0, -66],
  [18, -63],
  [25, -59],
  [32, -54],
  [36, -49],
  [39, -44],
  [54, -32],
  [74, -25],
  [75, -21],
  [75, -17],
  [72, -14],
  [76, -9],
  [79, -1],
  [78, 7],
  [76, 13],
  [72, 21],
  [66, 32],
  [66, 39],
  [58, 46],
  [46, 50],
  [33, 51],
  [29, 57],
  [20, 61],
  [0, 61],
]

function lamp(cx: number, cy: number, profile: Point[]) {
  const geometry = new LatheGeometry(
    profile.map(([r, h]) => new Vector2(r, h)),
    56,
  )
  const positions = geometry.attributes.position
  const uv = geometry.attributes.uv
  const paint: number[] = []
  const boss = profile[profile.length - 1][1]
  const angle = 0.09,
    cos = Math.cos(angle),
    sin = Math.sin(angle)
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i),
      z = positions.getZ(i)
    const sx = cx + x * cos - y * sin,
      sy = cy - x * sin - y * cos
    // Wrap the visible photograph around the return side as well. At the
    // resting angle the projected coordinates reproduce the approved lens.
    uv.setXY(i, sx / gatewaySize.width, 1 - sy / gatewaySize.height)
    // The tops of the bosses are concealed by mounting hardware in the source.
    paint.push(Math.min(1, Math.max(0, (boss - y - 6) / 7)))
    const p = world(sx, sy, z * 0.84)
    positions.setXYZ(i, p.x, p.y, p.z)
  }
  geometry.computeVertexNormals()
  setArtwork(geometry, paint)
  return geometry
}

export function createGatewayModel(image: HTMLImageElement) {
  const texture = new Texture(image)
  texture.colorSpace = SRGBColorSpace
  texture.needsUpdate = true
  const material = new ShaderMaterial({
    uniforms: {
      artwork: { value: texture },
      signal: { value: 0 },
      charge: { value: 0 },
    },
    vertexShader: `
      attribute float paint;
      varying float ink;
      varying vec2 artUV;
      varying vec3 local;
      varying vec3 facing;
      varying vec3 originalNormal;
      void main(){
        ink=paint; artUV=uv; local=position; originalNormal=normal;
        facing=normalize(normalMatrix*normal);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform sampler2D artwork;
      uniform float signal, charge;
      varying float ink;
      varying vec2 artUV;
      varying vec3 local;
      varying vec3 facing;
      varying vec3 originalNormal;
      void main(){
        vec3 n=normalize(facing), sun=normalize(vec3(.78,.34,.52));
        vec4 photo=texture2D(artwork,artUV,-.65);
        // Use a clean patch of painted metal from the right lamp crown on
        // hidden surfaces. Mirror the small patch across repeats at the seams.
        vec2 tile=1.-abs(mod(vec2(local.x+.61*local.z,local.y-.42*local.z)/vec2(50.,16.),2.)-1.);
        vec2 steelUV=vec2((375.+50.*tile.x)/540.,1.-(372.+16.*tile.y)/527.);
        vec3 steel=texture2D(artwork,steelUV).rgb;
        float diffuse=.48+.52*max(0.,dot(n,sun));
        vec3 metal=mix(vec3(.032,.023,.027),steel*vec3(1.07,.95,.86),.52)*diffuse;
        // A narrow, warm strip of sun picks out the edges of the dark rails.
        metal+=vec3(.17,.106,.061)*pow(max(0.,dot(n,normalize(sun+vec3(0.,0.,1.)))),21.);
        vec3 color=mix(metal,photo.rgb,ink*photo.a);
        float glint=dot(n-normalize(originalNormal),sun);
        color*=1.+.3*glint*ink;
        // The discharge catches the protruding blue-steel edges first.
        float rim = max(0., dot(n, normalize(vec3(-1.,-.3,.18))));
        color += vec3(.085,.26,.78)*charge*(.09+pow(rim,3.));
        vec2 p = vec2(artUV.x*540.,(1.-artUV.y)*527.);
        float lens = min(length((p-vec2(209.,452.))/vec2(70.,39.)),
                         length((p-vec2(399.,411.))/vec2(78.,44.)));
        float amber=(1.-smoothstep(.9,1.,lens))*smoothstep(.18,.65,photo.r-photo.b)*ink;
        color += amber*vec3(.24,.077,.012)*(.84+signal);
        gl_FragColor=vec4(color*(1.+.44*amber*signal),1.);
        #include <colorspace_fragment>
      }`,
  })
  const group = new Group()
  function add(name: string, geometry: BufferGeometry) {
    const mesh = new Mesh(geometry, material)
    mesh.name = name
    group.add(mesh)
  }
  function plate(name: string, shape: Shape, z: number, depth: number) {
    add(name, casting(shape, z, depth))
  }
  add('Welded frame and brackets', frame())
  const bezel = outline([
    [95, 146],
    [373, 68],
    [399, 283],
    [101, 333],
  ])
  const opening: Point[] = [
    [106, 152],
    [370, 76],
    [390, 274],
    [110, 319],
  ]
  bezel.holes.push(new Path(opening.map(([x, y]) => new Vector2(x, -y))))
  plate('Lightbox steel bezel', bezel, 8, 18)
  plate('Illuminated sign face', outline(opening), 6.5, 5)
  plate('Welcome arch', arch(), 15, 13)
  plate('Kiwanis', oval(45, 199, 32, 40, -0.32), 23, 12)
  plate(
    '4-H',
    outline([
      [365, 25],
      [429, 7],
      [442, 84],
      [375, 102],
    ]),
    26,
    21,
  )
  plate('Lions', oval(424, 134, 44, 40, 0.37), 26, 12)
  plate(
    'Neighborhood Watch',
    outline([
      [35, 284],
      [88, 274],
      [89, 353],
      [39, 365],
    ]),
    21,
    10,
  )
  plate(
    'Tree shield',
    outline([
      [406, 192],
      [448, 182],
      [465, 204],
      [455, 285],
      [436, 303],
      [412, 294],
      [395, 217],
    ]),
    24,
    12,
  )
  plate('Rotary', oval(117, 370, 36, 39, -0.24), 26, 15)
  plate(
    'VFW',
    outline([
      [174, 327],
      [228, 319],
      [232, 407],
      [175, 412],
    ]),
    25,
    12,
  )
  plate('Lower medallion', oval(328, 338, 30, 33, -0.28), 24, 12)
  plate(
    'Upper signal housing',
    outline([
      [102, 86],
      [148, 77],
      [147, 127],
      [115, 142],
    ]),
    1,
    13,
  )
  plate('Amber cap', oval(125, 82, 26, 11, 0.12), 6, 8)
  plate(
    'Striped visor',
    outline([
      [22, 131],
      [37, 112],
      [153, 80],
      [169, 81],
      [163, 89],
      [32, 143],
      [21, 137],
    ]),
    13,
    11,
  )
  add('Left amber lamp', lamp(208, 451, leftLamp))
  add('Right amber lamp', lamp(400, 411, rightLamp))
  // Both lenses share a single small halo plane at the front of the cages.
  const glow = new ShaderMaterial({
    uniforms: { signal: material.uniforms.signal },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: `
      varying vec2 p;
      void main() {
        p = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float signal;
      varying vec2 p;
      float lamp(vec2 v) {
        vec2 q = v / vec2(75.,46.);
        float r = dot(q,q);
        return .22 * exp(-r*1.6) + .066 * exp(-r*.54);
      }
      void main() {
        float light = lamp(p+vec2(96.,20.)) + lamp(p-vec2(96.,20.));
        gl_FragColor = vec4(1.,.48,.105,light*(.85+signal));
      }`,
  })
  const flare = new Mesh(new PlaneGeometry(540, 292), glow)
  flare.position.copy(world(304, 431, 70))
  // Light in the air has no solid surface to hit.
  flare.raycast = () => {}
  group.add(flare)
  return {
    group,
    signal: material.uniforms.signal,
    charge: material.uniforms.charge,
    dispose() {
      for (const child of group.children) (child as Mesh).geometry.dispose()
      texture.dispose()
      glow.dispose()
      material.dispose()
    },
  }
}
