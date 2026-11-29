// Coordinates use the full photograph, measured from its top left.
export type FlightLane = {
  vanishing: [number, number]
  jump: [number, number]
  width: number
}

export const wideLane: FlightLane = {
  vanishing: [0.63, 0.53],
  jump: [0.63, 0.74],
  width: 0.25,
}

export const portraitLane: FlightLane = {
  vanishing: [0.66, 0.685],
  jump: [0.66, 0.8],
  width: 0.31,
}

export const flightSeconds = 7
export const jumpProgress = 0.64

export function approachScale(progress: number) {
  const t = Math.max(0, Math.min(1, progress / jumpProgress))
  // Constant acceleration in depth. Perspective magnifies the last stretch
  // of the approach as the distance between the camera and car shrinks.
  const traveled = t * t
  return 0.025 + (0.975 * traveled) / (1.85 - 0.85 * traveled)
}
