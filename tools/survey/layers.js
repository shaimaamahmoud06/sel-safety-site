import * as THREE from "three";

/* Chapter 2: David's right arm lifts and the sleeve is peeled back layer by layer.
 *
 * The GLB carries a vertex colour "ArmRig" on every jacket layer and on the marble arm
 * (renamed here to the attribute `armRig`):
 *   r = lift weight (0 torso .. 1 sleeve), g = 1 on sleeve faces (the only part that is cut).
 * The vertex shader rotates each vertex by weight × angle around the shoulder pivot
 * (an angle blend, so the shoulder bends without collapsing). The fragment shader
 * discards sleeve fragments whose rest-pose distance along the arm is past the layer's cut,
 * which gives clean rings, and draws a thin glowing line along each cut edge.
 */

const LAYER_OF = [
  ["Jacket_ReflectiveTape", "shell"], // tape is cut together with the shell it is sewn to
  ["Jacket_Shell", "shell"],
  ["Jacket_Membrane", "membrane"],
  ["Jacket_Lining", "lining"],
  ["Marble_ArmR", "marble"],
];
const layerOf = (name) => (LAYER_OF.find(([prefix]) => name.startsWith(prefix)) || [null, "body"])[1];

export const ARM_VERTEX_HEAD = /* glsl */ `
attribute vec3 armRig; attribute vec3 armStraight;
uniform vec3 uPivot; uniform vec3 uRestDir; uniform vec3 uAxis; uniform float uAngle; uniform float uStraight;
varying float vArmT; varying float vSleeve; varying float vArmW;
vec3 selRot(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }`;
export const ARM_NORMAL = /* glsl */ `
objectNormal = selRot(objectNormal, uAxis, uAngle * armRig.r);`;
export const ARM_POSITION = /* glsl */ `
vArmT = dot(transformed - uPivot, uRestDir);
vSleeve = armRig.g;
vArmW = armRig.r;
transformed += armStraight * uStraight; // the hanging sleeve bends at the elbow; it straightens as it lifts
transformed = uPivot + selRot(transformed - uPivot, uAxis, uAngle * armRig.r);`;
export const ARM_FRAGMENT_HEAD = /* glsl */ `
uniform float uCut; uniform vec3 uCutGlow; uniform float uCutGlowAmt; uniform float uArmDebug;
uniform vec3 uSecO; uniform vec3 uSecX; uniform vec3 uSecY; uniform vec3 uSecZ; uniform vec3 uSecSize; uniform float uSecOn; uniform float uSecTape;
uniform vec3 uWinO; uniform vec3 uWinA; uniform vec3 uWinV; uniform vec3 uWinN; uniform vec4 uWinS; uniform float uWinGlow; uniform vec4 uWin; uniform float uKind;
varying float vArmT; varying float vSleeve; varying float vArmW;`;
// The tape section (chapter 3): the reflective tape (and only the tape: the yellow shell is the
// floor it is sewn onto) is taken off in front of the bead patch's cut face, straight across the
// whole band, peeling forward from the cut line as uSecOn goes 0 → 1.
export const ARM_DISCARD = /* glsl */ `
if (vSleeve > 0.5 && vArmT > uCut) discard;
vec3 selQ = vWPos - uSecO;
vec3 selP = vec3(dot(selQ, uSecX), dot(selQ, uSecY), dot(selQ, uSecZ));
float selIn = uSecOn > 0.0 && uSecTape > 0.5 ? step(abs(selP.x), uSecSize.x) * step(-uSecSize.y, selP.y) * step(selP.y, uSecSize.y) : 0.0;
if (uSecOn > 0.0 && uSecTape > 0.5 && abs(selP.x) < uSecSize.x && selP.y > -0.1 && selP.y < 0.05 && selP.z > 0.0 && selP.z < uSecSize.z * uSecOn) discard;
// The cutaway window (chapter 2): a rounded rectangle, as seen from the camera, cut through the
// front of the sleeve. Each layer's window is inset a little more than the one outside it, so the
// layers step down like terraces. uWin: x = how far this layer's window has opened, y = its inset,
// z, w = the same for the layer just outside it (for the shadow its cut edge casts on this one).
vec3 selW = vWPos - uWinO;
vec2 selWh = max(uWinS.xy - uWin.y, 0.0) * uWin.x;
float selWr = min(uWinS.z, min(selWh.x, selWh.y));
vec2 selWd = abs(vec2(dot(selW, uWinA), dot(selW, uWinV))) - selWh + selWr;
float selWsdf = length(max(selWd, 0.0)) + min(max(selWd.x, selWd.y), 0.0) - selWr;
float selWon = (uWin.x > 0.001 && dot(selW, uWinN) > -uWinS.w) ? 1.0 : 0.0;
if (selWon > 0.5 && selWsdf < 0.0) discard;
float selWsh = 0.0;
if (uWin.z > 0.001 && dot(selW, uWinN) > -uWinS.w) {
  vec2 selOh = max(uWinS.xy - uWin.w, 0.0) * uWin.z;
  float selOr = min(uWinS.z, min(selOh.x, selOh.y));
  vec2 selOd = abs(vec2(dot(selW, uWinA), dot(selW, uWinV))) - selOh + selOr;
  float selOsdf = length(max(selOd, 0.0)) + min(max(selOd.x, selOd.y), 0.0) - selOr;
  selWsh = 1.0 - smoothstep(0.0, 0.022, -selOsdf); // 1 right under the outer layer's edge
  selWsh *= step(selOsdf, 0.0);
}`;
// Inner layers (membrane, lining, marble arm) only matter where the sleeve is rigid; in the
// shoulder bend they would poke through the compressed shell, so they are hidden there.
export const ARM_DISCARD_INNER = /* glsl */ `
if (vArmW > 0.02 && vArmW < 0.985) discard;`;
export const ARM_FINISH = /* glsl */ `
if (!gl_FrontFacing) gl_FragColor.rgb *= 0.38; // inside of a cut layer reads as its thickness
float selEdge = vSleeve > 0.5 ? exp(-pow((uCut - vArmT) / 0.0045, 2.0)) : 0.0;
gl_FragColor.rgb += uCutGlow * selEdge * uCutGlowAmt;
// inner layers: a fine knit on the lining, a soft contact shadow under the edge of the layer above
if (uKind > 1.5) {
  vec2 selK = vec2(dot(vWPos, uWinA), dot(vWPos, uWinV)) / 0.0055;
  vec2 selKf = abs(fract(selK + vec2(0.5 * floor(selK.y), 0.0)) - 0.5);
  gl_FragColor.rgb *= 0.55 + 0.45 * smoothstep(0.18, 0.34, length(selKf));
}
gl_FragColor.rgb *= 1.0 - 0.78 * selWsh;
gl_FragColor.rgb += uCutGlow * selWon * step(0.0, selWsdf) * exp(-pow(selWsdf / 0.0022, 2.0)) * uWinGlow * min(uWin.x * 6.0, 1.0);
gl_FragColor.rgb += uCutGlow * selIn * exp(-pow(selP.z / (uSecSize.x * 0.012), 2.0)) * 2.4 * min(uSecOn * 4.0, 1.0);
if (uArmDebug > 0.5) gl_FragColor.rgb = mix(vec3(0.05, 0.1, 0.6), vec3(1.0, 0.3, 0.1), vArmW) * (gl_FrontFacing ? 1.0 : 0.4);`;

export function createArm(model, rig) {
  const pivot = new THREE.Vector3().fromArray(rig.pivot);
  const restDir = new THREE.Vector3().fromArray(rig.restDir).normalize();
  const armLen = rig.armLen;
  const NO_CUT = armLen + 1;

  const A = {
    uPivot: { value: pivot },
    uRestDir: { value: restDir },
    uAxis: { value: new THREE.Vector3(0, 0, 1) },
    uAngle: { value: 0 },
    uCutGlow: { value: new THREE.Color() },
    uCutGlowAmt: { value: 0 },
    uArmDebug: { value: 0 },
    uStraight: { value: 0 },
    uSecO: { value: new THREE.Vector3() },
    uSecX: { value: new THREE.Vector3(1, 0, 0) },
    uSecY: { value: new THREE.Vector3(0, 1, 0) },
    uSecZ: { value: new THREE.Vector3(0, 0, 1) },
    uSecSize: { value: new THREE.Vector3() },
    uSecOn: { value: 0 },
    uWinO: { value: new THREE.Vector3() },
    uWinA: { value: new THREE.Vector3(0, 1, 0) },
    uWinV: { value: new THREE.Vector3(1, 0, 0) },
    uWinN: { value: new THREE.Vector3(0, 0, 1) },
    uWinS: { value: new THREE.Vector4() }, // half length (along the arm), half width, corner radius, depth
    uWinGlow: { value: 0 },
  };
  // per layer: x = open 0..1, y = inset (world units) from the outer window
  const wins = {
    shell: { value: new THREE.Vector4(0, 0, 0, 0) },
    membrane: { value: new THREE.Vector4(0, 0.022, 0, 0) },
    lining: { value: new THREE.Vector4(0, 0.044, 0, 0.022) },
    marble: { value: new THREE.Vector4(0, 0, 0, 0.044) },
    body: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
  // 0 plain, 1 membrane, 2 knitted lining
  const kinds = { shell: { value: 0 }, membrane: { value: 1 }, lining: { value: 2 }, marble: { value: 0 }, body: { value: 0 } };
  const cuts = {
    shell: { value: NO_CUT },
    membrane: { value: NO_CUT },
    lining: { value: NO_CUT },
    marble: { value: NO_CUT },
    body: { value: NO_CUT },
  };

  // Bake transforms so object space == world space (the shader rotates around a world pivot).
  model.updateMatrixWorld(true);
  const meshes = [];
  model.traverse((o) => {
    if (o.isMesh && o.geometry.attributes.color) meshes.push(o);
  });
  const layers = {};
  for (const o of meshes) {
    const layer = layerOf(o.name) !== "body" ? layerOf(o.name) : layerOf(o.parent?.name || "");
    const g = o.geometry;
    g.applyMatrix4(o.matrixWorld);
    g.setAttribute("armRig", g.attributes.color);
    g.deleteAttribute("color");
    model.attach(o);
    o.position.set(0, 0, 0);
    o.quaternion.identity();
    o.scale.set(1, 1, 1);
    o.frustumCulled = false; // the bounding sphere is the rest pose; the arm moves out of it
    o.userData.armLayer = layer;
    (layers[layer] ||= []).push(o);
  }
  model.updateMatrixWorld(true); // raycasts against the baked geometry need the new (identity) matrices

  // Lift weights, reworked. The exported weight falls off with distance to the armhole seam, but
  // the armhole runs a long way down the inside of the arm, so the upper tape band (at armpit
  // height) got 0.45 on its inner side and 1.0 on its outer side and sheared apart. Instead, every
  // slice of the sleeve now gets one weight, by its distance t along the arm, so the sleeve bends
  // only over the shoulder cap and stays rigid from the upper band down. Torso vertices near the
  // seam take the weight of the nearest seam point, faded by the exported falloff, so the jacket
  // side is drawn up with the arm instead of tearing at the armpit.
  {
    const SEAM_W = 0.432; // exported weight exactly on the seam (smoothstep(-0.20, 0.24, 0))
    const F = (t) => THREE.MathUtils.smoothstep(t, -0.15, 0.3);
    const v = new THREE.Vector3();
    const seam = [];
    for (const o of layers.shell || []) {
      if (!o.name.startsWith("Jacket_Shell")) continue;
      const pos = o.geometry.attributes.position, rg = o.geometry.attributes.armRig;
      for (let i = 0; i < pos.count; i++)
        if (rg.getY(i) > 0.5 && Math.abs(rg.getX(i) - SEAM_W) < 0.015) {
          v.fromBufferAttribute(pos, i);
          seam.push({ p: v.clone(), w: F(v.clone().sub(pivot).dot(restDir)) });
        }
    }
    // A tape band is one piece: where it passes over the armpit some of its vertices were tagged
    // torso (their nearest shell vertex was), which left a strip hanging from the lifted band.
    // Tag each connected piece of tape by its majority.
    for (const o of layers.shell || []) {
      if (!o.name.startsWith("Jacket_ReflectiveTape") || !o.geometry.index) continue;
      const g = o.geometry, rg = g.attributes.armRig, pos = g.attributes.position, idx = g.index.array;
      const parent = new Int32Array(pos.count).map((_, i) => i);
      const find = (a) => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };
      for (let i = 0; i < idx.length; i += 3) {
        const a = find(idx[i]), b = find(idx[i + 1]), c = find(idx[i + 2]);
        parent[b] = a; parent[c] = a;
      }
      // also join vertices split at the same position (UV / colour seams)
      const byPos = new Map();
      for (let i = 0; i < pos.count; i++) {
        const k = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
        if (byPos.has(k)) parent[find(i)] = find(byPos.get(k));
        else byPos.set(k, i);
      }
      const votes = new Map();
      for (let i = 0; i < pos.count; i++) {
        const r = find(i), e = votes.get(r) || [0, 0];
        e[rg.getY(i) > 0.5 ? 0 : 1]++;
        votes.set(r, e);
      }
      for (let i = 0; i < pos.count; i++) {
        const [s, t] = votes.get(find(i));
        if (s > t) rg.setY(i, 1);
      }
    }
    for (const o of meshes) {
      const pos = o.geometry.attributes.position, rg = o.geometry.attributes.armRig;
      for (let i = 0; i < pos.count; i++) {
        const w = rg.getX(i);
        if (w <= 0 && rg.getY(i) <= 0.5) continue;
        v.fromBufferAttribute(pos, i);
        if (rg.getY(i) > 0.5) rg.setX(i, F(v.clone().sub(pivot).dot(restDir)));
        else if (seam.length) {
          let best = Infinity, bw = 0;
          for (const s of seam) {
            const d = s.p.distanceToSquared(v);
            if (d < best) (best = d), (bw = s.w);
          }
          rg.setX(i, Math.min(1, bw * Math.min(1, w / SEAM_W)));
        }
      }
      rg.needsUpdate = true;
    }
  }

  // Straightening. The sleeve hangs with a bend at the elbow, so rotating it as one piece lifts a
  // crooked arm. Measure the sleeve's centre line (middle of its extent, so vertex density and
  // creases don't pull it), and give every vertex the offset that moves its slice of the sleeve
  // onto the straight line from the upper arm to the cuff. The shader applies it as the arm lifts.
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  e1.set(1, 0, 0).sub(restDir.clone().multiplyScalar(restDir.x)).normalize();
  e2.crossVectors(restDir, e1);
  const STEP = 0.04, T0 = 0.3, T1 = armLen - 0.1;
  const slices = [];
  for (let t = 0; t <= armLen + 0.06; t += STEP) slices.push({ t, a: [Infinity, -Infinity], b: [Infinity, -Infinity], n: 0 });
  {
    const v = new THREE.Vector3();
    for (const o of layers.shell || []) {
      const pos = o.geometry.attributes.position, rg = o.geometry.attributes.armRig;
      for (let i = 0; i < pos.count; i++) {
        if (rg.getY(i) < 0.5) continue;
        v.fromBufferAttribute(pos, i).sub(pivot);
        const sl = slices[Math.round(v.dot(restDir) / STEP)];
        if (!sl) continue;
        const a = v.dot(e1), b = v.dot(e2);
        sl.a[0] = Math.min(sl.a[0], a); sl.a[1] = Math.max(sl.a[1], a);
        sl.b[0] = Math.min(sl.b[0], b); sl.b[1] = Math.max(sl.b[1], b);
        sl.n++;
      }
    }
  }
  // centre of each slice, perpendicular to the rest direction (relative to the pivot line)
  const raw = slices.map((sl) => (sl.n > 8 ? [(sl.a[0] + sl.a[1]) / 2, (sl.b[0] + sl.b[1]) / 2] : null));
  for (let i = 0; i < raw.length; i++) if (!raw[i]) raw[i] = raw[i - 1] || raw.find(Boolean);
  const cen = raw.map((_, i) => {
    // 5-tap smoothing
    let a = 0, b = 0, n = 0;
    for (let k = -2; k <= 2; k++) { const r = raw[THREE.MathUtils.clamp(i + k, 0, raw.length - 1)]; a += r[0]; b += r[1]; n++; }
    return [a / n, b / n];
  });
  const cenAt = (t) => {
    const f = THREE.MathUtils.clamp(t / STEP, 0, cen.length - 1), i = Math.floor(f), j = Math.min(i + 1, cen.length - 1), u = f - i;
    return [cen[i][0] * (1 - u) + cen[j][0] * u, cen[i][1] * (1 - u) + cen[j][1] * u];
  };
  const c0 = cenAt(T0), c1 = cenAt(T1);
  // offset (rest pose → straight) at distance t along the arm; 0 above the upper arm
  const offAt = (t, out) => {
    const c = cenAt(Math.min(t, armLen));
    const u = (Math.min(t, armLen) - T0) / (T1 - T0);
    const k = THREE.MathUtils.smoothstep(t, T0 - 0.12, T0 + 0.08);
    const a = (c0[0] + (c1[0] - c0[0]) * u - c[0]) * k, b = (c0[1] + (c1[1] - c0[1]) * u - c[1]) * k;
    return out.copy(e1).multiplyScalar(a).addScaledVector(e2, b);
  };
  // the straight centre line, rest pose (before the lift rotation)
  const lineAt = (t, out) => {
    const u = (t - T0) / (T1 - T0);
    return out.copy(pivot).addScaledVector(restDir, t)
      .addScaledVector(e1, c0[0] + (c1[0] - c0[0]) * u).addScaledVector(e2, c0[1] + (c1[1] - c0[1]) * u);
  };
  function addStraight(g) {
    const pos = g.attributes.position, rg = g.attributes.armRig;
    const out = new Float32Array(pos.count * 3);
    const v = new THREE.Vector3(), o = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const w = rg.getX(i);
      if (w <= 0) continue;
      v.fromBufferAttribute(pos, i);
      offAt(v.sub(pivot).dot(restDir), o).multiplyScalar(w);
      out[i * 3] = o.x; out[i * 3 + 1] = o.y; out[i * 3 + 2] = o.z;
    }
    g.setAttribute("armStraight", new THREE.BufferAttribute(out, 3));
  }
  for (const o of meshes) addStraight(o.geometry);

  // Label anchor candidates: vertices of a layer near a distance t along the arm.
  const anchorCache = new Map();
  function candidates(layer, t, band = 0.025) {
    const key = `${layer}:${t}`;
    if (anchorCache.has(key)) return anchorCache.get(key);
    const out = [];
    const v = new THREE.Vector3();
    for (const o of layers[layer] || []) {
      const pos = o.geometry.attributes.position, rigA = o.geometry.attributes.armRig;
      for (let i = 0; i < pos.count; i++) {
        if (rigA.getY(i) < 0.5) continue;
        v.fromBufferAttribute(pos, i);
        if (Math.abs(v.clone().sub(pivot).dot(restDir) - t) < band)
          out.push({ p: v.clone(), w: rigA.getX(i), s: new THREE.Vector3().fromBufferAttribute(o.geometry.attributes.armStraight, i) });
      }
    }
    anchorCache.set(key, out);
    return out;
  }

  const liftDir = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const state = { angle: 0, full: 0, fullS: 1, axis: A.uAxis.value };

  // lift: 0..1. target: world direction the arm points to when fully lifted. The rotation is
  // measured on the straightened arm (upper arm → cuff), so that line ends up exactly on target.
  const straightDir = new THREE.Vector3();
  function setLift(lift, target) {
    liftDir.copy(target).normalize();
    straightDir.copy(lineAt(T1, new THREE.Vector3())).sub(lineAt(T0, tmp)).normalize();
    state.full = Math.acos(THREE.MathUtils.clamp(straightDir.dot(liftDir), -1, 1));
    A.uAxis.value.crossVectors(straightDir, liftDir).normalize();
    A.uAngle.value = state.full * lift;
    A.uStraight.value = lift;
    state.angle = A.uAngle.value;
  }
  // The arm stays down (no lift): "full" now means the rest pose too.
  function setRest() {
    A.uAngle.value = 0;
    A.uStraight.value = 0;
    state.angle = state.full = state.fullS = 0;
  }

  // Where a rest-pose point ends up (same maths as the shader). s: its straightening offset.
  // full: use the finished lift instead of the current one.
  function deform(p, w, out, s = null, full = false) {
    out.copy(p);
    if (s) out.addScaledVector(s, full ? state.fullS : A.uStraight.value);
    out.sub(pivot).applyAxisAngle(A.uAxis.value, (full ? state.full : A.uAngle.value) * w).add(pivot);
    return out;
  }

  // The vertex of `layer` near distance t that sits furthest along `dir` (e.g. screen-up).
  function anchor(layer, t, dir, out) {
    let best = -Infinity;
    for (const c of candidates(layer, t)) {
      deform(c.p, c.w, tmp, c.s);
      const s = tmp.dot(dir);
      if (s > best) best = s, out.copy(tmp);
    }
    return best > -Infinity;
  }

  // Point on the arm's (straightened) centre line at distance t. full: where it is once lifted.
  // (the sleeve's real centre in the rest pose is the straight line minus its straightening offset)
  const offTmp = new THREE.Vector3();
  function axisPoint(t, out, full = false) {
    offAt(t, offTmp);
    return deform(lineAt(t, tmp).sub(offTmp), 1, out, offTmp, full);
  }

  // Cutaway window on the hanging sleeve, centred at distance t along the arm, facing `toward`
  // (a world direction, e.g. from the arm to the camera). hu/hv: half length and half width.
  const ray = new THREE.Raycaster();
  function setWindow({ t, hu, hv, radius = 0.035, depth = 0.05, toward, screenRight }) {
    const O = axisPoint(t, new THREE.Vector3());
    const Ax = axisPoint(t + 0.06, new THREE.Vector3()).sub(axisPoint(t - 0.06, new THREE.Vector3())).normalize();
    const N = toward.clone().sub(Ax.clone().multiplyScalar(toward.dot(Ax))).normalize();
    const V = new THREE.Vector3().crossVectors(N, Ax);
    if (screenRight && V.dot(screenRight) < 0) V.negate();
    A.uWinO.value.copy(O);
    A.uWinA.value.copy(Ax);
    A.uWinV.value.copy(V);
    A.uWinN.value.copy(N);
    A.uWinS.value.set(hu, hv, radius, depth);
    return { O, A: Ax, V, N, t, hu, hv };
  }
  // A point on a layer's surface, seen straight on through the window: u along the arm, v across.
  function windowPoint(layer, u, v, out) {
    const { uWinO: O, uWinA: Ax, uWinV: V, uWinN: N } = A;
    const from = O.value.clone().addScaledVector(Ax.value, u).addScaledVector(V.value, v).addScaledVector(N.value, 1);
    ray.set(from, N.value.clone().negate());
    ray.far = 1.2;
    const hit = ray.intersectObjects(Array.isArray(layer) ? layer : layers[layer] || [], false)[0];
    if (!hit) return null;
    return out.copy(hit.point);
  }

  // Marble forearm: a smooth sculpted tube fitted inside the lining's sleeve, ending in a flat
  // "fragment" cut at the cuff like a museum statue. (The exported Marble_ArmR followed every
  // crease of the lining and read as cloth, so it is replaced here.)
  function buildForearm(material, from = 0.4) {
    const lin = layers.lining || [];
    const bins = [];
    const v = new THREE.Vector3();
    const STEP = 0.06;
    for (let t = from; t < armLen + 0.001; t += STEP) bins.push({ t, c: new THREE.Vector3(), n: 0, r: 0, pts: [] });
    for (const o of lin) {
      const pos = o.geometry.attributes.position, rg = o.geometry.attributes.armRig;
      for (let i = 0; i < pos.count; i++) {
        if (rg.getY(i) < 0.5) continue;
        v.fromBufferAttribute(pos, i);
        const t = v.clone().sub(pivot).dot(restDir);
        const b = bins[Math.round((t - from) / STEP)];
        if (b) b.c.add(v), b.n++, b.pts.push(v.clone());
      }
    }
    const rings = bins.filter((b) => b.n > 6).map((b) => {
      b.c.divideScalar(b.n);
      // radius: a low percentile of distances to the centre, so creases don't inflate it
      const d = b.pts.map((p) => p.distanceTo(b.c)).sort((x, y) => x - y);
      b.r = d[Math.floor(d.length * 0.2)];
      return b;
    });
    if (rings.length < 3) return null;
    // Built straight, on the sleeve's straightened centre line; each vertex is then moved back by
    // its straightening offset so the forearm also follows the bent sleeve before the lift.
    const curve = new THREE.LineCurve3(lineAt(from, new THREE.Vector3()), lineAt(armLen, new THREE.Vector3()));
    // A forearm tapers toward the wrist: start from the median sleeve radius and narrow by 18%
    // (the lining flares at the cuff, so its own radius there would make a bell shape).
    const rs = rings.map((b) => b.r).sort((x, y) => x - y);
    const r0 = rs[Math.floor(rs.length / 2)] * 0.8;
    const radius = (u) => r0 * (1 - 0.18 * u);
    const SEG = 64, RAD = 64;
    // Cheap deterministic noise for the broken end.
    const hash = (x) => { const s = Math.sin(x * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
    const noise1 = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return THREE.MathUtils.lerp(hash(i), hash(i + 1), u) * 2 - 1; };
    const frames = curve.computeFrenetFrames(SEG, false);
    const len = curve.getLength();
    // Fracture: a plane tilted ~14° across the wrist, with a chipped, uneven rim.
    const tilt = Math.tan(THREE.MathUtils.degToRad(14));
    const rimOffset = (a) => 0.035 * noise1(a * 1.6 + 4) + 0.01 * noise1(a * 4.3 + 9) + tilt * r0 * Math.cos(a - 0.6);
    const ring = (i, j, rScale = 1, axial = 0) => {
      const u = i / SEG, a = (j / RAD) * Math.PI * 2;
      const c = curve.getPointAt(Math.min(1, u)).add(frames.tangents[i].clone().multiplyScalar(axial));
      // oval forearm section (wider than deep), slight muscle swell toward the elbow
      const r = radius(u) * rScale * (1 + 0.06 * Math.sin(Math.PI * Math.min(1, u * 1.4)));
      const n = frames.normals[i].clone().multiplyScalar(Math.cos(a)).add(frames.binormals[i].clone().multiplyScalar(Math.sin(a) * 0.84));
      return { p: c.add(n.clone().multiplyScalar(r)), n: n.normalize() };
    };
    const positions = [], normals = [], index = [];
    const push = ({ p, n }) => (positions.push(p.x, p.y, p.z), normals.push(n.x, n.y, n.z), positions.length / 3 - 1);
    for (let i = 0; i <= SEG; i++)
      for (let j = 0; j <= RAD; j++) {
        const a = (j / RAD) * Math.PI * 2;
        // last ring follows the fracture line instead of a straight cut
        push(ring(i, j, 1, i === SEG ? rimOffset(a) - 0.06 : 0));
      }
    for (let i = 0; i < SEG; i++)
      for (let j = 0; j < RAD; j++) {
        const a = i * (RAD + 1) + j, b = a + RAD + 1;
        index.push(a, a + 1, b, b, a + 1, b + 1); // counter-clockwise seen from outside
      }
    // Fracture surface: rings shrinking to the centre, rough along the axis.
    const tan = frames.tangents[SEG];
    const CAP = 6;
    let prev = [];
    for (let j = 0; j <= RAD; j++) prev.push(SEG * (RAD + 1) + j);
    for (let k = 1; k <= CAP; k++) {
      const sc = 1 - k / CAP;
      const cur = [];
      for (let j = 0; j <= RAD; j++) {
        const a = (j / RAD) * Math.PI * 2;
        const rough = 0.012 * noise1(a * 2.1 + k * 1.7);
        const v = ring(SEG, j, sc, rimOffset(a) * (0.4 + 0.6 * sc) - 0.06 + rough);
        v.n = tan.clone();
        cur.push(push(v));
      }
      for (let j = 0; j < RAD; j++) index.push(prev[j], prev[j + 1], cur[j], cur[j], prev[j + 1], cur[j + 1]);
      prev = cur;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    const rig = new Float32Array((positions.length / 3) * 3);
    const straight = new Float32Array(rig.length);
    const o = new THREE.Vector3();
    for (let i = 0; i < rig.length; i += 3) {
      rig[i] = 1, rig[i + 1] = 1;
      v.fromArray(positions, i);
      offAt(v.clone().sub(pivot).dot(restDir), o);
      positions[i] -= o.x, positions[i + 1] -= o.y, positions[i + 2] -= o.z;
      straight[i] = o.x, straight[i + 1] = o.y, straight[i + 2] = o.z;
    }
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("armRig", new THREE.BufferAttribute(rig, 3));
    g.setAttribute("armStraight", new THREE.BufferAttribute(straight, 3));
    g.setIndex(index);
    const mesh = new THREE.Mesh(g, material);
    mesh.name = "Marble_Forearm";
    mesh.frustumCulled = false;
    mesh.userData.armLayer = "marble";
    model.add(mesh);
    for (const o of layers.marble || []) o.visible = false;
    layers.marble = [mesh];
    return mesh;
  }

  return { A, cuts, NO_CUT, pivot, restDir, armLen, tapeBands: rig.tapeBands || [], meshes, layers, setLift, setRest, setWindow, windowPoint, wins, kinds, deform, anchor, axisPoint, lineAt, buildForearm, state };
}
