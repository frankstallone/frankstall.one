import { Group, Quaternion, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { createDeloreanPose } from './skyway-delorean-pose'
import { exitSeconds, ignitionSeconds, sampleFlight } from './skyway-lanes'

it.each([false, true])(
  'flies a rigid car closer and registers both rear tires throughout ignition (portrait=%s)',
  (portrait) => {
    const pose = createDeloreanPose(portrait ? 1008 / 1351 : 2048 / 1159)
    const car = new Group()
    const previous = new Quaternion()
    let lastDistance = Infinity
    for (let i = 0; i <= Math.round(exitSeconds * 100); i++) {
      const seconds = i / 100
      const frame = sampleFlight(portrait, seconds)
      pose.update(car, frame, seconds)
      expect(car.position.length()).toBeLessThan(lastDistance)
      if (i) expect(car.quaternion.angleTo(previous)).toBeLessThan(0.11)
      lastDistance = car.position.length()
      previous.copy(car.quaternion)

      if (seconds >= ignitionSeconds) {
        for (const [side, x] of [-0.77, 0.77].entries()) {
          const wheel = car
            .localToWorld(new Vector3(x, 0.21, -1.25))
            .project(pose.camera)
          expect((1 + wheel.x) / 2).toBeCloseTo(frame.wheels[side][0], 6)
          expect((1 - wheel.y) / 2).toBeCloseTo(frame.wheels[side][1], 6)
        }
      }
    }

    const underside = (seconds: number) => {
      pose.update(car, sampleFlight(portrait, seconds), seconds)
      return new Vector3(0, 1, 0)
        .applyQuaternion(car.quaternion)
        .dot(car.position.clone().normalize())
    }
    expect(underside(2.68)).toBeLessThan(0.15)
    expect(underside(2.9)).toBeGreaterThan(0.4)
    expect(underside(3.1)).toBeGreaterThan(0.65)
    expect(car.scale.toArray()).toEqual([1, 1, 1])
  },
)
