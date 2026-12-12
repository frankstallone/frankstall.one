import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
} from 'three'
import { surfaceHeight } from './farm-details'

// Only the rear is visible through the gate. Bake the body, glass, bumper
// and tires into a single draw, at their actual scale in the landscape.
function coupe() {
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const box = new BoxGeometry()
  const corner = box.getAttribute('position')
  function panel(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    paint: number,
    taper = 0,
  ) {
    const offset = positions.length / 3
    const color = new Color(paint)
    for (let i = 0; i < corner.count; i++) {
      const upper = corner.getY(i) > 0
      const inset = upper ? taper : 0
      positions.push(
        x + corner.getX(i) * (w - inset),
        y + corner.getY(i) * h,
        z + corner.getZ(i) * (d - 2 * inset),
      )
      colors.push(color.r, color.g, color.b)
    }
    for (const index of box.index!.array) indices.push(offset + index)
  }
  panel(0, 0.58, 0, 1.86, 0.63, 4.17, 0x1c1c26, 0.11)
  panel(0, 1.04, -0.08, 1.73, 0.48, 2.86, 0x343646, 0.46)
  panel(0, 1.28, -0.08, 1.29, 0.05, 1.97, 0x76646a)
  panel(0, 0.87, 1.92, 1.81, 0.07, 0.32, 0x665967)
  panel(0, 0.4, 2.06, 1.88, 0.13, 0.16, 0x4b4146)
  panel(0, 0.61, 2.09, 0.33, 0.16, 0.04, 0xd1a979)
  for (const side of [-1, 1]) {
    panel(0.75 * side, 0.25, 1.47, 0.3, 0.52, 0.64, 0x0a0a10)
    panel(0.64 * side, 0.69, 2.08, 0.46, 0.16, 0.04, 0xff4113)
  }
  box.dispose()
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  return new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true }))
}

export function createDeparture() {
  const car = new Group()
  car.name = 'Last car on the farm road'
  car.add(coupe())
  // Rear lamps scatter through a low wake of silt. The small halo remains
  // legible after the lamps themselves project to less than one pixel.
  const haze = new ShaderMaterial({
    uniforms: { seconds: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: `
      varying vec2 p;
      void main(){
        p = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform float seconds;
      void main() {
        vec2 lamp = vec2(abs(p.x)-.64,p.y);
        vec2 size = max(vec2(.225,.079),fwidth(p)*.57);
        vec2 q = lamp/size;
        float bulb = exp(-dot(q,q));
        float bloom = exp(-dot(lamp,lamp)*5.2);
        float eddy = .09*sin(p.x*3.1-seconds*.91) + .08*sin(p.x*1.7+seconds*.67);
        vec2 wake = vec2(p.x*.36,(p.y+.39+eddy)*2.);
        float dust = exp(-dot(wake,wake)) * smoothstep(-.69,-.34,p.y);
        vec3 color = vec3(.94,.44,.15)*bulb + vec3(.52,.085,.019)*bloom
                   + vec3(.11,.065,.05)*dust;
        gl_FragColor = vec4(color,1.);
      }`,
  })
  const lamps = new Mesh(new PlaneGeometry(11, 3.5), haze)
  lamps.position.set(0, 0.69, 2.16)
  car.add(lamps)
  function update(seconds: number) {
    const depth = 55 + 70 * (1 - Math.exp(-seconds / 11))
    const x = -0.12 * Math.sin(depth * 0.43) - 0.14 * Math.sin(depth * 0.17)
    const rear = surfaceHeight(x, depth - 1.47)
    const front = surfaceHeight(x, depth + 1.47)
    car.position.set(x, (front + rear) * 0.5, -depth)
    car.rotation.x = Math.atan2(front - rear, 2.94)
    car.rotation.y =
      0.0516 * Math.cos(depth * 0.43) + 0.0238 * Math.cos(depth * 0.17)
    haze.uniforms.seconds.value = seconds
  }
  update(0)
  return { car, update }
}
