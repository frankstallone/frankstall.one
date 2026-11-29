import { Group, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import type { FlightSample } from './skyway-lanes'

export const bodyCenterHeight = 0.43
export const flightFov = 38
export const straightenSeconds = 2.84

export type CarPose = { position: Vector3; rotation: Quaternion }

export function createApproachPose() {
  const toCar = new Vector3()
  const right = new Vector3()
  const up = new Vector3()
  const forward = new Vector3()
  const basis = new Matrix4()

  return (
    center: Vector3,
    turn: number,
    climb: number,
    lock: number,
    passRotation: Quaternion,
  ): CarPose => {
    toCar.copy(center).normalize()
    right.set(-toCar.z, 0, toCar.x).normalize()
    up.crossVectors(right, toCar).normalize()
    const yaw = (turn * 2 - 1) * 0.79
    const intoBank = Math.sin(Math.PI * turn)
    const pitch = 0.22 - 0.1 * intoBank + 0.18 * climb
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
    const rotation = new Quaternion()
      .setFromRotationMatrix(basis.makeBasis(right, up, forward))
      .slerp(passRotation, lock)
    return {
      position: center
        .clone()
        .sub(up.set(0, bodyCenterHeight, 0).applyQuaternion(rotation)),
      rotation,
    }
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
