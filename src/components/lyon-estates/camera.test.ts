import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { approachPointer, fitEstatesCamera, placeEstatesCamera } from './camera'
import { ridgeCrest, ridgeOutline } from './ridge'
import { estatesShot } from './shot'

describe('Lyon Estates camera', () => {
  it.each([
    [1560, 664, 0.48],
    [1440, 900, 0.48],
    [390, 844, 0.36],
  ])(
    'preserves the horizontal shot and skyline at %i × %i',
    (w, h, horizon) => {
      const camera = new PerspectiveCamera()
      fitEstatesCamera(camera, w, h, horizon)
      placeEstatesCamera(camera, 0, 0)
      for (const [i, [u, v]] of ridgeOutline.entries()) {
        const p = new Vector3(...ridgeCrest[i + 1]).project(camera)
        expect((1 + p.x) / 2).toBeCloseTo(u, 5)
        expect(((1 - p.y) * h) / 2).toBeCloseTo(
          horizon * h + ((v - estatesShot.horizon) * w) / estatesShot.aspect,
          4,
        )
      }
    },
  )

  it('reveals the near road more than the gate and keeps the ridge quiet', () => {
    const camera = new PerspectiveCamera()
    fitEstatesCamera(camera, 1560, 900, 0.48)
    placeEstatesCamera(camera, 1, 0)
    const shift = (depth: number) =>
      Math.abs(
        new Vector3(0, estatesShot.eyeHeight, -depth).project(camera).x * 780,
      )
    expect(shift(6)).toBeGreaterThan(shift(14) * 2)
    expect(shift(14)).toBeGreaterThan(shift(530) * 5)
    expect(shift(14)).toBeLessThan(22)
    expect(shift(530)).toBeLessThan(3)
  })

  it.each([30, 60, 120])('settles exactly to rest at %i fps', (fps) => {
    let x = 1
    for (let i = 0; i < fps; i++) {
      const next = approachPointer(x, 0, 1 / fps)
      expect(next).toBeLessThanOrEqual(x)
      expect(next).toBeGreaterThanOrEqual(0)
      x = next
    }
    expect(x).toBe(0)
  })
})
