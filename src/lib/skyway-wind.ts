// Red in the painted mask follows the suspended fixtures; green follows the
// canopy. Sample the photograph upstream to carry its pixels with the breeze.
export const windFragment = `
  uniform sampler2D photo;
  uniform sampler2D windMask;
  uniform bool featherRoof;
  uniform vec2 artSize;
  uniform float seconds;
  varying vec2 artUV;

  void main() {
    vec4 mask = texture2D(windMask, artUV);
    vec2 influence = vec2(mask.r, featherRoof ? 0. : mask.g);
    if (max(influence.r, influence.g) < 0.001) discard;

    float phase = artUV.x * 4.0 + artUV.y * 2.5;
    float breeze = sin(seconds * 0.76 - phase) + 0.36 * sin(seconds * 1.13 - phase * 1.7);
    vec2 drift = influence.r * vec2(3.7 * breeze, 1.15 * sin(seconds * 0.92 - phase));
    // In the single-photo layout the crown is part of this sky plate. In
    // the panorama the street pass owns the tree throughout the descent.
    float ripple = sin(seconds * 2.4 + artUV.y * 78.0 - artUV.x * 43.0);
    drift += influence.g * vec2(3.2 * breeze + 0.9 * ripple, 0.8 * ripple);

    vec2 sampleUV = artUV - smoothstep(0.0, 1.5, seconds) * drift / artSize;
    vec3 color = texture2D(photo, sampleUV).rgb;
    gl_FragColor = vec4(color, featherRoof ? mask.a : 1.);
    #include <colorspace_fragment>
  }
`
