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
import { createSkywayFlight } from './skyway-flight'
import { createGatewayRelief, gatewaySize } from './skyway-gateway'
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
  const size = portrait ? 'portrait' : 'wide'
  await Promise.all([photo.decode(), sign.decode()])
  const [maskImage, plateImage] = await Promise.all([
    loadImage(`/media/skyway/breeze-${size}.png`),
    loadImage(photo.currentSrc),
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
  photograph.colorSpace = SRGBColorSpace
  photograph.needsUpdate = windMask.needsUpdate = true
  const { width, height } = maskImage
  const scene = new Scene()
  const camera = new OrthographicCamera(0, width, height, 0, 1, width * 4)
  camera.position.z = width * 2
  const air = new ShaderMaterial({
    uniforms: {
      photo: { value: photograph },
      windMask: { value: windMask },
      artSize: { value: new Vector2(width, height) },
      seconds: { value: 0 },
    },
    vertexShader: `varying vec2 artUV;
      void main(){ artUV=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: windFragment,
  })
  const background = new Mesh(new PlaneGeometry(width, height), air)
  background.position.set(width / 2, height / 2, -width)
  const relief = createGatewayRelief(sign)
  const gateway = relief.mesh
  const signCenter = new Vector2()
  scene.add(background, gateway)
  let disposed = false
  let flight: Awaited<ReturnType<typeof createSkywayFlight>> | undefined
  void createSkywayFlight(host, portrait)
    .then((ready) => {
      if (disposed) return ready.dispose()
      flight = ready
      scene.add(ready.car)
      host.dataset.flightReady = ''
    })
    .catch(() => {
      // The photographed flyover remains available if the mesh cannot load.
    })
  canvas.setAttribute('aria-hidden', 'true')
  photo.parentElement!.after(canvas)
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
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  // A shorter viewport can recrop a fixed-width plane without resizing it.
  window.addEventListener('resize', resize)
  let targetX = 0,
    targetY = 0
  let frame = 0,
    previous = 0,
    elapsed = 0
  function draw(now: number) {
    frame = requestAnimationFrame(draw)
    if (now - previous < 1000 / 32) return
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
    relief.signal.value +=
      ((button.hasAttribute('data-signal') ? 1 : 0) - relief.signal.value) *
      ease
    flight?.update()
    renderer.render(scene, camera)
    if (!canvas.hasAttribute('data-gateway-ready'))
      canvas.dataset.gatewayReady = ''
  }
  return {
    aim(x, y) {
      targetX = x * 0.23
      targetY = -y * 0.14
    },
    setActive(active) {
      if (active && !frame) {
        previous = performance.now() - 32
        frame = requestAnimationFrame(draw)
      }
      if (!active) {
        cancelAnimationFrame(frame)
        frame = 0
      }
    },
    dispose() {
      disposed = true
      if (flight) {
        delete host.dataset.flightReady
        flight.dispose()
      }
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('resize', resize)
      background.geometry.dispose()
      air.dispose()
      relief.dispose()
      windMask.dispose()
      photograph.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}
