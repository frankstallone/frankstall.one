import {
  MathUtils,
  Matrix4,
  Quaternion,
  SplineCurve,
  Vector2,
  Vector3,
} from 'three'
import {
  bodyCenterHeight,
  createApproachPose,
  flightFov,
  straightenSeconds,
  type CarPose,
} from './skyway-delorean-pose'
import { hoverAxles } from './skyway-delorean-dimensions'

type Point = [number, number]

export const flightSeconds = 7
export const ignitionSeconds = 2.84
export const crossingSeconds = 2.9
export const exitSeconds = 3.23
export const flashSeconds = 3.25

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
  crossRear: Point
  exitRear: Point
  crossSpan: number
  crossAngle: number
  closingRate: number
  distantWidth: number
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
  crossRear: [0.5408, 0.458],
  exitRear: [0.994096, -0.39193],
  crossSpan: 0.107,
  crossAngle: 0.64,
  closingRate: 0.8,
  distantWidth: 0.03,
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
  crossRear: [0.79869, 0.465],
  exitRear: [1.002052, -0.23625],
  crossSpan: 0.183,
  crossAngle: 0.56,
  closingRate: 0.85,
  distantWidth: 0.046,
  crossingWidth: 0.56,
}

function smoothstep(start: number, end: number, seconds: number) {
  const t = Math.max(0, Math.min(1, (seconds - start) / (end - start)))
  return t * t * (3 - 2 * t)
}

// Normalized perspective travel with a prescribed end speed relative to
// average speed. Equal time steps cover more distance as the camera gets closer.
function perspectiveTravel(u: number, speedRatio: number) {
  return u / (1 + (speedRatio - 1) * (1 - u))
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
      width: (board.crossingWidth * depth) / -z,
      position: position.add(drawOrigin),
      rotation,
    }
  }
}

function buildApproach(board: Storyboard, pass: ReturnType<typeof buildPass>) {
  const lock = pass(straightenSeconds).center
  const future = pass(straightenSeconds + 0.001).center
  const tangent = new Vector2(
    (future[0] - lock[0]) * board.aspect,
    future[1] - lock[1],
  )
  const lampCenters = board.lamps.map(
    ([x, y]) => new Vector2(x * board.aspect, y),
  )
  const end = new Vector2(lock[0] * board.aspect, lock[1])
  const leadIn = end.distanceTo(lampCenters[lampCenters.length - 1]) * 0.4
  const curve = new SplineCurve([
    ...lampCenters,
    end.clone().addScaledVector(tangent, -leadIn / tangent.length()),
    end,
  ])
  const subdivisions = 64
  curve.arcLengthDivisions = (curve.points.length - 1) * subdivisions
  const length = curve.getLength()
  const lockSpeed = tangent.length() / 0.001
  const speedRatio = (lockSpeed * straightenSeconds) / length

  // A steady distant approach plus perspective growth. Choosing the
  // denominator from the exit velocity makes both speeds equal at the join.
  const perspective = 0.55
  const perspectiveSpeed = 1 + (speedRatio - 1) / perspective
  return (seconds: number) => {
    const u = seconds / straightenSeconds
    const distance =
      (1 - perspective) * u +
      perspective * perspectiveTravel(u, perspectiveSpeed)
    const position = curve.getPointAt(distance)
    // Look a short distance either side of the car so the chassis anticipates
    // the tight portrait bend instead of snapping between individual lamps.
    const course = curve
      .getPointAt(Math.min(1, distance + 0.125))
      .sub(curve.getPointAt(Math.max(0, distance - 0.065)))
      .normalize()
    return {
      center: [position.x / board.aspect, position.y] as Point,
      turn: MathUtils.clamp(0.5 + course.x / 1.56, 0, 1),
    }
  }
}

function buildRoute(board: Storyboard) {
  const pass = buildPass(board)
  const approach = buildApproach(board, pass)
  const magnification = board.crossingWidth / board.distantWidth
  const growth =
    (pass(crossingSeconds + 0.001).width -
      pass(crossingSeconds - 0.001).width) /
    (0.002 * board.crossingWidth)
  const ratio = (growth * crossingSeconds) / Math.log(magnification)
  return {
    pass,
    approach,
    pose: createApproachPose(board.photoAspect),
    width: (seconds: number) =>
      board.distantWidth *
      magnification ** perspectiveTravel(seconds / crossingSeconds, ratio),
  }
}

const wideRoute = buildRoute(wide)
const phoneRoute = buildRoute(phone)

// All returned coordinates are photograph UV with the origin at the top left.
// The plane, the fallback headlamps and the tire-fire shader share this sample.
export function sampleFlight(portrait: boolean, seconds: number): FlightSample {
  const board = portrait ? phone : wide
  const t = Math.max(0, seconds)
  const route = portrait ? phoneRoute : wideRoute
  const pass = route.pass(Math.max(2.42, t))
  const approach = t < straightenSeconds ? route.approach(t) : null
  const turn = approach?.turn ?? 1
  const width = t <= crossingSeconds ? route.width(t) : pass.width
  const center = approach?.center ?? pass.center
  const toPhoto = ([x, y]: Point): Point => [
    (x - board.photoLeft) / board.photoWidth,
    y,
  ]
  const photoCenter = toPhoto(center)
  const photoWidth = width / board.photoWidth
  const pose = approach
    ? route.pose(photoCenter, photoWidth, turn, t, pass)
    : pass
  const halfHeight = Math.tan(MathUtils.degToRad(flightFov / 2))
  function axle(x: number, z: number): Point {
    const v = new Vector3(x, hoverAxles.height, z)
      .applyQuaternion(pose.rotation)
      .add(pose.position)
    return [
      (1 - v.x / (v.z * halfHeight * board.photoAspect)) / 2,
      (1 + v.y / (v.z * halfHeight)) / 2,
    ]
  }
  return {
    center: photoCenter,
    width: photoWidth,
    turn,
    rear: approach ? axle(0, hoverAxles.rearZ) : toPhoto(pass.rear),
    front: approach ? axle(0, hoverAxles.frontZ) : toPhoto(pass.front),
    wheels: approach
      ? [
          axle(-hoverAxles.halfTrack, hoverAxles.rearZ),
          axle(hoverAxles.halfTrack, hoverAxles.rearZ),
        ]
      : [toPhoto(pass.wheels[0]), toPhoto(pass.wheels[1])],
    charge: smoothstep(2.42, crossingSeconds, t),
    position: pose.position,
    rotation: pose.rotation,
  }
}
