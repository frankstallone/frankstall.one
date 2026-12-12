import {
  DepthTexture,
  Material,
  Vector3,
  Mesh,
  Points,
  LineSegments,
  InstancedMesh,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  UnsignedIntType,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { afterPaint } from '../../lib/scene-frame'
import { addLandscape } from './landscape'
import { createMonuments } from './monuments'
import { estatesShot } from './shot'
import { approachPointer, fitEstatesCamera, placeEstatesCamera } from './camera'
import { ridgeCrest } from './ridge'
import { createRoadDust } from './dust'
import { createDeparture } from './departure'

function disposeScene(scene: Scene) {
  const materials = new Set<Material>()
  const textures = new Set<Texture>()
  scene.traverse((object) => {
    if (!(
      object instanceof Mesh ||
      object instanceof LineSegments ||
      object instanceof Points
    ))
      return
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

export async function renderEstates(host: HTMLElement, signal: AbortSignal) {
  const renderer = new WebGLRenderer({
    powerPreference: 'low-power',
  })
  renderer.autoClear = false
  const canvas = renderer.domElement
  const scene = new Scene()
  const motion = new Scene()
  // Reuse both color and depth while the camera rests. The road can still
  // hide the tires and airborne dust without redrawing the stone or terrain.
  const landscape = new WebGLRenderTarget(1, 1, {
    colorSpace: SRGBColorSpace,
    depthTexture: new DepthTexture(1, 1, UnsignedIntType),
    samples: 4,
  })
  const plate = new ShaderMaterial({
    uniforms: {
      colorMap: { value: landscape.texture },
      depthMap: { value: landscape.depthTexture },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader: `
      uniform sampler2D colorMap, depthMap;
      varying vec2 vUv;
      void main() {
        gl_FragDepth = texture2D(depthMap, vUv).r;
        gl_FragColor = texture2D(colorMap, vUv);
        #include <colorspace_fragment>
      }`,
  })
  const background = new FullScreenQuad(plate)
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
  let dustTime = 0
  let inView = false
  let scrolling = false
  let dust: ReturnType<typeof createRoadDust>
  const departure = createDeparture()
  let observer: ResizeObserver | undefined
  let visibility: IntersectionObserver | undefined

  function positionCamera() {
    placeEstatesCamera(camera, x, y)
    const crest = ridge.map((point) => {
      projected.copy(point).project(camera)
      return `${(((1 + projected.x) * width) / 2).toFixed(2)}px ${(((1 - projected.y) * height) / 2).toFixed(2)}px`
    })
    sky.style.clipPath = `polygon(100% 0, 0 0, ${crest.join(',')})`
    projected.set(0, estatesShot.eyeHeight, -850).project(camera)
    signature.style.transform = `translate(${(projected.x * width) / 2}px, ${((1 - projected.y) / 2 - horizon) * height}px)`
  }

  function draw(cameraChanged = true) {
    if (!width || !height || canvas.style.visibility === 'hidden') return
    if (cameraChanged) {
      positionCamera()
      renderer.setRenderTarget(landscape)
      renderer.clear()
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
    }
    renderer.clear()
    background.render(renderer)
    renderer.render(motion, camera)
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
    const pixelRatio = Math.min(
      devicePixelRatio,
      2,
      2560 / width,
      Math.sqrt(2_500_000 / (width * height)),
    )
    renderer.setDrawingBufferSize(width, height, pixelRatio)
    landscape.setSize(canvas.width, canvas.height)
    dust.resize(width, height, pixelRatio)
    draw()
  }

  function tick(time: number) {
    // During the street dissolve the compositor already moves this camera.
    // Hold its last view so pointer easing and the canopy never both need
    // a full geometry pass. Continue the distant car and drifting dust.
    const moving = !scrolling && (x !== targetX || y !== targetY)
    scrolling = false
    const elapsed = time - lastTime
    // Keep pointer response at display rate. The distant car and fine dust
    // move by less than a pixel per frame at 20 fps.
    if (moving || elapsed >= 1000 / 20 - 0.5) {
      const seconds = Math.min(elapsed / 1000, 0.1)
      lastTime = time
      if (moving) {
        x = approachPointer(x, targetX, seconds)
        y = approachPointer(y, targetY, seconds)
      }
      dustTime += seconds
      dust.update(dustTime)
      departure.update(dustTime)
      draw(moving)
    }
    frame = requestAnimationFrame(tick)
  }

  function syncPlayback() {
    cancelAnimationFrame(frame)
    frame = targetX = targetY = x = y = 0
    dust.points.visible = !reducedMotion.matches
    if (!inView || reducedMotion.matches) {
      dustTime = 0
      departure.update(0)
      dust.update(0)
    }
    if (!inView || document.hidden || canvas.style.visibility === 'hidden')
      return
    draw()
    if (dust.points.visible) {
      lastTime = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }

  function dispose() {
    cancelAnimationFrame(frame)
    observer?.disconnect()
    visibility?.disconnect()
    canvas.remove()
    disposeScene(scene)
    disposeScene(motion)
    landscape.dispose()
    background.dispose()
    plate.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }

  try {
    await afterPaint()
    addLandscape(scene)
    await afterPaint()
    scene.add(await createMonuments())
    await afterPaint()
    dust = createRoadDust()
    dust.points.visible = !reducedMotion.matches
    motion.add(dust.points, departure.car)
    // Compile against the same output space as the actual landscape pass.
    renderer.setRenderTarget(landscape)
    await renderer.compileAsync(scene, camera)
    renderer.setRenderTarget(null)
    await afterPaint()
    await renderer.compileAsync(motion, camera)
    await afterPaint()
    if (signal.aborted) {
      dispose()
      return
    }
    resize()
    host.append(canvas)
    observer = new ResizeObserver(resize)
    observer.observe(host)
    visibility = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      syncPlayback()
    })
    visibility.observe(footer)
    const options = { signal }
    document.addEventListener(
      'scroll',
      () => {
        scrolling = true
      },
      { signal, passive: true },
    )
    footer.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerType !== 'mouse' || reducedMotion.matches) return
        const rect = host.getBoundingClientRect()
        targetX = ((event.clientX - rect.left) * 2) / width - 1
        targetY = 1 - ((event.clientY - rect.top) * 2) / height
      },
      options,
    )
    footer.addEventListener(
      'pointerleave',
      () => {
        targetX = targetY = 0
      },
      options,
    )
    window.addEventListener('blur', syncPlayback, options)
    document.addEventListener('visibilitychange', syncPlayback, options)
    reducedMotion.addEventListener('change', syncPlayback, options)
    signal.addEventListener('abort', dispose, { once: true })
    canvas.addEventListener(
      'webglcontextlost',
      () => {
        canvas.style.visibility = 'hidden'
        syncPlayback()
        sky.style.removeProperty('clip-path')
        signature.style.removeProperty('transform')
      },
      options,
    )
    canvas.addEventListener(
      'webglcontextrestored',
      () => {
        canvas.style.removeProperty('visibility')
        syncPlayback()
      },
      options,
    )
  } catch (error) {
    dispose()
    throw error
  }
}
