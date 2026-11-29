import {
  LinearFilter,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector4,
  WebGLRenderer,
} from 'three'
import { createSkywayFlight } from './skyway-flight'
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

// The atlas pairs restored sky with a cutout whose alpha encodes surface depth.
export async function createBeaconView(
  host: HTMLElement,
  portrait: boolean,
): Promise<BeaconView> {
  const photo = host.querySelector('picture img') as HTMLImageElement
  const sign = host.querySelector<HTMLImageElement>('.skyway-gateway')!
  const size = portrait ? 'portrait' : 'wide'
  await Promise.all([photo.decode(), sign.decode()])
  const [atlasImage, maskImage, plateImage] = await Promise.all([
    loadImage(`/media/skyway/beacon-${size}-relief.webp`),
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
  const texture = new Texture(atlasImage)
  texture.generateMipmaps = false
  texture.minFilter = LinearFilter
  const photograph = new Texture(plateImage)
  const windMask = new Texture(maskImage)
  texture.colorSpace = photograph.colorSpace = SRGBColorSpace
  texture.needsUpdate = photograph.needsUpdate = windMask.needsUpdate = true
  const { width, height } = maskImage
  const button = host.querySelector('button')!
  const box = button.getBoundingClientRect()
  const plane = host.getBoundingClientRect()
  const patch = new Vector4(
    (box.left - plane.left) / plane.width,
    (plane.bottom - box.bottom) / plane.height,
    box.width / plane.width,
    box.height / plane.height,
  )
  const scene = new Scene()
  const camera = new OrthographicCamera(0, width, height, 0, 1, width * 4)
  camera.position.z = width * 2
  const air = new ShaderMaterial({
    uniforms: {
      photo: { value: photograph },
      windMask: { value: windMask },
      atlas: { value: texture },
      skyRegion: { value: patch },
      artSize: { value: new Vector2(width, height) },
      seconds: { value: 0 },
    },
    vertexShader: `varying vec2 artUV;
      void main(){ artUV=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: windFragment,
  })
  const background = new Mesh(new PlaneGeometry(width, height), air)
  background.position.set(width / 2, height / 2, -width)
  const lampWidth = width * patch.z
  const lamp = new PlaneGeometry(lampWidth, height * patch.w, 100, 100)
  const samples = document.createElement('canvas')
  samples.width = samples.height = 101
  const ctx = samples.getContext('2d')!
  const half = atlasImage.width / 2
  ctx.drawImage(atlasImage, half, 0, half, atlasImage.height, 0, 0, 101, 101)
  const pixels = ctx.getImageData(0, 0, 101, 101).data
  const { position, uv } = lamp.attributes
  for (let i = 0; i < position.count; i++) {
    position.setZ(i, (pixels[i * 4 + 3] / 255 - 0.4) * lampWidth * 0.26)
    uv.setX(i, (half + 0.5 + uv.getX(i) * (half - 1)) / atlasImage.width)
  }
  const material = new MeshBasicMaterial({ map: texture, alphaTest: 0.08 })
  const beacon = new Mesh(lamp, material)
  const centerX = width * (patch.x + patch.z / 2)
  const centerY = height * (patch.y + patch.w / 2)
  const signTexture = new Texture(sign)
  signTexture.colorSpace = SRGBColorSpace
  signTexture.needsUpdate = true
  const gateway = new Mesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({
      map: signTexture,
      transparent: true,
      depthWrite: false,
    }),
  )
  const signCenter = new Vector2()
  scene.add(background, beacon, gateway)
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
      Math.min(window.devicePixelRatio, 2, 2048 / host.clientWidth),
    )
    renderer.setSize(host.clientWidth, host.clientHeight, false)
    // Read the responsive art direction from the visible fallback's layout.
    const plane = host.getBoundingClientRect()
    const box = sign.getBoundingClientRect()
    gateway.scale.set(
      (box.width / plane.width) * width,
      (box.height / plane.height) * height,
      1,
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
  function sway(mesh: Mesh, x: number, y: number, z: number, response: number) {
    const phase = (x / width) * 4 + (y / height) * 2.5
    const gust =
      Math.sin(elapsed * 0.76 - phase) +
      0.36 * Math.sin(elapsed * 1.13 - phase * 1.7)
    const strength = MathUtils.smoothstep(elapsed, 0, 1.5) * response
    mesh.position.set(
      x + strength * 3.5 * gust,
      y + strength * 1.15 * Math.sin(elapsed * 0.92 - phase),
      z,
    )
    mesh.rotation.z = strength * 0.016 * gust
  }
  function draw(now: number) {
    frame = requestAnimationFrame(draw)
    if (now - previous < 1000 / 32) return
    const dt = Math.min((now - previous) / 1000, 0.1)
    previous = now
    elapsed += dt
    air.uniforms.seconds.value = elapsed
    sway(beacon, centerX, centerY, 0, 1)
    // The heavier sign responds to the same wind with a shorter excursion.
    sway(gateway, signCenter.x, signCenter.y, -lampWidth, 0.55)
    const ease = 1 - Math.exp(-dt / 0.065)
    beacon.rotation.y += (targetX - beacon.rotation.y) * ease
    beacon.rotation.x += (targetY - beacon.rotation.x) * ease
    flight?.update()
    renderer.render(scene, camera)
    if (!canvas.hasAttribute('data-gateway-ready'))
      canvas.dataset.gatewayReady = ''
  }
  return {
    aim(x, y) {
      targetX = x * 0.34
      targetY = y * 0.18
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
      lamp.dispose()
      material.dispose()
      gateway.geometry.dispose()
      gateway.material.dispose()
      signTexture.dispose()
      windMask.dispose()
      photograph.dispose()
      texture.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}
