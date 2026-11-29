import { Group, Quaternion, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { hoverAxles } from './skyway-delorean-dimensions'
import { createDeloreanPose } from './skyway-delorean-pose'
import {
  crossingSeconds,
  exitSeconds,
  sampleFlight,
  straightenSeconds,
} from './skyway-lanes'

it.each([false, true])(
  'banks a rigid car over the lights and keeps its tires and fallback registered (portrait=%s)',
  (portrait) => {
    const pose = createDeloreanPose(portrait ? 1008 / 1351 : 2048 / 1159)
    const car = new Group()
    const previous = new Quaternion()
    let lastDistance = Infinity
    let sawBank = false
    // Compare adjacent poses across the whole route, independent of playback speed.
    const steps = 320
    for (let i = 0; i <= steps; i++) {
      const seconds = (i / steps) * exitSeconds
      const frame = sampleFlight(portrait, seconds)
      pose.update(car, frame)
      expect(car.position.length()).toBeLessThan(lastDistance)
      if (i) expect(car.quaternion.angleTo(previous)).toBeLessThan(0.09)
      lastDistance = car.position.length()
      previous.copy(car.quaternion)

      function axle(x: number, z: number) {
        const wheel = car
          .localToWorld(new Vector3(x, hoverAxles.height, z))
          .project(pose.camera)
        return [(1 + wheel.x) / 2, (1 - wheel.y) / 2]
      }
      for (const [i, sign] of [-1, 1].entries()) {
        const wheel = axle(sign * hoverAxles.halfTrack, hoverAxles.rearZ)
        expect(wheel[0]).toBeCloseTo(frame.wheels[i][0], 6)
        expect(wheel[1]).toBeCloseTo(frame.wheels[i][1], 6)
      }
      const nose = axle(0, hoverAxles.frontZ)
      expect(nose[0]).toBeCloseTo(frame.front[0], 6)
      expect(nose[1]).toBeCloseTo(frame.front[1], 6)
      if (!sawBank && Math.abs(frame.turn - 0.5) < 0.035) {
        // The street camera sees a sliver under the front bumper as the
        // image-right tire banks lower through the change of heading.
        const underside = new Vector3(0, 1, 0)
          .applyQuaternion(car.quaternion)
          .dot(car.position.clone().normalize())
        expect(underside).toBeGreaterThan(0.055)
        expect(underside).toBeLessThan(0.18)
        expect(frame.wheels[1][1]).toBeGreaterThan(frame.wheels[0][1])
        sawBank = true
      }
    }
    expect(sawBank).toBe(true)
    expect(car.scale.toArray()).toEqual([1, 1, 1])
  },
)

it.each([false, true])(
  'accelerates along the fixed nose heading once straight (portrait=%s)',
  (portrait) => {
    const start = sampleFlight(portrait, straightenSeconds)
    const heading = new Vector3(0, 0, 1).applyQuaternion(start.rotation)
    let previous = start
    let distance = 0
    const steps = 24
    for (let i = 1; i <= steps; i++) {
      const t =
        straightenSeconds + ((exitSeconds - straightenSeconds) * i) / steps
      const frame = sampleFlight(portrait, t)
      expect(frame.rotation.angleTo(start.rotation)).toBeLessThan(1e-6)
      const delta = frame.position.clone().sub(previous.position)
      expect(delta.length()).toBeGreaterThan(distance)
      distance = delta.length()
      expect(delta.normalize().dot(heading)).toBeCloseTo(1, 7)
      previous = frame
    }
    const crossing = sampleFlight(portrait, crossingSeconds)
    const underside = new Vector3(0, 1, 0).applyQuaternion(crossing.rotation)
    expect(
      underside.dot(crossing.position.clone().normalize()),
    ).toBeGreaterThan(0.4)
  },
)
