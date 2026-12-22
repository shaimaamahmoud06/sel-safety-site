import * as THREE from "three";

/* The light for everything that turns: the shoe, the quote page's hat, the logo cube.
 * A turning object's light can't be painted on. The shoe's colour and contact shadows are baked
 * into its model (light_previews/source/bake/shoebake.py): vertex colour r = which finish, g = open air. The
 * light is three fixed lamps and a pale room, worked out in one small shader. */
// finish: colour (linear), shine, roughness; same order as the bake
const FINISH = [
  [0.02, 0.021, 0.019, 1, 0.42], [0.022, 0.022, 0.021, 0.35, 0.7], [0.004, 0.004, 0.004, 0.4, 0.55], [0.7, 0.05, 0.04, 0.5, 0.55],
  [0.85, 0.85, 0.85, 0.5, 0.55], [0.03, 0.03, 0.032, 0.25, 0.85], [0.012, 0.012, 0.012, 0.9, 0.6], [0.012, 0.012, 0.013, 0.5, 0.55],
  [0.014, 0.052, 0.36, 0.8, 0.45], [0.76, 0.052, 0.022, 0.8, 0.45], [0.9, 0.9, 0.92, 2, 0.3], [0.76, 0.76, 0.73, 0.6, 0.6],
  [0.042, 0.041, 0.044, 0.5, 0.55], [0.05, 0.05, 0.052, 0.5, 0.55], [0.022, 0.022, 0.02, 1, 0.42], [-1, 0, 0, 0.3, 0.82],
];
const LAMPS = [[[3.4, 3.0, 1.6], "--white", 3.6], [[-4, 1.2, 1.0], "--blue-periwinkle", 0.7], [[-2.4, 2.6, -3.6], "--white", 2.6]];
export function lampMaterial(token, src, { shine = 0.6, rough = 0.5 } = {}) {
  const map = src?.map || null;
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    defines: src ? (map ? { DECAL: "" } : { PLAIN: "" }) : {},
    uniforms: {
      uMap: { value: map }, uCol: { value: src?.color || new THREE.Color() }, uFin: { value: new THREE.Vector2(shine, rough) }, uEmit: { value: new THREE.Color(0, 0, 0) },
      uF: { value: FINISH.map((f) => new THREE.Vector3(...f.slice(0, 3))) }, uG: { value: FINISH.map((f) => new THREE.Vector2(f[3], f[4])) },
      uL: { value: LAMPS.map((l) => new THREE.Vector3(...l[0]).normalize()) }, uC: { value: LAMPS.map((l) => token(l[1]).multiplyScalar(l[2])) },
    },
    vertexShader: /* glsl */ `
#if !defined(DECAL) && !defined(PLAIN)
attribute vec4 color; uniform vec3 uF[16]; uniform vec2 uG[16];
#endif
uniform vec3 uCol; uniform vec2 uFin;
varying vec2 vUv2; varying vec3 vN; varying vec3 vP; varying vec3 vC; varying vec3 vF;
void main() {
  vUv2 = uv; vC = uCol; vF = vec3(uFin, 1.0);
  #if !defined(DECAL) && !defined(PLAIN)
  int id = int(color.r * 31.0 + 0.5); vC = uF[id]; vF = vec3(uG[id], color.g);
  #endif
  vec4 p = vec4(position, 1.0); vec3 n = normal;
  #ifdef USE_INSTANCING
  p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
  #endif
  vN = mat3(modelMatrix) * n; p = modelMatrix * p; vP = p.xyz;
  gl_Position = projectionMatrix * viewMatrix * p;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D uMap; uniform vec3 uEmit; uniform vec3 uL[3]; uniform vec3 uC[3];
varying vec2 vUv2; varying vec3 vN; varying vec3 vP; varying vec3 vC; varying vec3 vF;
void main() {
  vec3 col = vC;
  #ifdef DECAL
  col = texture2D(uMap, vUv2).rgb;
  #endif
  if (vC.r < -0.5) {
    // black knit with its dot lattice: 4 mm pitch, turned 22 degrees; fades to grey before it could shimmer
    vec2 p = mat2(0.92718, 0.37461, -0.37461, 0.92718) * vUv2 / 0.004;
    float d = length(fract(p) - 0.5), w = fwidth(length(p)) * 1.5, keep = clamp(1.0 - w * 0.4, 0.0, 1.0);
    float dot_ = (1.0 - smoothstep(0.15 - w, 0.215 + w, d)) * keep + 0.12 * (1.0 - keep);
    col = mix(vec3(0.0135, 0.0135, 0.013), vec3(0.16, 0.158, 0.15), dot_);
  }
  vec3 V = normalize(cameraPosition - vP), N = normalize(vN);
  if (dot(N, V) < 0.0 && !gl_FrontFacing) N = -N;
  float nv = clamp(dot(N, V), 0.03, 1.0), ao = vF.z, a = vF.y * vF.y;
  vec3 room = mix(vec3(0.30, 0.34, 0.44), vec3(0.50, 0.53, 0.60), N.y * 0.5 + 0.5);
  vec3 c = col * room * ao, s = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float nl = max(dot(N, uL[i]), 0.0), lit = nl * smoothstep(0.0, 0.55, ao);
    vec3 H = normalize(V + uL[i]); float nh = max(dot(N, H), 0.0), q = nh * nh * (a * a - 1.0) + 1.0;
    float F = 0.04 + 0.96 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
    c += col * uC[i] * lit * 0.3183;
    s += uC[i] * lit * F * a * a / (3.14159 * q * q) * 0.25 / max(mix(nv, 1.0, 0.3) * mix(nl, 1.0, 0.3), 0.08);
  }
  s += vec3(0.45, 0.48, 0.55) * ao * (0.03 + 0.35 * pow(1.0 - nv, 5.0)) * (1.0 - 0.6 * vF.y);
  gl_FragColor = vec4(c + s * vF.x + uEmit, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}

