import * as THREE from "three";

/* The baked look (Side Carve). Light, shadows and colour are painted into textures by Blender
 * (light_previews/source/bake); the graphics chip only looks them up. Three cheap things stay live
 * because they depend on where you stand: the blue edge glow, the shine, and the cloth's fine weave.
 * The same shader cuts the window in the sleeve (chapter 2) and opens the tape (chapter 3). */
const SCALE = 1.6; // the textures store light / 1.6, so highlights above white survive
const AZ = -0.32;  // the light rig was set up around the opening camera

const VERT = /* glsl */ `
#ifdef WEAVE
attribute vec2 uv1; varying vec2 vWeave;
#endif
varying vec2 vMap; varying vec3 vN; varying vec3 vP;
void main() {
  vMap = uv;
  #ifdef WEAVE
  vWeave = uv1;
  #endif
  vN = mat3(modelMatrix) * normal;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
uniform sampler2D uMap; uniform vec3 uGlow; uniform float uRim; uniform vec3 uFar; uniform float uMacro;
varying vec2 vMap; varying vec3 vN; varying vec3 vP;
#ifdef WEAVE
varying vec2 vWeave;
#endif
#ifdef GLOSS
uniform vec3 uSunD[3]; uniform vec3 uSunC[3]; uniform vec4 uGloss; uniform float uAlb;
float ggx(float nh, float a) { float d = nh * nh * (a * a - 1.0) + 1.0; return a * a / (3.14159 * d * d); }
#endif
#ifdef WINDOW
uniform vec3 uWinO, uWinA, uWinV, uWinN, uCutGlow; uniform vec4 uWinS, uWin; uniform float uWinGlow;
float box(vec2 q, float inset, float open) {
  vec2 h = max(uWinS.xy - inset, 0.0) * open; float r = min(uWinS.z, min(h.x, h.y));
  vec2 d = abs(q) - h + r;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}
#endif
#ifdef TAPE
uniform vec3 uSecO, uSecX, uSecY, uSecZ, uSecSize; uniform float uSecOn;
#endif
void main() {
  #ifdef WINDOW
  // A rounded window through the front of the sleeve, layer by layer. uWin: x = how far this
  // layer's window is open, y = its inset; z, w = the same for the layer outside it.
  vec3 wq = vP - uWinO; vec2 q = vec2(dot(wq, uWinA), dot(wq, uWinV));
  bool front = dot(wq, uWinN) > -uWinS.w;
  float sdf = 1.0;
  if (uWin.x > 0.001 && front) { sdf = box(q, uWin.y, uWin.x); if (sdf < 0.0) discard; }
  #endif
  #ifdef TAPE
  vec3 sq = vP - uSecO; vec3 sp = vec3(dot(sq, uSecX), dot(sq, uSecY), dot(sq, uSecZ));
  if (uSecOn > 0.0 && abs(sp.x) < uSecSize.x && sp.y > -0.1 && sp.y < 0.05 && sp.z > 0.0 && sp.z < uSecSize.z * uSecOn) discard;
  #endif
  vec3 c = texture2D(uMap, vMap).rgb * ${SCALE.toFixed(1)};
  vec3 V = normalize(cameraPosition - vP);
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  float nv = clamp(dot(N, V), 0.02, 1.0);
  #ifdef WEAVE
  vec2 ph = vWeave * 105.0; vec2 wv = 0.5 + 0.5 * sin(ph);
  float seen = 1.0 - smoothstep(0.6, 2.4, max(fwidth(ph.x), fwidth(ph.y))); // gone before it could shimmer
  c *= 1.0 + 0.3 * (wv.x * wv.y - 0.25) * seen;
  #endif
  #ifdef GLOSS
  // shine from the same three lights; the baked light says where they are blocked
  float lit = smoothstep(0.02, 0.3, dot(c, vec3(0.2126, 0.7152, 0.0722)) / uAlb);
  vec3 s = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float nl = dot(N, uSunD[i]); if (nl <= 0.0) continue;
    vec3 H = normalize(V + uSunD[i]); float nh = max(dot(N, H), 0.0), f = pow(1.0 - max(dot(V, H), 0.0), 5.0);
    float vis = 0.25 / max(mix(nv, 1.0, 0.25) * mix(nl, 1.0, 0.25), 0.05);
    s += uSunC[i] * nl * vis * ((uGloss.x + (1.0 - uGloss.x) * f) * ggx(nh, uGloss.y) + uGloss.z * (0.04 + 0.96 * f) * ggx(nh, uGloss.w));
  }
  c += s * lit;
  #endif
  c += uGlow * pow(1.0 - nv, 5.0) * uRim;
  if (!gl_FrontFacing) c *= 0.38; // inside of a cut layer: reads as its thickness
  #ifdef WINDOW
  #ifdef KNIT
  vec2 k = q / 0.0055; vec2 kf = abs(fract(k + vec2(0.5 * floor(k.y), 0.0)) - 0.5);
  c = c * (0.6 + 1.6 * smoothstep(0.18, 0.34, length(kf))) + uCutGlow * 0.012; // dark navy knit, lifted so it reads
  #endif
  if (uWin.z > 0.001 && front) { float o = box(q, uWin.w, uWin.z); if (o <= 0.0) c *= 1.0 - 0.78 * (1.0 - smoothstep(0.0, 0.022, -o)); }
  if (uWin.x > 0.001 && front) c += uCutGlow * exp(-pow(sdf / 0.0022, 2.0)) * uWinGlow * min(uWin.x * 6.0, 1.0);
  #endif
  #ifdef TAPE
  if (uSecOn > 0.0 && abs(sp.x) < uSecSize.x && abs(sp.y) < uSecSize.y) c += uCutGlow * exp(-pow(sp.z / (uSecSize.x * 0.012), 2.0)) * 2.4 * min(uSecOn * 4.0, 1.0);
  #endif
  // the bead macro: everything behind the tape falls away into navy, like a macro lens
  c = mix(c, uFar, smoothstep(0.03, 0.3, distance(cameraPosition, vP)) * uMacro);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const sun = (x, y, z) => new THREE.Vector3(x, y, z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, AZ).normalize();

export function createLook({ token, data }) {
  const suns = (list) => ({ uSunD: { value: list.map((l) => sun(...l[0])) }, uSunC: { value: list.map((l) => token(l[1]).multiplyScalar(l[2])) } });
  // the same lights as the bake: statue and hat get the blue ones, the jacket keeps its true colour
  const REST = suns([[[3.9, 1.7, 1.5], "--white", 4.3], [[-4, 1.6, -1.2], "--blue-glow", 3.2], [[-2.4, 2.6, -4], "--blue-periwinkle", 4]]);
  const CLOTH = suns([[[3.9, 1.7, 1.5], "--white", 4.3], [[-4, 1.4, 0.6], "--white", 0.38], [[-2.4, 2.6, -4], "--white", 2.4]]);
  const W = data.window, v = (a) => ({ value: new THREE.Vector3().fromArray(a) });
  const U = {
    uGlow: { value: token("--blue-glow") }, uCutGlow: { value: token("--blue-glow") }, uWinGlow: { value: 0 },
    uFar: { value: token("--blue-deep").multiplyScalar(0.45) }, uMacro: { value: 0 },
    uWinO: v(W.O), uWinA: v(W.A), uWinV: v(W.V), uWinN: v(W.N), uWinS: { value: new THREE.Vector4(W.hu, W.hv, W.radius, W.depth) },
    uSecO: v([0, 0, 0]), uSecX: v([1, 0, 0]), uSecY: v([0, 1, 0]), uSecZ: v([0, 0, 1]), uSecSize: v([0, 0, 0]), uSecOn: { value: 0 },
  };
  // per layer: x = open 0..1, y = inset from the outer window; z, w = the same for the layer outside it
  const wins = {
    shell: { value: new THREE.Vector4(0, 0, 0, 0) },
    membrane: { value: new THREE.Vector4(0, 0.022, 0, 0) },
    lining: { value: new THREE.Vector4(0, 0.044, 0, 0.022) },
    marble: { value: new THREE.Vector4(0, 0, 0, 0.044) },
  };
  // gloss: [reflectance, roughness², coat, coat roughness²]
  const make = (map, { gloss, albedo = 0.8, rim = 0, cloth = false, layer = null, defines = {}, ...rest } = {}) => {
    const m = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, ...rest,
      defines: { ...defines, ...(gloss ? { GLOSS: "" } : {}), ...(layer ? { WINDOW: "" } : {}) },
      uniforms: { ...U, ...(cloth ? CLOTH : REST), uMap: { value: map }, uRim: { value: rim }, uGloss: { value: new THREE.Vector4(...(gloss || [0, 1, 0, 1])) }, uAlb: { value: albedo }, uWin: wins[layer] || wins.shell },
    });
    return m;
  };
  return { U, wins, make };
}

/* Decoded away from the main thread, uploaded to the graphics chip one per frame, so nothing freezes. */
export async function loadMap(url, renderer) {
  const bmp = await createImageBitmap(await (await fetch(url)).blob(), { imageOrientation: "none", premultiplyAlpha: "none", colorSpaceConversion: "none" });
  const t = new THREE.Texture(bmp);
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
  await (upload = upload.then(() => new Promise((ok) => requestAnimationFrame(() => { renderer.initTexture(t); ok(); }))));
  return t;
}
let upload = Promise.resolve();
