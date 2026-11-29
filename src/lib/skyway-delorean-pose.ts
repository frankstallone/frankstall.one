import {
  Group,
  MathUtils,
  Matrix4,
  PerspectiveCamera,
  Quaternion,
  Vector3,
} from 'three'
import type { FlightSample } from './skyway-lanes'

export const bodyCenterHeight = 0.43
export const flightFov = 38
export const straightenSeconds = 2.8

export type CarPose = { position: Vector3; rotation: Quaternion }

export function createApproachPose(aspect: number) {
  const halfHeight = Math.tan(MathUtils.degToRad(flightFov / 2))
  const toCar = new Vector3()
  const right = new Vector3()
  const up = new Vector3()
  const forward = new Vector3()
  const position = new Vector3()
  const basis = new Matrix4()

  return (
    center: [number, number],
    width: number,
    turn: number,
    seconds: number,
    pass: CarPose,
  ): CarPose => {
    const rotation = new Quaternion()
    toCar.set(
      (2 * center[0] - 1) * halfHeight * aspect,
      (1 - 2 * center[1]) * halfHeight,
      -1,
    )
    const depth = 3.85 / (2 * halfHeight * aspect * width)
    position.copy(toCar).multiplyScalar(depth)
    toCar.normalize()
    right.set(-toCar.z, 0, toCar.x).normalize()
    up.crossVectors(right, toCar).normalize()

    // Follow the beacon tangent in yaw. Keep the street lens below the
    // bumper at the apex, then expose the other flank and the floor pan.
    const yaw = (turn * 2 - 1) * 0.79
    const intoBank = Math.sin(Math.PI * turn)
    const pitch =
      0.22 -
      0.1 * intoBank +
      0.18 * MathUtils.smoothstep(seconds, 2.35, straightenSeconds)
    forward
      .copy(toCar)
      .multiplyScalar(-Math.cos(yaw) * Math.cos(pitch))
      .addScaledVector(right, Math.sin(yaw) * Math.cos(pitch))
      .addScaledVector(up, Math.sin(pitch))
    right
      .crossVectors(up, forward)
      .normalize()
      .applyAxisAngle(forward, -0.27 * intoBank)
    up.crossVectors(forward, right)
    rotation.setFromRotationMatrix(basis.makeBasis(right, up, forward))

    // Settle the bank before ignition. Blend projected position and
    // apparent size so the rigid body keeps coming closer through the join.
    const lock = MathUtils.smootherstep(seconds, 2.6, straightenSeconds)
    rotation.slerp(pass.rotation, lock)
    const endDepth = -(
      pass.position.z +
      up.set(0, bodyCenterHeight, 0).applyQuaternion(pass.rotation).z
    )
    const inverseDepth = MathUtils.lerp(1 / depth, 1 / endDepth, lock)
    const origin = position
      .clone()
      .multiplyScalar(1 / (depth * inverseDepth))
      .sub(up.set(0, bodyCenterHeight, 0).applyQuaternion(rotation))
    return { position: origin, rotation }
  }
}

export function createDeloreanPose(aspect: number) {
  const camera = new PerspectiveCamera(flightFov, aspect, 0.08, 1000)
  return {
    camera,
    update(car: Group, frame: FlightSample) {
      car.position.copy(frame.position)
      car.quaternion.copy(frame.rotation)
    },
  }
}
