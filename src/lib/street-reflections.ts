import {
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector2,
  WebGLRenderer,
} from 'three'
import { createStreetLightRays } from './street-light-rays'
import { createStreetTrees } from './street-trees'
import { afterPaint } from './scene-frame'

const streetWidth = 1600
const streetHeight = 900
// The partial street-tree-plate texture uses the same photograph coordinates.
const cleanPlate = { left: 228, top: 112, width: 746, height: 360 }

const roadFragment = `
  uniform sampler2D plate;
  uniform vec2 crop;
  uniform vec2 streetSize;
  uniform float seconds;
  varying vec2 viewUV;

  void main() {
    vec2 uv = (viewUV - 0.5) * crop + 0.5;
    float depth = 1.0 - uv.y;
    float curb = 0.50 + abs(uv.x - 0.50) * 0.33;
    float road = smoothstep(curb + 0.025, curb + 0.16, depth);
    if (road < .001) discard;
    vec3 base = texture2D(plate, uv).rgb;
    float glint = smoothstep(0.012, 0.17, dot(base, vec3(0.23, 0.65, 0.12)));
    float a = uv.y * 250.0 + 1.6 * sin(uv.x * 51.0) + seconds * 1.12;
    float b = uv.y * 113.0 - uv.x * 47.0 - seconds * 0.73;
    vec2 wave = vec2(sin(a) + 0.5 * sin(b), 0.5 * cos(b));
    vec3 light = texture2D(plate, uv + wave * 2.1 * road / streetSize).rgb;
    gl_FragColor = vec4(light * (1.0 + 0.028 * sin(a + b)), road * glint * 0.79);
    #include <colorspace_fragment>
  }`

// The foreground brickwork and curb stay in the photograph. Trace their
// edges in depth so the branches can pass behind them as they move.
const occlusionPaths = [
  [
    [210, 163],
    [310, 233],
    [309, 248],
    [302, 259],
    [295, 285],
    [293, 312],
    [287, 331],
    [282, 448],
    [210, 461],
  ],
  [
    [210, 453],
    [282, 448],
    [345, 450],
    [429, 452],
    [497, 457],
    [627, 462],
    [940, 459],
    [980, 461],
    [980, 485],
    [210, 485],
  ],
  [
    [589, 421],
    [625, 440],
    [630, 461],
    [589, 464],
  ],
]

// The wide plate has a matching clean patch and surveyed tree positions.
// The closer portrait plate already contains the complete row of storefronts.
async function addCanopy(scene: Scene) {
  const patchTexture = await new TextureLoader().loadAsync(
    '/media/skyway/street-tree-plate.webp',
  )
  patchTexture.colorSpace = SRGBColorSpace
  const patch = new Mesh(
    new PlaneGeometry(cleanPlate.width, cleanPlate.height),
    new MeshBasicMaterial({
      map: patchTexture,
      transparent: true,
      depthWrite: false,
    }),
  )
  patch.position.set(
    cleanPlate.left + cleanPlate.width / 2,
    -(cleanPlate.top + cleanPlate.height / 2),
    -100,
  )
  scene.add(patch)

  const depth = new MeshBasicMaterial({ colorWrite: false })
  const occluders = occlusionPaths.map((path) => {
    const shape = new Shape(path.map(([x, y]) => new Vector2(x, -y)))
    const mesh = new Mesh(new ShapeGeometry(shape), depth)
    mesh.position.z = 100
    mesh.renderOrder = -1
    scene.add(mesh)
    return mesh
  })

  await afterPaint()
  const trees = createStreetTrees()
  await afterPaint()
  const fill = new HemisphereLight(0xa9c9eb, 0x5d4432, 0.65)
  const dusk = new DirectionalLight(0xffc088, 2.3)
  dusk.position.set(540, -220, 210)
  dusk.target.position.set(340, -280, 0)
  const rays = createStreetLightRays(trees.foreground, dusk)
  scene.add(trees.group, fill, dusk, dusk.target, rays.mesh)

  return {
    trees,
    rays,
    dispose() {
      for (const occluder of occluders) occluder.geometry.dispose()
      depth.dispose()
      rays.dispose()
      trees.dispose()
      patch.geometry.dispose()
      patch.material.dispose()
      patchTexture.dispose()
    },
  }
}

export async function createStreetReflections(
  host: HTMLElement,
  plate: HTMLImageElement,
) {
  await plate.decode()
  const portrait = plate.naturalWidth < plate.naturalHeight
  const scene = new Scene()
  const camera = new OrthographicCamera(
    0,
    streetWidth,
    0,
    -streetHeight,
    1,
    420,
  )
  camera.position.z = 200
  const canvas = document.createElement('canvas')
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: !portrait,
    powerPreference: 'low-power',
  })
  await afterPaint()
  const canopy = portrait
    ? undefined
    : await addCanopy(scene).catch((error) => {
        renderer.dispose()
        throw error
      })
  const texture = new Texture(plate)
  texture.needsUpdate = true
  texture.colorSpace = SRGBColorSpace
  const crop = new Vector2()
  const clock = { value: 0 }
  const road = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        plate: { value: texture },
        crop: { value: crop },
        seconds: clock,
        streetSize: {
          value: new Vector2(plate.naturalWidth, plate.naturalHeight),
        },
      },
      vertexShader: `varying vec2 viewUV;
        void main() { viewUV = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: roadFragment,
    }),
  )
  road.frustumCulled = false
  road.renderOrder = 1
  scene.add(road)

  function resize() {
    const w = host.clientWidth
    const h = host.clientHeight
    if (!w || !h) return
    const ratio = (w * plate.naturalHeight) / (h * plate.naturalWidth)
    crop.set(Math.min(1, ratio), Math.min(1, 1 / ratio))
    // Match the CSS background's center-cover crop on landscape and portrait.
    camera.left = ((1 - crop.x) * streetWidth) / 2
    camera.right = streetWidth - camera.left
    camera.top = ((crop.y - 1) * streetHeight) / 2
    camera.bottom = -streetHeight - camera.top
    camera.updateProjectionMatrix()
    renderer.setDrawingBufferSize(
      w,
      h,
      Math.min(devicePixelRatio, 1.5, (plate.naturalWidth * crop.x) / w),
    )
  }
  renderer.initTexture(texture)
  await afterPaint()
  await renderer.compileAsync(scene, camera)
  let active = false
  let frame = 0
  let previous = 0
  let gustEnd = 0

  function paint(time: number) {
    frame = time < gustEnd ? requestAnimationFrame(paint) : 0
    if (time - previous < 1000 / 30 - 0.5) return
    // Let the last gust die down as the reader comes to rest.
    const wind = Math.min(1, Math.max(0, (gustEnd - time) / 600))
    clock.value += Math.min((time - previous) / 1000, 0.1) * wind
    previous = time
    canopy?.trees.update(clock.value)
    canopy?.rays.capture(renderer, scene, camera)
    renderer.render(scene, camera)
    if (!canvas.isConnected) host.append(canvas)
  }

  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
  }

  function start() {
    if (!active) return
    gustEnd = performance.now() + 780
    if (frame || renderer.getContext().isContextLost()) return
    previous = performance.now() - 1000 / 32
    frame = requestAnimationFrame(paint)
  }

  const observer = new ResizeObserver(() => {
    resize()
    start()
  })
  observer.observe(host)
  resize()
  window.addEventListener('scroll', start, { passive: true })
  canvas.addEventListener('webglcontextlost', () => {
    stop()
    canvas.remove()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    if (active) start()
  })

  return {
    setActive(wanted: boolean) {
      active = wanted
      if (active) start()
      else stop()
    },
    dispose() {
      stop()
      observer.disconnect()
      active = false
      window.removeEventListener('scroll', start)
      canopy?.dispose()
      road.geometry.dispose()
      road.material.dispose()
      texture.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}
