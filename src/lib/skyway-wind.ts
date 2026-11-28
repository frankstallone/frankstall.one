// Red in the painted mask follows the suspended fixtures; green follows the
// canopy. Sample the photograph upstream to carry its pixels with the breeze.
export const windFragment = `
  uniform sampler2D photo;
  uniform sampler2D windMask;
  uniform sampler2D atlas;
  uniform vec4 skyRegion;
  uniform vec2 artSize;
  uniform float seconds;
  varying vec2 artUV;

  void main() {
    vec2 influence = texture2D(windMask, artUV).rg;
    vec2 local = (artUV - skyRegion.xy) / skyRegion.zw;
    bool inPatch = all(greaterThan(local, vec2(0.0))) && all(lessThan(local, vec2(1.0)));
    if (!inPatch && max(influence.r, influence.g) < 0.001) discard;

    float phase = artUV.x * 4.0 + artUV.y * 2.5;
    float breeze = sin(seconds * 0.76 - phase) + 0.36 * sin(seconds * 1.13 - phase * 1.7);
    vec2 drift = influence.r * vec2(3.7 * breeze, 1.15 * sin(seconds * 0.92 - phase));
    // Nearby leaf clusters flex at slightly different times as a gust passes.
    float ripple = sin(seconds * 2.4 + artUV.y * 78.0 - artUV.x * 43.0);
    drift += influence.g * vec2(1.8 * breeze + 0.65 * ripple, 0.65 * ripple);

    vec2 sampleUV = artUV - smoothstep(0.0, 1.5, seconds) * drift / artSize;
    vec3 color = texture2D(photo, sampleUV).rgb;
    if (inPatch) {
      // Restore the clouds underneath the independently moving foreground mesh.
      vec2 patchUV = clamp((sampleUV - skyRegion.xy) / skyRegion.zw, 0.001, 0.999);
      vec3 sky = texture2D(atlas, vec2(patchUV.x * 0.5, patchUV.y)).rgb;
      vec2 edge = min(local, 1.0 - local);
      color = mix(color, sky, smoothstep(0.0, 0.025, min(edge.x, edge.y)));
    }
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`
