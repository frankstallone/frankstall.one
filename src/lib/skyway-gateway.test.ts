import { Raycaster, Vector3 } from 'three'
import { afterAll, expect, it } from 'vitest'
import { createGatewayModel, gatewaySize } from './skyway-gateway'

const model = createGatewayModel(new Image())
afterAll(() => model.dispose())

function throughSign(x: number, y: number, fromBack = false) {
  const side = fromBack ? -1 : 1
  return new Raycaster(
    new Vector3(
      x - gatewaySize.width / 2,
      gatewaySize.height / 2 - y,
      side * 500,
    ),
    new Vector3(0, 0, -side),
  )
}

it.each([
  { part: '4-H', x: 403, y: 52, minimumDepth: 15 },
  { part: 'Right amber lamp', x: 400, y: 411, minimumDepth: 100 },
  { part: 'Welded frame and brackets', x: 515, y: 256, minimumDepth: 5 },
])(
  '$part has distinct front and back surfaces',
  ({ part, x, y, minimumDepth }) => {
    const mesh = model.group.getObjectByName(part)!
    const [front] = throughSign(x, y).intersectObject(mesh)
    const [back] = throughSign(x, y, true).intersectObject(mesh)
    expect(front).toBeDefined()
    expect(back).toBeDefined()
    expect(front.point.z - back.point.z).toBeGreaterThan(minimumDepth)
  },
)

it('leaves the sky visible through the bent bracket beside the tree plaque', () => {
  expect(throughSign(490, 255).intersectObject(model.group)).toHaveLength(0)
})
