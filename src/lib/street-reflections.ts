import {
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  WebGLRenderer,
} from 'three'

// The static plate remains visible through the transparent canvas. Sample only
// the wet center of the road, where the reflected sky breaks across puddles.
const fragmentShader = `
  uniform sampler2D plate;
  uniform vec2 crop, texel;
  uniform float seconds, portrait;
  varying vec2 viewUV;
  void main() {
    vec2 uv = (viewUV - 0.5) * crop + 0.5;
    float depth = 1.0 - uv.y;
    float curb = mix(0.50, 0.54, portrait)
      + abs(uv.x - 0.50) * mix(0.33, 0.12, portrait);
    float road = smoothstep(curb + 0.025, curb + 0.16, depth);
    if (road < 0.001) discard;
    vec3 base = texture2D(plate, uv).rgb;
    float glint = smoothstep(0.012, 0.17, dot(base, vec3(0.23, 0.65, 0.12)));
    float a = uv.y * 250.0 + 1.6 * sin(uv.x * 51.0) + seconds * 1.12;
    float b = uv.y * 113.0 - uv.x * 47.0 - seconds * 0.73;
    vec2 wave = vec2(sin(a) + 0.5 * sin(b), 0.5 * cos(b));
    vec3 light = texture2D(plate, uv + wave * texel * 2.1 * road).rgb;
    gl_FragColor = vec4(light * (1.0 + 0.028 * sin(a + b)), road * glint * 0.79);
    #include <colorspace_fragment>
  }`

export async function createStreetReflections(
  host: HTMLElement,
  portrait: boolean,
) {
  const texture = await new TextureLoader().loadAsync(
    portrait
      ? '/media/skyway/street-portrait.webp'
      : '/media/skyway/street.webp',
  )
  texture.colorSpace = SRGBColorSpace
  const canvas = document.createElement('canvas')
  let renderer: WebGLRenderer
  try {
    renderer = new WebGLRenderer({
      canvas,
      alpha: true,
      powerPreference: 'low-power',
    })
  } catch (error) {
    texture.dispose()
    throw error
  }

  const { width, height } = texture.image
  const material = new ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      plate: { value: texture },
      crop: { value: new Vector2() },
      texel: { value: new Vector2(1 / width, 1 / height) },
      seconds: { value: 0 },
      portrait: { value: Number(portrait) },
    },
    vertexShader: `varying vec2 viewUV;
      void main() { viewUV = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader,
  })
  const geometry = new PlaneGeometry(2, 2)
  const scene = new Scene()
  scene.add(new Mesh(geometry, material))
  const camera = new OrthographicCamera()
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight
    if (!w || !h) return
    const ratio = w / h / (width / height)
    material.uniforms.crop.value.set(Math.min(1, ratio), Math.min(1, 1 / ratio))
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1, 1600 / w))
    renderer.setSize(w, h, false)
  }
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  host.append(canvas)
  let frame = 0,
    previous = 0
  function paint(time: number) {
    frame = requestAnimationFrame(paint)
    if (time - previous < 1000 / 24) return
    material.uniforms.seconds.value += Math.min((time - previous) / 1000, 0.1)
    previous = time
    renderer.render(scene, camera)
  }
  return {
    setActive(active: boolean) {
      if (active && !frame) {
        previous = performance.now()
        frame = requestAnimationFrame(paint)
      } else if (!active) {
        cancelAnimationFrame(frame)
        frame = 0
      }
    },
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      geometry.dispose()
      material.dispose()
      texture.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}
