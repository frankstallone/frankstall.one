import { SplineCurve, Vector2 } from 'three'

type Point = [number, number]

export const flightSeconds = 7
export const ignitionSeconds = 2.84
export const crossingSeconds = 2.9
export const exitSeconds = 3.23
export const flashSeconds = 3.25
const straightenSeconds = 2.8

export type FlightSample = {
  center: Point
  width: number
  bank: number
  turn: number
  rear: Point
  front: Point
  wheels: [Point, Point]
  charge: number
}

type Axles = { rear: Point; front: Point; span: Point }
type Storyboard = {
  aspect: number
  photoLeft: number
  photoWidth: number
  lamps: Point[]
  crossing: Axles
  exit: Axles
  closingRate: number
  bendLamp: number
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
  crossing: {
    rear: [0.5408, 0.458],
    front: [0.631677, 0.287606],
    span: [0.13505, -0.026082],
  },
  exit: {
    rear: [0.994096, -0.39193],
    front: [1.279708, -0.927454],
    span: [0.325773, 0.199387],
  },
  closingRate: 4.5,
  bendLamp: 3,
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
  crossing: {
    rear: [0.79869, 0.465],
    front: [0.830566, 0.355082],
    span: [0.179354, -0.068868],
  },
  exit: {
    rear: [1.002052, -0.23625],
    front: [1.112291, -0.616383],
    span: [0.643791, -0.062742],
  },
  closingRate: 4.1,
  bendLamp: 2,
  distantWidth: 0.046,
  crossingWidth: 0.56,
}

function lerp(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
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

// The axles and tire centers each project along one line from ignition on.
// Grow along those lines as the distance to the street-level camera collapses.
function departureProgress(board: Storyboard, seconds: number) {
  const t = Math.min(seconds, exitSeconds) - crossingSeconds
  return (
    Math.expm1(board.closingRate * t) /
    Math.expm1(board.closingRate * (exitSeconds - crossingSeconds))
  )
}

function straightFlight(board: Storyboard, seconds: number): Axles {
  const progress = departureProgress(board, seconds)
  return {
    rear: lerp(board.crossing.rear, board.exit.rear, progress),
    front: lerp(board.crossing.front, board.exit.front, progress),
    span: lerp(board.crossing.span, board.exit.span, progress),
  }
}

function buildApproach(board: Storyboard) {
  const crossing = lerp(board.crossing.rear, board.crossing.front, 0.5)
  const exit = lerp(board.exit.rear, board.exit.front, 0.5)
  const lockProgress = departureProgress(board, straightenSeconds)
  const lock = lerp(crossing, exit, lockProgress)
  const tangent = new Vector2(
    (exit[0] - crossing[0]) * board.aspect,
    exit[1] - crossing[1],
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
  const elbow = curve.getLengths()[board.bendLamp * subdivisions] / length
  const lockSpeed =
    (tangent.length() *
      board.closingRate *
      Math.exp(board.closingRate * (straightenSeconds - crossingSeconds))) /
    Math.expm1(board.closingRate * (exitSeconds - crossingSeconds))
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
    return {
      center: [position.x / board.aspect, position.y] as Point,
      turn: smoothstep(elbow - 0.14, elbow + 0.055, distance),
    }
  }
}

const wideApproach = buildApproach(wide)
const phoneApproach = buildApproach(phone)

// The first bank, head-on view and climbing view share the same center and
// apparent width. As the nose rises, rotate the axle basis into its exit pose.
function approachAxles(
  board: Storyboard,
  center: Point,
  width: number,
  turn: number,
  t: number,
): Axles {
  const departure = straightFlight(board, t)
  const pitch = smoothstep(2.46, straightenSeconds, t)
  const axis = lerp(
    [width * (turn * 0.58 - 0.29), -0.067 * width * board.aspect],
    [
      departure.front[0] - departure.rear[0],
      departure.front[1] - departure.rear[1],
    ],
    pitch,
  )
  return {
    rear: [center[0] - axis[0] / 2, center[1] - axis[1] / 2],
    front: [center[0] + axis[0] / 2, center[1] + axis[1] / 2],
    span: lerp(
      [width * 0.52, width * 0.024 * board.aspect],
      departure.span,
      pitch,
    ),
  }
}

function approachWidth(board: Storyboard, seconds: number) {
  const u = Math.min(1, seconds / crossingSeconds)
  const magnification = board.crossingWidth / board.distantWidth
  const crossingAxle = board.crossing.front[1] - board.crossing.rear[1]
  const exitAxle = board.exit.front[1] - board.exit.rear[1]
  // Match the rate of projected wheelbase growth as the nose crosses overhead.
  const crossingGrowth =
    ((exitAxle / crossingAxle - 1) * board.closingRate) /
    Math.expm1(board.closingRate * (exitSeconds - crossingSeconds))
  const speedRatio =
    (crossingGrowth * crossingSeconds) / Math.log(magnification)
  return board.distantWidth * magnification ** perspectiveTravel(u, speedRatio)
}

// All returned coordinates are photograph UV with the origin at the top left.
// The plane, the fallback headlamps and the tire-fire shader share this sample.
export function sampleFlight(portrait: boolean, seconds: number): FlightSample {
  const board = portrait ? phone : wide
  const t = Math.max(0, seconds)
  const size = approachWidth(board, t)
  let turn = 1
  let axles: Axles
  if (t < straightenSeconds) {
    const approach = (portrait ? phoneApproach : wideApproach)(t)
    turn = approach.turn
    axles = approachAxles(board, approach.center, size, turn, t)
  } else {
    axles = straightFlight(board, t)
  }
  const { rear, front, span } = axles
  const width =
    t <= crossingSeconds
      ? size
      : (board.crossingWidth * (front[1] - rear[1])) /
        (board.crossing.front[1] - board.crossing.rear[1])
  const toPhoto = ([x, y]: Point): Point => [
    (x - board.photoLeft) / board.photoWidth,
    y,
  ]
  return {
    center: toPhoto(lerp(rear, front, 0.5)),
    width: width / board.photoWidth,
    turn,
    bank: 0.12 * Math.sin(Math.PI * turn),
    rear: toPhoto(rear),
    front: toPhoto(front),
    wheels: [
      toPhoto([rear[0] - span[0] / 2, rear[1] - span[1] / 2]),
      toPhoto([rear[0] + span[0] / 2, rear[1] + span[1] / 2]),
    ],
    charge: smoothstep(2.42, crossingSeconds, t),
  }
}
