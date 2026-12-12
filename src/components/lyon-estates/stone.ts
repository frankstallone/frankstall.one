import {
  CanvasTexture,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'

function canvas(width: number, height: number) {
  const element = document.createElement('canvas')
  element.width = width
  element.height = height
  return element.getContext('2d', { willReadFrequently: true })!
}

// Periodic value noise keeps the aggregate and mineral clouds continuous
// across the edges of each masonry course.
function noise(x: number, y: number, period: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y)
  function sample(i: number, j: number) {
    let n =
      Math.imul((i % period) + 1, 374761393) +
      Math.imul((j % period) + 7, 668265263)
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return ((n ^ (n >>> 16)) >>> 0) / 0xffffffff - 0.5
  }
  const fx = x - ix,
    fy = y - iy,
    u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy)
  const a = sample(ix, iy),
    b = sample(ix + 1, iy),
    c = sample(ix, iy + 1),
    d = sample(ix + 1, iy + 1)
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v
}

export function castStone(inscribed = false) {
  const w = inscribed ? 384 : 192,
    h = inscribed ? 240 : 192
  const paint = canvas(w, h)
  const relief = canvas(w, h)
  const lettering = canvas(w, h)
  if (inscribed) {
    lettering.textAlign = 'center'
    lettering.textBaseline = 'middle'
    lettering.fillStyle = 'white'
    lettering.font = `bold ${h * 0.34}px Georgia, "Times New Roman", serif`
    for (const [word, fraction, y] of [
      ['LYON', 0.61, 0.325],
      ['ESTATES', 0.86, 0.705],
    ] as const) {
      lettering.save()
      lettering.translate(w / 2, h * y)
      lettering.scale((w * fraction) / lettering.measureText(word).width, 1)
      lettering.fillText(word, 0, 0)
      lettering.restore()
    }
  }
  const mask = lettering.getImageData(0, 0, w, h).data
  const color = paint.createImageData(w, h),
    bump = relief.createImageData(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w,
        v = y / h
      const clouds =
        noise(u * 5, v * 5, 5) * 22 + noise(u * 12, v * 12, 12) * 13
      const pores = noise(u * 45, v * 45, 45) * 12 + noise(x, y, w) * 20
      const i = (y * w + x) * 4
      const inset = mask[i + 3] / 255
      const wetBase = inscribed ? 5 * (v * v) : 0
      const runoff = noise(u * 29, v * 3, 29) * 9 + noise(u * 75, v * 7, 75) * 4
      const lichen = Math.max(0, noise(u * 27, v * 27, 27) - 0.22) * 28
      const patina =
        clouds * 0.73 +
        pores * 1.12 +
        runoff +
        lichen -
        wetBase +
        (inscribed ? 7 : 0)
      // The lower lip catches the last light. Carry its edge into the color
      // map so the cuts survive mipmapping on a distant, phone-sized stone.
      const bevel =
        inscribed && y >= 3 && x > 0
          ? Math.max(0, mask[i + 3 - (3 * w + 1) * 4] / 255 - inset)
          : 0
      const shadow = 1 - (0.72 + 0.05 * noise(u * 7, v * 7, 7)) * inset
      color.data[i] = (81 + patina) * shadow + bevel * 68
      color.data[i + 1] = (96 + patina) * shadow + bevel * 52
      color.data[i + 2] = (116 + patina) * shadow + bevel * 38
      color.data[i + 3] = 255
      const elevation = 163 + pores * 1.4 + clouds * 0.4 - inset * 90
      bump.data[i] = bump.data[i + 1] = bump.data[i + 2] = elevation
      bump.data[i + 3] = 255
    }
  }
  paint.putImageData(color, 0, 0)
  relief.putImageData(bump, 0, 0)
  const map = new CanvasTexture(paint.canvas)
  const bumpMap = new CanvasTexture(relief.canvas)
  map.colorSpace = SRGBColorSpace
  if (inscribed) {
    map.anisotropy = 4
  } else {
    map.wrapS = map.wrapT = bumpMap.wrapS = bumpMap.wrapT = RepeatWrapping
  }
  const material = new MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: inscribed ? 0.012 : 0.0045,
    roughness: 0.98,
  })
  return { material, mask, width: w, height: h }
}

// Sample the engraving into the face itself. The bevel casts a faint shadow
// on the bottom edges and reveals a real recess at an oblique viewing angle.
export function inscriptionFace(stone: ReturnType<typeof castStone>) {
  const geometry = new PlaneGeometry(2.66, 1.69, 128, 80)
  const uv = geometry.attributes.uv
  const pos = geometry.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = Math.round(uv.getX(i) * (stone.width - 1))
    const y = Math.round((1 - uv.getY(i)) * (stone.height - 1))
    pos.setZ(i, (-0.009 * stone.mask[(y * stone.width + x) * 4 + 3]) / 255)
  }
  geometry.computeVertexNormals()
  return geometry
}

// Fine chisel cuts follow the sculpt's anatomy. Both flanks share this
// shallow relief, including the folds under the mane and around the hocks.
export function lionStone(stone: MeshStandardMaterial) {
  const rect = [-0.78, -0.03, 1.48, 0.76]
  const paint = canvas(480, 248),
    height = canvas(480, 248)
  for (const [ctx, base] of [
    [paint, stone.map],
    [height, stone.bumpMap],
  ] as const) {
    ctx.drawImage(base!.image as HTMLCanvasElement, 0, 0, 480, 248)
    const sx = 480 / rect[2],
      sy = 248 / rect[3]
    ctx.setTransform(sx, 0, 0, -sy, -rect[0] * sx, 248 + rect[1] * sy)
    ctx.lineCap = 'round'
    function groove(
      x: number,
      y: number,
      cx: number,
      cy: number,
      endX: number,
      endY: number,
      width: number,
    ) {
      // A narrow lip edges the curved recess on its lit side.
      for (const [shift, tone] of [
        [-0.007, ctx === paint ? 'rgba(191,181,158,.47)' : 'rgb(201,201,201)'],
        [0, ctx === paint ? 'rgba(14,19,26,.59)' : 'rgb(75,75,75)'],
      ] as const) {
        ctx.strokeStyle = tone
        ctx.lineWidth = width
        ctx.beginPath()
        ctx.moveTo(x + shift, y)
        ctx.quadraticCurveTo(cx + shift, cy, endX + shift, endY)
        ctx.stroke()
      }
    }
    for (let rank = 0; rank < 3; rank++) {
      for (let lock = 0; lock < 8; lock++) {
        const u = lock / 7
        const x = -0.44 + u * 0.27 + rank * 0.012
        const y =
          0.632 -
          0.17 * u ** 1.6 -
          rank * 0.087 +
          0.012 * Math.sin(lock * 9 + rank)
        const len = 0.045 + 0.024 * Math.sin(lock * 8.3 + rank * 2)
        groove(
          x,
          y,
          x + 0.028 + u * 0.015,
          y - len * 0.27,
          x + 0.012 + u * 0.038,
          y - len,
          0.009,
        )
      }
    }
    groove(-0.547, 0.527, -0.53, 0.545, -0.502, 0.538, 0.018) // Eye below the brow
    groove(-0.626, 0.463, -0.619, 0.469, -0.613, 0.463, 0.014) // Nostril
    groove(-0.6, 0.425, -0.561, 0.413, -0.534, 0.423, 0.012) // Mouth
    groove(0.292, 0.226, 0.236, 0.184, 0.253, 0.113, 0.012) // Folded hock
    groove(0.25, 0.108, 0.272, 0.079, 0.319, 0.07, 0.008)
  }
  const map = new CanvasTexture(paint.canvas)
  map.colorSpace = SRGBColorSpace
  return new MeshStandardMaterial({
    map,
    bumpMap: new CanvasTexture(height.canvas),
    bumpScale: 0.019,
    roughness: 1,
    vertexColors: true,
  })
}
