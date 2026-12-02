import { estatesShot } from './shot'

// Skyline traced from the approved 1560 × 664 composition, in image coordinates.
export const ridgeOutline: ReadonlyArray<readonly [number, number]> = [
  [0.0, 0.4296],
  [0.0025, 0.4308],
  [0.0075, 0.4272],
  [0.0125, 0.4308],
  [0.03, 0.4296],
  [0.07, 0.4401],
  [0.1, 0.4401],
  [0.115, 0.4425],
  [0.1475, 0.4531],
  [0.195, 0.4554],
  [0.24, 0.4683],
  [0.2875, 0.4707],
  [0.3075, 0.4754],
  [0.315, 0.4754],
  [0.33, 0.4707],
  [0.335, 0.4742],
  [0.345, 0.4707],
  [0.3525, 0.473],
  [0.36, 0.4683],
  [0.3725, 0.4754],
  [0.3825, 0.473],
  [0.39, 0.4683],
  [0.3925, 0.4695],
  [0.4, 0.4624],
  [0.435, 0.4624],
  [0.44, 0.4613],
  [0.4575, 0.446],
  [0.4675, 0.4425],
  [0.4725, 0.4366],
  [0.48, 0.4331],
  [0.4975, 0.439],
  [0.5, 0.4378],
  [0.515, 0.4448],
  [0.525, 0.4354],
  [0.5275, 0.4366],
  [0.535, 0.4284],
  [0.5475, 0.4249],
  [0.5525, 0.4284],
  [0.5675, 0.4249],
  [0.5725, 0.4249],
  [0.5775, 0.4284],
  [0.5825, 0.4249],
  [0.595, 0.4261],
  [0.6025, 0.4343],
  [0.605, 0.4331],
  [0.6075, 0.4354],
  [0.6275, 0.4354],
  [0.65, 0.4319],
  [0.6675, 0.4378],
  [0.68, 0.4366],
  [0.7025, 0.4401],
  [0.7225, 0.439],
  [0.745, 0.4343],
  [0.805, 0.4378],
  [0.8375, 0.4319],
  [0.895, 0.4354],
  [0.92, 0.4308],
  [0.965, 0.4319],
  [0.975, 0.4296],
  [0.98, 0.4319],
  [0.9975, 0.4331],
  [1.0, 0.4331],
]

// World-space crest shared by the terrain mesh and the signature's skyline
// mask. Extend the shoulders past the framed view for a moving observer.
const frameWidth = 2 * Math.tan((estatesShot.horizontalFov * Math.PI) / 360)
const frameHeight = frameWidth / estatesShot.aspect
export const ridgeCrest: ReadonlyArray<readonly [number, number, number]> = [
  [-0.45, 0.39],
  ...ridgeOutline,
  [1.45, 0.385],
].map(([u, v]) => {
  const distance = 530 + 48 * Math.sin(u * 11) + 18 * Math.sin(u * 29)
  return [
    (u - 0.5) * frameWidth * distance,
    estatesShot.eyeHeight + (estatesShot.horizon - v) * frameHeight * distance,
    -distance,
  ] as const
})
