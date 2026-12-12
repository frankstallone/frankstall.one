import {
  BufferGeometry,
  Color,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshPhongMaterial,
  Object3D,
  Vector3,
} from 'three'

// x and y follow the photograph, with y increasing down. z grows toward the camera.
type PhotoPoint = [x: number, y: number, z: number]
type Joint = [...PhotoPoint, radius: number]
type Spray = [from: Joint, tip: PhotoPoint, spread: number, fullness?: number]
type Tree = {
  limbs: Joint[][]
  sprays: Spray[]
  height: number
  bend: number
  blade: number
  density: number
}

const trunk: Joint[] = [
  [314, 456, 9, 8.8],
  [318, 431, 12, 7.2],
  [324, 411, 12, 5.8],
  [332, 389, 13, 4.8],
  [340, 363, 11, 4.1],
  [350, 341, 8, 3.4],
  [363, 322, 6, 2.5],
  [370, 304, 3, 1.65],
  [366, 283, 7, 0.65],
]

const leftFork: Joint[] = [
  trunk[3],
  [316, 375, -1, 3.5],
  [306, 348, -10, 2.65],
  [307, 325, -12, 2.1],
  [301, 297, -14, 1.6],
  [312, 269, -14, 1.25],
  [308, 248, -17, 0.85],
  [312, 227, -13, 0.55],
]

const leader: Joint[] = [
  leftFork[4],
  [314, 270, -7, 1.75],
  [323, 244, -5, 1.5],
  [316, 228, -4, 1.16],
  [310, 206, -3, 0.96],
  [320, 181, 0, 0.74],
  [324, 160, 2, 0.47],
  [317, 142, 3, 0.21],
]

const upperRight: Joint[] = [
  trunk[6],
  [376, 301, 14, 2.1],
  [382, 275, 14, 1.7],
  [385, 252, 13, 1.34],
  [401, 234, 16, 1.02],
  [419, 224, 17, 0.71],
  [436, 209, 13, 0.32],
]

const middleRight: Joint[] = [
  trunk[5],
  [376, 335, 16, 2.7],
  [398, 320, 22, 2.01],
  [423, 306, 24, 1.51],
  [444, 287, 23, 1.11],
  [464, 275, 20, 0.65],
  [485, 265, 17, 0.25],
]

const lowerRight: Joint[] = [
  trunk[3],
  [356, 394, 21, 2.75],
  [382, 385, 30, 2.14],
  [409, 376, 26, 1.57],
  [436, 365, 23, 1.08],
  [459, 351, 20, 0.77],
  [492, 335, 15, 0.25],
]

const backBough: Joint[] = [
  trunk[3],
  [344, 375, -14, 2.25],
  [358, 351, -29, 1.58],
  [375, 331, -35, 1.05],
  [388, 307, -36, 0.66],
  [402, 294, -26, 0.31],
]

const nearBough: Joint[] = [
  trunk[2],
  [347, 400, 32, 2.3],
  [371, 390, 43, 1.82],
  [393, 394, 48, 1.26],
  [416, 407, 54, 0.76],
  [441, 429, 42, 0.32],
]

const mainTree: Tree = {
  limbs: [
    trunk,
    leftFork,
    leader,
    upperRight,
    middleRight,
    lowerRight,
    backBough,
    nearBough,
  ],
  sprays: [
    [leader[4], [282, 193, -9], 12],
    [leader[5], [289, 170, -9], 10],
    [leader[6], [305, 147, 6], 8],
    [leader[7], [320, 136, 4], 6],
    [leader[6], [348, 146, 9], 10],
    [leader[5], [355, 166, 12], 11],
    [leader[5], [371, 176, 10], 6],
    [leader[6], [347, 174, -9], 10, 0.68],
    [leader[4], [328, 186, 14], 10],
    [leader[3], [287, 211, -8], 12],
    [leader[4], [292, 227, 4], 9, 0.72],
    [leader[3], [342, 221, 4], 14],
    [leader[2], [322, 253, 19], 16],
    [leader[2], [350, 238, -12], 11, 0.77],
    [leftFork[5], [327, 246, -21], 17],
    [leftFork[6], [337, 222, 1], 9],
    [leftFork[4], [284, 280, 3], 18],
    [leftFork[4], [333, 266, 24], 19],
    [leftFork[3], [319, 279, 9], 13, 0.85],
    [leftFork[3], [299, 304, 18], 18],
    [leftFork[3], [333, 315, -15], 17],
    [leftFork[2], [290, 336, 14], 17],
    [leftFork[2], [303, 359, -26], 20],
    [leftFork[2], [323, 364, 9], 15],
    [leftFork[1], [290, 379, 2], 20],
    [leftFork[1], [306, 404, 18], 17],
    [upperRight[2], [360, 249, 27], 16],
    [upperRight[3], [382, 220, 23], 16],
    [upperRight[4], [403, 210, 35], 13],
    [upperRight[5], [423, 201, 12], 13],
    [upperRight[6], [450, 210, 19], 10],
    [upperRight[6], [442, 230, -4], 11, 0.88],
    [upperRight[5], [438, 231, 29], 11],
    [upperRight[4], [405, 247, 3], 16, 0.87],
    [upperRight[3], [409, 261, 27], 16],
    [upperRight[2], [380, 272, 28], 16],
    [upperRight[2], [345, 278, -12], 14, 0.84],
    [upperRight[1], [351, 260, 15], 18, 0.88],
    [trunk[7], [370, 289, 20], 19],
    [trunk[7], [346, 298, 26], 15, 0.72],
    [trunk[6], [355, 335, -6], 17, 0.79],
    [middleRight[1], [391, 299, 35], 19],
    [middleRight[1], [375, 355, 2], 16, 0.79],
    [middleRight[2], [404, 317, 44], 19],
    [middleRight[2], [413, 291, 18], 17],
    [middleRight[2], [390, 346, 18], 14, 0.9],
    [upperRight[2], [414, 281, -1], 14, 0.84],
    [middleRight[3], [423, 310, 5], 16],
    [middleRight[3], [445, 305, 24], 16],
    [middleRight[3], [411, 353, 21], 15, 0.94],
    [middleRight[3], [442, 330, 14], 12, 0.72],
    [middleRight[4], [451, 273, 34], 13],
    [middleRight[4], [451, 311, -7], 15, 0.81],
    [middleRight[5], [469, 257, 26], 10],
    [middleRight[6], [490, 271, 21], 9],
    [middleRight[6], [480, 285, 2], 8, 0.73],
    [middleRight[5], [467, 292, 34], 12],
    [middleRight[5], [479, 283, 16], 8, 0.72],
    [lowerRight[1], [372, 366, 39], 23],
    [lowerRight[1], [355, 407, 36], 20],
    [lowerRight[2], [386, 405, 11], 22],
    [lowerRight[2], [390, 351, 17], 17],
    [lowerRight[2], [394, 332, 9], 15, 0.78],
    [lowerRight[3], [420, 357, 42], 20],
    [lowerRight[3], [406, 350, 27], 14, 0.82],
    [lowerRight[3], [430, 391, 18], 18],
    [lowerRight[3], [408, 369, -5], 13, 0.73],
    [lowerRight[4], [443, 371, 34], 14],
    [lowerRight[4], [453, 354, 11], 11, 0.82],
    [lowerRight[4], [460, 366, 27], 13],
    [lowerRight[4], [447, 387, 18], 13, 0.86],
    [lowerRight[5], [476, 344, 31], 12],
    [lowerRight[5], [475, 363, 12], 11, 0.69],
    [lowerRight[5], [471, 377, 9], 10, 0.74],
    [lowerRight[5], [488, 346, 19], 10, 0.84],
    [lowerRight[6], [500, 334, 20], 8],
    [lowerRight[6], [489, 345, 16], 8, 0.82],
    [trunk[1], [296, 427, -6], 21],
    [trunk[2], [315, 397, 26], 22],
    [trunk[2], [337, 428, 33], 22],
    [trunk[2], [360, 420, 26], 23],
    [trunk[3], [382, 435, 15], 16],
    [trunk[4], [365, 386, -8], 16, 0.72],
    [lowerRight[2], [412, 415, 20], 18],
    [lowerRight[3], [447, 438, 17], 20],
    [backBough[1], [333, 377, -31], 17, 0.79],
    [backBough[2], [362, 369, -40], 14, 0.81],
    [backBough[3], [389, 350, -43], 18, 0.87],
    [backBough[4], [404, 325, -41], 13, 0.82],
    [backBough[5], [419, 294, -24], 13, 0.76],
    [nearBough[1], [322, 424, 40], 19, 0.8],
    [nearBough[2], [369, 435, 54], 21, 0.89],
    [nearBough[3], [402, 423, 48], 18, 0.94],
    [nearBough[4], [420, 444, 43], 17, 0.92],
    [nearBough[5], [451, 442, 38], 12, 0.81],
    [leftFork[2], [332, 379, -17], 11, 0.82],
    [trunk[4], [326, 384, 4], 9, 0.73],
  ],
  height: 315,
  bend: 20,
  blade: 7.2,
  density: 1.16,
}

const storefrontTrunk: Joint[] = [
  [637, 464, 0, 0.82],
  [636, 457, 0, 0.66],
  [635, 451, 0, 0.52],
  [636, 445, -1, 0.36],
  [632, 438, -1, 0.17],
]
const horizonTrunk: Joint[] = [
  [943, 463, -1, 0.84],
  [941, 456, 0, 0.72],
  [940, 451, 1, 0.57],
  [942, 444, 0, 0.36],
  [941, 439, 0, 0.16],
]

const distantTrees: Tree[] = [
  {
    limbs: [storefrontTrunk],
    sprays: [
      [storefrontTrunk[2], [628, 450, 1], 4.4],
      [storefrontTrunk[3], [643, 441, 2], 3.3],
      [storefrontTrunk[4], [625, 434, -1], 2.2],
      [storefrontTrunk[4], [633, 442, 0], 4],
      [storefrontTrunk[1], [647, 456, 3], 4.5],
      [storefrontTrunk[2], [643, 449, 2], 4.5],
      [storefrontTrunk[1], [638, 460, 4], 4.5],
      [storefrontTrunk[1], [655, 456, 1], 2.2],
    ],
    height: 31,
    bend: 3.6,
    blade: 1.35,
    density: 0.55,
  },
  {
    limbs: [horizonTrunk],
    sprays: [
      [horizonTrunk[4], [941, 438, -1], 2.6],
      [horizonTrunk[3], [936, 445, 2], 3.4],
      [horizonTrunk[3], [945, 447, 2], 3.1],
      [horizonTrunk[2], [931, 451, 2], 3.2],
      [horizonTrunk[2], [937, 454, 3], 3.1],
      [horizonTrunk[2], [946, 455, 1], 3.5],
      [horizonTrunk[1], [948, 460, -1], 3.0],
    ],
    height: 25,
    bend: 3.3,
    blade: 1.2,
    density: 0.55,
  },
]

function photoPoint([x, y, z]: PhotoPoint | Joint) {
  return new Vector3(x, -y, z)
}

function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

type Ring = { point: Vector3; radius: number }
type Leaf = {
  point: Vector3
  angle: Euler
  size: number
  color: Color
  flutterGain: number
}

function makeTreeGeometry(tree: Tree, random: () => number) {
  const foreground = tree === mainTree
  const depth = foreground ? 1.32 : 1
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const leaves: Leaf[] = []
  const bark = new Color(foreground ? '#1c1a16' : '#1e1a16')
  const deepLeaf = new Color('#101c1a')
  const litLeaf = new Color('#273a2e')
  const goldLeaf = new Color('#756347')
  const blueLeaf = new Color('#213638')
  const up = new Vector3(0, 0, 1)
  const varied = (low: number, high: number) => low + (high - low) * random()
  const toWorld = (point: PhotoPoint | Joint) => {
    const position = photoPoint(point)
    position.z *= depth
    return position
  }

  function addWood(rings: Ring[], sides: number) {
    const facets = Array.from({ length: sides }, () => varied(0.57, 1.38))
    const taper = facets.map(() => varied(0.86, 1.11))
    const edges = rings.map(({ point, radius }, index) => {
      const previous = rings[Math.max(0, index - 1)].point
      const next = rings[Math.min(rings.length - 1, index + 1)].point
      const axis = next.clone().sub(previous).normalize()
      const u = axis.clone().cross(up).normalize()
      const v = axis.clone().cross(u)
      return taper.map((variation, side) => {
        const angle = (side / sides) * Math.PI * 2
        return point
          .clone()
          .addScaledVector(u, Math.cos(angle) * radius * variation)
          .addScaledVector(v, Math.sin(angle) * radius * variation)
      })
    })

    for (let ring = 0; ring < edges.length - 1; ring++) {
      for (let side = 0; side < sides; side++) {
        const next = (side + 1) % sides
        const a = edges[ring][side]
        const b = edges[ring][next]
        const c = edges[ring + 1][next]
        const d = edges[ring + 1][side]
        const color = bark
          .clone()
          .multiplyScalar(facets[side] * varied(0.86, 1.14))
        const base = positions.length / 3
        for (const vertex of [a, b, c, d]) {
          positions.push(vertex.x, vertex.y, vertex.z)
          colors.push(color.r, color.g, color.b)
        }
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
      }
    }
  }

  for (const limb of tree.limbs) {
    addWood(
      limb.map((joint) => ({ point: toWorld(joint), radius: joint[3] })),
      7,
    )
  }

  for (const [from, target, spread, fullness = 1] of tree.sprays) {
    const start = toWorld(from)
    const tip = toWorld(target)
    const across = tip.clone().sub(start).cross(up).normalize()
    const arch = foreground ? varied(-0.28, 0.37) : 0
    const elbow = start
      .clone()
      .lerp(tip, 0.56)
      .addScaledVector(up, spread * 0.18)
      .addScaledVector(across, spread * (arch + varied(-0.17, 0.17)))
    const radius = Math.min(from[3] * 0.62, spread * 0.069)
    const twigFlex = 1 - MathUtils.smoothstep(radius, 0.12, 0.93)
    addWood(
      [
        { point: start, radius },
        { point: elbow, radius: radius * 0.56 },
        { point: tip, radius: radius * 0.13 },
      ],
      5,
    )

    const density = tree.density * fullness
    const shoots = Math.round((5 + Math.min(spread, 20) * 0.18) * density)
    for (let shoot = 0; shoot < shoots; shoot++) {
      const along = (shoot + varied(0.17, 0.81)) / shoots
      const shootStart =
        along < 0.56
          ? start.clone().lerp(elbow, along / 0.56)
          : elbow.clone().lerp(tip, (along - 0.56) / 0.44)
      const sign = shoot % 2 === 0 ? -1 : 1
      const reach = along + (1 - along) * varied(0.3, 0.88)
      const profile = 0.45 + 0.55 * Math.sin(along * Math.PI)
      const width = profile * spread
      const shootTip = start
        .clone()
        .lerp(tip, reach)
        .addScaledVector(across, width * (arch + sign * varied(0.3, 1.14)))
        .addScaledVector(up, spread * varied(-0.85, 0.85) * depth)
      if (foreground) shootTip.y -= spread * profile * varied(-0.24, 0.45)
      const shootBend = shootStart
        .clone()
        .lerp(shootTip, 0.58)
        .addScaledVector(across, sign * spread * 0.1)
      addWood(
        [
          { point: shootStart, radius: radius * 0.3 },
          { point: shootBend, radius: radius * 0.16 },
          { point: shootTip, radius: radius * 0.045 },
        ],
        4,
      )

      const leafCount = Math.round(varied(9, 19) * density)
      const direction = shootTip.clone().sub(shootStart)
      const siblingAngle = Math.atan2(-direction.x, direction.y)
      for (let blade = 0; blade < leafCount; blade++) {
        const progress =
          ((blade + varied(0.08, 0.92)) / leafCount) * 0.91 + 0.09
        const stem =
          progress < 0.58
            ? shootStart.clone().lerp(shootBend, progress / 0.58)
            : shootBend.clone().lerp(shootTip, (progress - 0.58) / 0.42)
        const side = blade % 2 === 0 ? -1 : 1
        const angle = new Euler(
          varied(-1.2, 1.2),
          varied(-0.67, 0.67),
          siblingAngle + side * varied(0.6, 1.65),
          'ZYX',
        )
        const size =
          tree.blade *
          varied(0.44, 1.56) *
          (1 - (foreground ? 0.31 : 0.23) * progress)
        const color = deepLeaf
          .clone()
          .lerp(litLeaf, Math.pow(random(), 2) * 0.84)
          .lerp(blueLeaf, varied(0, 0.22))
        const exposed =
          Math.max(0, stem.x - 330) / 165 + Math.max(0, stem.z) / 55
        if (random() < 0.042 * exposed * progress)
          color.lerp(goldLeaf, varied(0.22, 0.59))
        // Thin twig ends move more freely than the leaves near their base.
        const terminal = MathUtils.smoothstep(progress, 0.28, 0.96)
        const flutterGain = foreground
          ? 1.1 + terminal * (0.2 + 0.14 * twigFlex)
          : 1
        leaves.push({ point: stem, angle, size, color, flutterGain })
      }
    }
  }

  const wood = new BufferGeometry()
  wood.setIndex(indices)
  wood.setAttribute('position', new Float32BufferAttribute(positions, 3))
  wood.setAttribute('color', new Float32BufferAttribute(colors, 3))
  wood.computeVertexNormals()
  return { wood, leaves }
}

function leafGeometry() {
  // A foreground leaf is about seven pixels long in the source photograph.
  // Six facets keep the pointed tip and raised midrib in both the view and
  // the canopy depth pass. The same blade is instanced over 12,000 times.
  const geometry = new BufferGeometry()
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute(
      [
        0,
        0,
        0, // stem
        -0.275,
        0.34,
        0.025,
        -0.236,
        0.73,
        -0.042,
        0.038,
        1,
        -0.13, // tip
        0.255,
        0.73,
        -0.071,
        0.282,
        0.34,
        -0.025,
        0.014,
        0.54,
        0.131, // raised midrib
      ],
      3,
    ),
  )
  geometry.setIndex([0, 5, 6, 0, 6, 1, 1, 6, 2, 2, 6, 3, 3, 6, 4, 4, 6, 5])
  const tint = [0.55, 0.88, 0.91, 0.72, 0.9, 0.84, 1.1]
  geometry.setAttribute(
    'color',
    new Float32BufferAttribute(
      tint.flatMap((value) => [value, value, value]),
      3,
    ),
  )
  geometry.computeVertexNormals()
  return geometry
}

const windShader = /* glsl */ `
  uniform float streetTime;
  uniform vec3 streetTree;

  float streetGust(vec3 point) {
    // A front crosses the branches from left to right in about two seconds.
    float delay = dot(point - vec3(270., -325., 0.), vec3(.0072, -.0011, .0019));
    float time = streetTime - delay;
    float phase = mod(time, 5.4);
    float front = smoothstep(.20, .84, phase) * (1. - smoothstep(1.06, 1.94, phase));
    return front * (.9 + .1 * sin(floor(time / 5.4) * 2.4));
  }

  vec3 streetBend(vec3 point, float gust) {
    float height = max(0., (point.y - streetTree.x) / streetTree.y);
    float flex = height * (.68 + .32 * height);
    float drift = .09 * sin(streetTime * 1.65 - point.x * .033 + point.y * .012);
    return streetTree.z * flex * vec3(.93 * gust + drift, -.19 * gust + .4 * drift, .27 * gust + .5 * drift);
  }
`

function bendWithWind(
  material: MeshPhongMaterial,
  tree: Tree,
  seconds: { value: number },
  instancedLeaves: boolean,
) {
  const range = {
    value: new Vector3(-tree.limbs[0][0][1], tree.height, tree.bend),
  }
  material.customProgramCacheKey = () =>
    instancedLeaves ? 'street-leaf-wind' : 'street-wood-wind'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.streetTime = seconds
    shader.uniforms.streetTree = range
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>\n${windShader}`,
    )

    if (instancedLeaves) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying float leafSheen;',
        )
        .replace(
          '#include <specularmap_fragment>',
          '#include <specularmap_fragment>\nspecularStrength *= leafSheen;',
        )
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute vec4 leafTraits;
          attribute float leafFlutterGain;
          varying float leafSheen;
          vec3 flapLeaf(vec3 point, vec2 hinge) {
            point.yz = mat2(hinge.x, hinge.y, -hinge.y, hinge.x) * point.yz;
            return point;
          }`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
          vec3 stem = instanceMatrix[3].xyz;
          float gust = streetGust(stem);
          float flutter = sin(streetTime * leafTraits.y + leafTraits.x);
          float angle = gust * (.54 + .23 * leafTraits.z)
                      + flutter * leafTraits.z * leafFlutterGain * (.12 + .28 * gust);
          vec2 hinge = vec2(cos(angle), sin(angle));
          objectNormal = flapLeaf(objectNormal, hinge);
          leafSheen = leafTraits.w;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          mat3 basis = mat3(instanceMatrix);
          // Each instance has uniform scale. Convert the branch bend to its local axes.
          vec3 bend = transpose(basis) * streetBend(stem, gust) / dot(basis[0], basis[0]);
          transformed = flapLeaf(transformed, hinge) + bend;`,
        )
    } else {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed += streetBend(position, streetGust(position));',
      )
    }
  }
}

export function createStreetTrees() {
  const group = new Group()
  group.name = 'Street trees'
  const seconds = { value: 0 }
  const trees = [mainTree, ...distantTrees].map((tree, index) => {
    const random = seededRandom(53513 + index * 731)
    const { wood, leaves } = makeTreeGeometry(tree, random)
    const woodMaterial = new MeshPhongMaterial({
      vertexColors: true,
      specular: new Color('#24221b'),
      shininess: 14,
      emissive: new Color('#392f28'),
      emissiveIntensity: 0.013,
    })
    bendWithWind(woodMaterial, tree, seconds, false)
    const branches = new Mesh(wood, woodMaterial)
    const windMargin = tree.bend * 1.3
    wood.computeBoundingSphere()
    if (wood.boundingSphere) wood.boundingSphere.radius += windMargin

    const leafMaterial = new MeshPhongMaterial({
      side: DoubleSide,
      vertexColors: true,
      specular: new Color('#878583'),
      shininess: 32,
      emissive: new Color('#30374a'),
      emissiveIntensity: 0.047,
    })
    bendWithWind(leafMaterial, tree, seconds, true)
    const blades = leafGeometry()
    const foliage = new InstancedMesh(blades, leafMaterial, leaves.length)
    const transform = new Object3D()
    const traits = new Float32Array(leaves.length * 4)
    const flutterGains = new Float32Array(leaves.length)
    const rootX = tree.limbs[0][0][0]
    leaves.forEach(({ point, angle, size, color, flutterGain }, leaf) => {
      transform.position.copy(point)
      transform.rotation.copy(angle)
      transform.scale.setScalar(size)
      transform.updateMatrix()
      foliage.setMatrixAt(leaf, transform.matrix)
      foliage.setColorAt(leaf, color)
      // Most of the crown stays matte. A few exposed blades catch the sunset.
      const exposure = MathUtils.clamp(
        (point.x - rootX + point.z) / tree.height,
        0,
        1,
      )
      const sheen = random() < 0.02 + 0.16 * exposure ? 2.25 : 0.16
      traits.set(
        [
          random() * Math.PI * 2,
          3.6 + random() * 3.3,
          0.38 + random() * 0.64,
          sheen,
        ],
        leaf * 4,
      )
      flutterGains[leaf] = flutterGain
    })
    blades.setAttribute('leafTraits', new InstancedBufferAttribute(traits, 4))
    blades.setAttribute(
      'leafFlutterGain',
      new InstancedBufferAttribute(flutterGains, 1),
    )
    foliage.computeBoundingSphere()
    if (foliage.boundingSphere)
      foliage.boundingSphere.radius += windMargin + tree.blade * 1.6
    group.add(branches, foliage)

    return {
      meshes: [branches, foliage] as const,
      dispose() {
        wood.dispose()
        woodMaterial.dispose()
        blades.dispose()
        leafMaterial.dispose()
        foliage.dispose()
      },
    }
  })

  return {
    group,
    foreground: trees[0].meshes,
    update(time: number) {
      seconds.value = time
    },
    dispose() {
      group.removeFromParent()
      trees.forEach((tree) => tree.dispose())
      group.clear()
    },
  }
}
