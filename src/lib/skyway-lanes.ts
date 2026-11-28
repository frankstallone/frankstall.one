type Lane = {
  size: [number, number]
  start: [number, number]
  // Cubic control points and endpoint, in the original composition's pixels.
  bends: [number, number, number, number, number, number][]
}

export const wideLane: Lane = {
  size: [800, 453],
  start: [549, 426],
  bends: [
    [548, 419, 588, 412, 588, 402],
    [588, 392, 544, 390, 497, 381],
    [435, 369, 353, 354, 351, 319],
    [349, 292, 391, 254, 428, 222],
    [460, 194, 495, 145, 514, 107],
    [527, 81, 540, 47, 551, 25],
  ],
}

export const portraitLane: Lane = {
  size: [597, 800],
  start: [313, 773],
  bends: [
    [340, 765, 311, 757, 283, 752],
    [248, 745, 229, 736, 230, 721],
    [231, 703, 273, 688, 312, 668],
    [367, 641, 411, 609, 435, 555],
    [457, 507, 474, 449, 468, 390],
    [462, 333, 419, 268, 385, 219],
    [357, 179, 309, 110, 283, 64],
  ],
}

export function cssLane({ size, start, bends }: Lane) {
  const point = (x: number, y: number) =>
    `${((100 * x) / size[0]).toFixed(3)}% ${((100 * y) / size[1]).toFixed(3)}%`
  return `shape(from ${point(...start)}, ${bends
    .map(
      ([x1, y1, x2, y2, x, y]) =>
        `curve to ${point(x, y)} with ${point(x1, y1)} / ${point(x2, y2)}`,
    )
    .join(', ')})`
}

export function flightGuide(lane: Lane) {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute(
    'd',
    `M${lane.start.join(' ')} ${lane.bends.map((bend) => 'C' + bend.join(' ')).join(' ')}`,
  )
  return path
}
