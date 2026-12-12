import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  Vector2,
} from 'three'
import { recliningLion } from './lion'
import { castStone, inscriptionFace, lionStone } from './stone'
import { afterPaint } from '../../lib/scene-frame'

type Course = [height: number, width: number, depth: number]

// Square-cut courses share a silhouette but have separate face normals at
// each bevel. All dimensions are in metres, measured from the base.
function masonry(courses: Course[], openFrontCourse?: number) {
  const geometry = new BufferGeometry()
  const positions: number[] = []
  const uv: number[] = []
  const indices: number[] = []
  // A 35 mm chamfer catches the afterglow along the upright edges.
  const bevel = 0.035
  const rings = courses.map(([y, w, d]) => [
    [-w / 2 + bevel, y, d / 2],
    [w / 2 - bevel, y, d / 2],
    [w / 2, y, d / 2 - bevel],
    [w / 2, y, -d / 2 + bevel],
    [w / 2 - bevel, y, -d / 2],
    [-w / 2 + bevel, y, -d / 2],
    [-w / 2, y, -d / 2 + bevel],
    [-w / 2, y, d / 2 - bevel],
  ])

  function face(a: number[], b: number[], c: number[], d: number[]) {
    const start = positions.length / 3
    positions.push(...a, ...b, ...c, ...d)
    const width = Math.hypot(b[0] - a[0], b[2] - a[2])
    const height = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2])
    uv.push(0, 0, width, 0, width, height, 0, height)
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
  }
  for (let row = 1; row < rings.length; row++) {
    const below = rings[row - 1]
    const above = rings[row]
    for (let side = 0; side < below.length; side++) {
      const next = (side + 1) % below.length
      if (side === 0 && row === openFrontCourse) {
        // Leave solid stone behind the engraved face, including its seams.
        const back = ([x, y, z]: number[]) => [x, y, z - 0.016]
        face(
          back(below[side]),
          back(below[next]),
          back(above[next]),
          back(above[side]),
        )
      } else {
        face(below[side], below[next], above[next], above[side])
      }
    }
  }
  const top = rings[rings.length - 1]
  const cap = positions.length / 3
  for (const point of top) {
    positions.push(...point)
    uv.push(point[0], point[2])
  }
  for (let corner = 1; corner < top.length - 1; corner++)
    indices.push(cap, cap + corner, cap + corner + 1)
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export async function createMonuments(): Promise<Group> {
  const stone = castStone().material
  await afterPaint()
  const inscription = castStone(true)
  await afterPaint()
  const carving = lionStone(stone)
  const lionGeometry = recliningLion(carving)
  const pier = masonry([
    [-0.22, 1.29, 1.12],
    [0.25, 1.29, 1.12],
    [0.31, 1.2, 1.04],
    [2.55, 1.2, 1.04],
    [2.58, 1.27, 1.11],
    [2.68, 1.31, 1.15],
    [2.77, 1.48, 1.32],
    [2.85, 1.48, 1.32],
    [3.05, 0.28, 0.28],
  ])
  const wall = masonry(
    [
      [-0.22, 2.82, 0.83],
      [0.23, 2.82, 0.83],
      [0.29, 2.73, 0.74],
      [1.98, 2.73, 0.74],
      [2.03, 2.8, 0.81],
      [2.11, 2.83, 0.84],
      [2.17, 2.94, 0.95],
      [2.23, 2.94, 0.95],
    ],
    3,
  )
  const plaque = inscriptionFace(inscription)
  const finial = new LatheGeometry(
    [
      [0, 0],
      [0.15, 0],
      [0.15, 0.035],
      [0.085, 0.095],
      [0.077, 0.15],
      [0.097, 0.185],
      [0.09, 0.215],
      [0.135, 0.265],
      [0.159, 0.35],
      [0.151, 0.44],
      [0.129, 0.51],
      [0.087, 0.58],
      [0.043, 0.627],
      [0, 0.65],
    ].map(([radius, height]) => new Vector2(radius, height)),
    24,
  )

  const entrance = new Group()
  entrance.name = 'Lyon Estates entrance'
  for (const side of [-1, 1]) {
    const gate = new Group()
    gate.position.set(side * 4.34 - 0.17, 0, -14.1)
    gate.rotation.y = -side * 0.78
    gate.add(new Mesh(pier, stone))
    const ornament = new Mesh(finial, stone)
    ornament.position.y = 3.05
    const sign = new Mesh(wall, stone)
    sign.position.x = side * 1.87
    const face = new Mesh(plaque, inscription.material)
    face.position.set(sign.position.x, 1.135, 0.37)
    const lion = new Mesh(lionGeometry, carving)
    lion.name = 'Reclining carved lion'
    lion.position.set(side * 1.86, 2.21, 0)
    lion.scale.set(-side * 1.03, 1.08, 1.08)
    gate.add(ornament, sign, face, lion)
    entrance.add(gate)
  }
  return entrance
}
