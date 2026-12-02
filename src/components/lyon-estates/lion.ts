import { BufferGeometry, Float32BufferAttribute, type Material } from 'three'
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js'

// A shared isosurface joins the muscles, curled tail and locks into one stone
// carving. Its long axis runs along X; it faces left and rests on Y = 0.
export function recliningLion(material: Material) {
  const resolution = 46
  const surface = new MarchingCubes(resolution, material, false, false, 24000)
  const { field } = surface
  field.fill(-0.04)
  surface.isolation = 0
  const span = [1.56, 0.8, 0.55]
  const start = [-0.81, -0.048, -0.275]

  // Blend bounded ellipsoids in metres. Negative brushes cut features back
  // into the face after the brows and muzzle have been joined.
  function chisel(
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    tilt = 0,
    cut = false,
  ) {
    const cos = Math.cos(tilt)
    const sin = Math.sin(tilt)
    const radius = Math.min(rx, ry, rz)
    const blend = Math.min(radius * 0.28, 0.012)
    const extentX = Math.abs(rx * cos) + Math.abs(ry * sin)
    const extentY = Math.abs(rx * sin) + Math.abs(ry * cos)
    const min = [cx - extentX, cy - extentY, cz - rz].map((p, k) =>
      Math.max(1, Math.floor(((p - start[k] - 0.032) * resolution) / span[k])),
    )
    const max = [cx + extentX, cy + extentY, cz + rz].map((p, k) =>
      Math.min(
        resolution - 2,
        Math.ceil(((p - start[k] + 0.032) * resolution) / span[k]),
      ),
    )
    for (let z = min[2]; z <= max[2]; z++) {
      const dz = (start[2] + (z * span[2]) / resolution - cz) / rz
      for (let y = min[1]; y <= max[1]; y++) {
        const dy = start[1] + (y * span[1]) / resolution - cy
        for (let x = min[0]; x <= max[0]; x++) {
          const dx = start[0] + (x * span[0]) / resolution - cx
          const u = (dx * cos + dy * sin) / rx
          const v = (dy * cos - dx * sin) / ry
          const brush = (1 - Math.sqrt(u * u + v * v + dz * dz)) * radius
          const i = x + resolution * (y + resolution * z)
          const old = cut ? -field[i] : field[i]
          const overlap = Math.max(blend - Math.abs(old - brush), 0)
          const value = Math.max(old, brush) + (overlap * overlap) / (4 * blend)
          field[i] = cut ? -value : value
        }
      }
    }
  }

  chisel(0.005, 0.115, 0, 0.424, 0.124, 0.132) // Belly settles between the forelegs and folded hocks.
  chisel(-0.01, 0.2, 0, 0.51, 0.165, 0.175) // Rib cage
  chisel(0.32, 0.19, 0, 0.31, 0.147, 0.17, -0.22)
  chisel(0.45, 0.14, 0, 0.22, 0.132, 0.176, -0.48)
  chisel(-0.31, 0.245, 0, 0.19, 0.246, 0.19, -0.23)
  chisel(-0.32, 0.39, 0, 0.21, 0.286, 0.19, 0.37)
  chisel(-0.212, 0.428, 0, 0.105, 0.213, 0.148, 0.75) // Nape
  chisel(-0.44, 0.515, 0, 0.143, 0.146, 0.14)
  chisel(-0.514, 0.495, 0, 0.106, 0.069, 0.081, 0.32)
  chisel(-0.606, 0.465, 0, 0.044, 0.043, 0.065)
  chisel(-0.529, 0.398, 0, 0.071, 0.041, 0.064)

  for (const side of [-1, 1]) {
    chisel(-0.557, 0.44, 0.052 * side, 0.069, 0.051, 0.053)
    chisel(-0.477, 0.457, 0.105 * side, 0.083, 0.077, 0.05, -0.19)
    chisel(-0.503, 0.551, 0.107 * side, 0.067, 0.037, 0.049, 0.2)
    chisel(-0.411, 0.622, 0.128 * side, 0.041, 0.073, 0.036, -0.17)
    chisel(-0.508, 0.524, 0.139 * side, 0.038, 0.016, 0.024, -0.12, true)
    chisel(-0.404, 0.623, 0.151 * side, 0.024, 0.03, 0.015, 0, true)

    // Shingled locks are tapered toward the shoulder. Each leaves a distinct
    // groove rather than ballooning the outline around the entire head.
    for (let i = 0; i < 8; i++) {
      const t = i / 7
      const x = -0.479 + t * 0.294
      const y = 0.513 - 0.095 * t
      const z = 0.14 + 0.054 * Math.sin(Math.PI * t)
      chisel(x, y, z * side, 0.035, 0.12, 0.039, 0.21 + 0.27 * t)
      chisel(
        x + 0.031,
        y - 0.103,
        (z - 0.006) * side,
        0.025,
        0.067,
        0.027,
        0.27 + 0.16 * t,
      )
    }
    // Rough cuts between locks and beneath the jaw catch the cool skylight.
    for (let i = 0; i < 6; i++) {
      const t = i / 5
      chisel(
        -0.435 + 0.224 * t,
        0.435 - 0.07 * t,
        (0.163 + 0.055 * Math.sin(Math.PI * t)) * side,
        0.013,
        0.1,
        0.021,
        0.23 + 0.23 * t,
        true,
      )
    }
    // Undercut the last mane lock where it folds across the shoulder blade.
    chisel(-0.159, 0.327, 0.167 * side, 0.019, 0.084, 0.033, 0.61, true)
    chisel(-0.125, 0.268, 0.153 * side, 0.018, 0.058, 0.026, 0.74, true)
    chisel(-0.495, 0.361, 0.098 * side, 0.06, 0.098, 0.083, -0.19)
    chisel(-0.476, 0.298, 0.09 * side, 0.05, 0.085, 0.056, 0.12)
    chisel(-0.336, 0.178, 0.117 * side, 0.144, 0.166, 0.101)
    // A raised elbow tapers into a narrow wrist. The padded forepaws
    // lift again above the wrist, leaving two distinct resting limbs.
    const stagger = side * 0.013
    chisel(-0.463, 0.079, 0.147 * side, 0.186, 0.061, 0.06, 0.12)
    chisel(-0.621 + stagger, 0.061, 0.15 * side, 0.092, 0.049, 0.073)
    chisel(-0.386, 0.134, 0.205 * side, 0.081, 0.015, 0.02, 0.22, true)
    for (let toe = 0; toe < 4; toe++) {
      chisel(
        -0.651 + stagger - 0.011 * Math.cos(toe - 1.5),
        0.056,
        (0.145 + (toe - 1.5) * 0.032) * side,
        0.073,
        0.04,
        0.023,
      )
    }
    chisel(0.367, 0.124, 0.135 * side, 0.17, 0.1, 0.072, -0.22)
    chisel(0.195, 0.053, 0.141 * side, 0.166, 0.043, 0.055)
  }
  for (let i = 0; i <= 15; i++) {
    const t = i / 15
    const theta = t * Math.PI * 1.12
    const r = 0.045 - 0.014 * t
    chisel(
      0.443 + 0.17 * Math.sin(theta),
      0.143 - 0.085 * Math.sin((t * Math.PI) / 2),
      -0.1 + 0.1 * Math.cos(theta),
      r * 1.12,
      r,
      r,
    )
  }
  chisel(0.342, 0.067, -0.192, 0.083, 0.035, 0.041)

  // Dress the crest, shoulder, loin and descending haunch to the profile of
  // the reference carving. Its underside follows the flat seat of the cap.
  // Resample the field before polygonizing so normals follow the dressed stone.
  const heights = [
    [0.2, 0.62],
    [0.25, 0.669],
    [0.28, 0.655],
    [0.32, 0.64],
    [0.36, 0.61],
    [0.4, 0.565],
    [0.43, 0.525],
    [0.456, 0.504],
    [0.48, 0.434],
    [0.507, 0.363],
    [0.527, 0.32],
    [0.549, 0.306],
    [0.6, 0.303],
    [0.67, 0.319],
    [0.73, 0.316],
    [0.78, 0.297],
    [0.825, 0.266],
    [0.872, 0.223],
    [0.92, 0.161],
    [0.959, 0.115],
    [1, 0.036],
  ]
  const original = field.slice()
  for (let col = 1; col < resolution - 1; col++) {
    const x = start[0] + (col * span[0]) / resolution
    const along = (x + 0.74) / 1.41
    if (along < 0.2) continue
    let highest = 0
    for (let row = 1; row < resolution - 1; row++) {
      for (let z = 1; z < resolution - 1; z++) {
        if (original[col + resolution * (row + resolution * z)] > 0)
          highest = row
      }
    }
    if (!highest) continue
    const next = heights.findIndex(([u]) => u >= along)
    const [u0, a] = heights[Math.max(0, next - 1)]
    const [u1, b] = heights[next < 0 ? heights.length - 1 : next]
    const height =
      next < 0
        ? b
        : a +
          (b - a) *
            Math.min(1, Math.max(0, (along - u0) / Math.max(0.001, u1 - u0)))
    const currentHeight = start[1] + ((highest + 0.5) * span[1]) / resolution
    const scale =
      1 +
      Math.min(1, (along - 0.2) / 0.08) *
        (Math.min(1.17, Math.max(0.38, height / currentHeight)) - 1)
    for (let z = 1; z < resolution - 1; z++) {
      for (let row = 1; row < resolution - 1; row++) {
        const y = start[1] + (row * span[1]) / resolution
        const oldRow = ((y / scale - start[1]) * resolution) / span[1]
        const low = Math.floor(oldRow)
        const index = col + resolution * (row + resolution * z)
        if (low < 0 || low >= resolution - 1) {
          field[index] = -0.04
          continue
        }
        const i = col + resolution * (low + resolution * z)
        field[index] =
          original[i] +
          (original[i + resolution] - original[i]) * (oldRow - low)
      }
    }
  }
  surface.update()
  const geometry = new BufferGeometry()
  const { count } = surface
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute(surface.positionArray.slice(0, count * 3), 3),
  )
  geometry.setAttribute(
    'normal',
    new Float32BufferAttribute(surface.normalArray.slice(0, count * 3), 3),
  )
  surface.geometry.dispose()
  geometry.scale(span[0] / 2, span[1] / 2, span[2] / 2)
  geometry.translate(
    start[0] + span[0] / 2,
    start[1] + span[1] / 2,
    start[2] + span[2] / 2,
  )
  const points = geometry.getAttribute('position'),
    normals = geometry.getAttribute('normal')
  const uv = new Float32Array(count * 2),
    colors = new Float32Array(count * 3)
  // Sample visibility in the carved volume. Sheltered mane grooves, toes and
  // the throat keep their occlusion as the viewer moves around the stone.
  const skyRays = [
    [0, 1, 0],
    [0.65, 0.75, 0],
    [-0.65, 0.75, 0],
    [0, 0.55, 0.84],
    [0, 0.55, -0.84],
    [-0.72, 0.26, 0.64],
    [0.72, 0.26, 0.64],
    [-0.72, 0.26, -0.64],
    [0.72, 0.26, -0.64],
  ]
  function inside(x: number, y: number, z: number) {
    const i = Math.round(((x - start[0]) * resolution) / span[0])
    const j = Math.round(((y - start[1]) * resolution) / span[1])
    const k = Math.round(((z - start[2]) * resolution) / span[2])
    return (
      i >= 0 &&
      i < resolution &&
      j >= 0 &&
      j < resolution &&
      k >= 0 &&
      k < resolution &&
      field[i + resolution * (j + resolution * k)] > 0
    )
  }
  for (let i = 0; i < count; i++) {
    const x = points.getX(i),
      y = points.getY(i),
      z = points.getZ(i)
    const offset = 0.014
    const ox = x + normals.getX(i) * offset,
      oy = y + normals.getY(i) * offset,
      oz = z + normals.getZ(i) * offset
    let obscured = 0
    for (const [dx, dy, dz] of skyRays) {
      if (
        inside(ox + dx * 0.042, oy + dy * 0.042, oz + dz * 0.042) ||
        inside(ox + dx * 0.106, oy + dy * 0.106, oz + dz * 0.106)
      )
        obscured++
    }
    const shade = 1.24 - (0.88 * obscured) / skyRays.length
    colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = shade
    uv[i * 2] = (x + 0.78) / 1.48
    uv[i * 2 + 1] = (y + 0.03) / 0.76
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  return geometry
}
