import { Texture } from 'three'
import { expect, it } from 'vitest'
import { createSkywayJump } from './skyway-jump'
import {
  crossingSeconds,
  exitSeconds,
  flashSeconds,
  flightSeconds,
  ignitionSeconds,
  sampleFlight,
} from './skyway-lanes'

it.each([
  {
    portrait: false,
    aspect: 2048 / 1159,
    elbow: [0.462, 0.663],
    bendBeat: [0.462, 0.663],
    lamp: [0.565, 0.492],
  },
  {
    portrait: true,
    aspect: 1008 / 1351,
    elbow: [0.425, 0.899],
    bendBeat: [0.542, 0.861],
    lamp: [0.758, 0.727],
  },
])(
  'follows the lamp bend and accelerates through the crossing (portrait=$portrait)',
  ({ portrait, aspect, elbow, bendBeat, lamp }) => {
    const frames = Array.from({ length: 321 }, (_, i) =>
      sampleFlight(portrait, i / 100),
    )
    const distance = (a: number[], b: number[]) =>
      Math.hypot((b[0] - a[0]) * aspect, b[1] - a[1])
    const elbowIndex = frames.findIndex(
      ({ center }) => distance(center, elbow) < 0.025,
    )
    const lampIndex = frames.findIndex(
      ({ center }) => distance(center, lamp) < 0.025,
    )
    expect(elbowIndex).toBeGreaterThan(0)
    expect(frames[0].center[0]).toBeGreaterThan(elbow[0])
    expect(lampIndex).toBeGreaterThan(elbowIndex)

    expect(distance(frames[176].center, bendBeat)).toBeLessThan(0.005)
    expect(distance(frames[236].center, lamp)).toBeLessThan(0.005)

    // Lateral travel varies as the lane turns toward the camera. Apparent
    // size keeps accelerating in depth, even at the apex of the turn.
    let previousGrowth = 1
    let previousTravel = 0
    for (let i = 10; i < frames.length; i += 10) {
      const growth = frames[i].width / frames[i - 10].width
      expect(growth).toBeGreaterThan(1)
      if (i <= 290) expect(growth).toBeGreaterThan(previousGrowth)
      previousGrowth = growth
      if (i >= 280) {
        const travel = distance(frames[i].center, frames[i - 10].center)
        expect(travel).toBeGreaterThan(previousTravel)
        previousTravel = travel
      }
    }
  },
)

it.each([false, true])(
  'aligns the nose and both tire tracks with the overhead pass (portrait=%s)',
  (portrait) => {
    const start = sampleFlight(portrait, ignitionSeconds)
    const cross = sampleFlight(portrait, crossingSeconds)
    const end = sampleFlight(portrait, exitSeconds)
    expect(start.charge).toBeLessThan(1)
    expect(cross.charge).toBe(1)
    expect(cross.wheels[0][0]).toBeLessThan(cross.wheels[1][0])
    expect(end.wheels.every(([, y]) => y < 0)).toBe(true)
    for (let t = crossingSeconds; t < exitSeconds; t += 0.02) {
      const pose = sampleFlight(portrait, t)
      const lineOffset = (point: number[], a: number[], b: number[]) =>
        (point[0] - a[0]) * (b[1] - a[1]) - (point[1] - a[1]) * (b[0] - a[0])
      expect(lineOffset(pose.front, start.rear, end.rear)).toBeCloseTo(0, 5)
      for (let i = 0; i < 2; i++) {
        expect(
          lineOffset(pose.wheels[i], start.wheels[i], end.wheels[i]),
        ).toBeCloseTo(0, 5)
        expect(pose.wheels[i][1]).toBeLessThan(start.wheels[i][1])
      }
    }
  },
)

it('lights both tires by crossing, flashes after the tail clears, and resets on replay', () => {
  const plate = new Texture()
  const fuel = new Texture()
  const jump = createSkywayJump(true, 1008 / 1351, plate, fuel)
  try {
    expect(jump.update(crossingSeconds)).toBe(0)
    expect(jump.corona.visible).toBe(true)
    expect(jump.mesh.visible).toBe(true)
    expect(jump.mesh.material.uniforms.lit.value.x).toBeGreaterThan(0)
    expect(jump.mesh.material.uniforms.lit.value.y).toBeGreaterThan(0)
    expect(jump.update(exitSeconds)).toBe(0)
    expect(jump.corona.visible).toBe(false)
    expect(jump.update(flashSeconds - 0.001)).toBe(0)
    expect(jump.update(flashSeconds)).toBe(1)
    let previous = 1
    for (let t = flashSeconds; t <= flightSeconds; t += 0.01) {
      const exposure = jump.update(t)
      expect(exposure).toBeLessThanOrEqual(previous)
      previous = exposure
    }
    expect(previous).toBe(0)
    expect(jump.mesh.visible).toBe(false)
    expect(jump.update(3.51)).toBeLessThan(0.01)
    expect(jump.mesh.visible).toBe(true)
    expect(jump.update(0)).toBe(0)
    expect(jump.mesh.visible).toBe(false)
    expect(jump.corona.visible).toBe(false)
  } finally {
    jump.dispose()
    fuel.dispose()
    plate.dispose()
  }
})
