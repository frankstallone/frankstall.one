import { Group, Mesh, MeshBasicMaterial } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { approachScale, jumpProgress, type FlightLane } from './skyway-lanes'

// The mesh faces +Z. A fixed pitch shows the windshield above the headlamps.
export async function createSkywayFlight(
  lane: FlightLane,
  width: number,
  height: number,
) {
  const { scene: body } = await new GLTFLoader().loadAsync(
    '/media/skyway/flyover.glb',
  )
  const car = new Group()
  car.add(body)
  body.matrixAutoUpdate = false
  car.rotation.x = 0.1
  car.visible = false
  const meshWidth = 2.57 // Includes the horizontally folded tires.
  return {
    car,
    update(progress: number) {
      car.visible = progress >= 0 && progress < jumpProgress
      if (!car.visible) return
      const scale = approachScale(progress)
      const [vx, vy] = lane.vanishing
      const [jx, jy] = lane.jump
      car.position.set(
        width * (vx + (jx - vx) * scale),
        height * (1 - (vy + (jy - vy) * scale)),
        width * 0.5,
      )
      // The backdrop uses an orthographic camera. Add the pinhole divide
      // locally (w = 1 − z/d) so the bumper grows ahead of the rear wheels.
      const inverseDistance = scale * 0.17
      body.matrix.elements[11] = -inverseDistance
      body.matrixWorldNeedsUpdate = true
      // Keep the front axle (z = 1.3) at the width used by the tire tracks.
      const axleDepth = 1 - 1.3 * inverseDistance
      car.scale.setScalar((width * lane.width * scale * axleDepth) / meshWidth)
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
