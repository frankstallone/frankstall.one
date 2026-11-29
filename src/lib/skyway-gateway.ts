import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  ShaderMaterial,
  Vector2,
} from 'three'

// Coordinates match the 540 × 527 drawing in gateway-sign.astro. The HTML
// lettering sits behind the transparent glass; the two lenses have real depth.
export const gatewaySize = { width: 540, height: 527 }

const grain = `
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * .1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
`

function makePodMaterial() {
  return new ShaderMaterial({
    uniforms: { signal: { value: 0 } },
    vertexShader: `
      varying vec3 local;
      varying vec3 surfaceNormal;
      void main() {
        local = position;
        surfaceNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec3 local;
      varying vec3 surfaceNormal;
      uniform float signal;
      ${grain}
      void main() {
        vec3 n = normalize(surfaceNormal);
        float theta = atan(local.x, local.z);
        float y = local.y;
        float sun = max(dot(n, normalize(vec3(.87,.33,.36))), 0.);
        float edge = pow(1. - max(0., n.z), 2.);
        vec2 grainUV = vec2(theta * 170., y * 1.6);
        float grit = mix(hash(floor(grainUV)), .5, smoothstep(.55,1.5,max(fwidth(grainUV.x),fwidth(grainUV.y))));
        vec3 iron = mix(vec3(.12,.115,.135), vec3(.40,.28,.22), sun);
        iron += vec3(.32,.22,.13) * edge * sun + .065 * (grit-.5);
        iron += vec3(.64,.39,.18) * pow(sun, 18.);
        // The crown catches a cool strip of sky above the warm horizon.
        float sky = smoothstep(.15,.8,n.y);
        iron = mix(iron,vec3(.31,.32,.36),sky*.62);
        iron *= .72 + .28*smoothstep(18.,36.,y);
        iron -= vec3(.05)*exp(-abs(y-29.)*1.7);
        // Slant the upper cage bars in the opposite direction to the lower ones.
        float angle = theta * 6. + abs(y+9.) * .034;
        float bar = abs(sin(angle));
        float cage = 1. - smoothstep(.19-fwidth(bar)*.5, .19+fwidth(bar)*.5, bar);
        float band = 1. - smoothstep(1.75, 2.8, abs(y+9.));
        float lens = smoothstep(-37.,-35.,y) * (1.-smoothstep(12.,14.,y));
        float filament = exp(-2.6*pow(sin(theta+.19),2.) - .0007*pow(y+9.,2.));
        float facing = clamp(n.z,0.,1.);
        float ribs = .5+.5*cos(theta*82.);
        vec3 amber = mix(vec3(.47,.19,.055),vec3(.94,.54,.12),facing);
        amber = mix(amber,vec3(1.,.83,.36),filament*.92);
        amber *= .90 + .055*ribs + .045*grit;
        amber += vec3(.27,.22,.13)*signal;
        vec3 color = mix(iron, amber, lens*(1.-max(cage,band)));
        float lip = exp(-abs(y-15.)*.9) + .55*exp(-abs(y-34.)*.8)
                  + .45*exp(-abs(y+38.)*.8);
        color += lip*vec3(.30,.19,.12)*(.18+.82*sun);
        gl_FragColor = vec4(color,1.);
      }
    `,
  })
}

export function createGatewayHardware() {
  const group = new Group()
  const podMaterial = makePodMaterial()
  // Turn a machined profile around its vertical axis, from the dark bottom
  // ferrule through the two sections of amber lens to the steel mounting cap.
  const profile = [
    [0, -51],
    [21, -51],
    [28, -47],
    [29, -43],
    [33, -42],
    [33, -38],
    [60, -14],
    [64, -12],
    [66, -9],
    [65, -6],
    [69, 12],
    [70, 15],
    [69, 18],
    [67, 19],
    [61, 33],
    [57, 36],
    [48, 39],
    [34, 40],
    [32, 44],
    [25, 48],
    [0, 48],
  ].map(([radius, y]) => new Vector2(radius, y))
  const housing = new LatheGeometry(profile, 72)
  for (const [x, y, scale] of [
    [208, 452, 1],
    [400, 415, 1.08],
  ]) {
    const pod = new Mesh(housing, podMaterial)
    pod.position.set(x - gatewaySize.width / 2, gatewaySize.height / 2 - y, 5)
    pod.rotation.set(-0.24, 0.09, 0.105)
    pod.scale.setScalar(scale)
    group.add(pod)
  }

  // A translucent layer over the live type shows enamel grain, oxidized edges
  // and a grazing reflection as the sign turns into the sunset.
  const glass = new BufferGeometry()
  const vertices = [
    [0, 0],
    [278, 0],
    [0, 185],
    [278, 185],
  ].flatMap(([x, y]) => [
    106 + x + 0.047 * y - gatewaySize.width / 2,
    gatewaySize.height / 2 - (141 - 0.22 * x + y),
    0,
  ])
  glass.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  glass.setAttribute(
    'uv',
    new Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0], 2),
  )
  glass.setIndex([0, 2, 1, 1, 2, 3])
  const enamel = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 sheet; varying float incidence;
      void main() {
        sheet=uv;
        incidence=dot(normalize(normalMatrix*vec3(0.,0.,1.)),normalize(vec3(.78,.3,.55)));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `varying vec2 sheet; varying float incidence;
      ${grain}
      void main() {
        vec2 edge=min(sheet,1.-sheet);
        float rim=1.-smoothstep(.0,.065,min(edge.x,edge.y));
        float grain=hash(floor(sheet*vec2(430.,270.)));
        float scuff=step(.984,hash(floor(sheet*vec2(78.,230.))))*.18;
        float reflection=.09*exp(-abs(sheet.x+.19*sheet.y-incidence)*7.);
        float dirt=.04+rim*.19+grain*.05+scuff;
        gl_FragColor=vec4(mix(vec3(.27,.21,.16),vec3(.98,.82,.65),reflection/(dirt+reflection)),dirt+reflection);
      }`,
  })
  group.add(new Mesh(glass, enamel))
  return {
    group,
    signal: podMaterial.uniforms.signal,
    dispose() {
      housing.dispose()
      podMaterial.dispose()
      glass.dispose()
      enamel.dispose()
    },
  }
}
