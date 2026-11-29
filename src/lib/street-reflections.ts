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

// The tree and the wet road belong to the same photograph. Moving their
// original pixels keeps both registered as the camera descends to the street.
const fragmentShader = `
  uniform sampler2D plate;
  uniform vec2 crop;
  uniform float seconds;
  varying vec2 viewUV;
  const vec2 streetSize = vec2(1600., 900.);
  float crown(vec2 point, vec2 center, vec2 radius) {
    return 1. - smoothstep(.72, 1., length((point-center)/radius));
  }
  vec2 leafDrift(vec2 uv) {
    // Positions use the original street photograph's top-left pixel grid.
    vec2 p = vec2(uv.x, 1.-uv.y) * streetSize;
    vec2 drift = vec2(0.);
    if (p.x > 235. && p.x < 540. && p.y > 105. && p.y < 397.) {
      float leaves = max(
        max(crown(p, vec2(317.,174.), vec2(72.,61.)), crown(p, vec2(402.,222.), vec2(81.,50.))),
        max(crown(p, vec2(432.,279.), vec2(90.,57.)), crown(p, vec2(448.,345.), vec2(86.,55.)))
      );
      // The roof is in front of the branches. Pin its cornice and the trunk.
      leaves *= smoothstep(0.,9., max(p.x-312., .68*p.x+20.-p.y))
              * (1.-smoothstep(368.,393.,p.y));
      float gust = sin(seconds*1.03-.003*p.x) + .39*sin(seconds*1.72-.008*p.y);
      float flutter = sin(seconds*2.8+.054*p.x-.043*p.y);
      drift = leaves * vec2((448.-p.y)*.025*gust + 1.4*flutter,
                            (p.x-290.)*.012*gust + .85*flutter);
    } else if (p.y > 422. && p.y < 464. &&
               ((p.x > 609. && p.x < 669.) || (p.x > 912. && p.x < 962.))) {
      // On phones these two street trees frame the distant end of the lane.
      bool byStorefront = p.x < 700.;
      vec2 center = byStorefront ? vec2(638.,449.) : vec2(937.,441.);
      vec2 radius = byStorefront ? vec2(29.,25.) : vec2(23.,18.);
      float foot = byStorefront ? 463. : 456.;
      float leaves = crown(p, center, radius) * (1.-smoothstep(foot-8.,foot,p.y));
      if (byStorefront)
        leaves *= smoothstep(0.,3., max(p.x-628., .55*p.x+99.-p.y));
      float sway = sin(seconds*1.07 - (byStorefront ? 1.4 : .6)) + .3*sin(seconds*2.1);
      drift = leaves * vec2((foot-p.y)*.095*sway, .36*sin(seconds*2.7+p.x*.24));
    }
    return drift * vec2(1.,-1.) / streetSize;
  }
  void main() {
    vec2 uv = (viewUV - 0.5) * crop + 0.5;
    float depth = 1.0 - uv.y;
    float curb = 0.50 + abs(uv.x - 0.50) * 0.33;
    float road = smoothstep(curb + 0.025, curb + 0.16, depth);
    if (road < .001) {
      vec2 drift = leafDrift(uv) * smoothstep(0.,1.2,seconds);
      if (dot(drift,drift) < 1.e-12) discard;
      gl_FragColor = vec4(texture2D(plate, uv-drift).rgb, 1.);
      #include <colorspace_fragment>
      return;
    }
    vec3 base = texture2D(plate, uv).rgb;
    float glint = smoothstep(0.012, 0.17, dot(base, vec3(0.23, 0.65, 0.12)));
    float a = uv.y * 250.0 + 1.6 * sin(uv.x * 51.0) + seconds * 1.12;
    float b = uv.y * 113.0 - uv.x * 47.0 - seconds * 0.73;
    vec2 wave = vec2(sin(a) + 0.5 * sin(b), 0.5 * cos(b));
    vec3 light = texture2D(plate, uv + wave * 2.1 * road / streetSize).rgb;
    gl_FragColor = vec4(light * (1.0 + 0.028 * sin(a + b)), road * glint * 0.79);
    #include <colorspace_fragment>
  }`

export async function createStreetReflections(host: HTMLElement) {
  const texture = await new TextureLoader().loadAsync(
    '/media/skyway/street.webp',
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
      seconds: { value: 0 },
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
    // Render the foliage at the displayed photograph's available detail.
    renderer.setPixelRatio(
      Math.min(devicePixelRatio, (width * material.uniforms.crop.value.x) / w),
    )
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
