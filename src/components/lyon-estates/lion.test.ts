import {
  DoubleSide,
  Mesh,
  MeshStandardMaterial,
  Raycaster,
  Vector3,
} from 'three'
import { afterAll, expect, it } from 'vitest'
import { recliningLion } from './lion'

const stone = new MeshStandardMaterial({ side: DoubleSide })
const lion = new Mesh(recliningLion(stone), stone)

afterAll(() => {
  lion.geometry.dispose()
  stone.dispose()
})

function throughCarving(x: number, height: number) {
  const ray = new Raycaster(new Vector3(x, height, 1), new Vector3(0, 0, -1))
  return ray.intersectObject(lion)
}

it('has solid paws, a raised head, and an opening between the nose and the forepaws', () => {
  for (const [x, y] of [
    [-0.65, 0.058],
    [-0.435, 0.53],
    [0.35, 0.18],
  ]) {
    const hits = throughCarving(x, y)
    expect(hits.length).toBeGreaterThanOrEqual(2)
    expect(hits[0].point.z - hits[hits.length - 1].point.z).toBeGreaterThan(
      0.13,
    )
  }
  expect(throughCarving(-0.61, 0.26)).toHaveLength(0)
})

it('fits the stone cap and stays within the triangle budget for the paired carving', () => {
  lion.geometry.computeBoundingBox()
  const box = lion.geometry.boundingBox!
  expect(Math.abs(box.min.y)).toBeLessThan(0.015)
  expect(box.max.x - box.min.x).toBeLessThan(1.5)
  expect(box.max.y).toBeGreaterThan(0.62)
  expect((2 * lion.geometry.attributes.position.count) / 3).toBeLessThan(40000)
})
