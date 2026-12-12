varying float vFoldPx;
varying float vCurlAngle;
varying vec2 vPaperUv;
varying vec3 vNormal;
uniform float uCornerLift;
uniform vec2 uFold;
uniform vec2 uSize;
uniform sampler2D uVerso, uFiber;

void main() {
  // Keep grain at a fixed scale as the paper and its contact form reflow.
  vec2 sheetPx = uSize * uFold.y * .5;
  vec3 diffuseColor = texture2D(uFiber, vPaperUv * sheetPx / 185.).rgb;
  vec2 pagePx = vPaperUv * uSize * uFold.y * 0.5;
  float stock = diffuseColor.r;
  float backInk = 1.0 - texture2D(uVerso, pagePx / vec2(540.0, 900.0)).r;
  // More light transmits at the free edges. Keep show-through quiet
  // beneath the article columns and the correspondence fields.
  float outer = pow(abs(2.0 * vPaperUv.x - 1.0), 2.5);
  float fold = vFoldPx + (stock - 0.57) * 5.0;
  float worn = exp(-abs(fold) / 48.) + 0.7 * smoothstep(.25, 1.6, vCurlAngle);
  // Thin pulp near the fold and the curl admits more of the back impression.
  float formation = texture2D(uFiber, pagePx / 970.).r - .6;
  diffuseColor *= 1.0 + formation * (.22 + .45 * worn)
    - backInk * (.043 + .12 * outer + .14 * worn);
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
  diffuseColor *= (1.0 + creaseLight + 0.032 * slope)
    * mix(vec3(0.968, 0.979, 1.014), vec3(1.20, 0.96, 0.76), min(1.35, grazing));
  // Local occlusion underneath the turned tip and sunset on its reverse.
  float diagonal = dot(fromRightTop, vec2(0.8, 0.6));
  float curlWidth = min(min(uSize.x, uSize.y) * uFold.y * 0.035, 44.0) * (1.0 + 0.35 * uCornerLift);
  float curlShadow = exp(-abs(diagonal - curlWidth * 0.97) / 5.0);
  diffuseColor *= 1.0 - 0.33 * curlShadow;
  diffuseColor += vec3(.09,.041,.007) * worn * (.3 + .7 * outer);
  if (!gl_FrontFacing) diffuseColor *= vec3(1.15, 1.065, 0.97);
  // Thin illuminated lip on the cut edge and shade under its turned tip.
  float edgePx = min(min(pagePx.x, uSize.x * uFold.y * 0.5 - pagePx.x),
                     min(pagePx.y, uSize.y * uFold.y * 0.5 - pagePx.y));
  diffuseColor *= 1.0 + 0.15 * exp(-max(edgePx, 0.0) / 1.5) - 0.08 * sin(vCurlAngle);
  // A broad skylight fills the shadows. The angled sun picks up each ripple.
  vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1. : -1.);
  float grazingLight = max(0., dot(n, normalize(vec3(2.3, 1.6, 3.5))));
  vec3 paper = diffuseColor * (vec3(.71,.72,.74) + vec3(.69,.65,.60)*grazingLight);
  paper += vec3(.07,.057,.04)*pow(1.-abs(n.z), 3.);
  gl_FragColor = vec4(paper, 1.);
  #include <colorspace_fragment>
}
