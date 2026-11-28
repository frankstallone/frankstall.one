import { MathUtils, Matrix4, Mesh, MeshBasicMaterial, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { flightGuide, portraitLane, wideLane } from './skyway-lanes'

// Use the same cubic curves as the CSS flight, in artwork coordinates. The
// pose is a function of distance, so a replay or skipped frame has no history.
export async function createSkywayFlight(host: HTMLElement, portrait: boolean) {
  const lane = portrait ? portraitLane : wideLane
  const guide = flightGuide(lane)
  const length = guide.getTotalLength()
  const carrier = host.querySelector<HTMLElement>('.skyway-headlights')!
  const [flight] = carrier.getAnimations()
  const { scene: car } = await new GLTFLoader().loadAsync(
    '/media/skyway/flyover.glb',
  )
  const up = new Vector3(),
    forward = new Vector3(),
    right = new Vector3()
  const basis = new Matrix4()
  const at = (fraction: number) =>
    guide.getPointAtLength(MathUtils.clamp(fraction, 0, 1) * length)
  function heading(distance: number, elevation: number) {
    const center = MathUtils.clamp(distance, 0.006, 0.994)
    const a = at(center - 0.006),
      b = at(center + 0.006)
    // Unproject the screen tangent into the horizontal flight plane.
    return Math.atan2((b.x - a.x) * Math.sin(elevation), a.y - b.y)
  }
  return {
    car,
    update() {
      if (!flight || flight.playState === 'finished') {
        car.visible = false
        return
      }
      const style = getComputedStyle(carrier)
      car.visible = Number(style.opacity) > 0.06 && style.display !== 'none'
      if (!car.visible) return
      const distance = parseFloat(style.offsetDistance) / 100
      const elevation = MathUtils.degToRad(
        8 + 72 * MathUtils.smootherstep(distance, 0.49, 1),
      )
      const yaw = heading(distance, elevation)
      // Bank into the visible bend, then level out as the lane straightens.
      const turn =
        heading(distance + 0.055, Math.PI / 2) -
        heading(distance - 0.035, Math.PI / 2)
      const bank = MathUtils.clamp(
        Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.86,
        -0.6,
        0.6,
      )
      up.set(0, Math.cos(elevation), -Math.sin(elevation))
      forward.set(
        Math.sin(yaw),
        Math.cos(yaw) * Math.sin(elevation),
        Math.cos(yaw) * Math.cos(elevation),
      )
      right.crossVectors(up, forward)
      car.quaternion.setFromRotationMatrix(basis.makeBasis(right, up, forward))
      car.rotateZ(-bank)
      const plane = host.getBoundingClientRect()
      const rect = carrier.getBoundingClientRect()
      const ratio = lane.size[0] / plane.width
      car.position.set(
        (rect.x + rect.width / 2 - plane.x) * ratio,
        ((plane.bottom - rect.y - rect.height / 2) * lane.size[1]) /
          plane.height,
        lane.size[0] * 0.5,
      )
      car.scale.setScalar((rect.width * ratio) / 4.2)
    },
    dispose() {
      car.traverse((obj) => {
        if (obj instanceof Mesh) {
          obj.geometry.dispose()
          const material = obj.material as MeshBasicMaterial
          material.map?.dispose()
          material.dispose()
        }
      })
    },
  }
}
