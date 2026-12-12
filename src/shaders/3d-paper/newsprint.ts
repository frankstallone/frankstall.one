import {
  CanvasTexture,
  DoubleSide,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  WebGLRenderer,
} from 'three'
import { afterPaint } from '../../lib/scene-frame'
import vertexShader from './newsprint-vertex.glsl?raw'
import fragmentShader from './newsprint-fragment.glsl?raw'

type Story = { title: string; copy: string }

function makeFiberTexture() {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 256
  const ctx = tile.getContext('2d')!
  const pixels = ctx.createImageData(tile.width, tile.height)
  let seed = 7
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }

  // Pulp clumps in the sieve before the sheet dries. Sample the same
  // seamless random field at several scales so formation survives zooming out.
  const cells = Float32Array.from({ length: 64 * 64 }, () => random() - 0.5)
  const formation = (x: number, y: number, scale: number) => {
    const col = Math.floor(x / scale)
    const row = Math.floor(y / scale)
    const fx = (x % scale) / scale
    const fy = (y % scale) / scale
    const period = tile.width / scale
    const at = (dx: number, dy: number) =>
      cells[((row + dy) % period) * 64 + ((col + dx) % period)]
    return (
      (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) +
      (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy
    )
  }
  for (let y = 0; y < tile.height; y++) {
    for (let x = 0; x < tile.width; x++) {
      const i = (y * tile.width + x) * 4
      const grain =
        (random() - 0.5) * 18 + formation(x, y, 8) * 7 + formation(x, y, 32) * 7
      pixels.data[i] = 206 + grain
      pixels.data[i + 1] = 195 + grain
      pixels.data[i + 2] = 189 + grain
      pixels.data[i + 3] = 255
    }
  }
  ctx.putImageData(pixels, 0, 0)
  for (let i = 0; i < 1700; i++) {
    const x = random() * tile.width
    const y = random() * tile.height
    ctx.strokeStyle = i % 2 ? 'rgba(58,45,41,.14)' : 'rgba(255,251,239,.25)'
    ctx.lineWidth = 0.55 + random() * 0.5
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + random() * 5 - 2, y + random() * 3 - 1)
    ctx.stroke()
  }
  const texture = new CanvasTexture(tile)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = texture.wrapT = RepeatWrapping
  return texture
}

// A second impression seen through the stock. The words come from the public
// articles on the front. Form values never enter a texture.
function makeVersoTexture(stories: Story[], fontFamily: string) {
  const tile = document.createElement('canvas')
  tile.width = 600
  tile.height = 1000
  const ctx = tile.getContext('2d')!
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, tile.width, tile.height)
  ctx.translate(tile.width, 0)
  ctx.scale(-1, 1)
  ctx.fillStyle = '#222'
  for (const [index, story] of stories.entries()) {
    const x = 16 + 290 * index
    for (const y of [52 + index * 235, 690 - index * 117]) {
      ctx.fillRect(x, y, 253, 1)
      ctx.font = `bold 18px ${fontFamily}`
      ctx.fillText(story.title, x, y + 23, 253)
      ctx.font = `12px ${fontFamily}`
      let line = ''
      let baseline = y + 44
      for (const word of story.copy.split(/\s+/)) {
        const next = line + word + ' '
        if (ctx.measureText(next).width > 250) {
          ctx.fillText(line, x, baseline)
          line = ''
          baseline += 14
        }
        line += word + ' '
      }
      ctx.fillText(line, x, baseline)
    }
  }
  const texture = new CanvasTexture(tile)
  texture.wrapS = texture.wrapT = RepeatWrapping
  return texture
}

export async function mountNewsprint(
  canvas: HTMLCanvasElement,
  stories: Story[],
) {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'low-power',
  })
  // If the first scroll also starts the road, opening this context can
  // block on its texture upload. Build the paper in the following frame.
  await afterPaint()
  const scene = new Scene()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 10)
  camera.position.z = 4

  const fiber = makeFiberTexture()
  const verso = makeVersoTexture(stories, getComputedStyle(canvas).fontFamily)
  const uniforms = {
    uFiber: { value: fiber },
    uVerso: { value: verso },
    uTime: { value: 0 },
    uAmp: { value: 0.42 },
    uCornerLift: { value: 0 },
    uFold: { value: new Vector2() },
    uSize: { value: new Vector2(2, 2) },
  }
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    side: DoubleSide,
  })
  const geometry = new PlaneGeometry(2, 2, 96, 104)
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  scene.add(mesh)

  let paintedProgress = NaN
  let paintedLift = NaN

  function resize(foldOffset: number) {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    renderer.setDrawingBufferSize(
      width,
      height,
      Math.min(
        window.devicePixelRatio || 1,
        1.5,
        3072 / Math.max(width, height),
        Math.sqrt(3000000 / (width * height)),
      ),
    )
    const aspect = width / height
    camera.left = -aspect
    camera.right = aspect
    camera.updateProjectionMatrix()
    // Give the curved outer edges 14 CSS pixels of clearance at each end.
    uniforms.uSize.value.set(2 * aspect, 2 - 56 / height)
    uniforms.uFold.value.set(foldOffset, height)
    paintedProgress = NaN
  }

  function paint(progress: number, cornerLift: number) {
    // A slow change of phase while the sheet enters. Reading and typing leave
    // the page at rest, and the horizontal type never moves with the curl.
    if (progress === paintedProgress && cornerLift === paintedLift) return
    paintedProgress = progress
    paintedLift = cornerLift
    uniforms.uTime.value = progress * 0.72
    const wind = (1 - progress) ** 2
    uniforms.uAmp.value = 0.42 + 0.26 * wind
    uniforms.uCornerLift.value = cornerLift + 0.78 * wind
    renderer.render(scene, camera)
  }

  function dispose() {
    geometry.dispose()
    material.dispose()
    fiber.dispose()
    verso.dispose()
    renderer.dispose()
  }

  // Compile while the paper is still below the viewport. Otherwise the
  // first draw synchronously waits for the driver to finish the program.
  try {
    await afterPaint()
    await renderer.compileAsync(scene, camera)
    renderer.initTexture(fiber)
    renderer.initTexture(verso)
  } catch (error) {
    dispose()
    throw error
  }

  return { resize, paint, dispose }
}
