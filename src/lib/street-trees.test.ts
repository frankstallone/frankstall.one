import { InstancedMesh, Mesh } from 'three'
import { expect, it } from 'vitest'
import { createStreetTrees } from './street-trees'

it('keeps the moving canopy and its light pass under 180,000 triangles', () => {
  const trees = createStreetTrees()
  try {
    let triangles = 0
    let leaves = 0
    // The sun sees only the foreground tree. The street sees every tree.
    for (const mesh of [...trees.foreground, ...trees.group.children]) {
      if (!(mesh instanceof Mesh)) continue
      const { index, attributes } = mesh.geometry
      const vertices = index?.count ?? attributes.position.count
      const instances = mesh instanceof InstancedMesh ? mesh.count : 1
      triangles += (vertices / 3) * instances
      if (mesh instanceof InstancedMesh) leaves += instances
    }
    expect(leaves).toBeGreaterThan(0)
    expect(triangles).toBeLessThan(180_000)
  } finally {
    trees.dispose()
  }
})
