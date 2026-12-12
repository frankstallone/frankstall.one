import { MathUtils, Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three'
import type { Texture } from 'three'
import {
  chargeStartSeconds,
  crossingSeconds,
  exitSeconds,
  flashSeconds,
  flightSeconds,
  ignitionSeconds,
  sampleFlight,
} from './skyway-lanes'
import { tireFireShader } from './skyway-fire'

// Measure both axes in picture heights. Crop the effect quads to their visible
// bounds so a phone only shades the hot air and the two narrow tire paths.
const vertexShader = `
  uniform float aspect;
  uniform vec2 boundsMin, boundsMax;
  varying vec2 p;
  void main() {
    p = mix(boundsMin, boundsMax, vec2(uv.x, 1.-uv.y));
    gl_Position = vec4(p.x / aspect * 2. - 1., 1. - p.y * 2., .3, 1.);
  }`

const coronaFragment = `
  uniform sampler2D photo;
  uniform float aspect, seconds, charge, radius;
  uniform vec2 nose;
  varying vec2 p;

  void main() {
    vec2 q = (p - nose) / radius * vec2(1., 1.26);
    float distance2 = dot(q, q);
    if (distance2 > 4.) discard;
    vec2 uv = vec2(p.x/aspect, 1.-p.y);
    float sky = dot(texture2D(photo,uv).rgb,vec3(.21,.72,.07));
    float wisps = .5 + .5*sin(q.x*9. + sin(q.y*11.-seconds*.8));
    float spill = charge * exp(-distance2*1.35) * (.31 + .42*pow(sky,.24));
    gl_FragColor = vec4(mix(vec3(.28,.55,.95),vec3(.38,.67,1.),wisps*.35),spill);
  }`

export function createSkywayJump(
  portrait: boolean,
  aspect: number,
  photo: Texture,
  fuelMap: Texture,
) {
  const point = ([x, y]: readonly number[]) => new Vector2(x * aspect, y)
  const crossing = sampleFlight(portrait, crossingSeconds)
  const final = sampleFlight(portrait, exitSeconds)
  const ends = final.wheels.map(point)
  const starts = crossing.wheels.map((wheel, i) => {
    // The discharge catches the short length of fuel directly aft of each
    // tire. Extend each wheel's projected ray to the first ignition mark.
    const anchor = point(wheel)
    // The rear deck projects past the wheels. Leave both burning lengths
    // visible beyond it when the car first crosses the lens.
    const back = (portrait ? 0.073 : 0.117) / (crossing.rear[1] - final.rear[1])
    return anchor.addScaledVector(anchor.clone().sub(ends[i]), back)
  })
  const widths = new Vector2(
    Math.max(0.001, starts[0].distanceTo(starts[1]) * 0.052),
    ends[0].distanceTo(ends[1]) * 0.16,
  )
  const trackDirections = ends.map((end, i) =>
    end.clone().sub(starts[i]).normalize(),
  )
  const clock = { value: 0 }
  const fire = {
    aspect: { value: aspect },
    fuelMap: { value: fuelMap },
    photo: { value: photo },
    age: clock,
    starts: { value: starts },
    directions: { value: trackDirections },
    lengths: {
      value: new Vector2(
        starts[0].distanceTo(ends[0]),
        starts[1].distanceTo(ends[1]),
      ),
    },
    lit: { value: new Vector2() },
    widths: { value: widths },
    strength: { value: 0 },
    boundsMin: { value: new Vector2() },
    boundsMax: { value: new Vector2() },
  }
  const cloud = {
    aspect: { value: aspect },
    photo: { value: photo },
    nose: { value: new Vector2() },
    radius: { value: 0 },
    seconds: clock,
    charge: { value: 0 },
    boundsMin: { value: new Vector2() },
    boundsMax: { value: new Vector2() },
  }
  const geometry = new PlaneGeometry(2, 2)
  const layer = (
    uniforms: typeof cloud | typeof fire,
    fragmentShader: string,
    order: number,
  ) => {
    const material = new ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    })
    const mesh = new Mesh(geometry, material)
    mesh.renderOrder = order
    mesh.frustumCulled = false
    mesh.visible = false
    return mesh
  }
  const corona = layer(cloud, coronaFragment, -1.75)
  const mesh = layer(fire, tireFireShader, 1)
  const wheelAt = new Vector2()
  const rear = new Vector2()

  return {
    mesh,
    corona,
    update(seconds: number, projectedNose?: Vector2) {
      const age = seconds - flashSeconds
      clock.value = age
      mesh.visible = seconds > ignitionSeconds && seconds < flightSeconds
      corona.visible = seconds > chargeStartSeconds && seconds < exitSeconds
      if (mesh.visible || corona.visible) {
        const pose =
          seconds >= exitSeconds ? final : sampleFlight(portrait, seconds)
        if (corona.visible) {
          const nose = cloud.nose.value.set(
            (projectedNose?.x ?? pose.front[0]) * aspect,
            projectedNose?.y ?? pose.front[1],
          )
          rear.set(pose.rear[0] * aspect, pose.rear[1])
          const radius = Math.max(0.042, nose.distanceTo(rear) * 0.67)
          cloud.radius.value = radius
          cloud.charge.value = pose.charge
          cloud.boundsMin.value.set(
            Math.max(0, nose.x - 2 * radius),
            Math.max(0, nose.y - 2 * radius),
          )
          cloud.boundsMax.value.set(
            Math.min(aspect, nose.x + 2 * radius),
            Math.min(1, nose.y + 2 * radius),
          )
        }
        if (mesh.visible) {
          const min = fire.boundsMin.value.set(Infinity, Infinity)
          const max = fire.boundsMax.value.set(-Infinity, -Infinity)
          let margin = 0
          for (let i = 0; i < 2; i++) {
            const [x, y] = pose.wheels[i]
            wheelAt.set(x * aspect, y)
            min.min(starts[i]).min(wheelAt)
            max.max(starts[i]).max(wheelAt)
            const length = wheelAt.sub(starts[i]).dot(trackDirections[i])
            fire.lit.value.setComponent(i, length)
            margin = Math.max(
              margin,
              MathUtils.lerp(
                widths.x,
                widths.y,
                length / fire.lengths.value.getComponent(i),
              ),
            )
          }
          min.addScalar(-margin * 8.1)
          max.addScalar(margin * 8.1)
          min.set(Math.max(0, min.x), Math.max(0, min.y))
          max.set(Math.min(aspect, max.x), Math.min(1, max.y))
          fire.strength.value = MathUtils.smoothstep(
            seconds,
            ignitionSeconds,
            crossingSeconds,
          )
        }
      }
      return age < 0 ? 0 : 1 - MathUtils.smoothstep(age, 0.045, 0.27)
    },
    dispose() {
      geometry.dispose()
      corona.material.dispose()
      mesh.material.dispose()
    },
  }
}
