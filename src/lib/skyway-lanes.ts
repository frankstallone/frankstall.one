import {
  CatmullRomCurve3,
  Curve,
  MathUtils,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three'
import {
  bodyCenterHeight,
  createApproachPose,
  flightFov,
  type CarPose,
} from './skyway-delorean-pose'
import { hoverAxles } from './skyway-delorean-dimensions'

type Point = [number, number]

// Start farther down the lane at the same speed. The final 130 ms are a
// straight, accelerating pass over the lens.
export const chargeStartSeconds = 0.68
export const straightenSeconds = 1.22
export const ignitionSeconds = straightenSeconds
export const crossingSeconds = 1.25
export const exitSeconds = 1.35
export const flashSeconds = exitSeconds + 0.02
export const flightSeconds = flashSeconds + 3.9

export type FlightSample = CarPose & {
  center: Point
  width: number
  turn: number
  rear: Point
  front: Point
  wheels: [Point, Point]
  charge: number
}

type Storyboard = {
  aspect: number
  photoLeft: number
  photoWidth: number
  lamps: Point[]
  photoAspect: number
  // Distance in meters along the camera's view axis at the first beacon.
  entryDepth: number
  crossRear: Point
  exitRear: Point
  crossSpan: number
  crossAngle: number
  bank: number
  closingRate: number
  crossingWidth: number
}

// Coordinates are measured in the two approved storyboard viewports. The
// opening photograph is wider than either viewport and is cropped differently.
const wide: Storyboard = {
  aspect: 1440 / 900,
  photoLeft: -156.16 / 1440,
  photoWidth: 1590.32 / 1440,
  lamps: [
    [0.712, 0.871],
    [0.581, 0.797],
    [0.467, 0.746],
    [0.402, 0.663],
    [0.438, 0.585],
    [0.515, 0.492],
  ],
  photoAspect: 2048 / 1159,
  entryDepth: 65,
  crossRear: [0.5408, 0.458],
  exitRear: [0.994096, -0.39193],
  crossSpan: 0.107,
  crossAngle: 0.64,
  bank: -0.07,
  closingRate: 0.8,
  crossingWidth: 0.34,
}

const phone: Storyboard = {
  aspect: 390 / 844,
  photoLeft: -239.8125 / 390,
  photoWidth: 629.71875 / 390,
  lamps: [
    [0.249, 0.938],
    [0.083, 0.912],
    [0.072, 0.899],
    [0.26, 0.861],
    [0.609, 0.727],
    [0.736, 0.603],
  ],
  photoAspect: 1008 / 1351,
  entryDepth: 128,
  crossRear: [0.79869, 0.465],
  exitRear: [1.002052, -0.23625],
  crossSpan: 0.183,
  crossAngle: 0.56,
  bank: -0.32,
  closingRate: 0.85,
  crossingWidth: 0.56,
}

// Calibrate one rigid overhead pass to the rear axle's two board positions.
// Once straight, the vehicle translates along its local +Z axis. Perspective
// alone reveals more of the floor and spreads the two parallel tire fires.
function buildPass(board: Storyboard) {
  const halfHeight = Math.tan(MathUtils.degToRad(flightFov / 2))
  const halfWidth = board.photoAspect * halfHeight
  const ray = ([x, y]: Point) =>
    new Vector3(
      ((2 * (x - board.photoLeft)) / board.photoWidth - 1) * halfWidth,
      (1 - 2 * y) * halfHeight,
      -1,
    )
  const rearRay = ray(board.crossRear)
  const sight = rearRay.clone().normalize()
  const tangent = ray(board.exitRear)
  tangent.addScaledVector(sight, -tangent.dot(sight)).normalize()
  const nose = sight
    .clone()
    .multiplyScalar(-Math.cos(board.crossAngle))
    .addScaledVector(tangent, Math.sin(board.crossAngle))
  const side = new Vector3()
    .crossVectors(new Vector3(0, 1, 0), nose)
    .normalize()
    // Keep the near sill in view as the portrait lane climbs. Rotating the
    // basis before projecting the axle keeps the fire on both tires.
    .applyAxisAngle(nose, board.bank)
  const up = new Vector3().crossVectors(nose, side)
  const rotation = new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(side, up, nose),
  )
  const halfAxle = side.multiplyScalar(hoverAxles.halfTrack)
  const wheelbase = hoverAxles.frontZ - hoverAxles.rearZ
  const frontAxle = nose.clone().multiplyScalar(wheelbase)
  const drawOrigin = up
    .clone()
    .multiplyScalar(-hoverAxles.height)
    .addScaledVector(nose, -hoverAxles.rearZ)

  const bodyCenter = drawOrigin.clone().addScaledVector(up, bodyCenterHeight)

  // Solve the perspective width of the rear axle at the crossing.
  const k =
    ((halfAxle.x + rearRay.x * halfAxle.z) * board.photoWidth) /
    (halfWidth * board.crossSpan)
  const depth = (k + Math.hypot(k, 2 * halfAxle.z)) / 2
  const origin = rearRay.multiplyScalar(depth)

  const exitHeight = (1 - 2 * board.exitRear[1]) * halfHeight
  const distance =
    -(exitHeight * origin.z + origin.y) / (nose.y + exitHeight * nose.z)

  function project(x: number, y: number, z: number): Point {
    return [
      board.photoLeft + ((1 - x / (halfWidth * z)) * board.photoWidth) / 2,
      (1 + y / (halfHeight * z)) / 2,
    ]
  }
  return (seconds: number) => {
    const t = Math.min(seconds, exitSeconds) - crossingSeconds
    const progress =
      Math.expm1(board.closingRate * t) /
      Math.expm1(board.closingRate * (exitSeconds - crossingSeconds))
    const travel = distance * progress
    const position = origin.clone().addScaledVector(nose, travel)
    const { x, y: height, z } = position
    const rear = project(x, height, z)
    const front = project(
      x + frontAxle.x,
      height + frontAxle.y,
      z + frontAxle.z,
    )
    const left = project(x - halfAxle.x, height - halfAxle.y, z - halfAxle.z)
    const right = project(x + halfAxle.x, height + halfAxle.y, z + halfAxle.z)
    return {
      rear,
      front,
      wheels: [left, right] as [Point, Point],
      center: project(
        x + bodyCenter.x,
        height + bodyCenter.y,
        z + bodyCenter.z,
      ),
      width:
        (board.crossingWidth * (depth - bodyCenter.z)) / -(z + bodyCenter.z),
      position: position.add(drawOrigin),
      rotation,
    }
  }
}

// Three's arc-length table parameterizes the measured 3D route by meters.
class ApproachPath extends Curve<Vector3> {
  constructor(private readonly poseAt: (progress: number) => CarPose) {
    super()
  }

  getPoint(progress: number) {
    return this.poseAt(progress).position
  }
}

function buildRoute(board: Storyboard) {
  const pass = buildPass(board)
  const lock = pass(straightenSeconds)
  const next = pass(straightenSeconds + 0.001)
  const tangent = new Vector3(
    (next.center[0] - lock.center[0]) * board.aspect,
    next.center[1] - lock.center[1],
    0,
  )
  const lamps = board.lamps.map(([x, y]) => new Vector3(x * board.aspect, y, 0))
  const end = new Vector3(lock.center[0] * board.aspect, lock.center[1], 0)
  const leadIn = end.distanceTo(lamps[lamps.length - 1]) * 0.4
  // The nearest lamps have uneven spacing. A centripetal spline keeps the
  // short connector to the straight pass from doubling back at the last lamp.
  const screenPath = new CatmullRomCurve3([
    ...lamps,
    end.clone().addScaledVector(tangent, -leadIn / tangent.length()),
    end,
  ])
  screenPath.arcLengthDivisions = (screenPath.points.length - 1) * 64
  const screenLength = screenPath.getLength()
  const lastLamp =
    screenPath.getLengths()[(lamps.length - 1) * 64] / screenLength
  const halfHeight = Math.tan(MathUtils.degToRad(flightFov / 2))
  const halfWidth = halfHeight * board.photoAspect
  const bodyOffset = new Vector3(0, bodyCenterHeight, 0).applyQuaternion(
    lock.rotation,
  )
  const endDepth = -(lock.position.z + bodyOffset.z)
  const depthSpeed = (next.position.z - lock.position.z) / 0.001
  const endSpeed = next.position.distanceTo(lock.position) / 0.001
  // Lift the beacon curve into depth. At its end the depth slope matches
  // the straight pass, so the car keeps its heading and speed at ignition.
  const screenSpeed = tangent.length() / (0.001 * screenLength)
  const depthSlope = depthSpeed / screenSpeed
  const depthBend = board.entryDepth - endDepth - depthSlope
  const bankedPose = createApproachPose()
  function poseAt(q: number) {
    const point = screenPath.getPointAt(q)
    const course = screenPath
      .getPointAt(Math.min(1, q + 0.21))
      .sub(screenPath.getPointAt(Math.max(0, q - 0.17)))
      .normalize()
    const turn = MathUtils.clamp(0.5 + course.x / 1.56, 0, 1)
    const remaining = 1 - q
    const depth =
      endDepth + depthSlope * remaining + depthBend * remaining ** 1.25
    const photoX = (point.x / board.aspect - board.photoLeft) / board.photoWidth
    const center = new Vector3(
      (2 * photoX - 1) * halfWidth,
      (1 - 2 * point.y) * halfHeight,
      -1,
    ).multiplyScalar(depth)
    const pose = bankedPose(
      center,
      turn,
      MathUtils.smoothstep(q, lastLamp - 0.24, lastLamp),
      MathUtils.smootherstep(q, lastLamp - 0.3, 1),
      lock.rotation,
    )
    return {
      ...pose,
      center: [photoX, point.y] as Point,
      turn,
      width: (lock.width * endDepth) / (board.photoWidth * depth),
    }
  }
  const path = new ApproachPath(poseAt)
  path.arcLengthDivisions = 1024
  const length = path.getLength()
  // Integrate constant forward acceleration over the run-up. Set the
  // terminal speed from the straight pass so ignition never brakes the car.
  const accelerationShare = (endSpeed * straightenSeconds) / length - 1
  return {
    pass,
    approach(seconds: number) {
      const u = seconds / straightenSeconds
      const traveled = u * (1 - accelerationShare + accelerationShare * u)
      return poseAt(path.getUtoTmapping(0, traveled * length))
    },
  }
}

const wideRoute = buildRoute(wide)
const phoneRoute = buildRoute(phone)

// The model, fallback headlights and tire fire use the same perspective projection.
export function sampleFlight(portrait: boolean, seconds: number): FlightSample {
  const board = portrait ? phone : wide
  const t = Math.max(0, seconds)
  const route = portrait ? phoneRoute : wideRoute
  const halfHeight = Math.tan(MathUtils.degToRad(flightFov / 2))
  const halfWidth = halfHeight * board.photoAspect
  const charge = MathUtils.smoothstep(t, chargeStartSeconds, crossingSeconds)
  const photo = ([x, y]: Point): Point => [
    (x - board.photoLeft) / board.photoWidth,
    y,
  ]
  if (t >= straightenSeconds) {
    const pass = route.pass(t)
    return {
      position: pass.position,
      rotation: pass.rotation,
      center: photo(pass.center),
      turn: 1,
      charge,
      width: pass.width / board.photoWidth,
      rear: photo(pass.rear),
      front: photo(pass.front),
      wheels: [photo(pass.wheels[0]), photo(pass.wheels[1])],
    }
  }
  const pose = route.approach(t)
  const axle = new Vector3()
  function project(x: number, z: number): Point {
    axle
      .set(x, hoverAxles.height, z)
      .applyQuaternion(pose.rotation)
      .add(pose.position)
    return [
      (1 - axle.x / (axle.z * halfWidth)) / 2,
      (1 + axle.y / (axle.z * halfHeight)) / 2,
    ]
  }
  const rear = project(0, hoverAxles.rearZ)
  const halfTrack = hoverAxles.halfTrack
  return {
    ...pose,
    charge,
    rear,
    front: project(0, hoverAxles.frontZ),
    wheels: [
      project(-halfTrack, hoverAxles.rearZ),
      project(halfTrack, hoverAxles.rearZ),
    ],
  }
}
