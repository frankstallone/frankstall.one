import { expect, it } from 'vitest'
import { createRoadDust } from './dust'
import { groundHeight } from './farm-details'
import { estatesShot } from './shot'

it('keeps moving dust just above the terrain and below the skyline', () => {
  const dust = createRoadDust()
  dust.resize(1440, 900, 1)
  const { geometry } = dust.points
  const position = geometry.getAttribute('position')
  const initial = position.getX(0)
  for (const time of [0.25, 8, 19, 37]) {
    dust.update(time)
    expect(position.getX(0)).not.toBe(initial)
    for (let i = 0; i < geometry.drawRange.count; i++) {
      const ground = groundHeight(position.getX(i), -position.getZ(i))
      expect(position.getY(i) - ground).toBeGreaterThan(0.1)
      expect(position.getY(i) - ground).toBeLessThan(1.02)
      expect(position.getY(i)).toBeLessThan(estatesShot.eyeHeight)
    }
  }
  const desktopCount = geometry.drawRange.count
  dust.resize(390, 844, 2)
  expect(geometry.drawRange.count).toBeLessThan(desktopCount / 2)
  expect(geometry.getAttribute('position')).toBe(position)
  dust.update(0)
  expect(position.getX(0)).toBe(initial)
})
