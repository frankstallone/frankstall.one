import {
  BufferGeometry,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  MathUtils,
  Points,
  ShaderMaterial,
} from 'three'
import { groundHeight } from './farm-details'
import { seededRandom } from './terrain-grain'

const capacity = 192

export function createRoadDust() {
  const random = seededRandom(19551112)
  // Neighboring grains share a patch of roadside and a prevailing breeze.
  const patches = Array.from({ length: 29 }, () => {
    const depth = 5.1 + 30 * random() ** 1.7
    return {
      depth,
      x: (random() - 0.5) * depth * 1.18,
      wind: 0.059 + 0.052 * random(),
    }
  })
  const grains = Array.from({ length: capacity }, (_, i) => {
    const patch = patches[i % patches.length]
    return {
      x: patch.x + (random() - 0.5) * (0.65 + 0.14 * patch.depth),
      depth: patch.depth * (0.85 + random() * 0.3),
      altitude: 0.16 + 0.79 * random() ** 1.65,
      wind: patch.wind * (0.84 + random() * 0.32),
      phase: random(),
      lifetime: 15 + random() * 17,
      diameter: 0.012 + 0.018 * random() ** 2,
    }
  })
  const geometry = new BufferGeometry()
  const moving = new InterleavedBuffer(new Float32Array(capacity * 4), 4)
  moving.setUsage(DynamicDrawUsage)
  const positions = new InterleavedBufferAttribute(moving, 3, 0)
  const fades = new InterleavedBufferAttribute(moving, 1, 3)
  geometry.setAttribute('position', positions)
  geometry.setAttribute('fade', fades)
  geometry.setAttribute(
    'diameter',
    new Float32BufferAttribute(
      grains.map((g) => g.diameter),
      1,
    ),
  )
  const material = new ShaderMaterial({
    transparent: true,
    depthTest: true,
    depthWrite: false,
    uniforms: { viewportHeight: { value: 1 }, dpr: { value: 1 } },
    vertexShader: `
      uniform float viewportHeight, dpr;
      attribute float diameter, fade;
      varying float alpha, warmth;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * eye;
        float projected = diameter * .5 * viewportHeight * projectionMatrix[1][1] / -eye.z;
        gl_PointSize = clamp(projected, 1.65, 4.25) * dpr;
        // The narrow warm part of the horizon lies west of the road.
        float azimuth = atan(position.x - cameraPosition.x, cameraPosition.z - position.z);
        warmth = exp(-8. * pow(abs(azimuth + .158), 2.));
        alpha = fade * (.25 + .25 * warmth) * clamp(projected / 1.65, .36, 1.);
      }`,
    fragmentShader: `
      varying float alpha, warmth;
      void main() {
        vec2 grain = (gl_PointCoord - .5) * vec2(1.9, 2.2);
        grain.x += .23 * grain.y;
        float coverage = 1. - smoothstep(.12, 1., dot(grain, grain));
        vec3 silt = mix(vec3(.35, .39, .46), vec3(.72, .59, .45), warmth);
        gl_FragColor = sRGBTransferEOTF(vec4(silt, alpha * coverage));
        #include <colorspace_fragment>
      }`,
  })
  const points = new Points(geometry, material)
  points.name = 'Windblown road dust'
  // World positions move through the initial bounds. The whole patch costs a single draw.
  points.frustumCulled = false
  geometry.setDrawRange(0, capacity)

  function update(timeSeconds: number) {
    for (let i = 0; i < geometry.drawRange.count; i++) {
      const grain = grains[i]
      const age = (timeSeconds / grain.lifetime + grain.phase) % 1
      const eddy = age * Math.PI * 2 + grain.phase * 11
      const x =
        grain.x +
        (age - 0.5) * grain.wind * grain.lifetime +
        0.075 * Math.sin(eddy)
      const depth = grain.depth + 0.12 * Math.cos(eddy * 1.3)
      const lift = grain.altitude + 0.054 * Math.sin(eddy * 2)
      const fade = MathUtils.smoothstep(Math.min(age, 1 - age), 0, 0.14)
      positions.setXYZ(i, x, groundHeight(x, depth) + lift, -depth)
      fades.setX(i, fade)
    }
    moving.needsUpdate = true
  }

  function resize(width: number, height: number, pixelRatio: number) {
    geometry.setDrawRange(
      0,
      MathUtils.clamp(Math.round((width * height) / 7100), 32, capacity),
    )
    material.uniforms.viewportHeight.value = height
    material.uniforms.dpr.value = pixelRatio
  }

  update(0)
  return { points, resize, update }
}
