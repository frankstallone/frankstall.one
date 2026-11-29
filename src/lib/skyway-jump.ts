import { MathUtils, Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three'
import type { Texture } from 'three'
import {
  approachScale,
  flightSeconds,
  jumpProgress,
  type FlightLane,
} from './skyway-lanes'

// Coordinates use the picture height as one unit, with y increasing downward.
// Each rail projects from the vanishing point through one front wheel.
const fragmentShader = `
  uniform sampler2D photo;
  uniform float aspect, age, approach, charge, carWidth;
  uniform vec2 horizon, jump;
  varying vec2 uvArt;

  float hash(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031, .11369, .13787));
    q += dot(q, q.yzx + 19.19);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
               mix(hash(i + vec2(0,1)), hash(i + 1.0), f.x), f.y);
  }

  vec4 tireFire(vec2 p, float side) {
    vec2 wheel = jump + vec2(side * .374, .17) * carWidth;
    float depth = (p.x - horizon.x) / (wheel.x - horizon.x);
    float front = (.99 - horizon.y) / (wheel.y - horizon.y);
    // At the jump the burning ends meet the wheels; the wave continues down
    // those two rays towards the lens while the optical flash clears.
    float lit = mix(1., front, smoothstep(0., .35, age));
    if (depth < .026 || depth > lit + .04) return vec4(0.);
    float ground = mix(horizon.y, wheel.y, depth);
    float size = carWidth * depth;
    float rise = (ground - p.y) / size;
    if (rise < -.18 || rise > .59) return vec4(0.);

    // Log depth keeps individual flame tongues smaller and denser at distance.
    float along = log(depth) * 27.;
    vec2 flow = vec2(along + side * 31., rise * 10. - age * 3.8);
    float sway = noise(vec2(along*.53, rise*15.-age*4.)) - .5;
    flow.x += sway * (1.+horizon.y) * smoothstep(.01,.24,rise);
    float roll = noise(flow * .63);
    float eddy = noise(flow * 1.45 + vec2(2.6*roll, roll));
    float fray = noise(flow * 4.6 + eddy*2.);
    float base = (eddy - .5)*.037;
    float h = rise - base;
    float tip = .025 + .22 * pow(roll, 1.75) + .09 * eddy;
    float body = smoothstep(-.03, .015, h) *
                 (1. - smoothstep(.06, .17, h / tip * .19 - (eddy-.5)*.14 - (fray-.5)*.054));
    float shell = smoothstep(-.06, -.025, h) * (1. - smoothstep(.0, .05, h));
    float coals = noise(vec2(along * 2.2, h * 97.))*.65 + fray*.35;
    float core = smoothstep(.21, .83, coals) * (shell + body * (1.-smoothstep(.035,.15,h)));
    // Occasional cinders peel off the tips into the rising hot air.
    float spark = smoothstep(.85, .96, noise(flow*3.2 + eddy)) *
                  smoothstep(.10,.19,h) * (1.-smoothstep(.19,.31,h));
    float glow = .37 * exp(-abs(h-.048)*14.);
    float ends = smoothstep(.026, .09, depth) * (1. - smoothstep(lit-.025, lit+.04, depth));
    float fade = 1. - smoothstep(.69+.38*depth/front, 1.04+.38*depth/front, age*.58+.20*fray);
    float alpha = ends * fade * min(1., body + shell*.89 + spark + glow);
    vec3 color = mix(vec3(.94,.22,.045), vec3(1.,.56,.085), body);
    color = mix(color, vec3(1.,.93,.65), clamp(.91*core + .37*spark,0.,1.));
    return vec4(color * alpha, alpha);
  }

  void main() {
    vec2 p = vec2(uvArt.x * aspect, 1.0 - uvArt.y);
    vec4 light = vec4(0.);
    if (age >= 0.) {
      light = tireFire(p, -1.) + tireFire(p, 1.);
    }
    if (charge > .001) {
      vec2 center = mix(horizon, jump, approach);
      vec2 q = (p - center) / max(.012, carWidth * approach);
      float d = length(q);
      float cloud = dot(texture2D(photo, uvArt).rgb, vec3(.21,.72,.07));
      float scattered = exp(-d*2.2) * (.11 + 1.45 * sqrt(cloud));
      // A blue corona gathers around the nose. Its bright core follows the grille.
      float x = abs(q.x);
      float bend = noise(vec2(q.x*22., age*12.)) * .036
                 + noise(vec2(q.x*63., age*12.)) * .010;
      float line = abs(q.y - .065 + .035 * cos(q.x*7.) - bend);
      float filament = exp(-line*145.) * (1.-smoothstep(.27,.49,x));
      float coil = exp(-length((vec2(x,q.y)-vec2(.31,.06))*vec2(1.,1.5))*15.);
      float energy = charge * min(1., scattered + .88*filament + .9*coil);
      vec3 arc = mix(vec3(.43,.57,1.), vec3(.94,.97,1.), min(1., filament + coil));
      light = vec4(arc*energy, energy) + light*(1.-energy);
      float burst = smoothstep(-.18,-.03,age) * (1.-smoothstep(.04,.33,age));
      float radius = mix(.026,.76,smoothstep(-.18,.04,age));
      float bloom = burst * exp(-dot(p-center,p-center)/(radius*radius));
      vec3 optics = mix(vec3(.49,.62,1.), vec3(.99,.98,1.), bloom);
      light = vec4(optics*bloom,bloom) + light*(1.-bloom);
    }
    if (light.a < .002) discard;
    gl_FragColor = vec4(light.rgb/light.a, min(1.,light.a));
  }`

export function createSkywayJump(
  lane: FlightLane,
  aspect: number,
  photo: Texture,
) {
  const uniforms = {
    photo: { value: photo },
    aspect: { value: aspect },
    horizon: {
      value: new Vector2(lane.vanishing[0] * aspect, lane.vanishing[1]),
    },
    jump: { value: new Vector2(lane.jump[0] * aspect, lane.jump[1]) },
    carWidth: { value: lane.width * aspect },
    age: { value: 0 },
    approach: { value: 0 },
    charge: { value: 0 },
  }
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 uvArt;
      void main() { uvArt=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader,
  })
  const mesh = new Mesh(new PlaneGeometry(2, 2), material)
  mesh.frustumCulled = false
  mesh.renderOrder = 10
  mesh.visible = false
  return {
    mesh,
    update(progress: number) {
      const age = (progress - jumpProgress) * flightSeconds
      mesh.visible = age > -1.15 && progress < 1
      if (!mesh.visible) return 0
      uniforms.age.value = age
      uniforms.approach.value = approachScale(progress)
      const charge = MathUtils.smoothstep(age, -1.15, -0.02)
      uniforms.charge.value =
        charge * (1 - MathUtils.smoothstep(age, 0.04, 0.28))
      // The unmasked hero layer carries this single exposure peak across the
      // type, roofs and feathered image edges as well as the WebGL canvas.
      return (
        MathUtils.smoothstep(age, -0.095, 0.005) *
        (1 - MathUtils.smoothstep(age, 0.055, 0.37))
      )
    },
    dispose() {
      mesh.geometry.dispose()
      material.dispose()
    },
  }
}
