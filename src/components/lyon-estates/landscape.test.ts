import { DefaultLoadingManager, Raycaster, Scene, Vector3 } from 'three'
import { expect, it, vi } from 'vitest'
import { addLandscape } from './landscape'
import { groundHeight } from './farm-details'

it('builds the landscape locally and keeps the road surface under both wheel tracks', () => {
  const request = vi.spyOn(DefaultLoadingManager, 'itemStart')
  try {
    const scene = new Scene()
    addLandscape(scene)
    expect(request).not.toHaveBeenCalled()
    scene.updateMatrixWorld(true)
    const road = scene.getObjectByName('Rutted road and cultivated fields')!
    const ray = new Raycaster()
    for (const x of [-1.12, 0, 1.12]) {
      for (const distance of [0.4, 4, 13, 45, 200]) {
        ray.set(new Vector3(x, 2, -distance), new Vector3(0, -1, 0))
        const [surface] = ray.intersectObject(road)
        expect(surface).toBeDefined()
        expect(
          Math.abs(surface.point.y - groundHeight(x, distance)),
        ).toBeLessThan(0.13)
      }
    }
  } finally {
    request.mockRestore()
  }
})
