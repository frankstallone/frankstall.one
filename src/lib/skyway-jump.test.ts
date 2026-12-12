import { Texture } from 'three'
import { describe, expect, it } from 'vitest'
import { createSkywayJump } from './skyway-jump'
import {
  crossingSeconds,
  exitSeconds,
  flashSeconds,
  flightSeconds,
  ignitionSeconds,
  sampleFlight,
  straightenSeconds,
} from './skyway-lanes'

describe.each([
  {
    portrait: false,
    aspect: 2048 / 1159,
    viewportHeight: 900,
    oldExitSpeed: 35.19,
    oldApproachPixels: 503,
    elbow: [0.462, 0.663],
    lamp: [0.565, 0.492],
  },
  {
    portrait: true,
    aspect: 1008 / 1351,
    viewportHeight: 844,
    oldExitSpeed: 66.95,
    oldApproachPixels: 341,
    elbow: [0.425, 0.899],
    lamp: [0.758, 0.727],
  },
])(
  'DeLorean approach (portrait=$portrait)',
  ({
    portrait,
    aspect,
    viewportHeight,
    oldExitSpeed,
    oldApproachPixels,
    elbow,
    lamp,
  }) => {
    const frames = Array.from(
      { length: Math.floor(exitSeconds * 1000) + 1 },
      (_, i) => sampleFlight(portrait, i / 1000),
    )
    const distance = (a: number[], b: number[]) =>
      Math.hypot((b[0] - a[0]) * aspect, b[1] - a[1])
    it('banks through the bend in the beacon lane', () => {
      const elbowIndex = frames.findIndex(
        ({ center }) => distance(center, elbow) < 0.025,
      )
      const lampIndex = frames.findIndex(
        ({ center }) => distance(center, lamp) < 0.025,
      )
      expect(elbowIndex).toBeGreaterThan(0)
      expect(frames[0].center[0]).toBeGreaterThan(elbow[0])
      expect(lampIndex).toBeGreaterThan(elbowIndex)

      const bank = frames.find(({ turn }) => turn > 0.48 && turn < 0.55)!
      expect(distance(bank.center, elbow)).toBeLessThan(0.04)
      expect(frames[0].turn).toBeLessThan(0.1)
      expect(frames[lampIndex].turn).toBeGreaterThan(0.85)
    })

    it('enters at the previous departure speed and keeps accelerating', () => {
      // Moving the start farther down the lane must not slow the car.
      const entrySpeed =
        frames[1].position.distanceTo(frames[0].position) * 1000
      expect(entrySpeed).toBeGreaterThanOrEqual(oldExitSpeed)
      expect(frames[0].width).toBeLessThan(0.07)
      expect(straightenSeconds).toBeGreaterThan(1)
      let entryPixels = 0
      let previousTravel = 0
      let previousMeters = 0
      let meters = 0
      let previousGrowth = 1
      let travel = 0
      // Integrate along the bend. An endpoint chord would cut across the hairpin.
      for (let i = 1; i < frames.length; i++) {
        const step = distance(frames[i].center, frames[i - 1].center)
        travel += step
        meters += frames[i].position.distanceTo(frames[i - 1].position)
        // Compare screen coverage at the same fractions of the run-up.
        if (i <= Math.round(800 * straightenSeconds))
          entryPixels += step * viewportHeight
        if (i === Math.round(400 * straightenSeconds))
          expect(entryPixels).toBeGreaterThan(oldApproachPixels * 0.3)
        if (i % 50 !== 0) continue
        expect(meters).toBeGreaterThan(previousMeters)
        expect(travel).toBeGreaterThan(previousTravel)
        const growth = frames[i].width / frames[i - 50].width
        expect(growth).toBeGreaterThan(previousGrowth)
        previousMeters = meters
        meters = 0
        previousTravel = travel
        previousGrowth = growth
        travel = 0
      }
      expect(entryPixels).toBeGreaterThanOrEqual(oldApproachPixels * 0.95)
      const exitSpeed =
        frames.at(-1)!.position.distanceTo(frames.at(-2)!.position) * 1000
      expect(exitSpeed).toBeGreaterThan(entrySpeed * 1.8)
    })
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

it.each([false, true])(
  'deposits both tire fires on their wheel paths and holds them after the flash (portrait=%s)',
  (portrait) => {
    const plate = new Texture()
    const fuel = new Texture()
    const aspect = portrait ? 1008 / 1351 : 2048 / 1159
    const jump = createSkywayJump(portrait, aspect, plate, fuel)
    const { starts, directions, lit } = jump.mesh.material.uniforms
    try {
      // The portrait lamp's top rail begins 55% down the photograph.
      if (portrait) {
        for (const mark of starts.value) expect(mark.y).toBeLessThan(0.55)
      }
      expect(jump.update(crossingSeconds)).toBe(0)
      expect(jump.corona.visible).toBe(true)
      expect(jump.mesh.visible).toBe(true)
      for (let t = crossingSeconds; t < exitSeconds; t += 0.03) {
        jump.update(t)
        const { wheels } = sampleFlight(portrait, t)
        for (const [i, [x, y]] of wheels.entries()) {
          const length = lit.value.getComponent(i)
          const tip = starts.value[i]
            .clone()
            .addScaledVector(directions.value[i], length)
          expect(length).toBeGreaterThan(0)
          expect(tip.x).toBeCloseTo(x * aspect, 6)
          expect(tip.y).toBeCloseTo(y, 6)
        }
      }
      expect(jump.update(exitSeconds)).toBe(0)
      const fullTracks = lit.value.clone()
      expect(jump.corona.visible).toBe(false)
      expect(jump.update(flashSeconds - 0.001)).toBe(0)
      expect(jump.update(flashSeconds)).toBe(1)
      let previous = 1
      for (let t = flashSeconds; t <= flightSeconds; t += 0.01) {
        const exposure = jump.update(t)
        expect(exposure).toBeLessThanOrEqual(previous)
        expect(lit.value.equals(fullTracks)).toBe(true)
        previous = exposure
      }
      expect(previous).toBe(0)
      jump.update(flightSeconds)
      expect(jump.mesh.visible).toBe(false)
      expect(jump.update(flashSeconds + 2.7)).toBe(0)
      expect(jump.mesh.visible).toBe(true)
      expect(jump.update(0)).toBe(0)
      expect(jump.mesh.visible).toBe(false)
      expect(jump.corona.visible).toBe(false)
    } finally {
      jump.dispose()
      fuel.dispose()
      plate.dispose()
    }
  },
)
