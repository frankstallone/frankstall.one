import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  LineCurve3,
  Path,
  type Material,
  Mesh,
  MeshStandardMaterial,
  ShaderMaterial,
  Shape,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three'
import {
  mergeGeometries,
  mergeVertices,
} from 'three/addons/utils/BufferGeometryUtils.js'
import { hoverAxles } from './skyway-delorean-dimensions'

type Point = [number, number, number]
const tau = Math.PI * 2

// Bottom and top sidewalls, shoulder grooves and the rolled bead form a closed
// radial section. The wheel axis points down when the suspension folds in flight.
const tireSection = [
  [0.202, -0.082],
  [0.211, -0.103],
  [0.249, -0.112],
  [0.277, -0.109],
  [0.285, -0.105],
  [0.293, -0.106],
  [0.312, -0.095],
  [0.329, -0.075],
  [0.336, -0.056],
  [0.337, -0.041],
  [0.333, -0.038],
  [0.333, -0.031],
  [0.338, -0.028],
  [0.338, -0.009],
  [0.334, -0.006],
  [0.334, 0.002],
  [0.338, 0.005],
  [0.338, 0.027],
  [0.333, 0.03],
  [0.333, 0.038],
  [0.337, 0.041],
  [0.336, 0.058],
  [0.328, 0.079],
  [0.311, 0.098],
  [0.28, 0.108],
  [0.237, 0.108],
  [0.202, 0.083],
  [0.202, -0.082],
]

// Oxidation and shallow tooling marks live in car coordinates, so highlights
// slide across the castings while the dirt and brushed grain stay on the metal.
function finishMetal(
  material: MeshStandardMaterial,
  charge: { value: number },
  seconds: { value: number },
) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.chassisCharge = charge
    shader.uniforms.chassisSeconds = seconds
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 chassisPoint;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nchassisPoint=position;',
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `
      #include <common>
      varying vec3 chassisPoint;
      uniform float chassisCharge, chassisSeconds;
      float chassisHash(vec2 p) {
        vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float chassisNoise(vec2 p) {
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(chassisHash(i),chassisHash(i+vec2(1,0)),f.x),
                   mix(chassisHash(i+vec2(0,1)),chassisHash(i+1.),f.x),f.y);
      }`,
      )
      .replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        vec2 sheet=chassisPoint.xz+chassisPoint.y*vec2(.38,.64);
        float oxide=.64*chassisNoise(sheet*vec2(53.,35.))+.36*chassisNoise(sheet*vec2(117.,73.));
        // Oil gathers at the pressed edges and around the paired pan fixings.
        float across=abs(chassisPoint.x);
        float fastenerX=min(abs(across-.317),abs(across-.654));
        float fastenerZ=min(min(abs(sheet.y+.75),abs(sheet.y+.12)),abs(sheet.y-.73));
        float aroundBolts=1.-smoothstep(.018,.075,length(vec2(fastenerX,fastenerZ)));
        float lip=1.-smoothstep(.006,.036,min(abs(across-.245),abs(across-.707)));
        float grime=(.55+.45*oxide)*max(aroundBolts,lip);
        float brush=chassisNoise(sheet*vec2(145.,19.));
        float scratches=smoothstep(.80,.94,brush);
        diffuseColor.rgb*=mix(.78,1.13,oxide)*mix(vec3(1.),vec3(.57,.51,.46),grime);
        diffuseColor.rgb+=vec3(.026,.030,.032)*scratches;
        float stamping=.0007*oxide+.0003*brush;
      `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.10*(.58-oxide)-.09*scratches+.08*grime,.19,.91);
      `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
        #include <normal_fragment_maps>
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 tx=cross(dy,normal),ty=cross(normal,dx);
        float det=dot(dx,tx);
        float units=length(dx)/max(.00001,length(dFdx(chassisPoint)));
        normal=normalize(normal-sign(det)*units*(tx*dFdx(stamping)+ty*dFdy(stamping))/max(.00001,abs(det)));
      `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        // The flashing side rails spill into the outer flanges and nose.
        float edgeLight=clamp(.17+.92*abs(chassisPoint.x)+.23*max(0.,chassisPoint.z-.45),0.,1.);
        totalEmissiveRadiance *= edgeLight * (.76+.24*oxide) * (1.-.19*grime);
        // Current runs from the forward flux band through the steel floor.
        // Divide the two sides at the backbone and fork around the pressings.
        if (chassisCharge > .01) {
          float z = chassisPoint.z;
          float phase = chassisPoint.x < 0. ? 1.6 : 4.3;
          float warp = .045*sin(7.1*z+phase) + .022*sin(21.*z-phase)
                     + .012*sin(48.*z+phase+.6*sin(chassisSeconds*12.));
          float channel = .35+.115*z+warp;
          float branch = abs(across-channel-.32*max(0.,z+.65));
          float gap = min(abs(across-channel),branch);
          float core = 1.-smoothstep(.003,.006+fwidth(gap),gap);
          float glow = exp(-gap*38.);
          float floorMask = (1.-smoothstep(.06,.18,chassisPoint.y))
                          * (1.-smoothstep(1.12,1.72,abs(z)));
          float surge = .62+.38*sin(chassisSeconds*18.-z*6.+phase);
          totalEmissiveRadiance += chassisCharge*chassisCharge*floorMask*surge
            * (vec3(.73,1.68,2.30)*core + vec3(.025,.18,.64)*glow);
        }
      `,
      )
  }
}

function plasmaMaterial(halo: boolean) {
  return new ShaderMaterial({
    uniforms: {
      charge: { value: 0 },
      seconds: { value: 0 },
      halo: { value: Number(halo) },
    },
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    vertexShader: `
      uniform float charge, seconds, halo;
      varying float facing, phase;
      void main() {
        phase = dot(position, vec3(2.5,4.3,3.6));
        // Discharge crawls along the actual three-dimensional conductor.
        float pulse = sin(phase*13.1-seconds*32.) * sin(phase*5.7+seconds*18.);
        vec3 warped = position + normal * (.003 + charge*.018*(.5+.5*pulse));
        warped.y += charge * (.004+.008*halo)*sin(phase*10.+seconds*24.);
        vec4 viewPosition = modelViewMatrix * vec4(warped,1.);
        facing = max(0.,dot(normalize(normalMatrix*normal),normalize(-viewPosition.xyz)));
        gl_Position = projectionMatrix * viewPosition;
      }`,
    fragmentShader: `
      uniform float charge, seconds, halo;
      varying float facing, phase;
      void main() {
        float pulse = .79+.14*sin(phase*7.-seconds*27.)+.07*sin(phase*19.+seconds*39.);
        float hot = pow(facing,6.) * charge;
        vec3 light = mix(vec3(.038,.24,1.),vec3(.84,.96,1.),hot);
        light=mix(light,vec3(.02,.23,1.),halo);
        float radiance=mix(.26+.84*pow(facing,2.8),.67*pow(facing,3.2),halo);
        gl_FragColor = vec4(light, charge*charge*pulse*radiance);
        #include <colorspace_fragment>
      }`,
  })
}

export function createDeloreanHardware() {
  const group = new Group()
  group.name = 'Folded wheels, chassis and time circuits'
  const steel = new MeshStandardMaterial({
    color: 0x9a9fa1,
    metalness: 0.86,
    roughness: 0.235,
  })
  const casting = new MeshStandardMaterial({
    color: 0x5d6265,
    metalness: 0.63,
    roughness: 0.42,
  })
  const dark = new MeshStandardMaterial({
    color: 0x24272b,
    metalness: 0.46,
    roughness: 0.55,
  })
  const rubber = new MeshStandardMaterial({
    color: 0x242527,
    metalness: 0.02,
    roughness: 0.85,
  })
  const brass = new MeshStandardMaterial({
    color: 0x8d663d,
    metalness: 0.66,
    roughness: 0.46,
  })
  const enamel = new MeshStandardMaterial({
    color: 0xdfdcd3,
    roughness: 0.35,
  })
  const cable = new MeshStandardMaterial({
    color: 0x656e74,
    metalness: 0.65,
    roughness: 0.32,
    emissive: 0x499dff,
    emissiveIntensity: 0,
  })
  const plasma = plasmaMaterial(false)
  const halo = plasmaMaterial(true)
  halo.uniforms.charge = plasma.uniforms.charge
  halo.uniforms.seconds = plasma.uniforms.seconds
  for (const material of [steel, casting, dark, brass])
    finishMetal(material, plasma.uniforms.charge, plasma.uniforms.seconds)
  const batches = new Map<Material, BufferGeometry[]>()
  function add(material: Material, geometry: BufferGeometry) {
    let parts = batches.get(material)
    if (!parts) {
      parts = []
      batches.set(material, parts)
    }
    if (geometry.index) parts.push(geometry)
    else {
      parts.push(mergeVertices(geometry))
      geometry.dispose()
    }
  }
  function box(material: Material, center: Point, size: Point, tilt = 0) {
    add(material, new BoxGeometry(...size).rotateX(tilt).translate(...center))
  }
  function pipe(
    material: Material,
    points: Point[],
    radius: number,
    smoothness = 4,
  ) {
    const vertices = points.map((p) => new Vector3(...p))
    const straight = vertices.length === 2
    const curve = straight
      ? new LineCurve3(vertices[0], vertices[1])
      : new CatmullRomCurve3(vertices)
    add(
      material,
      new TubeGeometry(
        curve,
        straight ? 1 : smoothness * (points.length - 1),
        radius,
        6,
        false,
      ),
    )
  }
  // A beveled stamping with clipped corners catches the light along its lip.
  function shield(
    material: Material,
    center: Point,
    width: number,
    length: number,
    thickness: number,
    clip: number,
    vents = false,
  ) {
    const w = width / 2,
      l = length / 2
    // A pressed return catches a continuous highlight around each corner.
    const shape = new Shape()
    shape.moveTo(-w + clip, l)
    shape.lineTo(w - clip, l)
    shape.quadraticCurveTo(w, l, w, l - clip)
    shape.lineTo(w, -l + clip)
    shape.quadraticCurveTo(w, -l, w - clip, -l)
    shape.lineTo(-w + clip, -l)
    shape.quadraticCurveTo(-w, -l, -w, -l + clip)
    shape.lineTo(-w, l - clip)
    shape.quadraticCurveTo(-w, l, -w + clip, l)
    if (vents) {
      for (const column of [-1, 1]) {
        for (let row = 0; row < 5; row++) {
          const hole = new Path()
          hole.absellipse(
            column * w * 0.47,
            (row - 2) * l * 0.31,
            w * 0.26,
            l * 0.036,
            0,
            tau,
            false,
            0,
          )
          shape.holes.push(hole)
        }
      }
    }
    const g = new ExtrudeGeometry(shape, {
      depth: thickness,
      bevelSize: 0.01,
      bevelThickness: 0.01,
      bevelSegments: vents ? 1 : 2,
      curveSegments: vents ? 6 : 3,
    })
    add(material, g.rotateX(-Math.PI / 2).translate(...center))
  }
  function disc(
    material: Material,
    center: Point,
    radius: number,
    depth: number,
    sides = 24,
  ) {
    add(
      material,
      new CylinderGeometry(radius, radius, depth, sides).translate(...center),
    )
  }
  function ring(
    material: Material,
    center: Point,
    radius: number,
    gauge: number,
  ) {
    add(
      material,
      new TorusGeometry(radius, gauge, 6, 32)
        .rotateX(Math.PI / 2)
        .translate(...center),
    )
  }
  // Rolled pressing with a feathered run-out at each end and a round bead
  // on the face. The recessed border and real lip pick up different light.
  function swage(
    x: number,
    y: number,
    start: number,
    end: number,
    radius: number,
  ) {
    pipe(
      casting,
      [
        [x, y + 0.013, start],
        [x, y, start + 0.065],
        [x, y, end - 0.065],
        [x, y + 0.013, end],
      ],
      radius,
      3,
    )
  }
  function bolt(x: number, y: number, z: number) {
    disc(dark, [x, y + 0.007, z], 0.032, 0.012, 12)
    disc(steel, [x, y - 0.003, z], 0.018, 0.016, 6)
  }
  for (const z of [hoverAxles.frontZ, hoverAxles.rearZ]) {
    for (const sign of [-1, 1]) {
      const x = hoverAxles.halfTrack * sign
      const y = hoverAxles.height
      add(
        rubber,
        new LatheGeometry(
          tireSection.map(([r, h]) => new Vector2(r, h)),
          44,
        ).translate(x, y, z),
      )
      disc(dark, [x, y - 0.066, z], 0.202, 0.061, 32)
      ring(steel, [x, y - 0.093, z], 0.193, 0.013)
      ring(casting, [x, y - 0.106, z], 0.143, 0.008)
      for (let i = 0; i < 15; i++) {
        const a = (tau * i) / 15
        // Fan vanes sweep back from the axle and sit inside a recessed rim.
        const gx = x + 0.134 * Math.sin(a),
          gz = z + 0.134 * Math.cos(a)
        const vane = new BoxGeometry(0.019, 0.016, 0.095)
          .rotateZ(0.33)
          .rotateY(a + 0.28)
        add(casting, vane.translate(gx, y - 0.1, gz))
      }
      disc(steel, [x, y - 0.104, z], 0.087, 0.03)
      disc(dark, [x, y - 0.122, z], 0.059, 0.013)
      for (let i = 0; i < 4; i++) {
        const a = (tau * i) / 4 + 0.55
        disc(
          steel,
          [x + 0.072 * Math.sin(a), y - 0.125, z + 0.072 * Math.cos(a)],
          0.012,
          0.012,
          6,
        )
      }
      // Twin wishbones pivot at the backbone and reach the folded hub carrier.
      for (const fore of [-1, 1]) {
        pipe(
          casting,
          [
            [sign * 0.27, -0.015, z + fore * 0.29],
            [sign * 0.5, -0.018, z + fore * 0.18],
            [x - sign * 0.04, y - 0.04, z],
          ],
          0.027,
        )
        pipe(
          dark,
          [
            [sign * 0.38, 0.075, z + fore * 0.28],
            [x - sign * 0.11, y + 0.01, z + fore * 0.035],
          ],
          0.026,
        )
      }
      pipe(
        steel,
        [
          [sign * 0.29, 0.01, z],
          [x - sign * 0.08, y - 0.062, z],
        ],
        0.032,
      )
    }
    box(dark, [0, -0.01, z], [0.87, 0.09, 0.085])
  }

  // The cabin pressings straddle the backbone. The exposed Y-frame forks
  // around the front spare-wheel tub and the rear transaxle.
  shield(dark, [0, -0.021, 0], 1.46, 1.95, 0.075, 0.12)
  shield(casting, [0, -0.058, 1.53], 0.94, 0.74, 0.075, 0.13)
  shield(steel, [0, -0.078, 1.5], 0.72, 0.54, 0.026, 0.08)
  shield(dark, [0, -0.084, 0], 0.37, 2.44, 0.1, 0.1)
  for (const x of [-0.24, -0.12, 0, 0.12, 0.24]) {
    swage(x, -0.093, 1.32, 1.71, 0.019)
  }
  for (const x of [-0.36, 0.36])
    for (const z of [1.29, 1.72]) bolt(x, -0.095, z)
  shield(casting, [0.019, -0.111, 0.36], 0.23, 0.6, 0.045, 0.04)
  shield(casting, [0.0, -0.111, -0.51], 0.3, 0.43, 0.045, 0.05, true)
  for (const x of [-0.1, 0.1]) swage(x, -0.122, 0.115, 0.61, 0.016)
  for (const x of [-0.133, 0.138])
    for (const z of [-0.69, -0.32, 0.1, 0.6]) bolt(x, -0.115, z)
  // The hand-formed return lines pass each other and share saddle clamps down
  // the tunnel. A dark gap below the clamps separates each line in silhouette.
  pipe(
    steel,
    [
      [-0.078, -0.11, 1.31],
      [-0.103, -0.154, 1.12],
      [-0.089, -0.148, 0.76],
      [-0.05, -0.148, 0.66],
      [-0.046, -0.146, 0.06],
      [-0.104, -0.135, -0.16],
      [-0.112, -0.13, -0.77],
    ],
    0.018,
  )
  pipe(
    brass,
    [
      [0.073, -0.104, 1.27],
      [0.08, -0.128, 1.07],
      [0.084, -0.143, 0.81],
      [0.138, -0.136, 0.68],
      [0.137, -0.128, -0.19],
      [0.088, -0.128, -0.29],
    ],
    0.011,
  )
  for (const z of [-0.19, 0.18, 0.54, 0.82, 1.04]) {
    pipe(
      dark,
      [
        [-0.128, -0.103, z],
        [-0.12, -0.153, z],
        [-0.07, -0.166, z],
        [0.0, -0.16, z],
        [0.009, -0.112, z],
      ],
      0.01,
      2,
    )
  }
  for (const s of [-1, 1]) {
    shield(casting, [s * 0.476, -0.055, 0.014], 0.49, 1.72, 0.04, 0.074)
    shield(steel, [s * 0.45, -0.065, 0.3], 0.31, 0.87, 0.018, 0.05)
    shield(steel, [s * 0.462, -0.072, -0.46], 0.32, 0.49, 0.018, 0.045)
    for (const x of [0.38, 0.47, 0.56]) {
      swage(s * x, -0.083, -0.06, 0.64, 0.014)
      swage(s * x, -0.088, -0.64, -0.29, 0.012)
    }
    for (const z of [-0.75, -0.12, 0.73]) {
      box(dark, [s * 0.483, -0.079, z], [0.37, 0.016, 0.018])
      bolt(s * 0.654, -0.082, z)
      bolt(s * 0.317, -0.081, z)
    }
    pipe(
      casting,
      [
        [s * 0.13, -0.082, 0.59],
        [s * 0.19, -0.08, 1.04],
        [s * 0.49, -0.05, 1.52],
        [s * 0.54, 0.003, 1.68],
      ],
      0.045,
    )
    pipe(
      dark,
      [
        [s * 0.13, -0.067, -0.62],
        [s * 0.2, -0.085, -1.04],
        [s * 0.44, -0.051, -1.45],
        [s * 0.5, 0.008, -1.74],
      ],
      0.048,
    )
    pipe(
      steel,
      [
        [s * 0.18, -0.08, 0.86],
        [s * 0.212, -0.09, 0.16],
        [s * 0.213, -0.09, -0.79],
        [s * 0.291, -0.073, -1.21],
      ],
      0.014,
    )
  }
  shield(casting, [0, -0.099, -1.18], 0.4, 0.54, 0.095, 0.07)
  shield(dark, [0, -0.077, -1.73], 0.99, 0.49, 0.09, 0.07)
  for (let i = 0; i < 7; i++)
    box(steel, [0, -0.113, -0.98 - i * 0.064], [0.31, 0.032, 0.018])
  for (const s of [-1, 1]) {
    pipe(
      brass,
      [
        [s * 0.27, -0.032, -1.14],
        [s * 0.39, -0.073, -1.42],
        [s * 0.32, -0.086, -1.64],
        [s * 0.42, -0.024, -1.86],
      ],
      0.038,
    )
    // A pressed-aluminum heat shield encloses each curved exhaust. Slots
    // expose the oxidized pipe and the rear casting beneath it.
    shield(steel, [s * 0.389, -0.109, -1.69], 0.32, 0.53, 0.04, 0.045, true)
    pipe(
      casting,
      [
        [s * 0.26, -0.09, -1.3],
        [s * 0.38, -0.116, -1.4],
        [s * 0.41, -0.07, -1.66],
        [s * 0.5, -0.025, -1.83],
        [s * 0.55, 0.0, -2.02],
      ],
      0.045,
    )
    for (const z of [-1.87, -1.48]) bolt(s * 0.515, -0.118, z)

    // Slotted vent cheeks flank an open black throat. The aft edge rises
    // above the louvers; the opposite edge drops toward the cabin.
    const podX = s * 0.55
    for (const edge of [-1, 1]) {
      const cheek = new Shape([
        new Vector2(-2.04, 0.55),
        new Vector2(-1.53, 0.55),
        new Vector2(-1.54, 0.72),
        new Vector2(-1.61, 0.81),
        new Vector2(-1.99, 1.02),
        new Vector2(-2.07, 0.96),
      ])
      for (const z of [-1.94, -1.83, -1.72]) {
        const slot = new Path()
        slot.moveTo(z - 0.032, 0.66)
        slot.lineTo(z + 0.006, 0.66)
        slot.lineTo(z + 0.061, 0.765)
        slot.lineTo(z + 0.021, 0.765)
        slot.closePath()
        cheek.holes.push(slot)
      }
      const wall = new ExtrudeGeometry(cheek, {
        depth: 0.027,
        bevelSize: 0.006,
        bevelThickness: 0.006,
        bevelSegments: 1,
        curveSegments: 4,
      })
      const x = podX + edge * 0.186
      add(dark, wall.rotateY(-Math.PI / 2).translate(x + 0.0135, 0, 0))
      pipe(
        casting,
        [
          [x, 0.812, -1.61],
          [x, 1.02, -1.99],
          [x, 0.969, -2.06],
        ],
        0.018,
        2,
      )
      for (const z of [-1.94, -1.83, -1.72]) {
        pipe(
          casting,
          [
            [x + edge * 0.018, 0.658, z],
            [x + edge * 0.018, 0.77, z + 0.056],
          ],
          0.007,
        )
      }
    }
    box(dark, [podX, 0.596, -1.8], [0.38, 0.08, 0.49])
    box(dark, [podX, 0.755, -1.595], [0.38, 0.109, 0.048], -0.54)
    box(casting, [podX, 0.813, -1.611], [0.397, 0.03, 0.055], 0.51)
    // A recessed bulkhead darkens the mouth; each aft-facing louver
    // presents a narrow worn edge ahead of the black passage.
    box(rubber, [podX, 0.777, -1.935], [0.349, 0.3, 0.038])
    for (let i = 0; i < 4; i++) {
      box(dark, [podX, 0.665 + i * 0.066, -1.988], [0.349, 0.031, 0.077], 0.32)
      box(casting, [podX, 0.675 + i * 0.066, -2.027], [0.346, 0.009, 0.011])
    }
    box(casting, [podX, 0.792, -2.022], [0.012, 0.337, 0.02])
    box(casting, [podX, 0.987, -2.018], [0.399, 0.048, 0.071], -0.55)
    for (let i = 0; i < 4; i++) {
      box(
        casting,
        [podX, 0.777 + i * 0.042, -1.66 - i * 0.085],
        [0.338, 0.024, 0.062],
        0.77,
      )
    }
  }
  box(casting, [0, 0.61, -1.69], [0.49, 0.16, 0.37])
  for (let i = 0; i < 5; i++)
    box(dark, [0, 0.708, -1.82 + i * 0.055], [0.4, 0.043, 0.022])
  // The Part II car carries the white Mr. Fusion canister between the vents.
  disc(dark, [0, 0.764, -1.65], 0.169, 0.126)
  ring(steel, [0, 0.823, -1.65], 0.151, 0.013)
  add(
    enamel,
    new LatheGeometry(
      [
        new Vector2(0.14, 0.829),
        new Vector2(0.142, 0.861),
        new Vector2(0.096, 0.919),
        new Vector2(0.091, 1.126),
        new Vector2(0.102, 1.141),
        new Vector2(0.101, 1.159),
        new Vector2(0.074, 1.165),
      ],
      24,
    ).translate(0, 0, -1.65),
  )
  disc(dark, [0, 1.156, -1.65], 0.076, 0.012)

  const conduct = (points: Point[]) => {
    pipe(dark, points, 0.029, 5)
    const wire = points.map(([x, y, z]): Point => [
      x * 1.012,
      y + 0.012,
      z * 1.009,
    ])
    pipe(cable, wire, 0.015, 5)
    pipe(plasma, wire, 0.03, 5)
    pipe(halo, wire, 0.092, 5)
  }
  // The flux bands follow the bumper corners and door sills, then climb up
  // the rear quarters to the reactor. Both front lamp clusters remain exposed.
  conduct([
    [-0.9, 0.42, 1.5],
    [-0.9, 0.42, 1.86],
    [-0.84, 0.42, 2.057],
    [-0.66, 0.43, 2.097],
    [0, 0.43, 2.1],
    [0.66, 0.43, 2.097],
    [0.84, 0.42, 2.057],
    [0.9, 0.42, 1.86],
    [0.9, 0.42, 1.5],
  ])
  for (const s of [-1, 1]) {
    // Short discharges jump between the band and the fender, following a
    // different conductor on the left and right in three-dimensional space.
    pipe(
      plasma,
      [
        [s * 0.49, 0.46, 2.13],
        [s * 0.57, 0.475, 2.17],
        [s * 0.62, 0.55, 2.16],
        [s * 0.67, 0.532, 2.2],
        [s * 0.73, 0.59 + s * 0.024, 2.09],
        [s * 0.82, 0.57, 2.01],
      ],
      0.006,
      2,
    )
    pipe(
      plasma,
      [
        [s * 0.94, 0.32, 0.55],
        [s * 0.98, 0.36, 0.42],
        [s * 0.97, 0.344, 0.35],
        [s * 1.015, 0.4, 0.25],
        [s * 0.99, 0.4, 0.19],
        [s * 0.95, 0.31, 0.07],
      ],
      0.005,
      2,
    )
    // The wire loom follows the fender lips above the folded tires and
    // drops to the sill between the two open wheel wells.
    const sideBand: Point[] = [
      [s * 0.9, 0.42, 1.58],
      [s * 0.933, 0.516, 1.43],
      [s * 0.942, 0.596, 1.16],
      [s * 0.941, 0.509, 0.917],
      [s * 0.93, 0.28, 0.756],
      [s * 0.937, 0.28, -0.63],
      [s * 0.936, 0.319, -0.836],
      [s * 0.943, 0.505, -0.985],
      [s * 0.942, 0.619, -1.24],
      [s * 0.82, 0.68, -1.54],
      [s * 0.69, 0.72, -1.78],
    ]
    conduct(sideBand)
    pipe(
      brass,
      sideBand.map(([x, y, z]) => [x + s * 0.01, y + 0.034, z]),
      0.012,
    )
    for (const z of [-0.54, -0.06, 0.45, 0.71])
      box(casting, [s * 0.944, 0.3, z], [0.046, 0.078, 0.036])
  }

  for (const [material, parts] of batches) {
    const geometry = mergeGeometries(parts)!
    const mesh = new Mesh(geometry, material)
    mesh.name =
      material === plasma ? 'Discharge around the flux bands' : material.type
    group.add(mesh)
    parts.forEach((part) => part.dispose())
  }
  const chargedMetals = [steel, casting, dark]
  for (const material of chargedMetals) material.emissive.setHex(0x285eab)
  return {
    group,
    update(charge: number, seconds: number) {
      const pulse =
        0.94 + 0.04 * Math.sin(seconds * 29) + 0.02 * Math.sin(seconds * 53)
      cable.emissiveIntensity = charge * charge * (2.1 + 0.45 * pulse)
      for (const material of chargedMetals)
        material.emissiveIntensity = 0.01 + charge * 0.13 * pulse
      plasma.uniforms.charge.value = charge
      plasma.uniforms.seconds.value = seconds
      plasma.visible = halo.visible = charge > 0.025
    },
  }
}
