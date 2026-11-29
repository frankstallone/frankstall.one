// The local module supplies the original's bundled Three.js (T) and GLSL hook.
function makeFiberTexture() {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 512
  const ctx = tile.getContext('2d')
  const pixels = ctx.createImageData(tile.width, tile.height)
  let seed = 7
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }

  // Pulp clumps in the sieve before the sheet dries. Sample the same
  // seamless random field at several scales so formation survives zooming out.
  const cells = Float32Array.from({ length: 64 * 64 }, () => random() - 0.5)
  const formation = (x, y, scale) => {
    const col = Math.floor(x / scale)
    const row = Math.floor(y / scale)
    const fx = (x % scale) / scale
    const fy = (y % scale) / scale
    const period = tile.width / scale
    const at = (dx, dy) =>
      cells[((row + dy) % period) * 64 + ((col + dx) % period)]
    return (
      (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) +
      (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy
    )
  }
  for (let y = 0; y < tile.height; y++) {
    for (let x = 0; x < tile.width; x++) {
      const i = (y * tile.width + x) * 4
      const grain =
        (random() - 0.5) * 18 + formation(x, y, 8) * 7 + formation(x, y, 32) * 7
      pixels.data[i] = 206 + grain
      pixels.data[i + 1] = 195 + grain
      pixels.data[i + 2] = 189 + grain
      pixels.data[i + 3] = 255
    }
  }
  ctx.putImageData(pixels, 0, 0)
  for (let i = 0; i < 6500; i++) {
    const x = random() * tile.width
    const y = random() * tile.height
    ctx.strokeStyle = i % 2 ? 'rgba(58,45,41,.14)' : 'rgba(255,251,239,.25)'
    ctx.lineWidth = 0.55 + random() * 0.5
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + random() * 5 - 2, y + random() * 3 - 1)
    ctx.stroke()
  }
  const texture = new T.CanvasTexture(tile)
  texture.encoding = T.sRGBEncoding
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  return texture
}

// A second impression seen through the stock. The words come from the public
// articles on the front. Form values never enter a texture.
function makeVersoTexture(stories) {
  const tile = document.createElement('canvas')
  tile.width = 600
  tile.height = 720
  const ctx = tile.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, tile.width, tile.height)
  ctx.translate(tile.width, 0)
  ctx.scale(-1, 1)
  ctx.fillStyle = '#222'
  for (const [index, story] of stories.entries()) {
    const x = 16 + 290 * index
    for (const y of [26 + index * 15, 364 - index * 14]) {
      ctx.fillRect(x, y, 253, 1)
      ctx.font = 'bold 18px sans-serif'
      ctx.fillText(story.title, x, y + 23, 253)
      ctx.font = '12px Georgia, serif'
      let line = ''
      let baseline = y + 44
      for (const word of story.copy.split(/\s+/)) {
        const next = line + word + ' '
        if (ctx.measureText(next).width > 250) {
          ctx.fillText(line, x, baseline)
          line = ''
          baseline += 14
        }
        line += word + ' '
      }
      ctx.fillText(line, x, baseline)
    }
  }
  const texture = new T.CanvasTexture(tile)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  return texture
}

export function mountNewsprint(canvas, stories) {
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
  const verso = makeVersoTexture(stories)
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
    uVerso: { value: verso },
    uTime: { value: 0 },
    uPhase: { value: 0.5 },
    uAmp: { value: 0.42 },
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
    const varyings =
      'varying float vFoldPx; varying float vCurlAngle; varying vec2 vPaperUv;\n'
    shader.vertexShader =
      varyings +
      'uniform float uCornerLift; uniform vec2 uFold;\n' +
      shader.vertexShader.replace(
        bend,
        bend +
          `
      // Keep the long sheet's edge curl proportional to its width. The fold
      // follows the boundary between the live articles and form as they reflow.
      float edgeWave = min(min(1.0, uSize.x / uSize.y), 390.0 / uFold.y);
      sheetP.y = mix((uv.y - 0.5) * uSize.y, sheetP.y, edgeWave);
      vPaperUv = uv;
      float crease = uFold.x + 2.6 * sin(7.0 * uv.x) + 1.1 * sin(31.0 * uv.x)
        + 0.55 * sin(87.0 * uv.x) + 2.4 * (uv.x - 0.5);
      float unitsPerPx = 2.0 / uFold.y;
      // Softly scalloped cut edges. Displace only the unprinted margins.
      float side = pow(abs(uv.x * 2.0 - 1.0), 10.0);
      float lip = pow(abs(uv.y * 2.0 - 1.0), 18.0);
      sheetP.x += unitsPerPx * side * (1.5 * sin(37.0 * uv.y) + 0.7 * sin(83.0 * uv.y));
      sheetP.y += unitsPerPx * lip * (1.2 * sin(21.0 * uv.x) + 0.65 * sin(64.0 * uv.x));
      vFoldPx = (0.5 - sheetP.y * 0.5) * uFold.y - crease;
      float ridge = exp(-abs(vFoldPx) / 20.0);
      sheetP.z += 0.018 * ridge;
      sheetP.x *= 1.0 - 0.006 * ridge;
      vec2 outward = vec2(0.8, 0.6);
      float band = min(min(uSize.x, uSize.y) * 0.07, 44.0 * unitsPerPx) * (1.0 + 0.35 * uCornerLift);
      float distanceToTip = dot((1.0 - uv) * uSize, outward);
      float arc = max(0.0, band - distanceToTip);
      // The paper bends over a small radius and then straightens again into
      // a turned flap. Its underside appears at the silhouette of the same mesh.
      float radius = band * 0.20;
      float angle = min(arc / radius, 2.48 + uCornerLift * 0.30);
      float flap = arc - angle * radius;
      vCurlAngle = angle;
      sheetP.xy += outward * (sin(angle) * radius + cos(angle) * flap - arc);
      sheetP.z += radius * (1.0 - cos(angle)) + sin(angle) * flap;
      vec3 axis = vec3(outward.y, -outward.x, 0.0);
      objectNormal = objectNormal * cos(angle)
        + cross(axis, objectNormal) * sin(angle)
        + axis * dot(axis, objectNormal) * (1.0 - cos(angle));
    `,
      )
    shader.fragmentShader =
      varyings +
      'uniform sampler2D uVerso; uniform float uCornerLift; uniform vec2 uFold; uniform vec2 uSize;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 pagePx = vPaperUv * uSize * uFold.y * 0.5;
        float stock = sampledDiffuseColor.r;
        float backInk = 1.0 - texture2D(uVerso, pagePx / vec2(420.0, 504.0)).r;
        // More light transmits at the free edges. Keep show-through quiet
        // beneath the article columns and the correspondence fields.
        float outer = pow(abs(2.0 * vPaperUv.x - 1.0), 2.5);
        diffuseColor.rgb *= 1.0 - backInk * (0.065 + 0.145 * outer);
        float fold = vFoldPx + (stock - 0.57) * 5.0;
        float above = max(-fold, 0.0);
        float below = max(fold, 0.0);
        float upper = 1.0 - smoothstep(-1.6, 1.6, fold);
        float creaseLight = upper * (0.29 * exp(-above / 5.0) - 0.08 * exp(-above / 23.0))
          - (1.0 - upper) * (0.30 * exp(-below / 7.0) + 0.075 * exp(-below / 24.0));
        float slope = sin(19.0 * vPaperUv.x + 0.7 * sin(pagePx.y / 170.0));
        vec2 fromRightTop = (1.0 - vPaperUv) * uSize * uFold.y * 0.5;
        float rim = exp(-fromRightTop.x / 15.0);
        float grazing = smoothstep(0.63, 1.0, vPaperUv.x) * (0.36 + 0.2 * slope)
          + 0.7 * rim + 0.45 * smoothstep(0.3, 1.7, vCurlAngle);
        diffuseColor.rgb *= (1.0 + creaseLight + 0.032 * slope)
          * mix(vec3(0.968, 0.979, 1.014), vec3(1.20, 0.96, 0.76), min(1.35, grazing));
        // Local occlusion underneath the turned tip and sunset on its reverse.
        float diagonal = dot(fromRightTop, vec2(0.8, 0.6));
        float curlWidth = min(min(uSize.x, uSize.y) * uFold.y * 0.035, 44.0) * (1.0 + 0.35 * uCornerLift);
        float curlShadow = exp(-abs(diagonal - curlWidth * 0.97) / 5.0);
        diffuseColor.rgb *= 1.0 - 0.19 * curlShadow;
        if (!gl_FrontFacing) diffuseColor.rgb *= vec3(1.15, 1.065, 0.97);
        // Thin illuminated lip on the cut edge and shade under its turned tip.
        float edgePx = min(min(pagePx.x, uSize.x * uFold.y * 0.5 - pagePx.x),
                           min(pagePx.y, uSize.y * uFold.y * 0.5 - pagePx.y));
        diffuseColor.rgb *= 1.0 + 0.15 * exp(-max(edgePx, 0.0) / 1.5) - 0.08 * sin(vCurlAngle);`,
      )
  }
  const geometry = new T.PlaneGeometry(2, 2, 96, 104)
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  scene.add(mesh)
  const light = new T.DirectionalLight(0xfff9ee, 0.55)
  light.position.set(2.3, 1.6, 3.5)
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
        3072 / Math.max(width, height),
        Math.sqrt(3000000 / (width * height)),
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
    fiber.repeat.set(width / 310, height / 310)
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
    verso.dispose()
    renderer.dispose()
  }

  return { resize, paint, dispose }
}
