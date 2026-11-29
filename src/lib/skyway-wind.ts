// The red mask isolates the suspended fixtures from the sky photograph.
export const windFragment = `
  uniform sampler2D photo;
  uniform sampler2D windMask;
  uniform bool featherRoof;
  uniform vec2 artSize;
  uniform float seconds;
  varying vec2 artUV;

  void main() {
    vec4 mask = texture2D(windMask, artUV);
    // The picture already fades into the street. Fade out the moving copy
    // before that blend so it cannot build up a second layer of sky there.
    float opacity = featherRoof ? smoothstep(0.97, 1.0, mask.a) : 1.;
    if (mask.r < 0.001 || opacity < 0.001) discard;

    float phase = artUV.x * 4.0 + artUV.y * 2.5;
    float breeze = sin(seconds * 0.76 - phase) + 0.36 * sin(seconds * 1.13 - phase * 1.7);
    vec2 drift = mask.r * vec2(3.7 * breeze, 1.15 * sin(seconds * 0.92 - phase));

    vec2 sampleUV = artUV - smoothstep(0.0, 1.5, seconds) * drift / artSize;
    vec3 color = texture2D(photo, sampleUV).rgb;
    gl_FragColor = vec4(color, opacity);
    #include <colorspace_fragment>
  }
`
