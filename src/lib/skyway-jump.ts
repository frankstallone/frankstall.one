import { MathUtils, Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three'
import type { Texture } from 'three'
import { tireFireShader } from './skyway-fire'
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

  ${tireFireShader}

  void main() {
    vec2 p = vec2(uvArt.x * aspect, 1.0 - uvArt.y);
    vec4 light = vec4(0.);
    if (age >= 0.) {
      light = tireFire(p, -1.) + tireFire(p, 1.);
    }
    if (charge > .001) {
      vec2 center = mix(horizon, jump, approach);
      vec2 q = (p - center) / max(.012, carWidth * approach);
      // Two electrodes beneath the headlamps discharge along the bumper.
      // Keep the centre grille and glass clear until the actual exposure peak.
      float side = sign(q.x);
      float span = abs(q.x);
      vec2 crawl = vec2(span*29.0, age*15.0 + side*37.0);
      float kink = (noise(crawl)-.5)*.046 + (noise(crawl*3.7)-.5)*.018;
      float cable = q.y - .082 - kink - .013*cos(span*15.0);
      float band = smoothstep(.08,.18,span) * (1.-smoothstep(.31,.43,span));
      float core = exp(-abs(cable)*320.) * band;
      float branch = abs(cable + (.26-span)*.43 + .009*sin(span*79.+age*12.));
      core += exp(-branch*360.)*.68*smoothstep(.16,.20,span)*(1.-smoothstep(.23,.27,span));
      float spill = exp(-abs(cable)*57.) * band;
      float energy = charge * min(.97, core + .56*spill);
      vec3 arc = mix(vec3(.20,.55,1.), vec3(.90,.97,1.), min(1.,core));
      light = vec4(arc*energy, energy) + light*(1.-energy);
      float burst = smoothstep(-.092,-.01,age) * (1.-smoothstep(.04,.33,age));
      float radius = mix(.026,.76,smoothstep(-.18,.04,age));
      float bloom = burst * exp(-dot(p-center,p-center)/(radius*radius));
      vec3 optics = mix(vec3(.49,.62,1.), vec3(.99,.98,1.), bloom);
      light = vec4(optics*bloom,bloom) + light*(1.-bloom);
    }
    if (light.a < .002) discard;
    gl_FragColor = vec4(light.rgb/light.a, min(1.,light.a));
  }`

// In the film reference the blue vapour outlines the car from behind. Render
// that light at a separate depth so neither glass nor steel is painted blue.
const coronaFragment = `
  uniform float aspect, age, charge, carWidth, approach;
  uniform vec2 horizon, jump;
  uniform sampler2D photo;
  varying vec2 uvArt;

  void main() {
    vec2 p = vec2(uvArt.x*aspect, 1.-uvArt.y);
    vec2 center = mix(horizon, jump, approach);
    vec2 q = (p-center)/max(.012, carWidth*approach);
    vec2 radius = (q+vec2(0.,.015))*vec2(1.8,3.4);
    float r2 = dot(radius,radius);
    if (r2 > 4.5) discard;
    // The illuminated cloud folds inherit the plate's luminance. Warped
    // waves give the ion front its own irregular edge around the silhouette.
    float drift = age*2.1;
    vec2 curl = radius*4.9;
    curl += .68*sin(curl.yx*1.37+vec2(drift,-drift));
    float wisps = .5 + .24*sin(curl.x+curl.y*1.8) + .17*sin(curl.y*2.5-curl.x)
                       + .09*sin(curl.x*4.1+curl.y*1.7-drift);
    float thickness = exp(-r2*(1.6-.85*wisps));
    float cloud = dot(texture2D(photo,uvArt).rgb, vec3(.21,.72,.07));
    float alpha = charge * thickness * (.39+.60*wisps+.43*sqrt(cloud));
    vec3 glow = mix(vec3(.12,.37,.90),vec3(.30,.76,1.),thickness*wisps);
    gl_FragColor = vec4(glow, min(alpha,.92));
  }`

export function createSkywayJump(
  lane: FlightLane,
  aspect: number,
  photo: Texture,
  fuelMap: Texture,
) {
  const uniforms = {
    photo: { value: photo },
    fuelMap: { value: fuelMap },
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
  const geometry = new PlaneGeometry(2, 2)
  const mesh = new Mesh(geometry, material)
  // The orthographic sky plate is at clip-space z=.5. Place the luminous
  // vapour in front of the plate and behind the car and the gateway.
  const coronaMaterial = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 uvArt;
      void main() { uvArt=uv; gl_Position=vec4(position.xy,.3,1.); }`,
    fragmentShader: coronaFragment,
  })
  const corona = new Mesh(geometry, coronaMaterial)
  corona.frustumCulled = false
  corona.renderOrder = -1
  corona.visible = false
  mesh.frustumCulled = false
  mesh.renderOrder = 10
  mesh.visible = false
  return {
    mesh,
    corona,
    update(progress: number) {
      const age = (progress - jumpProgress) * flightSeconds
      mesh.visible = age > -1.15 && progress < 1
      corona.visible = mesh.visible && age < 0.21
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
      geometry.dispose()
      coronaMaterial.dispose()
      material.dispose()
    },
  }
}
