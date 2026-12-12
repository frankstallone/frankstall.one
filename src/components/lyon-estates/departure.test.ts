import { Mesh, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { createDeparture } from './departure'
import { surfaceHeight } from './farm-details'

it('follows the farm road in one take, including the rise near the horizon', () => {
  const { car, update } = createDeparture()
  const start = car.position.clone()
  let lastDepth = 0
  const tire = new Vector3()
  for (const time of [0, 0.25, 1, 2, 4, 8, 12, 18, 30, 60, 100]) {
    update(time)
    const depth = -car.position.z
    expect(depth).toBeGreaterThan(lastDepth)
    expect(depth).toBeLessThan(126)
    expect(Math.abs(car.position.x)).toBeLessThan(0.3)
    lastDepth = depth
    for (const side of [-1, 1]) {
      car.localToWorld(tire.set(0.75 * side, 0, 1.47))
      expect(Math.abs(tire.y - surfaceHeight(tire.x, -tire.z))).toBeLessThan(
        0.06,
      )
    }
  }
  update(0)
  expect(car.position).toEqual(start)
})

it('keeps the moving departure below 150 triangles across two surfaces', () => {
  const { car } = createDeparture()
  let triangles = 0
  expect(car.children).toHaveLength(2)
  for (const part of car.children) {
    expect(part).toBeInstanceOf(Mesh)
    triangles += (part as Mesh).geometry.index!.count / 3
  }
  expect(triangles).toBeLessThan(150)
})
