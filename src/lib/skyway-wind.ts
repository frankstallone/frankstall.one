// The red mask isolates the suspended fixtures from the sky photograph.
export const windFragment = `
  uniform sampler2D photo;
  uniform sampler2D windMask;
  uniform bool featherRoof;
  uniform vec2 artSize;
  uniform float seconds;
  varying vec2 artUV;

  // The fifth rail touches the fourth lantern in the wide photograph.
  // Isolate the fixture in the 800 x 453 mask, including the slanted bracket.
  float turnLamp(vec2 p) {
    float edge = 375.86 + .66 * clamp(p.y - 304., -1., 3.);
    return smoothstep(358.,362.,p.x) * (1. - smoothstep(edge-.65,edge+.4,p.x))
      * smoothstep(297.,302.,p.y) * (1. - smoothstep(319.,323.,p.y));
  }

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
    // Preserve the narrow tube lights where they pass close to the camera.
    float focus = smoothstep(.2,.53,sampleUV.y);
    vec3 color = texture2D(photo, sampleUV, -.45 * focus).rgb;
    vec2 p = vec2(sampleUV.x, 1. - sampleUV.y) * artSize;
    if (artSize.x > artSize.y && abs(p.x - 370.) < 22. && abs(p.y - 312.) < 18.) {
      vec2 shift = vec2(4., -2.5);
      vec3 sky = texture2D(photo, sampleUV + vec2(28. / artSize.x, 0.)).rgb;
      vec3 lamp = texture2D(photo, sampleUV + vec2(shift.x,-shift.y)/artSize).rgb;
      color = mix(mix(color, sky, turnLamp(p)), lamp, turnLamp(p + shift));
    }
    gl_FragColor = vec4(color, opacity);
    #include <colorspace_fragment>
  }
`
