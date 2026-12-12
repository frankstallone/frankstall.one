// Arc-length bend from the registered ThreeUI original (sources/3d-paper.html).
uniform float uTime, uAmp;
const float uPhase = 0.5, uFreq = 4.7, uTwist = 1.3;
uniform vec2  uSize;

// the sheet hangs: it curls harder at the top than along the bottom edge
float sAmp(float u, float v){ return uAmp*(0.10 + pow(u,1.35))*(0.50 + 0.64*v); }
float sAmpV(float u){        return uAmp*(0.10 + pow(u,1.35))*0.64; }

float sTheta(float u, float v){
  float a  = sAmp(u,v);
  float ph = uFreq*u + uTwist*v + uTime*0.40 + uPhase;
  return a*sin(ph);
}
float sThetaV(float u, float v){
  float a  = sAmp(u,v), da = sAmpV(u);
  float ph = uFreq*u + uTwist*v + uTime*0.40 + uPhase;
  return da*sin(ph) + a*cos(ph)*uTwist;
}
float sYoff(float u, float v){
  float w = 1.0 - 0.55*v;
  return 0.021*uSize.y*sin(2.05*u + uTime*0.47 + uPhase)
       + 0.013*uSize.y*sin(3.35*u - 1.55*v + uTime*0.63 + uPhase)*w;
}
float sYdU(float u, float v){
  float w = 1.0 - 0.55*v;
  return 0.0431*uSize.y*cos(2.05*u + uTime*0.47 + uPhase)
       + 0.0436*uSize.y*cos(3.35*u - 1.55*v + uTime*0.63 + uPhase)*w;
}
float sYdV(float u, float v){
  float ph = 3.35*u - 1.55*v + uTime*0.63 + uPhase;
  return 0.013*uSize.y*(-1.55*cos(ph)*(1.0-0.55*v) - 0.55*sin(ph));
}

// paper conserves arc length: integrate the bend instead of pushing Z,
// so the silhouette really pulls in where the sheet turns away
void sheetPoint(vec2 q, out vec3 P, out vec3 NN){
  float u = q.x, v = q.y;
  float x=0.0, z=0.0, xe=0.0, ze=0.0, dxv=0.0, dzv=0.0, dxe=0.0, dze=0.0;
  const int NS = 20;
  float h = 1.0/float(NS);
  for(int i=0;i<NS;i++){
    float uu = (float(i)+0.5)*h;
    float w  = clamp((u-(uu-0.5*h))/h, 0.0, 1.0);
    float th = sTheta(uu,v);
    float dt = sThetaV(uu,v);
    float c = cos(th), sn = sin(th);
    xe += c*h;          ze += sn*h;
    dxe += -sn*dt*h;    dze +=  c*dt*h;
    x   += c*h*w;       z   += sn*h*w;
    dxv += -sn*dt*h*w;  dzv +=  c*dt*h*w;
  }
  float W = uSize.x, H = uSize.y;
  float th0 = sTheta(u,v);
  P = vec3((x - xe*0.5)*W, (v-0.5)*H + sYoff(u,v), (z - ze*0.5)*W);
  vec3 Tu = vec3(W*cos(th0), sYdU(u,v), W*sin(th0));
  vec3 Tv = vec3((dxv - dxe*0.5)*W, H + sYdV(u,v), (dzv - dze*0.5)*W);
  NN = normalize(cross(Tu, Tv));
}

varying float vFoldPx;
varying float vCurlAngle;
varying vec2 vPaperUv;
varying vec3 vNormal;
uniform float uCornerLift;
uniform vec2 uFold;

void main() {
  vec3 sheetP, objectNormal;
  sheetPoint(uv, sheetP, objectNormal);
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
  vNormal = objectNormal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(sheetP, 1.);
}
