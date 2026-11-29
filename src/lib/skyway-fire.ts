// The top two rows of the atlas contain unwarped, photographed fuel strips.
// Each deposited mark keeps its position in the sky while its gas curls and
// cools. The leading edge follows the center of the corresponding rear tire.
export const tireFireShader = `
  uniform sampler2D fuelMap;
  uniform vec2 starts[2], directions[2], lengths, lit, widths;
  uniform float age, strength;
  varying vec2 p;

  float hash(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031, .11369, .13787));
    q += dot(q, q.yzx + 19.19);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
               mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
  }

  vec4 tireFire(int i, float side, float pixel) {
    vec2 delta = p - starts[i], heading = directions[i];
    float d = dot(delta,heading);
    float litLength = lit[i];
    float along = clamp(d / lengths[i], 0., 1.);
    float breadth = min(mix(widths.x,widths.y,along), max(2.*pixel,litLength*.22));
    float crossTrack = dot(delta,vec2(-heading.y,heading.x))*side;
    if (d < -pixel || d > litLength + pixel || abs(crossTrack) > 2.65*breadth) return vec4(0.);

    // The far end was laid down first. Pockets of fuel stay fixed while
    // their flames billow, contract toward each track, then burn out.
    float pocket = noise(vec2(log(1.+11.*max(0.,d))*8.,side*11.));
    float burnAge = age + .39*(1.-along) - .86*pocket;
    float cooling = smoothstep(1.05,2.48,burnAge);
    float remaining = 1.-smoothstep(1.72,2.78,burnAge);
    breadth *= mix(1.,.53,cooling);
    float across = crossTrack / breadth;
    if (remaining <= 0. || abs(across) > 2.65) return vec4(0.);

    // Project the moving gas onto the static fuel bed. The inner side of
    // each rail glows white at the base, with isolated tongues outside it.
    float depth = max(0., d);
    // Recover the reference's camera perspective from the log-unwrapped
    // atlas. The foreground contains the large billows near the viewer.
    float travel = 140. + 860.*(1.-exp(-depth/.40));
    float nearMark = i == 0 ? 740. : 670.;
    float farMark = i == 0 ? 155. : 150.;
    float u = log(travel/nearMark)/log(farMark/nearMark);
    vec2 stream = vec2(u*27.+side*19.,across*1.6-age*3.8);
    float flow = noise(stream);
    float swirl = noise(stream*2.6+flow);
    float curl = (flow-.5)*.20 + (swirl-.5)*.10;
    float lift = across + curl*(.20+max(across,0.)*.68);
    float altitude = (i == 0 ? .12 : .10) + lift*.18;
    float v = clamp((altitude+.115)/.62,.008,.992);
    float atlasU = u + (flow-.5)*(.002 + max(lift,0.)*.016);
    float row = i == 0 ? 2. : 1.;
    vec3 fuel = texture2D(fuelMap,vec2(1.-abs(mod(atlasU,2.)-1.),(row+v)/3.)).rgb;
    float coverage = fuel.r*smoothstep(-1.45,-.98,lift)*(1.-smoothstep(1.68,2.16,lift));
    vec3 heat = vec3(.94+.06*fuel.g, .15+fuel.g*.93, .095+fuel.b*.76);

    // Add outward-rolling gas in the near portion where the photographed
    // strip runs beyond the atlas. Advect its tips along the flight line.
    float pocketIndex = log(1.+11.*depth)*9.5;
    float cell = floor(pocketIndex);
    for (int k=-2; k<=2; ++k) {
      float key = cell + float(k);
      float seed = hash(vec2(key, side*41.));
      float center = (exp((key + .20 + .56*seed)/9.5)-1.)/11.;
      if (center < 0. || center > litLength) continue;
      float cellWidth = (1.+11.*center)/(11.*9.5);
      float span = min(breadth*(2.8+2.6*seed),1.3*cellWidth);
      vec2 uv = vec2(.50+(d-center)/span,(across+.17)/(1.18+.96*seed));
      uv.x += ((flow-.5)*.25 - .88 - .26*seed)*uv.y;
      uv.y *= 1.+.08*sin(6.*age+key*11.);
      if (min(uv.x,uv.y) <= 0. || max(uv.x,uv.y) >= 1.) continue;
      float tile = floor(hash(vec2(key,side*17.))*4.);
      if (seed < .5) uv.x = 1.-uv.x;
      float lod = max(0.,log2(max(256./span,192./(breadth*1.6))*pixel));
      vec3 plume = textureLod(fuelMap,vec2((tile+clamp(uv.x,.005,.995))*.25,
                                         clamp(uv.y,.005,.995)/3.),lod).rgb;
      float edge = smoothstep(0.,.15,uv.x)*(1.-smoothstep(.87,1.,uv.x));
      edge *= smoothstep(0.,.15,uv.y)*(1.-smoothstep(.90,1.,uv.y));
      edge *= 1.-smoothstep(1.65,2.30,abs(pocketIndex-key-.5));
      float weight = plume.r*edge*smoothstep(nearMark*.80,nearMark*1.24,travel)*.68;
      vec3 plumeHeat = vec3(1.,.15+.94*plume.g,.09+.78*plume.b);
      heat = mix(heat,max(heat,plumeHeat),weight);
      coverage = weight+coverage*(1.-weight);
    }

    // The jagged edge of the plume peels off behind the moving tire. Only
    // its narrow white core reaches the tire itself.
    float taper = min(litLength*.14, .006 + breadth*.38);
    float tail = smoothstep(-pixel,taper+pixel,d-abs(across)*breadth*.43);
    float tip = litLength - pow(max(0.,abs(across)-.12),1.28)*breadth*.64;
    float end = 1.-smoothstep(tip-pixel, tip+pixel, d);
    float hot = 1.-cooling;
    coverage *= mix(smoothstep(.17,.67,heat.g),1.,hot);
    float alpha = coverage * remaining * end * tail * strength;
    heat += vec3(.02,.035,.065)*smoothstep(.28,.96,heat.g);
    vec3 color = mix(vec3(.95,.30,.065)*(.50+.50*fuel.r),min(vec3(1.),heat),hot);
    float halo = exp(-abs(across-.13)*1.70)*(.22+.17*flow)*hot*remaining*end*tail*strength;
    return vec4(color*alpha + vec3(1.,.41,.11)*halo*(1.-alpha), alpha+halo*(1.-alpha));
  }

  void main() {
    float pixel = max(fwidth(p.y),.00001);
    vec4 a = tireFire(0,-1.,pixel);
    vec4 b = tireFire(1, 1.,pixel);
    vec4 light = b + a*(1.-b.a);
    if (light.a < .002) discard;
    gl_FragColor = vec4(light.rgb/light.a,light.a);
  }`
