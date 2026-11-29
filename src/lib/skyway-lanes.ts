// Coordinates use the full photograph, measured from its top left.
export type FlightLane = {
  vanishing: [number, number]
  jump: [number, number]
  width: number
}

export const wideLane: FlightLane = {
  vanishing: [0.63, 0.53],
  jump: [0.63, 0.824],
  width: 0.35,
}

export const portraitLane: FlightLane = {
  vanishing: [0.66, 0.685],
  jump: [0.66, 0.846],
  width: 0.434,
}

export const flightSeconds = 7
export const jumpProgress = 0.64

export function approachScale(progress: number) {
  const t = Math.max(0, Math.min(1, progress / jumpProgress))
  // In a head-on shot the speed cue is proportional growth. Accelerate in
  // log width so each equal beat enlarges the car by a greater fraction.
  const travel = (t + t ** 3) / 2
  return 0.035 ** (1 - travel)
}
