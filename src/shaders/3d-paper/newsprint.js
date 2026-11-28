// The local module supplies the original's bundled Three.js (T) and GLSL hook.
function makeFiberTexture() {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 256
  const ctx = tile.getContext('2d')
  const pixels = ctx.createImageData(tile.width, tile.height)
  let seed = 7
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }

  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = (random() - 0.5) * 10
    pixels.data[i] = 234 + grain
    pixels.data[i + 1] = 226 + grain
    pixels.data[i + 2] = 206 + grain
    pixels.data[i + 3] = 255
  }
  ctx.putImageData(pixels, 0, 0)
  for (let i = 0; i < 900; i++) {
    const x = random() * tile.width
    const y = random() * tile.height
    ctx.strokeStyle = i % 2 ? 'rgba(65,47,26,.065)' : 'rgba(255,254,248,.13)'
    ctx.lineWidth = 0.6
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + random() * 3 - 1, y + random() * 2)
    ctx.stroke()
  }
  const texture = new T.CanvasTexture(tile)
  texture.encoding = T.sRGBEncoding
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  return texture
}

export function mountNewsprint(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'low-power',
  })
  renderer.outputEncoding = T.sRGBEncoding
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10)
  camera.position.z = 4

  const fiber = makeFiberTexture()
  const material = new T.MeshPhysicalMaterial({
    map: fiber,
    color: 0xffffff,
    side: T.DoubleSide,
    metalness: 0,
    roughness: 0.97,
    clearcoat: 0,
    specularIntensity: 0.08,
    alphaTest: 0.012,
  })
  const uniforms = {
    uTime: { value: 0 },
    uPhase: { value: 0.5 },
    uAmp: { value: 0.85 },
    uFreq: { value: 4.7 },
    uTwist: { value: 1.3 },
    uFlutter: { value: 0 },
    uCornerLift: { value: 0 },
    uFold: { value: new T.Vector2() }, // Fold offset and canvas height in CSS pixels.
    uSize: { value: new T.Vector2(2, 2) },
    uRim: { value: 0.06 },
    uRimA: { value: 0 },
    uSpecA: { value: 0 },
    uRimCol: { value: new T.Color(0xf1dcc8) },
  }
  applyOriginalShader(material, uniforms)
  const bendSheet = material.onBeforeCompile
  material.onBeforeCompile = (shader) => {
    bendSheet(shader)
    // Roll the free upper corner around a diagonal axis. Its arc shortens
    // the silhouette and turns the surface normal into the light.
    const bend = 'sheetPoint(uv, sheetP, objectNormal);'
    shader.vertexShader =
      'uniform float uCornerLift; uniform vec2 uFold; varying float vFoldPx; varying float vCornerShade;\n' +
      shader.vertexShader.replace(
        bend,
        bend +
          `
      // Keep the long sheet's edge curl proportional to its width. The fold
      // follows the boundary between the live articles and form as they reflow.
      float edgeWave = min(min(1.0, uSize.x / uSize.y), 390.0 / uFold.y);
      sheetP.y = mix((uv.y - 0.5) * uSize.y, sheetP.y, edgeWave);
      float crease = uFold.x + 2.0 * sin(6.0 * uv.x) + 3.0 * (uv.x - 0.5);
      vFoldPx = (0.5 - sheetP.y * 0.5) * uFold.y - crease;
      float ridge = exp(-abs(vFoldPx) / 20.0);
      sheetP.z += 0.018 * ridge;
      sheetP.x *= 1.0 - 0.012 * ridge;
      vec2 outward = vec2(0.8, 0.6);
      float band = min(uSize.x, uSize.y) * (0.095 + uCornerLift * 0.027);
      float distanceToTip = dot((1.0 - uv) * uSize, outward);
      float arc = max(0.0, band - distanceToTip);
      float radius = band / (1.42 + uCornerLift * 0.72);
      float angle = arc / radius;
      vCornerShade = smoothstep(0.12, 1.42, angle);
      sheetP.xy += outward * (sin(angle) * radius - arc);
      sheetP.z += radius * (1.0 - cos(angle));
      vec3 axis = vec3(outward.y, -outward.x, 0.0);
      objectNormal = objectNormal * cos(angle)
        + cross(axis, objectNormal) * sin(angle)
        + axis * dot(axis, objectNormal) * (1.0 - cos(angle));
    `,
      )
    shader.fragmentShader =
      'varying float vFoldPx; varying float vCornerShade;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float above = exp(-abs(vFoldPx + 2.0) / 12.0);
        float below = smoothstep(-1.0, 1.5, vFoldPx);
        float pressed = exp(-abs(vFoldPx) / 0.95);
        float foldLight = 1.0 - 0.22 * above * (1.0 - below)
          + 0.13 * exp(-abs(vFoldPx - 2.0) / 6.0) * below
          - 0.16 * pressed - 0.05 * below;
        diffuseColor.rgb *= foldLight * (1.0 - 0.23 * vCornerShade);`,
      )
  }
  const geometry = new T.PlaneGeometry(2, 2, 64, 48)
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  scene.add(mesh)
  const light = new T.DirectionalLight(0xfff9ee, 0.55)
  light.position.set(-2, 2.2, 3.5)
  scene.add(light, new T.AmbientLight(0xffffff, 0.66))

  // The shader uses UVs for the bend. Tile the fiber through the map's own
  // transform so its grain stays the same size when the form grows.
  let paintedProgress = NaN
  let paintedLift = NaN

  function resize(foldOffset) {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    renderer.setPixelRatio(
      Math.min(
        window.devicePixelRatio || 1,
        1.5,
        2048 / Math.max(width, height),
      ),
    )
    renderer.setSize(width, height, false)
    const aspect = width / height
    camera.left = -aspect
    camera.right = aspect
    camera.updateProjectionMatrix()
    // Give the curved outer edges 14 CSS pixels of clearance at each end.
    uniforms.uSize.value.set(2 * aspect, 2 - 56 / height)
    uniforms.uFold.value.set(foldOffset, height)
    fiber.repeat.set(width / 220, height / 220)
    paintedProgress = NaN
  }

  function paint(progress, cornerLift) {
    // A slow change of phase while the sheet enters. Reading and typing leave
    // the page at rest, and the horizontal type never moves with the curl.
    if (progress === paintedProgress && cornerLift === paintedLift) return
    paintedProgress = progress
    paintedLift = cornerLift
    uniforms.uTime.value = progress * 0.72
    uniforms.uCornerLift.value = cornerLift
    renderer.render(scene, camera)
  }

  function dispose() {
    geometry.dispose()
    material.dispose()
    fiber.dispose()
    renderer.dispose()
  }

  return { resize, paint, dispose }
}
