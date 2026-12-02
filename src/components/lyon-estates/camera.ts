import { MathUtils, PerspectiveCamera } from 'three'
import { estatesShot } from './shot'

const halfGate = Math.tan(MathUtils.degToRad(estatesShot.horizontalFov / 2))

export function fitEstatesCamera(
  camera: PerspectiveCamera,
  width: number,
  height: number,
  horizon: number,
) {
  camera.fov = MathUtils.radToDeg(2 * Math.atan((halfGate * height) / width))
  camera.setViewOffset(
    width,
    height,
    0,
    height * (0.5 - horizon),
    width,
    height,
  )
}

// A small sideways step reveals the pier returns. A fraction of a degree of
// pan carries the skyline along while the near wheel ruts travel much farther.
export function placeEstatesCamera(
  camera: PerspectiveCamera,
  x: number,
  y: number,
) {
  camera.position.set(0.16 * x, estatesShot.eyeHeight + 0.052 * y, 0)
  camera.rotation.set(-0.0009 * y, -0.0012 * x, 0, 'YXZ')
  camera.updateMatrixWorld()
}

export function approachPointer(
  value: number,
  target: number,
  seconds: number,
) {
  const next = MathUtils.damp(value, target, 11, seconds)
  return Math.abs(next - target) < 0.0008 ? target : next
}
