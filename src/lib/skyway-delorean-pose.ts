import {
  Group,
  MathUtils,
  Matrix4,
  PerspectiveCamera,
  Quaternion,
  Vector3,
} from 'three'
import type { FlightSample } from './skyway-lanes'

// The folded rear wheel centers lie at (±0.77, 0.21, −1.25) in car space.
const rearTrack = 1.54

export function createDeloreanPose(aspect: number) {
  const camera = new PerspectiveCamera(38, aspect, 0.08, 1000)
  const halfHeight = Math.tan(MathUtils.degToRad(camera.fov / 2))
  const left = new Vector3()
  const right = new Vector3()
  const front = new Vector3()
  const sight = new Vector3()
  const normal = new Vector3()
  const heading = new Vector3()
  const side = new Vector3()
  const up = new Vector3()
  const forward = new Vector3()
  const basis = new Matrix4()
  const pitched = new Quaternion()
  const temp = new Vector3()
  const early = new Vector3()
  const registered = new Vector3()

  function ray(target: Vector3, point: [number, number]) {
    return target.set(
      (2 * point[0] - 1) * halfHeight * aspect,
      (1 - 2 * point[1]) * halfHeight,
      -1,
    )
  }

  return {
    camera,
    update(car: Group, frame: FlightSample, seconds: number) {
      ray(left, frame.wheels[0]).normalize()
      ray(right, frame.wheels[1]).normalize()
      ray(front, frame.front).normalize()
      sight.copy(left).add(right).normalize()
      normal.crossVectors(left, right).normalize()
      heading.copy(front).addScaledVector(sight, -front.dot(sight)).normalize()

      // Yaw toward the viewer in the bend, then pitch into the climb. The
      // screen tangent is measured at the car, so off-center rays still give
      // the correct side of the fascia and the floor as it crosses overhead.
      const climb = MathUtils.smoothstep(seconds, 2.42, 2.86)
      const crossAngle = aspect > 1 ? 0.61 : 0.8
      const approachAngle = Math.atan(
        Math.hypot((frame.turn * 2 - 1) * 0.74, 0.12),
      )
      const angle = MathUtils.lerp(
        MathUtils.lerp(approachAngle, crossAngle, climb),
        1.04,
        MathUtils.smoothstep(seconds, 2.86, 3.1),
      )
      temp.copy(normal)
      if (temp.dot(heading) < 0) temp.negate()
      heading.lerp(temp, 0.23 * climb).normalize()
      forward
        .copy(sight)
        .multiplyScalar(-Math.cos(angle))
        .addScaledVector(heading, Math.sin(angle))
        .normalize()

      // Both rear tires must lie in the plane through their two image rays
      // and the lens. Its intersection with the plane perpendicular to the
      // nose gives the real axle direction; the known track gives its depth.
      side.crossVectors(forward, normal).normalize()
      if (side.dot(temp.subVectors(right, left)) < 0) side.negate()
      const acrossRight = temp.crossVectors(normal, right)
      const leftDepth =
        (-rearTrack * side.dot(acrossRight)) / left.dot(acrossRight)
      registered
        .copy(left)
        .multiplyScalar(leftDepth)
        .addScaledVector(side, rearTrack / 2)
      up.crossVectors(forward, side).normalize()
      pitched.setFromRotationMatrix(basis.makeBasis(side, up, forward))
      registered.addScaledVector(up, -0.21).addScaledVector(forward, 1.25)

      // On the beacon bend the nose yaws around the camera-relative
      // vertical. Clear the final lamp in a three-quarter view before the
      // folded wheels and floor pan roll into sight above the lens.
      const lock = MathUtils.smoothstep(seconds, 2.62, 2.84)
      if (lock < 1) {
        const screenRight = temp.set(-sight.z, 0, sight.x).normalize()
        up.crossVectors(screenRight, sight).normalize()
        forward
          .copy(sight)
          .negate()
          .addScaledVector(screenRight, (frame.turn * 2 - 1) * 0.77)
          .addScaledVector(up, -0.05)
          .normalize()
        side
          .crossVectors(up, forward)
          .normalize()
          .applyAxisAngle(forward, frame.bank)
        up.crossVectors(forward, side)
        car.quaternion
          .setFromRotationMatrix(basis.makeBasis(side, up, forward))
          .slerp(pitched, lock)
      } else {
        car.quaternion.copy(pitched)
      }

      // A fixed physical length makes the car keep approaching through the
      // bend even when the visible silhouette narrows to its head-on width.
      ray(early, frame.center)
      const depth = 2.9 / (2 * halfHeight * aspect * frame.width)
      early
        .multiplyScalar(depth)
        .addScaledVector(up.set(0, 1, 0).applyQuaternion(car.quaternion), -0.43)
      const inverseDepth = MathUtils.lerp(-1 / early.z, -1 / registered.z, lock)
      car.position.set(
        MathUtils.lerp(-early.x / early.z, -registered.x / registered.z, lock) /
          inverseDepth,
        MathUtils.lerp(-early.y / early.z, -registered.y / registered.z, lock) /
          inverseDepth,
        -1 / inverseDepth,
      )
    },
  }
}
