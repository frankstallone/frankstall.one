import {
  Material,
  Vector3,
  Mesh,
  LineSegments,
  InstancedMesh,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Texture,
  WebGLRenderer,
} from 'three'
import { addLandscape } from './landscape'
import { createMonuments } from './monuments'
import { estatesShot } from './shot'
import { approachPointer, fitEstatesCamera, placeEstatesCamera } from './camera'
import { ridgeCrest } from './ridge'

function disposeScene(scene: Scene) {
  const materials = new Set<Material>()
  const textures = new Set<Texture>()
  scene.traverse((object) => {
    if (!(object instanceof Mesh || object instanceof LineSegments)) return
    if (object instanceof InstancedMesh) object.dispose()
    object.geometry.dispose()
    const list = Array.isArray(object.material)
      ? object.material
      : [object.material]
    for (const material of list) materials.add(material)
  })
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof Texture) textures.add(value)
    }
    if (material instanceof ShaderMaterial) {
      for (const { value } of Object.values(material.uniforms)) {
        if (value instanceof Texture) textures.add(value)
      }
    }
    material.dispose()
  }
  if (scene.background instanceof Texture) textures.add(scene.background)
  for (const texture of textures) texture.dispose()
}

export function renderEstates(host: HTMLElement, signal: AbortSignal) {
  const renderer = new WebGLRenderer({
    antialias: true,
    powerPreference: 'low-power',
  })
  const canvas = renderer.domElement
  const scene = new Scene()
  const camera = new PerspectiveCamera(30, 1, 0.1, 1200)
  const footer = host.closest('footer')!
  const sky = footer.querySelector<HTMLElement>('.footer-sky')!
  const signature = sky.querySelector('svg')!
  const ridge = ridgeCrest.map(([x, y, z]) => new Vector3(x, y, z))
  const projected = new Vector3()
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  let width = 0
  let height = 0
  let horizon: number = estatesShot.horizon
  let x = 0
  let y = 0
  let targetX = 0
  let targetY = 0
  let frame = 0
  let lastTime = 0
  let observer: ResizeObserver | undefined

  function draw() {
    if (!width || !height || canvas.style.visibility === 'hidden') return
    placeEstatesCamera(camera, x, y)
    renderer.render(scene, camera)
    const crest = ridge.map((point) => {
      projected.copy(point).project(camera)
      return `${(((1 + projected.x) * width) / 2).toFixed(2)}px ${(((1 - projected.y) * height) / 2).toFixed(2)}px`
    })
    sky.style.clipPath = `polygon(100% 0, 0 0, ${crest.join(',')})`
    projected.set(0, estatesShot.eyeHeight, -850).project(camera)
    signature.style.transform = `translate(${(projected.x * width) / 2}px, ${((1 - projected.y) / 2 - horizon) * height}px)`
  }

  function resize() {
    const rect = host.getBoundingClientRect()
    if (width === rect.width && height === rect.height) return
    width = rect.width
    height = rect.height
    if (!width || !height) return
    horizon =
      Number(getComputedStyle(host).getPropertyValue('--lyon-horizon')) ||
      estatesShot.horizon
    fitEstatesCamera(camera, width, height, horizon)
    renderer.setDrawingBufferSize(
      width,
      height,
      Math.min(devicePixelRatio, 1.5, 2560 / width),
    )
    draw()
  }

  function tick(time: number) {
    frame = 0
    const seconds = Math.min((time - lastTime) / 1000, 0.1)
    lastTime = time
    x = approachPointer(x, targetX, seconds)
    y = approachPointer(y, targetY, seconds)
    draw()
    if (x !== targetX || y !== targetY) frame = requestAnimationFrame(tick)
  }

  function aim(nextX: number, nextY: number) {
    targetX = nextX
    targetY = nextY
    if (!frame && (x !== targetX || y !== targetY)) {
      lastTime = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }

  function rest() {
    cancelAnimationFrame(frame)
    frame = targetX = targetY = x = y = 0
    draw()
  }

  function dispose() {
    cancelAnimationFrame(frame)
    observer?.disconnect()
    canvas.remove()
    disposeScene(scene)
    renderer.dispose()
    renderer.forceContextLoss()
  }

  try {
    addLandscape(scene)
    scene.add(createMonuments())
    if (signal.aborted) {
      dispose()
      return
    }
    resize()
    host.append(canvas)
    observer = new ResizeObserver(resize)
    observer.observe(host)
    const options = { signal }
    footer.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerType !== 'mouse' || reducedMotion.matches) return
        const rect = host.getBoundingClientRect()
        aim(
          ((event.clientX - rect.left) * 2) / width - 1,
          1 - ((event.clientY - rect.top) * 2) / height,
        )
      },
      options,
    )
    footer.addEventListener('pointerleave', () => aim(0, 0), options)
    window.addEventListener('blur', rest, options)
    document.addEventListener('visibilitychange', rest, options)
    reducedMotion.addEventListener('change', rest, options)
    signal.addEventListener('abort', dispose, { once: true })
    canvas.addEventListener(
      'webglcontextlost',
      () => {
        canvas.style.visibility = 'hidden'
        rest()
        sky.style.removeProperty('clip-path')
        signature.style.removeProperty('transform')
      },
      options,
    )
    canvas.addEventListener(
      'webglcontextrestored',
      () => {
        canvas.style.removeProperty('visibility')
        draw()
      },
      options,
    )
  } catch (error) {
    dispose()
    throw error
  }
}
