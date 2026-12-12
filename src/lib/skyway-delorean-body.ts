import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  TorusGeometry,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { hoverAxles } from './skyway-delorean-dimensions'

type Point = [number, number, number]
type Section = [z: number, halfWidth: number, shoulder: number, crown: number]

// Cross-sections of the stainless tub from tail to nose, measured in meters.
// Separate the hood crown, fender shoulder and door face at their pressed folds.
const bodySections: Section[] = [
  [-2.045, 0.807, 0.57, 0.624],
  [-1.91, 0.89, 0.622, 0.668],
  [-1.54, 0.927, 0.654, 0.686],
  [-1.23, 0.929, 0.654, 0.697],
  [-0.82, 0.909, 0.629, 0.692],
  [-0.14, 0.902, 0.609, 0.679],
  [0.76, 0.906, 0.613, 0.667],
  [1.15, 0.928, 0.617, 0.641],
  [1.55, 0.918, 0.57, 0.606],
  [1.88, 0.89, 0.546, 0.577],
  [2.015, 0.846, 0.535, 0.566],
]

function sectionAt(z: number): Section {
  const i = bodySections.findIndex((section) => section[0] >= z)
  if (i <= 0) return bodySections[i === 0 ? 0 : bodySections.length - 1]
  const a = bodySections[i - 1]
  const b = bodySections[i]
  const u = (z - a[0]) / (b[0] - a[0])
  return [
    z,
    a[1] + u * (b[1] - a[1]),
    a[2] + u * (b[2] - a[2]),
    a[3] + u * (b[3] - a[3]),
  ]
}

function wheelCut(z: number) {
  const d = Math.min(
    Math.abs(z - hoverAxles.frontZ),
    Math.abs(z - hoverAxles.rearZ),
  )
  return d < 0.389
    ? 0.212 + 0.362 * Math.sqrt(Math.max(0, 1 - (d / 0.389) ** 2))
    : 0.085
}

function panel(rows: [Point, Point][]) {
  const positions = rows.flatMap(([a, b]) => [...a, ...b])
  const indices = []
  for (let i = 0; i < rows.length - 1; i++) {
    const j = i * 2
    indices.push(j, j + 1, j + 2, j + 1, j + 3, j + 2)
  }
  const shape = new BufferGeometry()
  shape.setAttribute('position', new Float32BufferAttribute(positions, 3))
  shape.setIndex(indices)
  shape.computeVertexNormals()
  return shape
}

export function createDeloreanBody() {
  const group = new Group()
  group.name = 'DeLorean body'
  const steel = new MeshStandardMaterial({
    name: 'Brushed stainless steel',
    color: 0xb9bec2,
    metalness: 0.83,
    roughness: 0.195,
    side: DoubleSide,
  })
  // Fine directional brushing breaks up the reflection without printing a
  // highlight on the body. Filter the grain out at distant viewing sizes.
  steel.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 steelPosition;',
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
         vec3 curvature = vec3(.032*sin(4.9*position.x+.7*position.z),
                              .021*cos(2.8*position.z-.21*position.x),
                              .025*sin(3.85*position.z+position.x));
         objectNormal = normalize(objectNormal + curvature - objectNormal*dot(curvature,objectNormal));`,
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nsteelPosition = position;',
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 steelPosition;',
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float acrossGrain = dot(steelPosition, vec3(0.43, 1.0, 0.017)) * 1450.;
        float detail = 1. - smoothstep(0.4, 2.6, fwidth(acrossGrain));
        float millFinish = sin(steelPosition.z*2.3+steelPosition.x)*sin(steelPosition.x*4.9-.7*steelPosition.z);
        roughnessFactor += .033*millFinish + detail * .035 * (sin(acrossGrain) + .42*sin(acrossGrain*1.71));`,
      )
      .replace(
        '#include <opaque_fragment>',
        `// At long range the narrow sky reflection on the roof falls below
        // a pixel. Preserve it along the silhouette as the car banks.
        float grazing = 1. - saturate(abs(dot(normal, normalize(vViewPosition))));
        float skylight = smoothstep(.8, 1.1, steelPosition.y)
          * smoothstep(38., 76., length(vViewPosition));
        outgoingLight += vec3(2.9,4.9,7.2) * skylight * (.32 + .68 * grazing * grazing);
        #include <opaque_fragment>`,
      )
  }
  const graphite = new MeshStandardMaterial({
    name: 'Charcoal urethane and window seals',
    color: 0x22252a,
    metalness: 0.13,
    roughness: 0.57,
    side: DoubleSide,
  })
  const fascia = new MeshStandardMaterial({
    name: 'Molded gray fascia',
    color: 0x515258,
    metalness: 0.28,
    roughness: 0.4,
    side: DoubleSide,
  })
  const alloy = new MeshStandardMaterial({
    name: 'Bezel and stainless edges',
    color: 0x9ca0a1,
    metalness: 0.83,
    roughness: 0.26,
    side: DoubleSide,
  })
  const glass = new MeshStandardMaterial({
    name: 'Smoked cabin glass',
    color: 0x4a677c,
    metalness: 0.49,
    roughness: 0.07,
    envMapIntensity: 1.55,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    side: DoubleSide,
  })
  const innerLamp = new MeshStandardMaterial({
    name: 'Inner sealed beam',
    color: 0xd1d2be,
    emissive: 0xffdb9a,
    emissiveIntensity: 1.85,
    roughness: 0.15,
    metalness: 0.35,
  })
  const outerLamp = new MeshStandardMaterial({
    name: 'Outer sealed beam',
    color: 0xffefd0,
    emissive: 0xffce91,
    emissiveIntensity: 3.7,
    roughness: 0.16,
    metalness: 0.23,
  })
  // A sealed beam has a curved reflector behind a fluted glass face.
  // Express the optics in lamp-local meters so the filaments stay attached
  // when the car banks and oblique views pick up the raised glass ribs.
  for (const bulb of [innerLamp, outerLamp]) {
    bulb.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 lensPosition;',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nlensPosition = position;',
        )
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 lensPosition;',
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          float x = abs(lensPosition.x);
          vec2 lens = vec2((x - (x < .651 ? .548 : .758)) / .096, (lensPosition.y - .493) / .0485);
          float bowl = exp(-dot(lens * vec2(1.14,.86), lens * vec2(1.14,.86)) * 1.8);
          float ribs = .5 + .5 * cos(lens.x * 43.0 + .4*sin(lens.y*4.));
          float fine = 1. - smoothstep(.2, 2., fwidth(lens.x * 43.));
          float silver = mix(.48, .3 + .7*ribs, fine);
          diffuseColor.rgb *= .12 + .38*silver + .42*bowl;
          totalEmissiveRadiance *= .11 + 3.1*bowl*(.53 + .47*silver);`,
        )
    }
  }
  const amber = new MeshStandardMaterial({
    name: 'Marker lenses',
    color: 0xcb650e,
    metalness: 0.18,
    roughness: 0.24,
    emissive: 0xb75109,
    emissiveIntensity: 0.2,
  })
  const red = new MeshStandardMaterial({
    name: 'Rear lenses',
    color: 0x8f261c,
    metalness: 0.15,
    roughness: 0.25,
    emissive: 0xa81309,
    emissiveIntensity: 0.21,
  })

  const parts = new Map<MeshStandardMaterial, BufferGeometry[]>()
  function add(material: MeshStandardMaterial, shape: BufferGeometry) {
    const raw = shape.index ? shape.toNonIndexed() : shape
    raw.deleteAttribute('uv')
    const bucket = parts.get(material) ?? []
    bucket.push(raw)
    parts.set(material, bucket)
    if (raw !== shape) shape.dispose()
  }
  function box(
    material: MeshStandardMaterial,
    size: Point,
    at: Point,
    tilt = 0,
  ) {
    const shape = new BoxGeometry(...size)
    shape.rotateX(tilt)
    shape.translate(...at)
    add(material, shape)
  }
  function rod(
    material: MeshStandardMaterial,
    a: Point,
    b: Point,
    radius: number,
  ) {
    const start = new Vector3(...a)
    const end = new Vector3(...b)
    const direction = end.clone().sub(start)
    const shape = new CylinderGeometry(radius, radius, direction.length(), 6, 1)
    const alignment = new Quaternion().setFromUnitVectors(
      new Vector3(0, 1, 0),
      direction.normalize(),
    )
    shape.applyQuaternion(alignment)
    shape.translate(...start.lerp(end, 0.5).toArray())
    add(material, shape)
  }
  function strip(material: MeshStandardMaterial, rows: [Point, Point][]) {
    add(material, panel(rows))
  }

  const stations = new Set(bodySections.map(([z]) => z))
  for (const axle of [hoverAxles.rearZ, hoverAxles.frontZ]) {
    // Extra stations at the spring points keep both sides of each well open.
    stations.add(axle - 0.39)
    stations.add(axle + 0.39)
    for (let i = 0; i <= 16; i++)
      stations.add(axle + Math.cos((i * Math.PI) / 16) * 0.3889)
  }
  const sections = [...stations].sort((a, b) => a - b).map(sectionAt)

  for (const sign of [-1, 1]) {
    const side = (x: number, y: number, z: number): Point => [sign * x, y, z]
    const crown: [Point, Point][] = [],
      hoodChannel: [Point, Point][] = [],
      hoodFold: [Point, Point][] = [],
      hoodEdge: [Point, Point][] = [],
      fender: [Point, Point][] = []
    const flank: [Point, Point][] = [],
      lowerDoor: [Point, Point][] = [],
      sill: [Point, Point][] = []
    const innerWell: [Point, Point][] = []
    for (const [z, w, shoulder, top] of sections) {
      const cut = wheelCut(z)
      const lip = Math.min(shoulder - 0.012, cut + 0.046)
      const xLip = w - (cut > 0.2 ? 0.006 : 0.041)
      // The paired bonnet swages taper away at the tip and under the windshield.
      const hood = Math.max(
        0,
        Math.min(1, (z - 0.705) / 0.166, (2.04 - z) / 0.18),
      )
      const creaseX = 0.61 + (0.075 * (z - 0.8)) / 1.24
      const ridge = side(w * creaseX, top + 0.007 + 0.008 * hood, z)
      const channel = side(w * (creaseX + 0.027), top + 0.007 - 0.006 * hood, z)
      const shoulderRidge = side(
        w * (creaseX + 0.124),
        top + 0.004 + 0.007 * hood,
        z,
      )
      crown.push([side(0, top + 0.014, z), ridge])
      hoodChannel.push([ridge, channel])
      hoodFold.push([channel, shoulderRidge])
      hoodEdge.push([shoulderRidge, side(w * 0.87, top, z)])
      fender.push([side(w * 0.87, top, z), side(w, shoulder, z)])
      const beltHeight = lip + (shoulder - lip) * 0.53
      flank.push([side(w, shoulder, z), side(w + 0.001, beltHeight, z)])
      lowerDoor.push([side(w + 0.001, beltHeight, z), side(xLip, lip, z)])
      sill.push([side(xLip, lip, z), side(xLip - 0.018, cut, z)])
      innerWell.push([
        side(xLip - 0.018, cut, z),
        side(xLip - 0.23, cut + 0.022, z),
      ])
    }
    for (const skin of [
      crown,
      hoodChannel,
      hoodFold,
      hoodEdge,
      fender,
      flank,
      lowerDoor,
      sill,
    ])
      strip(steel, skin)
    strip(graphite, innerWell)

    const belt: [Point, Point][] = []
    const flushBelt = () => {
      if (belt.length > 1) strip(graphite, belt)
      belt.length = 0
    }
    for (const [z, w] of sections) {
      if (wheelCut(z) > 0.375) {
        flushBelt()
        continue
      }
      belt.push([side(w + 0.003, 0.403, z), side(w + 0.002, 0.365, z)])
    }
    flushBelt()

    const door = (z: number, y: number) => {
      const [, w, shoulder] = sectionAt(z)
      const inset = 0.041 * Math.max(0, (0.39 - y) / (0.39 - 0.13))
      return side(w - inset + 0.006, Math.min(y, shoulder + 0.002), z)
    }
    const outline = [
      door(0.689, 0.619),
      door(0.631, 0.388),
      door(0.57, 0.154),
      door(0.47, 0.114),
      door(-0.591, 0.114),
      door(-0.79, 0.25),
      door(-0.856, 0.389),
      door(-0.959, 0.629),
    ]
    for (let i = 1; i < outline.length; i++)
      rod(graphite, outline[i - 1], outline[i], 0.005)
    box(graphite, [0.016, 0.034, 0.155], side(0.907, 0.564, -0.545))
    rod(graphite, side(0.8, 0.695, 0.519), side(0.98, 0.76, 0.468), 0.022)
    strip(graphite, [
      [side(0.815, 0.681, 0.578), side(0.966, 0.738, 0.493)],
      [side(0.824, 0.697, 0.452), side(0.973, 0.755, 0.436)],
    ])
    const mirror = new RoundedBoxGeometry(0.158, 0.076, 0.127, 1, 0.017)
    mirror.rotateY(sign * 0.18).translate(...side(0.983, 0.773, 0.46))
    add(graphite, mirror)
    box(alloy, [0.128, 0.052, 0.008], side(0.983, 0.773, 0.392))

    // One continuous black daylight opening, two panes, gullwing door frame
    // and the separate rectangular toll window inside the fixed side glass.
    const a = side(0.823, 0.682, 0.753),
      b = side(0.63, 1.105, -0.075)
    const c = side(0.615, 1.1, -0.75),
      d = side(0.808, 0.694, -1.4)
    strip(glass, [
      [a, b],
      [d, c],
    ])
    strip(steel, [
      [a, side(0.807, 0.686, 0.794)],
      [b, side(0.625, 1.123, -0.043)],
    ])
    rod(graphite, a, b, 0.012)
    strip(steel, [
      [b, side(0.629, 1.135, -0.125)],
      [c, side(0.621, 1.133, -0.721)],
    ])
    rod(graphite, b, c, 0.009)
    strip(steel, [
      [c, side(0.617, 1.105, -0.81)],
      [d, side(0.807, 0.694, -1.51)],
    ])
    rod(graphite, c, d, 0.013)
    rod(graphite, d, a, 0.019)
    rod(graphite, side(0.815, 0.69, -0.76), side(0.629, 1.093, -0.65), 0.018)
    rod(graphite, side(0.816, 0.696, -0.697), side(0.727, 0.899, -0.701), 0.008)
    rod(graphite, side(0.727, 0.899, -0.701), side(0.729, 0.899, 0.162), 0.008)
    rod(graphite, side(0.729, 0.899, 0.162), side(0.82, 0.687, 0.371), 0.008)

    // Hood shut lines end at the top corners of the urethane fascia.
    const hood = sections.filter(([z]) => z >= 0.76)
    for (let i = 1; i < hood.length; i++) {
      const [za, wa, , ya] = hood[i - 1],
        [zb, wb, , yb] = hood[i]
      rod(
        graphite,
        side(wa * 0.865, ya + 0.001, za),
        side(wb * 0.865, yb + 0.001, zb),
        0.0035,
      )
    }
    // Seats and head restraints show through the windshield at close range.
    for (const [w, h, depth, y, z] of [
      [0.425, 0.34, 0.12, 0.781, -0.48],
      [0.226, 0.134, 0.095, 0.955, -0.53],
    ]) {
      const cushion = new RoundedBoxGeometry(w, h, depth, 1, 0.038)
      cushion.rotateX(-0.15).translate(...side(0.397, y, z))
      add(graphite, cushion)
    }
  }

  const roof: [Point, Point][] = [
    [
      [-0.63, 1.105, -0.075],
      [0.63, 1.105, -0.075],
    ],
    [
      [-0.625, 1.139, -0.18],
      [0.625, 1.139, -0.18],
    ],
    [
      [-0.615, 1.139, -0.668],
      [0.615, 1.139, -0.668],
    ],
    [
      [-0.615, 1.1, -0.75],
      [0.615, 1.1, -0.75],
    ],
  ]
  strip(steel, roof)
  for (const x of [-0.362, 0.362])
    rod(graphite, [x, 1.141, -0.664], [x, 1.141, -0.18], 0.004)
  const windshield: [Point, Point][] = []
  // The glass bows toward the viewer at its middle; neighboring columns
  // therefore pick up different portions of the moving sky reflection.
  function windscreenAt(t: number, rise: number, lift = 0): Point {
    const bow = 1 - t * t
    const lower: Point = [0.798 * t, 0.694 + 0.014 * bow, 0.725 + 0.085 * bow]
    const upper: Point = [0.613 * t, 1.087 + 0.021 * bow, -0.063 + 0.025 * bow]
    return [
      lower[0] + rise * (upper[0] - lower[0]),
      lower[1] + rise * (upper[1] - lower[1]) + lift,
      lower[2] + rise * (upper[2] - lower[2]) + lift * 0.5,
    ]
  }
  for (let i = 0; i <= 12; i++) {
    const t = i / 6 - 1
    windshield.push([windscreenAt(t, 0), windscreenAt(t, 1)])
  }
  strip(glass, windshield)
  const lower = windshield.map((row) => row[0]),
    upper = windshield.map((row) => row[1])
  for (const seal of [lower, upper])
    for (let i = 1; i < seal.length; i++)
      rod(graphite, seal[i - 1], seal[i], 0.012)
  box(graphite, [1.42, 0.058, 0.267], [0, 0.702, 0.545], -0.06)
  const cowling: [Point, Point][] = []
  for (let i = 0; i <= 16; i++) {
    const x = i / 8 - 1
    const base = windscreenAt(x, 0)
    cowling.push([base, [base[0], base[1] - 0.019, base[2] + 0.079]])
  }
  strip(graphite, cowling)
  for (let i = -15; i <= 15; i++) {
    const [x, y, z] = windscreenAt(i / 16, 0)
    rod(fascia, [x, y - 0.007, z + 0.025], [x, y - 0.012, z + 0.05], 0.0032)
  }
  for (const [pivot, driverEnd] of [
    [-0.085, -0.88],
    [0.89, 0.045],
  ]) {
    const middle = (pivot + driverEnd) * 0.5
    const pin = windscreenAt(pivot, -0.032, 0.002)
    rod(graphite, pin, windscreenAt(middle, 0.093, 0.009), 0.008)
    rod(
      graphite,
      windscreenAt(driverEnd, 0.066, 0.011),
      windscreenAt(pivot + 0.011, 0.11, 0.011),
      0.009,
    )
  }
  const steering = new TorusGeometry(0.15, 0.015, 6, 24)
  steering.rotateX(-0.42).translate(0.395, 0.809, 0.363)
  add(graphite, steering)
  box(graphite, [0.172, 0.052, 0.055], [0.395, 0.807, 0.36], -0.42)

  // The DMC louver cover stands proud of the backlight.
  for (let i = 0; i < 8; i++) {
    const u = i / 7,
      z = -0.783 - 0.626 * u,
      y = 1.095 - 0.369 * u,
      w = 0.616 + 0.166 * u
    strip(graphite, [
      [
        [-w, y, z],
        [w, y, z],
      ],
      [
        [-w - 0.013, y - 0.04, z - 0.108],
        [w + 0.013, y - 0.04, z - 0.108],
      ],
    ])
  }

  // The dark one-piece nose wraps around the fenders. Each sealed beam
  // has its own reflector, metal bezel and molded vertical lens ribs.
  type NoseSection = [y: number, depth: number, halfWidth: number]
  const bumperSections: [NoseSection, MeshStandardMaterial][] = [
    [[0.565, 1.98, 0.849], steel],
    [[0.554, 2.055, 0.863], steel],
    [[0.411, 2.055, 0.863], graphite],
    [[0.4, 2.105, 0.884], fascia],
    [[0.299, 2.109, 0.887], fascia],
    [[0.28, 2.096, 0.883], graphite],
    [[0.237, 2.091, 0.874], graphite],
    [[0.222, 2.025, 0.846], fascia],
    [[0.125, 2.018, 0.831], graphite],
    [[0.111, 1.924, 0.805], graphite],
  ]
  const wrap = [
    [-1, -0.115],
    [-0.986, -0.072],
    [-0.957, -0.04],
    [-0.917, -0.019],
    [-0.86, -0.009],
    [-0.45, 0],
    [0.45, 0],
    [0.86, -0.009],
    [0.917, -0.019],
    [0.957, -0.04],
    [0.986, -0.072],
    [1, -0.115],
  ]
  for (let i = 1; i < bumperSections.length; i++) {
    const [[y0, z0, w0]] = bumperSections[i - 1]
    const [[y1, z1, w1], material] = bumperSections[i]
    const rows = wrap.map(([x, z]): [Point, Point] => [
      [x * w0, y0, z0 + z],
      [x * w1, y1, z1 + z],
    ])
    if (i === 8) {
      // Leave the radiator inlet open between the cheek blocks.
      strip(material, rows.slice(0, rows.length / 2))
      strip(material, rows.slice(rows.length / 2))
    } else strip(material, rows)
  }
  box(graphite, [1.64, 0.072, 0.2], [0, 0.127, 1.924])
  box(graphite, [0.86, 0.128, 0.031], [0, 0.179, 1.945])
  for (let i = 0; i < 4; i++)
    box(fascia, [0.79, 0.007, 0.046], [0, 0.147 + 0.022 * i, 1.969], -0.12)
  for (const x of [-0.3, -0.1, 0.1, 0.3])
    box(graphite, [0.012, 0.083, 0.04], [x, 0.181, 1.978])
  // Return the air dam under the nose and roll its outer corners into the
  // front valance. The slanted radiator fins are exposed from street level.
  for (const side of [-1, 1]) {
    strip(fascia, [
      [
        [side * 0.879, 0.24, 1.974],
        [side * 0.835, 0.236, 1.81],
      ],
      [
        [side * 0.828, 0.122, 1.91],
        [side * 0.79, 0.111, 1.76],
      ],
      [
        [side * 0.8, 0.103, 1.91],
        [side * 0.78, 0.087, 1.76],
      ],
    ])
    strip(graphite, [
      [
        [side * 0.817, 0.111, 1.92],
        [side * 0.793, 0.115, 1.78],
      ],
      [
        [side * 0.57, 0.091, 1.92],
        [side * 0.536, 0.073, 1.72],
      ],
      [
        [side * 0.45, 0.103, 1.92],
        [side * 0.457, 0.087, 1.8],
      ],
    ])
  }
  for (const sign of [-1, 1]) {
    for (const [x, bulb] of [
      [0.548, innerLamp],
      [0.758, outerLamp],
    ] as const) {
      box(alloy, [0.207, 0.118, 0.026], [x * sign, 0.493, 2.054])
      box(bulb, [0.192, 0.097, 0.012], [x * sign, 0.493, 2.067])
      for (let k = -3; k <= 3; k++)
        box(bulb, [0.003, 0.089, 0.002], [x * sign + k * 0.022, 0.492, 2.074])
    }
    box(amber, [0.128, 0.031, 0.02], [sign * 0.713, 0.199, 2.045])
    box(amber, [0.014, 0.029, 0.095], [sign * 0.9, 0.42, 1.82])
  }
  for (let i = 0; i < 6; i++)
    box(graphite, [0.854, 0.009, 0.027], [0, 0.432 + 0.02 * i, 2.064])
  box(graphite, [0.225, 0.056, 0.009], [0, 0.49, 2.081])
  // The chrome geometric DMC monogram is small, but locates the grille center.
  const letters: [number, number][][] = [
    [
      [-0.089, -0.014],
      [-0.089, 0.014],
      [-0.054, 0.014],
      [-0.046, 0.008],
      [-0.046, -0.007],
      [-0.054, -0.014],
      [-0.089, -0.014],
    ],
    [
      [-0.032, -0.014],
      [-0.032, 0.014],
      [0.0, -0.003],
      [0.032, 0.014],
      [0.032, -0.014],
    ],
    [
      [0.09, 0.014],
      [0.051, 0.014],
      [0.044, 0.008],
      [0.044, -0.008],
      [0.051, -0.014],
      [0.09, -0.014],
    ],
  ]
  for (const letter of letters)
    for (let i = 1; i < letter.length; i++)
      rod(
        alloy,
        [letter[i - 1][0], 0.49 + letter[i - 1][1], 2.089],
        [letter[i][0], 0.49 + letter[i][1], 2.089],
        0.0037,
      )

  box(graphite, [1.658, 0.33, 0.095], [0, 0.374, -2.032])
  box(steel, [1.679, 0.082, 0.099], [0, 0.211, -2.044])
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 5; i++)
      box(
        i === 4 ? amber : red,
        [0.068, 0.089, 0.017],
        [sign * (0.378 + 0.081 * i), 0.454, -2.085],
      )
  }
  for (const [material, pieces] of parts) {
    const geometry = mergeGeometries(pieces)!
    for (const piece of pieces) piece.dispose()
    const mesh = new Mesh(geometry, material)
    mesh.name = material.name
    group.add(mesh)
  }
  return group
}
