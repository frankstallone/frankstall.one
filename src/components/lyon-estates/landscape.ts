import {
  BackSide,
  BufferGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  HemisphereLight,
  Mesh,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Texture,
} from 'three'
import { ridgeCrest } from './ridge'
import { makeEarthGrain } from './terrain-grain'
import {
  addFarmDetails,
  groundHeight,
  terrainX,
  terrainDepth,
} from './farm-details'

function fieldMaterial(grain: Texture, fragment: string) {
  return new ShaderMaterial({
    uniforms: { grain: { value: grain } },
    vertexShader: `
      varying vec3 world;
      void main() {
        world = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D grain;
      varying vec3 world;
      float gaussian(float x) { return exp(-x*x); }
      void main() {
        ${fragment}
        // The palette is specified in display sRGB, Three composites in linear.
        gl_FragColor = sRGBTransferEOTF(vec4(clamp(rgb / 255., 0., 1.), 1.));
        #include <colorspace_fragment>
      }`,
  })
}

function blueHour(grain: Texture) {
  const material = fieldMaterial(
    grain,
    `
    vec3 ray = normalize(world - cameraPosition);
    float azimuth = atan(ray.x, -ray.z);
    float altitude = asin(clamp(ray.y, -1., 1.));
    // Broad-scattering blue overhead gives way to violet haze and then a
    // narrow apricot band. Azimuth shifts both the exposure and the band hue.
    float west = gaussian((azimuth + .245)*1.83);
    float h = max(altitude, 0.);
    vec3 upper = mix(vec3(4.,28.,57.), vec3(22.,65.,108.), west);
    vec3 middle = mix(vec3(18.,55.,98.),vec3(103.,134.,179.),west);
    vec3 haze = mix(vec3(41.,74.,113.),vec3(175.,177.,201.),west);
    vec3 rose = mix(vec3(57.,74.,103.),vec3(231.,199.,184.),west);
    vec3 ember = mix(vec3(71.,78.,97.),vec3(254.,169.,129.),west);
    vec3 rgb = mix(ember,rose,smoothstep(.001,.041,h));
    rgb = mix(rgb,haze,smoothstep(.027,.079,h));
    rgb = mix(rgb,middle,smoothstep(.068,.144,h));
    rgb = mix(rgb,upper,smoothstep(.127,.256,h));
    rgb = mix(rgb,vec3(3.,13.,34.),smoothstep(.22,.53,h));
    // The first stars are fixed to the sky. Keep the faintest just above a
    // pixel wide, including at a phone's wider vertical angle of view.
    vec2 cell = vec2(azimuth, altitude) * 31.;
    vec3 seed = fract(vec3(floor(cell).xyx)*vec3(.1031,.1030,.0973));
    seed += dot(seed, seed.yzx+33.33);
    vec3 star = fract((seed.xxy+seed.yzz)*seed.zyx);
    vec2 offset = (fract(cell)-.18-.64*star.xy) / fwidth(cell);
    float point = exp(-dot(offset,offset)*2.1);
    rgb += vec3(137.,155.,182.) * point * smoothstep(.85,.995,star.z) * smoothstep(.096,.31,h);
    // Thin, discontinuous layers of purple cirrus over the setting light.
    vec2 sky = vec2(azimuth, altitude);
    // The cirrus bank follows a shallow layer of moving air: thin tails
    // shear from its western end, deepening to a diffuse violet band eastward.
    float fetch = smoothstep(-.235,-.065,azimuth);
    float sweep = smoothstep(-.277,-.156,azimuth)*(1.-smoothstep(.036,.13,azimuth));
    float billow = texture2D(grain,vec2(azimuth*1.5,.402)).r-.5;
    float strand = altitude-(.0168+.0082*fetch+.0038*billow+.0015*sin(azimuth*35.));
    vec2 wind = vec2(azimuth, strand+.0013*sin(azimuth*68.)+.003*billow);
    float vapor = texture2D(grain, wind*vec2(1.9,19.)+vec2(.07,.34)).r;
    float threads = texture2D(grain, wind*vec2(4.1,53.)+vec2(.33,.13*vapor)).g;
    float filigree = texture2D(grain, wind*vec2(9.7,91.)+.088*threads).g;
    float thickness = .0014 + .0038*fetch + .0038*vapor;
    float body = gaussian((strand+.0024*(threads-.5))/thickness);
    float density = body * (.38 + .63*vapor + .37*threads + .27*filigree);
    float torn = mix(.78,.43,fetch) + .34*(.51-vapor);
    float veil = smoothstep(torn-.22,torn+.29,density)*body;
    veil *= .68 + .54*smoothstep(.34,.66,threads*.66+filigree*.34);
    veil += .15*gaussian((strand+.0018*sin(azimuth*94.)-.0052)/.0015)
                * smoothstep(.33,.68,threads);
    // Wind draws translucent threads off the upper edge with open sky between.
    float tail = gaussian((strand+.0038+.0031*threads)/(.0012+.0010*vapor));
    veil += tail*.31*smoothstep(.31,.69,filigree*.43+vapor*.57);
    rgb=mix(rgb,vec3(109.,97.,125.),clamp(veil*sweep*(.52+.21*fetch),0.,.79));
    rgb += vec3(21.,0.,-13.) * gaussian((azimuth+.18)*11.) * gaussian(altitude*87.);
    // The solar disk has just dropped below the saddle. Only a sliver of
    // strongly forward-scattered light clears its irregular shoulder.
    float sunX = azimuth+.158;
    float sunset = gaussian(sunX/.014)*gaussian((altitude-.0043)/.0053);
    float sliver = gaussian(sunX/.0017)*gaussian((altitude-.0039)/.0009);
    rgb=mix(rgb,vec3(255.,175.,90.),sunset*.72);
    rgb=mix(rgb,vec3(255.,213.,143.),sliver*.94);
    rgb += (texture2D(grain,sky * vec2(.9,2.7)).r-.5) * 3.8;
    rgb += (texture2D(grain, sky*vec2(7.3,8.6)).b-.5)*5.8;
    // Light falls away toward the edge of the atmospheric scattering cone.
    rgb += vec3(6.,7.,4.)*gaussian((azimuth+.42)*3.)*gaussian((altitude-.072)*9.);
  `,
  )
  material.side = BackSide
  material.depthWrite = false
  const sky = new Mesh(new SphereGeometry(890, 40, 24), material)
  sky.name = 'Atmosphere at blue hour'
  sky.renderOrder = -1
  return sky
}

function surface(vertices: number[], indices: number[]) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  return geometry
}

// A cross-valley mesh with gullies, foothills, a crest and a back slope. The
// nearer range rises into a separate silhouette beneath the distant crest.
function mountains(grain: Texture, nearer: boolean) {
  const vertices: number[] = [],
    indices: number[] = []
  const depthSections = [-0.23, -0.12, -0.055, 0, 0.08, 0.23]
  const elevations = [-2, 0.25, 0.64, 1, 0.45, -2]
  for (let i = 0; i < ridgeCrest.length; i++) {
    const [x, crestHeight, z] = ridgeCrest[i]
    const horizontal = x / -z
    const frontScale = nearer ? 0.59 : 1
    const depth = -z * frontScale
    const crest = crestHeight - 1.6
    const height = nearer
      ? Math.min(
          crest * 0.5,
          1.8 +
            1.0 * Math.sin(x * 0.043) +
            1.1 * Math.cos(x * 0.029) +
            0.45 * Math.sin(x * 0.11),
        )
      : crest
    for (let j = 0; j < depthSections.length; j++) {
      const section = depthSections[j]
      const d = depth * (1 + section)
      const gullies =
        1 + 0.38 * Math.sin(x * 0.029 + j) + 0.18 * Math.sin(x * 0.13)
      const lift = j === 3 ? height : height * elevations[j] * gullies
      vertices.push(horizontal * d, 1.6 + lift, -d)
      const k = vertices.length / 3 - 1
      if (i && j) indices.push(k - 7, k - 6, k, k - 7, k, k - 1)
    }
  }
  const material = fieldMaterial(
    grain,
    `
    vec3 normal = normalize(cross(dFdx(world), dFdy(world)));
    float west = gaussian((world.x / max(-world.z,1.) + .23)*3.7);
    float strata = texture2D(grain, world.xz*.012 + world.y*.035).r;
    float facet = dot(normal,normalize(vec3(-.64,.1,-.48)));
    vec3 rgb = mix(${nearer ? 'vec3(17.,36.,56.),vec3(52.,51.,68.)' : 'vec3(18.,49.,84.),vec3(73.,73.,96.)'},west);
    rgb += vec3(9.,10.,13.) * (strata-.48) + vec3(3.,4.,6.) * facet;
    rgb += ${nearer ? '1.' : '5.'} * smoothstep(2.,13.,world.y);
  `,
  )
  material.side = DoubleSide
  const range = new Mesh(surface(vertices, indices), material)
  range.name = nearer ? 'Lower foothills' : 'Western mountain divide'
  return range
}

function farmGround(grain: Texture) {
  const vertices: number[] = [],
    indices: number[] = []
  const sections = terrainX
  const depths = terrainDepth
  for (let row = 0; row < depths.length; row++) {
    for (let col = 0; col < sections.length; col++) {
      const x = sections[col],
        d = depths[row]
      vertices.push(x, groundHeight(x, d), -d)
      const i = row * sections.length + col
      if (row && col)
        indices.push(
          i - sections.length - 1,
          i - sections.length,
          i,
          i - sections.length - 1,
          i,
          i - 1,
        )
    }
  }
  const material = fieldMaterial(
    grain,
    `
    vec2 p = vec2(world.x, -world.z);
    float distanceM = max(0., p.y);
    // Domain-warp the pigment at independent scales so the ground never
    // reads as a tiled pattern down the long unpaved lane.
    vec2 warp = texture2D(grain,p*.013).rg * .77 + texture2D(grain,p*.081).gr*.16;
    float drift = texture2D(grain,p * .022 + warp*.14).r;
    float mottling = texture2D(grain,p * .21 + warp).r;
    float gravel = texture2D(grain,p * .43 + warp*.8).g;
    float sand = texture2D(grain,p * .29 + warp*.3).b;
    float meander = .12 * sin(p.y*.43) + .14*sin(p.y*.17) + (drift-.5)*.28;
    float wheels = abs(p.x + meander);
    float midLane = smoothstep(15.,26.,distanceM);
    float wheelSide = p.x<0. ? -1. : 1.;
    // The right tire climbed the dry shoulder; the left ran into softer silt.
    // Different bends, widths and intermittent wear survive on each side.
    float branch = wheelSide<0.
      ? -.39*gaussian((p.y-34.)/10.) + .20*sin(p.y*.117+.7)
      : .31*gaussian((p.y-24.)/6.) - .30*sin(p.y*.085+.27);
    float trackDistance = abs(p.x + meander - wheelSide*1.12 - midLane*branch);
    float rut = 1.-smoothstep(.105,.37+.21*midLane,trackDistance + .19*(mottling-.5));
    float grit = pow(sand,5.);
    vec3 dirt = vec3(11.,16.,26.) + (drift-.5)*8. + (mottling-.5)*8. + (gravel-.5)*12.;
    dirt += vec3(25.,24.,22.) * grit;
    float wear = smoothstep(.29,.61, texture2D(grain,vec2(p.x*.042,p.y*.018)).r+.16*(mottling-.45));
    wear *= 1.- .71*gaussian((distanceM-15.4)/2.1);
    float exposedTrack = wheelSide<0.
      ? .75 - .66*gaussian((p.y-23.)/4.2) - .55*gaussian((p.y-47.)/7.6)
      : .62 - .58*gaussian((p.y-33.)/6.3) - .40*gaussian((p.y-60.)/9.);
    dirt += rut * vec3(-5.,-6.,-7.5) * (.47+1.3*wear)
          * mix(1.,.15+.48*exposedTrack,midLane);
    dirt += midLane * vec3(1.,1.6,2.) * (1.-rut);
    float fineRidge = 1. - smoothstep(.025,.12,abs(wheels-.90)+(gravel-.5)*.05);
    float scuff = smoothstep(.29,.65,drift*.6 + mottling*.4);
    dirt += fineRidge * vec3(4.,4.,5.) * scuff * (1.-.88*midLane);
    vec2 apron = vec2(p.x*.28,p.y*.047+.046*sin(p.x*.53));
    float tireScuff = texture2D(grain,apron+warp*.13).g - .5;
    dirt += tireScuff*vec3(10.,10.,13.)*(1.-smoothstep(8.,14.,p.y));
    // A sparse mineral glint on exposed grains, strongest across the apron.
    float fleck = pow(texture2D(grain, p*1.56 + warp).b,12.);
    dirt += vec3(38.,37.,34.) * fleck + vec3(0.,.1,1.9);
    // Light gravel spread between the gate piers contrasts with the darker
    // native soil on either side. The road narrows into compacted earth.
    float apronLight = gaussian((distanceM-15.5)/5.7);
    dirt += vec3(15.,17.,23.) * apronLight * (.56+.73*mottling);
    dirt *= mix(1.,.76,smoothstep(17.,28.,distanceM));
    dirt += vec3(2.,1.5,.2)*smoothstep(16.,35.,distanceM);
    float thinCrown = abs(p.x + meander - .36*sin(p.y*.126) + .34*(drift-.5));
    float crown = (1.-smoothstep(.20,1.13,thinCrown+.58*(mottling-.5))) * smoothstep(14.,32.,distanceM)
                * (.28+.66*smoothstep(.30,.61,texture2D(grain,vec2(.39,p.y*.011)).r));
    dirt = mix(dirt, vec3(11.,17.,16.) + 11.*(gravel-.5),crown*.73);
    // Soft road shoulders open into the apron between the gates.
    float entrance = (1.-smoothstep(9.,21.,p.y)) * 9.;
    float verge = texture2D(grain,vec2(p.y*.022,.42)).r-.5;
    float shoulder = abs(p.x) - (2.48 + entrance + 2.1*(drift-.5) + .55*(mottling-.5) + 1.23*verge);
    float rows = texture2D(grain,p * vec2(.82,.034)).g;
    vec3 soil = mix(vec3(11.,14.,17.), vec3(10.,24.,23.), smoothstep(16.,80.,distanceM));
    soil += vec3(10.,12.,8.) * (drift-.5) + (rows-.5)*13. + (gravel-.5)*7.;
    soil *= mix(1.,.81,gaussian((distanceM-36.)/15.));
    float furrows = texture2D(grain,vec2(p.x * .39,p.y*.0034)+warp*.036).g;
    soil += vec3(6.,9.,6.) * (furrows-.5) * smoothstep(14.,40.,distanceM);
    // Cultivated parcels pick up different proportions of the remaining sky.
    soil += vec3(-.5,2.1,1.5) * smoothstep(45.,47.,distanceM - p.x*.11);
    // A harvested margin alongside the western fence. Pale stubble and
    // exposed earth make its weathered stakes legible against the pasture.
    float margin = abs(p.x + 5.5+.27*sin(distanceM*.18));
    float stubble = (1.-smoothstep(2.2,6.,margin+(drift-.5)*2.8))
                  * smoothstep(14.,18.,distanceM)*(1.-smoothstep(37.,65.,distanceM));
    soil += vec3(13.,9.,5.) * stubble * (.75+.85*(mottling-.38));
    soil += vec3(6.,5.,3.) * stubble * smoothstep(.47,.66,gravel*.64+rows*.36);
    vec3 rgb = mix(dirt, soil, smoothstep(-.34,.6,shoulder));
    // A low band of light rakes across the fields through the gate. Ridged
    // gravel reflects the cool sky between the two dark wheel marks.
    float grazing = gaussian((distanceM - 35.)/24.) * gaussian((p.x + 3.)/12.);
    float vergeLight = .53 + .71*mottling + .42*(rows-.5);
    rgb += vec3(33.,21.,15.) * grazing * vergeLight * (1.-.5*rut);
    rgb += vec3(12.,15.,20.) * (1.-rut) * gaussian(p.x/2.1) * smoothstep(5.,18.,distanceM);
    rgb += vec3(13.,12.,15.) * smoothstep(32.,100.,distanceM);
    // Contact shade where stone blocks screen out the sky.
    vec2 q = vec2(abs(p.x+.17)-5.22, p.y-13.5);
    rgb *= mix(.57,1.,smoothstep(.2,2.8,length(q*vec2(.7,1.))));
    rgb *= mix(.72,1.,smoothstep(1.,9.,distanceM));
    float roadside=abs(world.x)/max(.5,-world.z);
    rgb *= 1.-.29*smoothstep(.35,.67,roadside)*(1.-smoothstep(8.,22.,distanceM));
  `,
  )
  const land = new Mesh(surface(vertices, indices), material)
  land.name = 'Rutted road and cultivated fields'
  return land
}

export function addLandscape(scene: Scene) {
  const grain = makeEarthGrain()
  scene.add(
    blueHour(grain),
    mountains(grain, false),
    mountains(grain, true),
    farmGround(grain),
  )
  addFarmDetails(scene)
  scene.add(new HemisphereLight(0xb7cffd, 0x53465a, 0.85))
  const lastLight = new DirectionalLight(0xffbb82, 1.75)
  lastLight.position.set(-0.31, 0.13, -1)
  scene.add(lastLight)
  const westernSky = new DirectionalLight(0xffc6a5, 0.68)
  westernSky.position.set(-1, 0.25, 0.09)
  const skyFill = new DirectionalLight(0xabcaff, 0.48)
  skyFill.position.set(0.47, 0.81, 1)
  scene.add(westernSky, skyFill)
}
