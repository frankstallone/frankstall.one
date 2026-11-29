import { Texture } from 'three'
import { expect, it } from 'vitest'
import { createSkywayJump } from './skyway-jump'
import { approachScale, jumpProgress, portraitLane } from './skyway-lanes'

it('grows by a larger fraction of its width on every beat into the jump', () => {
  const steps = Array.from({ length: 9 }, (_, i) =>
    approachScale((i / 8) * jumpProgress),
  )
  const growth = steps.slice(1).map((scale, i) => scale / steps[i])
  expect(growth[0]).toBeGreaterThan(1)
  for (let i = 1; i < growth.length; i++) {
    expect(growth[i]).toBeGreaterThan(growth[i - 1])
  }
  expect(steps.at(-1)).toBeCloseTo(1)
})

it('produces one exposure peak and clears the effect on completion or replay', () => {
  const plate = new Texture()
  const fuel = new Texture()
  const jump = createSkywayJump(portraitLane, 1008 / 1351, plate, fuel)
  try {
    expect(jump.update(jumpProgress - 0.0001)).toBe(0)
    expect(jump.update(jumpProgress)).toBe(1)
    const exposure = Array.from({ length: 1001 }, (_, i) =>
      jump.update(i / 1000),
    )
    const peak = Math.max(...exposure)
    expect(peak).toBeCloseTo(1)
    const peakIndex = exposure.indexOf(peak)
    expect(peakIndex / 1000).toBeCloseTo(jumpProgress, 2)
    for (let i = 1; i < exposure.length; i++) {
      if (i <= peakIndex)
        expect(exposure[i]).toBeGreaterThanOrEqual(exposure[i - 1])
      else expect(exposure[i]).toBeLessThanOrEqual(exposure[i - 1])
    }
    expect(jump.mesh.visible).toBe(false)
    jump.update(jumpProgress - 0.03)
    expect(jump.corona.visible).toBe(true)
    expect(jump.update(0.8)).toBe(0)
    expect(jump.mesh.visible).toBe(true)
    expect(jump.corona.visible).toBe(false)
    expect(jump.update(0)).toBe(0)
    expect(jump.mesh.visible).toBe(false)
  } finally {
    jump.dispose()
    fuel.dispose()
    plate.dispose()
  }
})
