// The approved fire reference supplies optical density, temperature, and hot-core
// emission in RGB. The first two strips have their perspective removed. The last
// contains four isolated tongues with their original camera-facing silhouettes.
export const tireFireShader = `
  uniform sampler2D fuelMap;

  vec4 fireColor(vec3 fuel, float cooling, float density) {
    float heat = clamp(fuel.g - (1.-cooling)*.48, 0., 1.);
    vec3 color = mix(vec3(.63,.13,.045), vec3(1.,.51,.19), smoothstep(.0,.45,heat));
    color = mix(color, vec3(1.,.95,.78), smoothstep(.36,.97,heat));
    color += vec3(0.,.022,.11)*fuel.b;
    float alpha = fuel.r * cooling * density;
    return vec4(color*alpha,alpha);
  }

  vec4 burningFuel(float along, float rise, float side, float cooling) {
    vec2 flow = vec2(along * 12. + side * 8., rise * 9. - age*2.9);
    float roll = noise(flow * .70);
    float curl = noise(flow * 2.4 + roll * 2.5);
    float height = max(0.,rise);
    // Anchor the liquid at the tire. The incandescent folds above it advect.
    float u = along + (roll-.5)*(.007+height*.68) + (curl-.5)*height*.17;
    float v = rise*(2.68 + .92*(roll-.5)) + (curl-.5)*.018;
    float bank = side < 0. ? 2. : 1.;
    vec2 uv = vec2(1.-abs(mod(u,2.)-1.), (bank+clamp((v+.115)/.62,.006,.994))/3.);
    vec3 fuel = texture2D(fuelMap,uv).rgb;
    float edges = smoothstep(-.115,-.092,v)*(1.-smoothstep(.445,.507,v));
    return fireColor(fuel,cooling,edges);
  }

  vec4 tireFire(vec2 p, float side) {
    vec2 wheel = jump + vec2(side * .374, .17) * carWidth;
    vec2 ray = wheel - horizon;
    float depth = (p.x - horizon.x) / ray.x;
    float pixel = max(fwidth(p.y),.00001);
    float front = (1.16 - horizon.y) / ray.y;
    float lit = mix(1., front, smoothstep(0., .35, age));
    if (depth < .014 || depth > lit * 1.22) return vec4(0.);
    float ground = horizon.y + depth * ray.y;
    float rise = (ground - p.y) / (carWidth * depth);
    if (rise < -.44 || rise > .61) return vec4(0.);

    float along = log(front/depth)*.76 + .06;
    float draft = noise(vec2(along*21.+side*7.,rise*9.-age*1.8));
    float ageOfFuel = age - .43*depth/front + .25*draft;
    float cooling = 1. - smoothstep(1.50,2.45,ageOfFuel);
    float ends = smoothstep(.014,.054,depth)*(1.-smoothstep(lit*.96,lit*1.055,depth));
    float halo = exp(-abs(rise-.046)*11.)*(.14+.14*draft)*cooling*ends;
    vec4 fire = vec4(vec3(1.,.43,.16)*halo,halo);
    // Sample the storm plate only inside the hot air immediately above the rails.
    float plume = smoothstep(.05,.17,rise)*(1.-smoothstep(.20,.49,rise));
    float haze = plume*smoothstep(.34,.76,draft)*.25*cooling*ends*smoothstep(.08,.25,uvArt.y);
    vec2 gust = vec2(draft-.5, noise(vec2(along*13.,age*2.))-.5);
    vec3 sky = texture2D(photo, uvArt + gust*(carWidth*depth*.019)).rgb;
    vec3 air = mix(pow(sky,vec3(1./2.2)),vec3(.52,.39,.37),.22);
    fire = vec4(air*haze,haze) + fire*(1.-haze);

    // A strip of burning liquid lies in the flight plane. Across the width of
    // the strip are dark gaps, thin amber rivulets, and clusters of hot fuel.
    float bedDepth = max(.01,(p.y-horizon.y)/ray.y);
    float across = ((p.x-horizon.x)/bedDepth-ray.x)*side/carWidth;
    float stripU = log(front/bedDepth)*.82;
    // Index oil along/across the flight plane, so the incandescent channels
    // follow the wheel path all the way out of the frame. Interrupt the lanes
    // with smaller cooling patches, leaving a few white-hot pools in the bed.
    float drift = noise(vec2(stripU*9.,side*13.))-.5;
    vec2 oil = vec2(stripU*17.+side*19.,across*156.+drift*1.15);
    float channels = noise(oil);
    float patches = noise(oil*vec2(3.7,.58) + vec2(channels*1.7,6.2));
    float grain = noise(oil*vec2(5.6,1.9) + patches);
    float coalescence = channels*.63 + patches*.25 + grain*.12;
    float heat = smoothstep(.31,.77,coalescence);
    float width = 1.-smoothstep(.053,.093,abs(across)+.022*(patches-.5));
    width *= min(1.,bedDepth*25.)*(1.-smoothstep(lit*.95,lit*1.01,bedDepth));
    float soot = width*cooling*(.70-.31*heat);
    fire = vec4(vec3(.14,.075,.063)*soot,soot) + fire*(1.-soot);
    vec3 bed = vec3(heat, heat*mix(.53,.99,grain), heat*heat);
    vec4 coals = fireColor(bed,cooling,width*.95);
    fire = coals + fire*(1.-coals.a);
    vec4 sheet = burningFuel(along,rise,side,cooling)*ends;
    fire = sheet + fire*(1.-sheet.a);

    // Fuel pockets scale with projected depth. Camera-facing gas plumes rise
    // vertically from them, independent of the incline of the projected strip.
    float cell = floor(log(depth)/.12);
    for (int i=-2; i<=2; ++i) {
      float k = cell + float(i);
      float n = hash(vec2(k,side*51.));
      float d = exp((k+.23+.54*n)*.12);
      if (d < .030 || d > lit) continue;
      float footprint = carWidth*d*(.092+.086*n);
      float height = footprint*(1.13+.65*hash(vec2(k,side*27.)));
      vec2 base = horizon + ray*d;
      vec2 uv = vec2((p.x-base.x)/footprint+.50,(base.y-p.y)/height+.10);
      if (uv.y < 0. || uv.y > 1.) continue;
      float wind = sin(3.2*age + n*16. + uv.y*4.5);
      uv.x += uv.y*((n-.5)*.32 + wind*.13);
      uv.y *= 1.+.11*sin(age*6.+n*22.);
      if (uv.x < 0. || uv.x > 1. || uv.y > 1.) continue;
      if (n < .5) uv.x = 1.-uv.x;
      float tile = floor(hash(vec2(k,side*71.))*4.);
      // A quad at a cell boundary may cover different pockets. Choose the
      // mip from the projected footprint so unrelated UVs never bleed.
      float lod = max(0.,log2(pixel*max(256./footprint,192./height)));
      vec3 fuel = textureLod(fuelMap,vec2((tile+clamp(uv.x,.005,.995))*.25,
                                         clamp(uv.y,.005,.995)/3.),lod).rgb;
      float edge = smoothstep(.0,.1,uv.y)*(1.-smoothstep(.89,1.,uv.y));
      edge *= smoothstep(0.,.085,uv.x)*(1.-smoothstep(.915,1.,uv.x));
      vec4 tongue = fireColor(fuel,cooling,edge*(.67+.31*n));
      fire = tongue + fire*(1.-tongue.a);
    }
    return fire;
  }`
