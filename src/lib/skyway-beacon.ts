import {
  MathUtils,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  Vector2,
  WebGLRenderer,
} from 'three'
import { createSkywayJump } from './skyway-jump'
import { flashSeconds } from './skyway-lanes'
import { createSkywayFlight } from './skyway-flight'
import { createGatewayModel, gatewaySize } from './skyway-gateway'
import { windFragment } from './skyway-wind'

export type BeaconView = {
  aim: (x: number, y: number) => void
  setActive: (active: boolean) => void
  dispose: () => void
}

async function loadImage(url: string) {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}

export async function createBeaconView(
  host: HTMLElement,
  portrait: boolean,
): Promise<BeaconView> {
  const photo = host.querySelector('picture img') as HTMLImageElement
  const button = host.querySelector<HTMLButtonElement>('.skyway-gateway')!
  const sign = button.querySelector('img')!
  const flash = host
    .closest('.home-hero')!
    .querySelector<HTMLElement>('.skyway-flash')!
  const timeline = host.querySelector('.skyway-headlights')!.getAnimations()[0]
  const delay = timeline?.effect?.getTiming().delay ?? 0
  const size = portrait ? 'portrait' : 'wide'
  await Promise.all([photo.decode(), sign.decode()])
  const [maskImage, plateImage, fuelImage] = await Promise.all([
    loadImage(`/media/skyway/breeze-${size}.png`),
    loadImage(photo.currentSrc),
    loadImage('/media/skyway/tire-fire.webp'),
  ])
  const canvas = document.createElement('canvas')
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  })
  const photograph = new Texture(plateImage)
  const windMask = new Texture(maskImage)
  const fuelMap = new Texture(fuelImage)
  fuelMap.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  photograph.colorSpace = SRGBColorSpace
  photograph.needsUpdate = windMask.needsUpdate = fuelMap.needsUpdate = true
  const { width, height } = maskImage
  const scene = new Scene()
  const camera = new OrthographicCamera(0, width, height, 0, 1, width * 4)
  camera.position.z = width * 2
  const air = new ShaderMaterial({
    uniforms: {
      photo: { value: photograph },
      windMask: { value: windMask },
      featherRoof: {
        value: getComputedStyle(photo.parentElement!).maskImage !== 'none',
      },
      artSize: { value: new Vector2(width, height) },
      seconds: { value: 0 },
    },
    vertexShader: `varying vec2 artUV;
      void main(){ artUV=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: windFragment,
    transparent: true,
    depthWrite: false,
  })
  const background = new Mesh(new PlaneGeometry(width, height), air)
  background.renderOrder = -2
  background.position.set(width / 2, height / 2, -width)
  const model = createGatewayModel(sign)
  const gateway = model.group
  const signCenter = new Vector2()
  const jump = createSkywayJump(portrait, width / height, photograph, fuelMap)
  scene.add(background, gateway, jump.corona, jump.mesh)
  let flight: ReturnType<typeof createSkywayFlight>
  let disposed = false
  // A window resize or a change of display can select a denser photograph.
  // Decode its file directly so Three gets real pixels, without srcset density correction.
  async function refreshPhotograph() {
    const url = photo.currentSrc
    if (!url || url === photograph.image.src) return
    const image = await loadImage(url).catch(() => undefined)
    if (!image || disposed || photo.currentSrc !== url) return
    photograph.dispose()
    photograph.image = image
    photograph.needsUpdate = true
  }
  function releaseScene() {
    disposed = true
    photo.removeEventListener('load', refreshPhotograph)
    flight?.dispose()
    jump.dispose()
    background.geometry.dispose()
    air.dispose()
    model.dispose()
    fuelMap.dispose()
    windMask.dispose()
    photograph.dispose()
    renderer.dispose()
  }
  // Compile the sky effects and the car's physical materials before takeoff.
  try {
    flight = createSkywayFlight(renderer, plateImage, portrait, width / height)
    renderer.initTexture(fuelMap)
    await renderer.compileAsync(scene, camera)
    await renderer.compileAsync(flight.scene, flight.camera)
  } catch (error) {
    releaseScene()
    throw error
  }
  renderer.autoClear = false
  photo.addEventListener('load', refreshPhotograph)
  void refreshPhotograph()
  canvas.setAttribute('aria-hidden', 'true')
  function resize() {
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, 2, 3072 / host.clientWidth),
    )
    renderer.setSize(host.clientWidth, host.clientHeight, false)
    // Read the responsive art direction from the visible fallback's layout.
    const plane = host.getBoundingClientRect()
    const box = button.getBoundingClientRect()
    const scale = ((box.width / plane.width) * width) / gatewaySize.width
    gateway.scale.set(
      scale,
      ((box.height / plane.height) * height) / gatewaySize.height,
      scale,
    )
    signCenter.set(
      ((box.left + box.width / 2 - plane.left) / plane.width) * width,
      ((plane.bottom - box.top - box.height / 2) / plane.height) * height,
    )
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  // A shorter viewport can recrop a fixed-width plane without resizing it.
  window.addEventListener('resize', resize)
  let targetX = 0,
    targetY = 0
  let frame = 0,
    previous = 0,
    elapsed = 0
  let lastExposure = 0
  function draw(now: number) {
    frame = requestAnimationFrame(draw)
    const milliseconds = Number(timeline?.currentTime ?? 0)
    const seconds = (milliseconds - delay) / 1000
    // The portrait route banks at its distant lamps. Draw the entire flyby
    // at display cadence, then ease back to the sky's idle frame rate.
    const inFlight = seconds >= 0 && seconds <= flashSeconds + 0.4
    if (!inFlight && now - previous < 1000 / 32) return
    const dt = Math.min((now - previous) / 1000, 0.1)
    previous = now
    elapsed += dt
    air.uniforms.seconds.value = elapsed
    const phase = (signCenter.x / width) * 4 + (signCenter.y / height) * 2.5
    const gust =
      Math.sin(elapsed * 0.76 - phase) +
      0.36 * Math.sin(elapsed * 1.13 - phase * 1.7)
    const strength = MathUtils.smoothstep(elapsed, 0, 1.5) * 0.55
    const ease = 1 - Math.exp(-dt / 0.09)
    gateway.rotation.y += (targetX - gateway.rotation.y) * ease
    gateway.rotation.x += (targetY - gateway.rotation.x) * ease
    gateway.rotation.z = strength * 0.016 * gust
    // Combine the wind with a short drift toward the pointer. The button stays
    // fixed while the artwork moves, so the hit target never chases the cursor.
    gateway.position.set(
      signCenter.x +
        strength * 3.5 * gust +
        gateway.rotation.y * gateway.scale.x * gatewaySize.width * 0.1,
      signCenter.y +
        strength * 1.15 * Math.sin(elapsed * 0.92 - phase) +
        gateway.rotation.x * gateway.scale.y * gatewaySize.height * 0.1,
      0,
    )
    model.signal.value +=
      ((button.hasAttribute('data-signal') ? 1 : 0) - model.signal.value) * ease
    flight.update(seconds)
    const exposure = jump.update(
      seconds,
      flight.car.visible ? flight.nose : undefined,
    )
    if (exposure !== lastExposure) {
      flash.style.opacity = String(exposure)
      lastExposure = exposure
    }
    renderer.clear()
    renderer.render(scene, camera)
    if (flight.car.visible) {
      // The model has meter units and a perspective lens. Start a fresh depth
      // buffer over the photograph so its nearer panels occlude the running gear.
      renderer.clearDepth()
      renderer.render(flight.scene, flight.camera)
    }
    if (!canvas.hasAttribute('data-gateway-ready'))
      canvas.dataset.gatewayReady = ''
  }
  return {
    aim(x, y) {
      targetX = x * 0.3
      targetY = -y * 0.17
    },
    setActive(active) {
      if (active && !canvas.isConnected) {
        photo.parentElement!.after(canvas)
        host.dataset.flightReady = ''
        resize()
      }
      if (active && !frame) {
        previous = performance.now() - 32
        frame = requestAnimationFrame(draw)
      }
      if (!active) {
        cancelAnimationFrame(frame)
        frame = 0
        lastExposure = 0
        flash.style.opacity = '0'
      }
    },
    dispose() {
      if (canvas.isConnected) {
        delete host.dataset.flightReady
        flash.style.removeProperty('opacity')
      }
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('resize', resize)
      releaseScene()
      canvas.remove()
    },
  }
}
