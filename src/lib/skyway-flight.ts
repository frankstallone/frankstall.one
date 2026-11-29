import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  MathUtils,
  Matrix3,
  Mesh,
  ShaderMaterial,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector4,
  type Texture,
} from 'three'
import { exitSeconds, sampleFlight, type FlightSample } from './skyway-lanes'

type Pair = [number, number, number, number]
type View = {
  tile: Pair
  lamps: Pair
  front: Pair
  rear: Pair
  /** Time interval over which the preceding viewing angle blends into this one. */
  enter?: [number, number]
}

// Each row marks the left and right ends of a physical feature in the view
// texture. The same mesh vertices therefore follow the fascia and both axles
// as the street-level camera sees progressively more of the undercarriage.
const firstChargedView = 3
const views: View[] = [
  {
    tile: [946, 1545, 518, 199],
    lamps: [0.05, 0.08, 0.28, 0.07],
    front: [0.2, 0.6, 0.48, 0.63],
    rear: [0.58, 0.87, 0.88, 0.89],
  },
  {
    tile: [1473, 1545, 560, 247],
    lamps: [0.19, 0.47, 0.81, 0.47],
    front: [0.07, 0.82, 0.93, 0.82],
    rear: [0.15, 0.95, 0.85, 0.95],
  },
  {
    tile: [945, 1803, 600, 238],
    lamps: [0.55, 0.34, 0.93, 0.4],
    front: [0.34, 0.77, 0.88, 0.82],
    rear: [0.08, 0.86, 0.57, 0.94],
  },
  {
    tile: [945, 902, 1090, 630],
    lamps: [0.54, 0.45, 0.84, 0.47],
    front: [0.386, 0.678, 0.78762, 0.67378],
    rear: [0.18033, 0.75094, 0.56975, 0.78042],
    enter: [2.48, 2.67],
  },
  {
    tile: [2, 2, 1148, 850],
    lamps: [0.568, 0.198, 0.833, 0.342],
    front: [0.39, 0.511, 0.75192, 0.64372],
    rear: [0.1405, 0.76471, 0.44918, 0.84691],
    enter: [2.67, 2.815],
  },
  {
    tile: [1156, 2, 745, 892],
    lamps: [0.572, 0.258, 0.838, 0.352],
    front: [0.452, 0.449, 0.79504, 0.57914],
    rear: [0.19486, 0.78512, 0.55083, 0.89417],
    enter: [2.9, 2.99],
  },
  {
    tile: [2, 869, 933, 1162],
    lamps: [0.486, 0.314, 0.725, 0.382],
    front: [0.378, 0.492, 0.71162, 0.60142],
    rear: [0.23822, 0.78986, 0.52224, 0.82006],
    enter: [3.015, 3.1],
  },
]

function featureGrid(view: View) {
  const result: number[] = []
  const rows: Pair[] = [
    [view.lamps[0], 0, view.lamps[2], 0],
    view.lamps,
    view.front,
    view.rear,
    [view.rear[0], 1, view.rear[2], 1],
  ]
  for (const [left, yLeft, right, yRight] of rows) {
    result.push(0, yLeft, left, yLeft, right, yRight, 1, yRight)
  }
  return result
}

function buildGeometry(first: View, second: View) {
  const geometry = new BufferGeometry()
  const grid = featureGrid(first)
  const vertices = []
  for (let i = 0; i < grid.length; i += 2)
    vertices.push(grid[i], grid[i + 1], 0)
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setAttribute(
    'uv',
    new Float32BufferAttribute(featureGrid(second), 2),
  )
  const indices = []
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) {
      const i = row * 4 + col
      indices.push(i, i + 4, i + 1, i + 1, i + 4, i + 5)
    }
  }
  geometry.setIndex(indices)
  return geometry
}

const vertexShader = `
  uniform mat3 placeA, placeB;
  uniform vec2 dimensions;
  uniform float blend;
  varying vec2 uvA, uvB, skyUV;
  void main() {
    uvA = position.xy;
    uvB = uv;
    vec2 a = (placeA * vec3(uvA, 1.)).xy;
    vec2 b = (placeB * vec3(uvB, 1.)).xy;
    vec2 photo = mix(a, b, blend);
    skyUV = vec2(photo.x, 1.-photo.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(dimensions * skyUV, 0., 1.);
  }`

const fragmentShader = `
  uniform sampler2D body, sky;
  uniform vec4 tileA, tileB, lampsA, lampsB;
  uniform float blend, charge, haze, seconds, chargedView;
  varying vec2 uvA, uvB, skyUV;
  vec4 surface(vec2 coords, vec4 tile) {
    vec2 p = tile.xy + coords * tile.zw;
    vec4 ink = texture2D(body, vec2(p.x, 1.-p.y));
    return vec4(ink.rgb * ink.a, ink.a);
  }
  float headlamps(vec2 coords, vec4 lamp) {
    // Keep the warm bulbs visible when the distant fascia is only a few pixels wide.
    vec2 width = max(vec2(.014,.025), fwidth(coords)*.85);
    vec2 a = (coords-lamp.xy)/width, b = (coords-lamp.zw)/width;
    return exp(-1.6*min(dot(a,a), dot(b,b)));
  }
  void main() {
    float bulbs = mix(headlamps(uvA, lampsA), headlamps(uvB, lampsB), blend);
    vec4 paint = mix(surface(uvA, tileA), surface(uvB, tileB), blend);
    if (paint.a < .012) discard;
    vec3 albedo = paint.rgb / paint.a;
    // Isolate blue emission from neutral steel, rubber, and warm headlamps.
    // Run the filament light along the chassis as the field charges.
    float blue = max(0., albedo.b - albedo.r);
    float electrical = smoothstep(.05,.38,blue) * chargedView;
    float pulse = .97 + .05 * sin(seconds*30. + mix(uvA.y, uvB.y, blend)*19.);
    albedo *= 1. - electrical * (1. - charge * pulse) * .88;
    paint.a *= 1. - (1.-charge) * chargedView * (1.-smoothstep(.55,.93,paint.a));
    vec3 reflected = texture2D(sky, clamp(skyUV + vec2(.04,.11), .01, .99)).rgb;
    float steel = smoothstep(.045,.32,albedo.r) * (1.-electrical);
    albedo += reflected * steel * .12;
    albedo = mix(albedo, reflected * .55 + vec3(.067,.09,.13), haze);
    albedo += vec3(.61,.42,.21)*bulbs*(1.-chargedView);
    gl_FragColor = vec4(albedo, paint.a);
    #include <colorspace_fragment>
  }`

function axleBasis(frontX: number, frontY: number, rear: Pair) {
  const x = (rear[0] + rear[2]) * 0.5
  const y = (rear[1] + rear[3]) * 0.5
  return new Matrix3().set(
    frontX - x,
    rear[2] - rear[0],
    x,
    frontY - y,
    rear[3] - rear[1],
    y,
    0,
    0,
    1,
  )
}

export async function createSkywayFlight(
  portrait: boolean,
  width: number,
  height: number,
  sky: Texture,
) {
  const body = await new TextureLoader().loadAsync(
    '/media/skyway/delorean-views.webp',
  )
  body.colorSpace = SRGBColorSpace
  const tiles = views.map(({ tile: [x, y, w, h] }) =>
    new Vector4(x + 0.5, y + 0.5, w - 1, h - 1).divideScalar(2048),
  )
  const lamps = views.map((view) => new Vector4(...view.lamps))
  const registrations = views.map(({ front, rear }) =>
    axleBasis(
      (front[0] + front[2]) * 0.5,
      (front[1] + front[3]) * 0.5,
      rear,
    ).invert(),
  )
  const geometry = views
    .slice(1)
    .map((view, i) => buildGeometry(views[i], view))
  const uniforms = {
    body: { value: body },
    sky: { value: sky },
    dimensions: { value: new Vector2(width, height) },
    placeA: { value: new Matrix3() },
    placeB: { value: new Matrix3() },
    tileA: { value: tiles[0] },
    tileB: { value: tiles[1] },
    lampsA: { value: lamps[0] },
    lampsB: { value: lamps[1] },
    blend: { value: 0 },
    charge: { value: 0 },
    haze: { value: 0 },
    seconds: { value: 0 },
    chargedView: { value: 0 },
  }
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
  })
  // The vertex shader projects both camera views directly onto the sky plate.
  const car = new Mesh(geometry[0], material)
  car.position.z = width * 0.5
  car.renderOrder = 2
  car.frustumCulled = false
  car.visible = false
  material.forceSinglePass = true

  const worldAxles = new Matrix3()
  function place(
    index: number,
    frame: FlightSample,
    seconds: number,
    matrix: Matrix3,
  ) {
    const view = views[index]
    if (index > firstChargedView) {
      matrix.multiplyMatrices(worldAxles, registrations[index])
      return
    }
    // The three-quarter view still shows the roof and the front of the car.
    // Keep its natural proportions as the projected axle spacing compresses.
    const onset = index === firstChargedView
    const pivot = onset ? frame.rear : frame.center
    const u = onset ? (view.rear[0] + view.rear[2]) * 0.5 : 0.5
    const v = onset ? (view.rear[1] + view.rear[3]) * 0.5 : 0.5
    const angle = onset
      ? -0.145 * MathUtils.smoothstep(seconds, 2.5, 2.68)
      : frame.bank
    // The onset texture includes an optical halo outside its steel silhouette.
    const w = frame.width / (onset ? 0.7385 : 1)
    const h = (w * view.tile[3]) / view.tile[2]
    const cos = Math.cos(angle),
      sin = Math.sin(angle)
    const ax = w * cos,
      ay = (w * sin * width) / height
    const bx = -h * sin,
      by = (h * cos * width) / height
    matrix.set(
      ax,
      bx,
      pivot[0] - ax * u - bx * v,
      ay,
      by,
      pivot[1] - ay * u - by * v,
      0,
      0,
      1,
    )
  }

  return {
    car,
    update(seconds: number, sample?: FlightSample) {
      car.visible = seconds >= 0 && seconds < exitSeconds
      if (!car.visible) return
      const frame = sample ?? sampleFlight(portrait, seconds)
      const [[lx, ly], [rx, ry]] = frame.wheels
      worldAxles.set(
        frame.front[0] - frame.rear[0],
        rx - lx,
        frame.rear[0],
        frame.front[1] - frame.rear[1],
        ry - ly,
        frame.rear[1],
        0,
        0,
        1,
      )
      // On the two plates the bend is in a different place. Let the yaw
      // determine when the nose sweeps through the head-on view.
      const angle = Math.min(2, frame.turn * 2.06)
      let i = Math.min(1, Math.floor(angle))
      let blend = angle - i
      for (let j = firstChargedView; j < views.length; j++) {
        const [start, end] = views[j].enter!
        if (seconds < start) break
        i = j - 1
        blend = MathUtils.smoothstep(seconds, start, end)
      }
      car.geometry = geometry[i]
      place(i, frame, seconds, uniforms.placeA.value)
      place(i + 1, frame, seconds, uniforms.placeB.value)
      uniforms.tileA.value = tiles[i]
      uniforms.tileB.value = tiles[i + 1]
      uniforms.lampsA.value = lamps[i]
      uniforms.lampsB.value = lamps[i + 1]
      uniforms.blend.value = blend
      uniforms.chargedView.value = MathUtils.lerp(
        Number(i >= firstChargedView),
        Number(i + 1 >= firstChargedView),
        blend,
      )
      uniforms.charge.value = frame.charge
      uniforms.haze.value = 0.28 * (1 - MathUtils.smoothstep(seconds, 0, 2.68))
      uniforms.seconds.value = seconds
    },
    dispose() {
      geometry.forEach((part) => part.dispose())
      body.dispose()
      material.dispose()
    },
  }
}
