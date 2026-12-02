import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
} from 'three'

export function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// Tileable pigment from independent lattices, plus a fine sand/grit channel.
// Mipmaps remove the high spatial frequencies as the road recedes.
export function makeEarthGrain() {
  const size = 256
  const random = seededRandom(1955)
  const cells = Uint8Array.from({ length: size * size }, () => random() * 256)
  function value(x: number, y: number, stride: number) {
    const ix = x - (x % stride),
      iy = y - (y % stride)
    const a = (x - ix) / stride,
      b = (y - iy) / stride
    const u = a * a * (3 - 2 * a),
      v = b * b * (3 - 2 * b)
    const cell = (dx: number, dy: number) =>
      cells[((iy + dy) % size) * size + ((ix + dx) % size)]
    return (
      (1 - v) * ((1 - u) * cell(0, 0) + u * cell(stride, 0)) +
      v * ((1 - u) * cell(0, stride) + u * cell(stride, stride))
    )
  }
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      data[i] =
        value(x, y, 32) * 0.52 +
        value(x, y, 16) * 0.27 +
        value(x, y, 8) * 0.15 +
        value(x, y, 4) * 0.06
      data[i + 1] =
        value(x, y, 8) * 0.48 + value(x, y, 4) * 0.32 + cells[i / 4] * 0.2
      data[i + 2] = cells[i / 4]
      data[i + 3] = 255
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.anisotropy = 8
  texture.generateMipmaps = true
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}
