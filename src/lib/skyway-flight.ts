import {
  AdditiveBlending,
  CanvasTexture,
  DirectionalLight,
  DoubleSide,
  EquirectangularReflectionMapping,
  FogExp2,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  PMREMGenerator,
  PointLight,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
  type WebGLRenderer,
} from 'three'
import { createDeloreanBody } from './skyway-delorean-body'
import { createDeloreanHardware } from './skyway-delorean-hardware'
import { createDeloreanPose } from './skyway-delorean-pose'
import { crossingSeconds, exitSeconds, sampleFlight } from './skyway-lanes'
import { afterPaint } from './scene-frame'

function skyReflections(renderer: WebGLRenderer, plate: HTMLImageElement) {
  // The camera sees one direction of the sky. Mirror its cloud banks around
  // the car and use a dark ground hemisphere for reflections under the doors.
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  for (let i = 0; i < 2; i++) {
    ctx.save()
    ctx.translate(i ? 512 : 0, 0)
    ctx.scale(i ? -1 : 1, 1)
    ctx.drawImage(plate, 0, 0, plate.width, plate.height * 0.88, 0, 0, 256, 136)
    ctx.restore()
  }
  const ground = ctx.createLinearGradient(0, 128, 0, 256)
  ground.addColorStop(0, 'rgba(101,83,98,0)')
  ground.addColorStop(0.1, '#806b71')
  ground.addColorStop(0.22, '#404552')
  ground.addColorStop(0.65, '#242d39')
  ground.addColorStop(1, '#252830')
  ctx.fillStyle = ground
  ctx.fillRect(0, 128, 512, 128)
  // Broad areas of open sky give the brushed panels a moving highlight
  // against the darker reflected clouds and roofs.
  for (const [x, y, w, h, color] of [
    [125, 89, 100, 25, 'rgba(213,228,255,0.88)'],
    [352, 125, 74, 12, 'rgba(255,212,168,0.95)'],
    [289, 170, 61, 13, 'rgba(255,167,82,0.88)'],
    [98, 196, 38, 33, 'rgba(104,164,225,0.68)'],
  ] as const) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(w, h)
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    light.addColorStop(0, color)
    light.addColorStop(1, 'transparent')
    ctx.fillStyle = light
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  const sky = new CanvasTexture(canvas)
  sky.mapping = EquirectangularReflectionMapping
  sky.colorSpace = SRGBColorSpace
  const filter = new PMREMGenerator(renderer)
  try {
    return filter.fromEquirectangular(sky)
  } finally {
    filter.dispose()
    sky.dispose()
  }
}

function headlampGlare() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  glow.addColorStop(0, 'rgba(255,255,247,.97)')
  glow.addColorStop(0.11, 'rgba(255,243,202,.94)')
  glow.addColorStop(0.26, 'rgba(255,195,116,.30)')
  glow.addColorStop(0.56, 'rgba(242,173,89,.05)')
  glow.addColorStop(1, 'rgba(242,173,89,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 64, 64)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

// The charged air forms a bow in front of the fascia. Its thin filaments sit
// on a curved shell and follow the bumper as it pitches past the camera.
function chargeBow() {
  const material = new ShaderMaterial({
    uniforms: { energy: { value: 0 }, time: { value: 0 } },
    side: DoubleSide,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    vertexShader: `
      varying vec3 shell, eyeNormal, toEye;
      void main() {
        shell = position;
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        eyeNormal = normalMatrix * normal;
        toEye = -eye.xyz;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      uniform float energy, time;
      varying vec3 shell, eyeNormal, toEye;
      void main() {
        float cap = smoothstep(-.26,.43,shell.z);
        float rim = pow(1. - abs(dot(normalize(eyeNormal), normalize(toEye))), 2.8);
        float wave = sin(shell.x*19.+time*10.)*.026 + sin(shell.x*43.-time*17.)*.013;
        float band = abs(shell.y - .06 - .19*shell.x*shell.x - wave);
        float filament = exp(-band*96.) + .30*exp(-abs(band-.115)*75.);
        float haze = exp(-band*9.);
        float wake = .68 + .19*sin(shell.x*15. + shell.y*9. + time*8.)
                         + .13*sin(shell.y*21. - time*13.);
        float alpha = energy * cap * (.22*rim*wake + .26*haze + 1.18*filament);
        if (alpha < .008) discard;
        vec3 light = mix(vec3(.095,.37,1.), vec3(.76,.94,1.), min(1.,filament+.31*rim));
        gl_FragColor = vec4(light, min(alpha,1.));
        #include <colorspace_fragment>
      }`,
  })
  material.forceSinglePass = true
  const bow = new Mesh(new SphereGeometry(1, 36, 20), material)
  bow.name = 'Air discharge ahead of the bumper'
  bow.position.set(0, 0.41, 2.02)
  bow.scale.set(1.01, 0.26, 0.28)
  return bow
}

export async function createSkywayFlight(
  renderer: WebGLRenderer,
  plate: HTMLImageElement,
  portrait: boolean,
  aspect: number,
) {
  const pose = createDeloreanPose(aspect)
  const scene = new Scene()
  const car = new Group()
  car.name = 'DeLorean'
  const hardware = createDeloreanHardware()
  await afterPaint()
  car.add(createDeloreanBody(), hardware.group)
  await afterPaint()
  let reflection = skyReflections(renderer, plate)
  scene.environment = reflection.texture
  scene.environmentIntensity = 3.7
  scene.fog = new FogExp2(0x64758d, 0.005)
  const skylight = new HemisphereLight(0xd3e4ff, 0x98939e, 1.1)
  const sunset = new DirectionalLight(0xffce9a, 3.3)
  sunset.position.set(5, 1.4, 4)
  const rim = new DirectionalLight(0xb6d8ff, 3.2)
  rim.position.set(-3, 4, -5)
  // Place the last amber beacon in the floor's reflection at the crossing.
  // It stays in world space so the highlight races along the moving panels.
  const pass = sampleFlight(portrait, crossingSeconds)
  const floor = new Vector3(0, -1, 0).applyQuaternion(pass.rotation)
  const reflected = pass.position.clone().normalize().reflect(floor)
  const beacon = new PointLight(0xffa350, 24, 7)
  beacon.position.copy(pass.position).addScaledVector(reflected, 2.8)
  scene.add(car, skylight, sunset, rim, beacon)
  const bow = chargeBow()
  car.add(bow)
  const frontCharge = new PointLight(0x92c6ff, 0, 3)
  frontCharge.position.set(-0.74, -0.31, 1.53)
  const rearCharge = new PointLight(0x608fff, 0, 3)
  rearCharge.position.set(0.73, -0.41, -0.94)
  car.add(frontCharge, rearCharge)

  const glow = headlampGlare()
  // This halo forms in the lens. The reflector and bulb stay depth-tested,
  // but the bumper must not slice a triangle out of the light spill.
  const lampMaterial = new SpriteMaterial({
    map: glow,
    transparent: true,
    blending: AdditiveBlending,
    depthTest: false,
    depthWrite: false,
  })
  for (const x of [-0.653, 0.653]) {
    const lamp = new Sprite(lampMaterial)
    lamp.position.set(x, 0.493, 2.13)
    lamp.scale.set(1.48, 0.9, 1)
    car.add(lamp)
  }
  const toCamera = new Vector3()
  const forward = new Vector3()
  const nose = new Vector2()
  return {
    car,
    scene,
    camera: pose.camera,
    nose,
    restoreReflections() {
      reflection.dispose()
      reflection = skyReflections(renderer, plate)
      scene.environment = reflection.texture
    },
    update(seconds: number) {
      car.visible = seconds >= 0 && seconds < exitSeconds
      if (!car.visible) return 0
      const sample = sampleFlight(portrait, seconds)
      pose.update(car, sample)
      // Project the real bumper into the sky pass to light the clouds ahead of it.
      car.localToWorld(forward.set(0, 0.45, 2.11)).project(pose.camera)
      nose.set((forward.x + 1) * 0.5, (1 - forward.y) * 0.5)
      hardware.update(sample.charge, seconds)
      const energy = sample.charge ** 2
      // The roof catches open sky on the first bank, before the electrical arc.
      rim.intensity =
        3.2 + 4.8 * (1 - MathUtils.smoothstep(seconds, 0.55, 1.04))
      bow.visible = energy > 0.015
      bow.material.uniforms.energy.value = energy
      bow.material.uniforms.time.value = seconds
      frontCharge.intensity = energy * (5.2 + 0.51 * Math.sin(seconds * 31))
      rearCharge.intensity = energy * (3.7 + 0.38 * Math.sin(seconds * 37))
      toCamera.copy(pose.camera.position).sub(car.position).normalize()
      forward.set(0, 0, 1).applyQuaternion(car.quaternion)
      lampMaterial.opacity =
        (1.8 - 0.72 * energy) *
        MathUtils.smoothstep(forward.dot(toCamera), 0.08, 0.86)
      return energy
    },
    dispose() {
      const geometries = new Set<BufferGeometry>()
      const materials = new Set<Material>()
      car.traverse((part) => {
        if (!(part instanceof Mesh)) return
        geometries.add(part.geometry)
        for (const material of [part.material].flat()) materials.add(material)
      })
      for (const geometry of geometries) geometry.dispose()
      for (const material of materials) material.dispose()
      lampMaterial.dispose()
      glow.dispose()
      reflection.dispose()
    },
  }
}
