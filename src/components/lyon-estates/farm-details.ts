import {
  BoxGeometry,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  IcosahedronGeometry,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  Scene,
} from 'three'
import { seededRandom } from './terrain-grain'

export function groundHeight(x: number, depth: number) {
  const halfRoad = Math.abs(
    x + 0.12 * Math.sin(depth * 0.43) + 0.14 * Math.sin(depth * 0.17),
  )
  const field = Math.min(1, Math.max(0, (halfRoad - 3.6) / 2))
  const midLane = Math.min(1, Math.max(0, (depth - 15) / 11))
  const bend =
    x < 0
      ? -0.39 * Math.exp(-((depth - 34) ** 2) / 100) +
        0.2 * Math.sin(depth * 0.117 + 0.7)
      : 0.31 * Math.exp(-((depth - 24) ** 2) / 36) -
        0.3 * Math.sin(depth * 0.085 + 0.27)
  const track = halfRoad - 1.12 - Math.sign(x) * midLane * bend
  // Broad undulations in the alluvial plain break the skyline edge beyond
  // the gate. The distant lane rides over the same swells as the pasture.
  const far = Math.min(1, Math.max(0, (depth - 42) / 93))
  const swells =
    far *
    (1.03 +
      0.94 * Math.cos(0.041 * x + 0.02 * depth) +
      0.58 * Math.sin(0.024 * x - 0.032 * depth) +
      0.23 * Math.sin(0.073 * x + 0.01 * depth))
  return (
    swells +
    0.045 * Math.sin(depth * 0.27 + 0.15 * x) +
    0.018 * Math.cos(depth * 0.41) -
    (0.07 - 0.041 * midLane) *
      Math.exp(-(track ** 2) / (0.09 + 0.09 * midLane)) -
    0.17 * Math.exp(-((halfRoad - 3.55) ** 2) / 0.23) +
    field *
      (0.055 * Math.sin(x * 0.52 + depth * 0.19) +
        0.065 * Math.cos(x * 0.19 - depth * 0.07))
  )
}

export const terrainX = [
  -410, -160, -65, -28, -16, -10, -7, -5, -3.9, -3.4, -2.9, -2.5, -2, -1.35, -1,
  -0.75, 0, 0.75, 1, 1.35, 2, 2.5, 2.9, 3.4, 3.9, 5, 7, 10, 16, 28, 65, 160,
  410,
]
export const terrainDepth = [
  -3, 0, 0.35, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 23,
  26, 30, 35, 41, 48, 56, 66, 79, 91, 104, 118, 132, 145, 158, 172, 184, 196,
  209, 225, 245, 268, 294, 326, 360, 390, 420,
]

// Interpolate the exact triangle supporting a loose stone, even where the
// continuous wheel rut lies a few centimetres below the tessellated surface.
export function surfaceHeight(x: number, depth: number) {
  const i = terrainX.findIndex((v) => v >= x)
  const j = terrainDepth.findIndex((v) => v >= depth)
  const xa = terrainX[i - 1],
    xb = terrainX[i],
    da = terrainDepth[j - 1],
    db = terrainDepth[j]
  const u = (x - xa) / (xb - xa),
    v = (depth - da) / (db - da)
  const a = groundHeight(xa, da),
    c = groundHeight(xb, db)
  if (u >= v) return a * (1 - u) + groundHeight(xb, da) * (u - v) + c * v
  return a * (1 - v) + groundHeight(xa, db) * (v - u) + c * u
}

function fenceLines(scene: Scene) {
  const random = seededRandom(1895)
  const stakes: Array<[number, number, number]> = []
  const wires: number[] = []
  function addRun(
    x: number,
    depth: number,
    dx: number,
    dd: number,
    length: number,
  ) {
    let prev: [number, number, number] | undefined
    for (let m = 0; m < length; m += 2.95 + random() * 2.5) {
      const px = x + dx * m + (random() - 0.5) * 0.12,
        d = depth + dd * m + (random() - 0.5) * 0.12
      const base = groundHeight(px, d),
        height = 0.61 + random() * 0.48
      if (dd === 1 && m > 7 && random() < 0.1) continue
      stakes.push([px, d, height])
      if (prev) {
        for (const fraction of [0.28, 0.61, 0.87]) {
          const left = [prev[0], prev[1] + fraction, prev[2]]
          const right = [px, base + fraction, -d]
          const middle = [
            (left[0] + px) / 2,
            (left[1] + right[1]) / 2 - 0.048,
            (left[2] - d) / 2,
          ]
          wires.push(...left, ...middle, ...middle, ...right)
        }
      }
      prev = [px, base, -d]
    }
  }
  for (const sign of [-1, 1]) {
    addRun(sign * 3.85, 16, sign * 0.001, 1, 192)
    addRun(sign * 7, 16, sign * 0.99, 0.08, 44)
  }
  const wood = new InstancedMesh(
    new BoxGeometry(1, 1, 1),
    new MeshBasicMaterial({ color: 0x080a0c }),
    stakes.length,
  )
  const instance = new Object3D()
  stakes.forEach(([x, d, h], i) => {
    instance.position.set(x, groundHeight(x, d) + h / 2, -d)
    instance.scale.set(0.053 + random() * 0.033, h, 0.084)
    instance.rotation.set(
      (random() - 0.5) * 0.19,
      random() * 0.5,
      (random() - 0.5) * 0.19,
    )
    instance.updateMatrix()
    wood.setMatrixAt(i, instance.matrix)
  })
  wood.name = 'Weathered split fence stakes'
  const geometry = new BufferGeometry().setAttribute(
    'position',
    new Float32BufferAttribute(wires, 3),
  )
  const lines = new LineSegments(
    geometry,
    new LineBasicMaterial({
      color: 0x121619,
      transparent: true,
      opacity: 0.47,
    }),
  )
  lines.name = 'Sagging pasture wire'
  scene.add(wood, lines)
}

function groundCover(scene: Scene) {
  const random = seededRandom(19551105)
  const points: number[] = [],
    colors: number[] = []
  const color = new Color()
  function tuft(x: number, d: number, scale: number, dry: number) {
    if (Math.abs(x) > d * 0.68 + 1) return
    const y = surfaceHeight(x, d) - 0.008
    const blades = 3 + Math.floor(random() * 4)
    for (let stalk = 0; stalk < blades; stalk++) {
      const h = scale * (0.32 + random() * 0.8),
        a = random() * Math.PI * 2
      const w = 0.0025 + random() * 0.007,
        bend = (0.22 + random() * 0.52) * h
      const sx = x + Math.cos(a) * scale * 0.17,
        sz = -d + Math.sin(a) * scale * 0.17
      const dx = Math.cos(a) * bend,
        dz = Math.sin(a) * bend
      const midX = sx + dx * 0.32,
        midZ = sz + dz * 0.32,
        midY = y + h * 0.64
      const light = random() * 0.8 + 0.12
      const v = 9 + light * (dry ? 22 : 11)
      color
        .setRGB(
          (v + dry * 2) / 255,
          (v + (dry ? 1 : 5)) / 255,
          (v + (dry ? -3 : 2)) / 255,
        )
        .convertSRGBToLinear()
      if (d > 35) {
        // At this distance the bend occupies less than a pixel.
        points.push(sx - w, y, sz, sx + w, y, sz, sx + dx, y + h, sz + dz)
        for (let j = 0; j < 3; j++) colors.push(color.r, color.g, color.b)
        continue
      }
      // Bent narrow blades with a darker base and sky-facing tip.
      points.push(
        sx - w,
        y,
        sz,
        sx + w,
        y,
        sz,
        midX + w * 0.48,
        midY,
        midZ,
        sx - w,
        y,
        sz,
        midX + w * 0.48,
        midY,
        midZ,
        midX - w * 0.48,
        midY,
        midZ,
        midX - w * 0.48,
        midY,
        midZ,
        midX + w * 0.48,
        midY,
        midZ,
        sx + dx,
        y + h,
        sz + dz,
      )
      for (let j = 0; j < 9; j++) {
        const tint = j === 8 ? 1.15 : j === 0 || j === 1 || j === 3 ? 0.68 : 1
        colors.push(color.r * tint, color.g * tint, color.b * tint)
      }
    }
  }
  // Clusters follow moisture in the ditches instead of lining up with a
  // mathematically straight road margin; a second population grows in fields.
  for (let patch = 0; patch < 2200; patch++) {
    const d = 11 + random() ** 1.45 * 117,
      side = random() < 0.5 ? -1 : 1
    const shoulder = 2.75 + (1 - Math.min(1, Math.max(0, (d - 9) / 12))) * 8.6
    const x =
      side *
      (shoulder -
        0.45 +
        0.42 * Math.sin(d * 0.83) +
        random() ** 1.9 * (16 + d * 0.47))
    const radius = 0.12 + random() * 0.54,
      count = 2 + Math.floor(random() * 5)
    const scale = 0.04 + random() ** 1.7 * 0.18,
      dry = random() > 0.66 ? 1 : 0
    for (let i = 0; i < count; i++)
      tuft(
        x + (random() - 0.5) * radius,
        d + (random() - 0.5) * radius * 2,
        scale,
        dry,
      )
  }
  // In the swale the weeds build uneven tussocks along the old fence line.
  for (let i = 0; i < 145; i++) {
    const d = 16 + random() ** 1.25 * 29
    if (Math.sin(d * 1.75) + 0.62 * Math.sin(d * 0.41) < -0.42) continue
    const x = -3.8 + 0.24 * Math.sin(d * 0.61) + (random() - 0.5) * 0.53
    for (let j = 0; j < 4; j++)
      tuft(
        x + (random() - 0.5) * 0.27,
        d + (random() - 0.5) * 0.38,
        0.055 + random() * 0.105,
        random() > 0.56 ? 1 : 0,
      )
  }
  // Where water runs off the lane, a handful of woody plants share a root
  // patch. Unequal spacing leaves stretches of exposed ground between them.
  const scrubRandom = seededRandom(51749)
  const p0 = [0, 0, 0],
    p1 = [0, 0, 0],
    p2 = [0, 0, 0]
  function shoot(x: number, d: number, h: number) {
    const y = surfaceHeight(x, d) - 0.005
    const turn = scrubRandom() * 6.283,
      lean = 0.25 + scrubRandom() * 0.58
    const span = h * lean,
      vx = Math.cos(turn) * span,
      vz = Math.sin(turn) * span
    const dry = scrubRandom()
    color
      .setRGB(
        (16 + dry * 18) / 255,
        (19 + dry * 15) / 255,
        (15 + dry * 12) / 255,
      )
      .convertSRGBToLinear()
    function triangle(a: number[], b: number[], c: number[], shade: number) {
      points.push(...a, ...b, ...c)
      colors.push(
        color.r * 0.58,
        color.g * 0.58,
        color.b * 0.58,
        color.r * shade,
        color.g * shade,
        color.b * shade,
        color.r * shade * 1.11,
        color.g * shade * 1.11,
        color.b * shade * 1.11,
      )
    }
    p0[0] = x - 0.007
    p0[1] = y
    p0[2] = -d
    p1[0] = x + 0.007
    p1[1] = y
    p1[2] = -d
    p2[0] = x + vx
    p2[1] = y + h
    p2[2] = -d + vz
    triangle(p0, p1, p2, 0.84)
    // Tiny sprays of irregular leaves break the silhouette of each stem.
    for (let j = 0; j < 5; j++) {
      const t = 0.28 + j * 0.14,
        sign = j % 2 ? 1 : -1
      const bx = x + vx * t,
        by = y + h * t,
        bz = -d + vz * t
      const length = (0.18 + scrubRandom() * 0.23) * h * (1 - 0.53 * t)
      const a = turn + sign * (0.98 + scrubRandom() * 0.49)
      p0[0] = bx
      p0[1] = by
      p0[2] = bz
      p1[0] = bx + Math.cos(a) * length * 0.55 + 0.012
      p1[1] = by + length * 0.6
      p1[2] = bz + Math.sin(a) * length * 0.62
      p2[0] = bx + Math.cos(a) * length
      p2[1] = by + length * (0.6 + scrubRandom() * 0.65)
      p2[2] = bz + Math.sin(a) * length
      triangle(p0, p1, p2, 0.76 + 0.25 * scrubRandom())
    }
  }
  for (const side of [-1, 1]) {
    let d = 16 + scrubRandom() * 3
    while (d < 72) {
      const x = side * (2.55 + scrubRandom() * 1.19)
      const radius = 0.3 + scrubRandom() * 0.76,
        stems = 14 + Math.floor(scrubRandom() * 26)
      const h = 0.11 + scrubRandom() ** 1.31 * 0.29
      for (let j = 0; j < stems; j++) {
        const angle = scrubRandom() * 6.283,
          r = Math.sqrt(scrubRandom())
        const px = x + Math.cos(angle) * radius * 0.62 * r,
          pd = d + Math.sin(angle) * radius * r
        shoot(px, pd, h * (1.12 - 0.57 * r) * (0.48 + 0.62 * scrubRandom()))
        if (j % 4 === 0)
          tuft(
            px,
            pd,
            h * (0.25 + scrubRandom() * 0.45),
            scrubRandom() > 0.4 ? 1 : 0,
          )
      }
      d += 1.4 + scrubRandom() ** 1.3 * 7.8
    }
  }
  // Short weed islands tucked against the uncut edges of both stone plinths.
  for (const side of [-1, 1]) {
    for (let patch = 0; patch < 14; patch++) {
      const t = random() * 4.1 - 0.45,
        offset = 0.38 + random() * 0.29
      const x = side * (4.34 + 0.711 * t - 0.703 * offset) - 0.17
      const d = 14.1 - 0.703 * t - 0.711 * offset
      for (let i = 0; i < 4; i++)
        tuft(
          x + (random() - 0.5) * 0.15,
          d + (random() - 0.5) * 0.18,
          0.026 + random() * 0.089,
          1,
        )
    }
  }
  const blades = new BufferGeometry()
  blades.setAttribute('position', new Float32BufferAttribute(points, 3))
  blades.setAttribute('color', new Float32BufferAttribute(colors, 3))
  const grass = new Mesh(
    blades,
    new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
  )
  grass.name = 'Meadow grass and dry shoulder tussocks'
  scene.add(grass)

  const rocks = new InstancedMesh(
    new IcosahedronGeometry(1, 0),
    new MeshLambertMaterial(),
    2100,
  )
  const dummy = new Object3D()
  for (let i = 0; i < rocks.count; i++) {
    const d = 1 + random() ** 1.12 * 26
    const x = (random() - 0.5) * Math.min(18, 1.55 * d)
    const radius = Math.min(0.0029 * d, 0.005 + random() ** 3.1 * 0.036)
    dummy.position.set(x, surfaceHeight(x, d) + radius * 0.1, -d)
    dummy.scale.set(
      radius,
      radius * (0.23 + random() * 0.28),
      radius * (0.64 + random() * 0.55),
    )
    dummy.rotation.set(0, random() * 6.28, random() * 0.22)
    dummy.updateMatrix()
    rocks.setMatrixAt(i, dummy.matrix)
    // Fine pale quartz catches the sky among darker basalt and soil clasts.
    const mineral = random()
    const v = mineral > 0.83 ? 131 + random() * 73 : 50 + random() ** 1.23 * 82
    color.setRGB((v + 3) / 255, v / 255, (v + 2) / 255).convertSRGBToLinear()
    rocks.setColorAt(i, color)
  }
  rocks.name = 'Scattered gravel'
  scene.add(rocks)
}

// Broken rows of brush mark the backs of the pasture parcels. Cluster each
// crown from overlapping ellipsoids so their sky edges remain irregular.
function hedgerows(scene: Scene) {
  const random = seededRandom(1948)
  const crowns = new InstancedMesh(
    new IcosahedronGeometry(1, 0),
    new MeshBasicMaterial(),
    600,
  )
  const dummy = new Object3D(),
    color = new Color()
  let index = 0
  for (const d of [125, 178]) {
    for (let x = -170; x < 155; x += 1.6 + random() * 4.4) {
      if (Math.abs(x) < 11 || Math.sin(x * 0.075 + d) < -0.3 || random() < 0.28)
        continue
      const z = -d - 0.066 * x - random() * 2
      const ground = groundHeight(x, -z)
      const h = 0.125 + random() ** 3 * 0.52 + (d === 245 ? 0.28 : 0)
      const width = 0.63 + random() * 1.54
      for (let lobe = 0; lobe < 4; lobe++) {
        if (index === crowns.count) break
        const localY = h * (0.22 + random() * 0.27)
        dummy.position.set(
          x + (random() - 0.5) * width,
          localY + ground,
          z + (random() - 0.5) * width * 0.36,
        )
        dummy.scale.set(
          width * (0.31 + random() * 0.38),
          h - localY,
          width * 0.41,
        )
        dummy.rotation.set(0.14 * random(), random() * 3, 0.18 * random())
        dummy.updateMatrix()
        crowns.setMatrixAt(index, dummy.matrix)
        const v = 6 + random() * 4 + d * 0.014
        color
          .setRGB(v / 255, (v + 7) / 255, (v + 10 + d * 0.009) / 255)
          .convertSRGBToLinear()
        crowns.setColorAt(index++, color)
      }
    }
  }
  // A distant windbreak in silhouette. Individual crowns overlap along one
  // winding boundary, with occasional tall trees and open gaps along the road.
  const ridgeTrees = new InstancedMesh(
    new IcosahedronGeometry(1, 0),
    new MeshBasicMaterial(),
    2000,
  )
  let trees = 0
  for (let x = -218; x < 210; x += 0.65 + random() * 1.2) {
    const d = 185 + 13 * Math.sin(x * 0.022) + 3.7 * Math.sin(x * 0.11)
    const cluster =
      0.6 + 0.48 * Math.sin(x * 0.057 + 1.23) + 0.29 * Math.cos(x * 0.125)
    if (Math.abs(x) < 5 || cluster < 0.31) continue
    const h = (random() ** 5 * 2.6 + 0.3 + random() * 0.45) * cluster
    const w = (1.2 + random() * 1.1) * cluster
    for (let j = 0; j < 6; j++) {
      const off = (random() - 0.5) * w * 1.34
      const crown =
        h * (0.48 + 0.5 * random()) * (1 - (0.35 * Math.abs(off)) / w)
      const px = x + off,
        depth = d + random() * 0.9
      dummy.position.set(px, groundHeight(px, depth) + crown * 0.38, -depth)
      dummy.scale.set(0.3 * w + random() * 0.19, crown * 0.63, w * 0.35)
      dummy.rotation.set(random() * 0.18, random() * 3, (random() - 0.5) * 0.43)
      dummy.updateMatrix()
      ridgeTrees.setMatrixAt(trees, dummy.matrix)
      const v = 6.3 + random() * 5.1
      color
        .setRGB(v / 255, (v + 9.5) / 255, (v + 13) / 255)
        .convertSRGBToLinear()
      ridgeTrees.setColorAt(trees++, color)
    }
  }
  ridgeTrees.count = trees
  ridgeTrees.name = 'Cottonwoods and brush at the western field boundary'
  scene.add(ridgeTrees)
  crowns.count = index
  crowns.name = 'Distant hedgerows and windbreaks'
  scene.add(crowns)
}

export function addFarmDetails(scene: Scene) {
  fenceLines(scene)
  groundCover(scene)
  hedgerows(scene)
}
