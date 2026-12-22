import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { content } from "./content.js";
import { createLook, loadMap } from "./baked.js";
import { createBeadPatch } from "./beads.js";
import { startShoePage } from "./shoe-page.js";
import { root, reduceMotion, isSmall, lowPower, isStills, link } from "./page.js";
import { governor } from "./quality.js";

const token = (name) => new THREE.Color(getComputedStyle(root).getPropertyValue(name).trim());

/* ================================================================ renderer */
const hero = document.getElementById("hero");
const stage = hero.querySelector(".stage");
const canvas = stage.querySelector(".webgl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
const quality = governor(renderer, Math.min(devicePixelRatio, lowPower ? 1.5 : 2), () => link.fail("the 3D ran too slowly"));
canvas.addEventListener("webglcontextlost", () => link.fail("the graphics context was lost"));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(26, 1, 0.05, 80);

/* ================================================================ state */
const state = {
  head: new THREE.Vector3(0, 0.3, 0),
  p: 0,
  pSmooth: 0,
  mx: 0, my: 0, mxS: 0, myS: 0,
  intro: reduceMotion ? 1 : 0,
  ready: false,
  visible: true,
};

/* ================================================================ model */
document.body.dataset.look = "holo";
const draco = new DRACOLoader().setDecoderPath("vendor/draco/");
const loader = new GLTFLoader().setDRACOLoader(draco);
let look = null;   // baked materials + their shared settings (baked.js)
let patch3 = null; // chapter 3 bead patch, on the upper tape band
let win = null;    // chapter 2 cutaway window
const pivot = new THREE.Vector3(); // David's right shoulder
let tapeMat = null, statue = []; // statue: what the bead macro never sees

async function build() {
  const size = lowPower ? "-m" : "", tex = (n) => loadMap(`assets/baked/${n}${size}.webp`, renderer);
  const [gltf, data, ...maps] = await Promise.all([
    loader.loadAsync(`assets/baked/sel-hero${size}.glb`),
    fetch("assets/hero-data.json").then((r) => r.json()),
    ...["statue", "hat", "shell", "tape", "bits", "inner"].map(tex),
  ]);
  const [mStatue, mHat, mShell, mTape, mBits, mInner] = maps;
  const model = gltf.scene;
  look = createLook({ token, data });
  const inner = { side: THREE.DoubleSide };
  const MATS = {
    Statue_Low: look.make(mStatue, { rim: 0.5, gloss: [0.04, 0.2, 0, 1], albedo: 0.8 }),
    HardHat_Shell: look.make(mHat, { rim: 0.25, gloss: [0.04, 0.11, 0.6, 0.06], albedo: 0.45 }),
    Jacket_Shell: look.make(mShell, { cloth: true, layer: "shell", gloss: [0.028, 0.6, 0, 1], albedo: 0.6, defines: { WEAVE: "" }, side: THREE.DoubleSide }),
    // sewn on top of the shell: win depth ties
    Jacket_ReflectiveTape: (tapeMat = look.make(mTape, { cloth: true, layer: "shell", gloss: [0.14, 0.24, 0, 1], albedo: 0.3, defines: { TAPE: "" }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })),
    Jacket_Pockets: look.make(mBits, { cloth: true, gloss: [0.028, 0.6, 0, 1], albedo: 0.6, defines: { WEAVE: "" } }),
    Jacket_LogoPatch: look.make(mBits, { cloth: true, gloss: [0.04, 0.12, 0, 1], albedo: 0.05 }),
    Jacket_Zip: look.make(mBits, { cloth: true, gloss: [0.1, 0.12, 0, 1], albedo: 0.03 }),
    In_Membrane: look.make(mInner, { layer: "membrane", ...inner }),
    In_Lining: look.make(mInner, { layer: "lining", defines: { KNIT: "" }, ...inner }),
    In_Marble: look.make(mInner, { layer: "marble", rim: 0.5 }),
  };
  model.traverse((o) => {
    if (!o.isMesh) return;
    let n = o; while (n && !MATS[n.name]) n = n.parent;
    if (!n) return;
    o.userData.src = o.material; // the quote page lights its own copy of the hat
    o.material = MATS[n.name];
    o.matrixAutoUpdate = false;
    if (!/Shell|Tape/.test(n.name) || n.name === "HardHat_Shell") statue.push(o);
  });
  scene.add(model);
  model.updateMatrixWorld(true);

  pivot.fromArray(data.pivot);
  state.head.fromArray(data.head);
  const W = data.window, vec = (a) => new THREE.Vector3().fromArray(a);
  win = { O: vec(W.O), A: vec(W.A), V: vec(W.V), N: vec(W.N), hu: W.hu, hv: W.hv, tape: W.tape };
  buildLabels(data.labels);

  // Chapter 3 lives on the jacket itself: a bead patch on the upper tape band.
  patch3 = createBeadPatch({ data: data.bead, token, lowPower });
  scene.add(patch3.group);
  const sec = patch3.section, U = look.U;
  U.uSecO.value.copy(sec.origin); U.uSecX.value.copy(sec.X); U.uSecY.value.copy(sec.Y); U.uSecZ.value.copy(sec.Z); U.uSecSize.value.copy(sec.size);
  patch3.update({ rise: 1, k: 1, t: 0, cut: 1 });
  await renderer.compileAsync(scene, camera); // no shader stall when the dive reaches the beads
  patch3.update({ rise: 0, k: 0, t: 0 });
  patch3.group.visible = false;

  state.ready = true;
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add("loaded")));
  link.setHat(model.getObjectByName("HardHat_Shell")); // the founder's-quote page shows the same hat
}
build().then(() => setTimeout(startShoe, 120)).catch((e) => link.fail(`the statue did not load (${e.message || e})`));

/* ================================================================ input */
if (!reduceMotion) {
  addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    state.mx = (e.clientX / innerWidth) * 2 - 1;
    state.my = (e.clientY / innerHeight) * 2 - 1;
  });
}
function readScroll() {
  const r = hero.getBoundingClientRect();
  state.p = THREE.MathUtils.clamp(-r.top / Math.max(1, r.height - innerHeight), 0, 1);
}
addEventListener("scroll", readScroll, { passive: true });
new IntersectionObserver(([e]) => (state.visible = e.isIntersecting)).observe(hero);

/* ================================================================ layout */
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setPixelRatio(quality.ratio);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  readScroll();
}
addEventListener("resize", resize);
resize();

/* ================================================================ camera choreography */
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const tmp = new THREE.Vector3();
const target = new THREE.Vector3();

// Framing knobs (exposed on window.__hero.TUNE for live tuning).
const TUNE = {
  headAz: -0.32, headEl: -0.08,
  headH: 1.22, headW: 1.1, headHSmall: 1.3, headWSmall: 1.3,
  sxHead: 0.14, syHead: 0.02, syHeadSmall: 0.19,
  introTurn: 0.28 * Math.PI / 2, // first frame: 28% of a quarter turn toward the viewer (~25°)
  introSeconds: 6.5,             // back to the profile after this long
};

// Chapter timeline (scroll progress 0..1 of the sticky section). window.__hero.TL for live tuning.
const TL = {
  toShoulder: [0.05, 0.22],   // head → right shoulder (left of screen), arm hanging naturally
  toWin: [0.18, 0.36],        // push in close on the upper arm
  open: [[0.35, 0.44], [0.45, 0.53], [0.54, 0.62]], // window opens: shell + tape, then membrane, then lining
  labelsOut: [0.69, 0.72],
  dive: [0.71, 0.82],         // one continuous move: window → over the beads on the upper tape band
  rise: [0.755, 0.83],        // beads come up out of the tape as they resolve
  cut: [0.815, 0.865],        // the tape is cut open in front of the first row
  toFace: [0.815, 0.885],     // over the field → square on the cut face
  beads: [0.885, 1.0],        // rays
  shoulder: { az: -0.7, el: 0.16, h: 1.05, up: 0.06, sx: -0.12 },
  // close on the window, from the front so the arm stands against the dark background on its left
  // (the names go there). h = world height in frame (smaller = closer)
  win: { az: -0.38, el: 0.06, h: 0.78, hSmall: 1.05, sx: -0.2, sy: 0.02, sxSmall: -0.2, sySmall: -0.12, push: 0.07, lead: -0.05 },
  window: { hv: 0.08, radius: 0.026, margin: 0.07 },
};
function fitDistance(h, w) {
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  return Math.max(h / (2 * t), w / (2 * t * camera.aspect));
}

// Scroll budget: chapters 1–3 take 5.4 viewport heights; keep .hero's height in hero.css at
// 100vh + that. At the end of the bead macro the section scrolls away like a page and screen 3
// (shoe-page.js, its own section) comes up under it.

// Reduced motion: still states, cut between (no camera moves).
function chapterP(p) {
  if (!reduceMotion) return p;
  return p < 0.3 ? 0 : p < 0.72 ? 0.66 : 0.97;
}

const shots = { head: {}, shoulder: {}, win: {}, over: {}, face: {} };

function shot(o, tgt, dist, az, el, sx, sy) {
  o.target = (o.target || new THREE.Vector3()).copy(tgt);
  Object.assign(o, { dist, az, el, sx, sy });
  return o;
}
// mt: separate blend for the target (a dive must reach its subject before the distance runs out)
function mixShot(a, b, m, out = {}, mt = m) {
  out.target = (out.target || new THREE.Vector3()).lerpVectors(a.target, b.target, mt);
  // distance blends in log space so long dollies feel even
  out.dist = Math.exp(THREE.MathUtils.lerp(Math.log(a.dist), Math.log(b.dist), m));
  for (const k of ["az", "el", "sx", "sy"]) out[k] = THREE.MathUtils.lerp(a[k], b[k], m);
  return out;
}
const camNow = {};

const vignette = stage.querySelector(".bg-vignette");
// write a style only when its value changed: every write makes the browser redo work
const last = new Map();
function put(el, k, v) { if (last.get(k) !== v) last.set(k, v), el.style.setProperty(k, v); }
function updateCamera(dt) {
  const small = isSmall();
  const p = chapterP(state.pSmooth);
  const seg = (r) => easeInOut(smooth(r[0], r[1], p));

  // Head shot (approved framing).
  const narrow = small ? 1 : THREE.MathUtils.clamp(1.6 / camera.aspect, 1, 1.25);
  const headDist = fitDistance(small ? TUNE.headHSmall : TUNE.headH, small ? TUNE.headWSmall : TUNE.headW) * narrow;
  // Opening turn: David starts turned toward the viewer and turns back to the profile.
  const intro = easeInOut(state.intro);
  shot(shots.head, state.head, headDist * (1 + 0.09 * (1 - intro)), TUNE.headAz + TUNE.introTurn * (1 - intro), TUNE.headEl,
    small ? 0 : TUNE.sxHead, small ? TUNE.syHeadSmall : TUNE.syHead);

  if (win) {
    const S = TL.shoulder, W = TL.win;
    // Shoulder: the arm hanging, shot from David's right-front.
    tmp.copy(pivot);
    tmp.y += S.up;
    shot(shots.shoulder, tmp, fitDistance(S.h, S.h * 0.9), S.az, S.el, small ? 0 : S.sx, small ? 0.12 : 0);
    // Close on the window in the upper arm, with a slow push-in while the layers open.
    const H = small ? W.hSmall : W.h;
    // aimed between the window and the tape band above it, so both are in frame
    tmp.copy(win.O).addScaledVector(win.A, (win.tape + win.hu) / 2 + W.lead); // midway, band centre ↔ window bottom
    shot(shots.win, tmp, fitDistance(H, H * 0.75) * (1 - W.push * smooth(TL.toWin[1], TL.dive[0], p)), W.az, W.el, small ? W.sxSmall : W.sx, small ? W.sySmall : W.sy);
  }
  if (patch3) {
    patch3.overShot(small, shots.over);
    patch3.beadShot(easeOut(smooth(TL.beads[0], TL.beads[1], p)), small, state.t, shots.face);
  }

  let cam;
  let up = 0; // 0: world up, 1: the tape's normal (the cut face sits level on screen)
  if (!win) cam = shots.head;
  else if (p < TL.toShoulder[1]) cam = mixShot(shots.head, shots.shoulder, seg(TL.toShoulder), camNow);
  else if (p < TL.dive[0] || !patch3) cam = mixShot(shots.shoulder, shots.win, seg(TL.toWin), camNow);
  else if (p < TL.toFace[0]) {
    // the dive: distance falls evenly in log space; the target gets there early
    const m = seg(TL.dive);
    cam = mixShot(shots.win, shots.over, m, camNow, 1 - Math.pow(1 - m, 2.2));
    up = smooth(0.25, 1, m); // the camera turns with the dive, so the bead layers end up stacked level
  } else {
    cam = mixShot(shots.over, shots.face, seg(TL.toFace), camNow);
    up = 1;
  }

  // The window opens layer by layer; each cut edge glows while it opens, then settles.
  if (look) {
    const o = TL.open.map((r) => easeInOut(smooth(r[0], r[1], p)));
    const W = look.wins;
    W.shell.value.x = o[0];
    W.membrane.value.x = o[1]; W.membrane.value.z = o[0];
    W.lining.value.x = o[2]; W.lining.value.z = o[1];
    W.marble.value.z = o[2];
    const opening = TL.open.some(([a, b]) => p > a && p < b + 0.02);
    look.U.uWinGlow.value = THREE.MathUtils.lerp(look.U.uWinGlow.value, opening ? 1.4 : 0.5, 1 - Math.exp(-dt * 6)) * (1 - smooth(TL.dive[0], TL.dive[0] + 0.05, p));
  }
  // Chapter 3 on the tape: beads rise, the tape opens in front of them.
  if (patch3) {
    const on = p > TL.dive[0] + 0.02;
    patch3.group.visible = on;
    look.U.uSecOn.value = on ? easeInOut(smooth(TL.cut[0], TL.cut[1], p)) : 0;
    // the tape's depth bias would lift it over the beads at this scale
    tapeMat.polygonOffset = !on;
    // inside the tape only the sleeve is in view: don't draw the rest
    look.U.uMacro.value = 0.85 * smooth(TL.toFace[0], TL.toFace[1], p);
    const near = p > TL.toFace[0];
    for (const o of statue) o.visible = !near;
  }

  target.copy(cam.target);
  const az = cam.az + state.mxS * 0.07;
  const el = cam.el - state.myS * 0.04;
  camera.position.set(
    target.x + cam.dist * Math.cos(el) * Math.sin(az),
    target.y + cam.dist * Math.sin(el),
    target.z + cam.dist * Math.cos(el) * Math.cos(az)
  );
  camera.up.set(0, 1, 0);
  if (patch3 && up > 0) camera.up.lerp(patch3.frame.Y, up).normalize();
  camera.lookAt(target);
  // near plane follows the distance: from metres down to bead scale (a fraction of a millimetre)
  camera.near = THREE.MathUtils.clamp(cam.dist * 0.03, 0.0003, 0.05);

  const w = stage.clientWidth, h = stage.clientHeight;
  camera.setViewOffset(w, h, cam.sx * w, cam.sy * h, w, h);
  camera.updateProjectionMatrix();

  const c2 = smooth(TL.open[0][0], TL.open[0][0] + 0.05, p) * (1 - smooth(TL.labelsOut[0], TL.labelsOut[1], p));
  const c3 = smooth(TL.beads[0] - 0.005, TL.beads[0] + 0.04, p);
  const c1 = 1 - smooth(0.04, 0.14, p);
  const css = { "--c1": c1, "--c2": c2, "--c3": c3, "--p": p };
  for (const k in css) put(stage, k, css[k].toFixed(3));
  // the fixed header: its small logo takes over once the big brand mark has gone
  put(root, "--brand", c1.toFixed(3));
  copy2.setAttribute("aria-hidden", String(c2 < 0.5));
  copy3.setAttribute("aria-hidden", String(c3 < 0.5));
  // Halo / cone / dark pocket follow the subject on screen.
  tmp.copy(p < TL.toShoulder[0] + 0.04 || !win ? state.head : target).project(camera);
  vignette.style.transform = `translate3d(${(((tmp.x + 1) / 2) * w).toFixed(1)}px, ${(((1 - tmp.y) / 2) * h).toFixed(1)}px, 0)`;
  return p;
}
const copy2 = stage.querySelector(".copy-2");
const copy3 = stage.querySelector(".copy-3");
/* ================================================================ labels (chapter 2 layers, chapter 3 beads) */
// Names only. Each layer label points at its own step of the window: u along the arm and v across
// it (window units), measured from the window's centre; `step` = which layer's terrace.
const labelsEl = stage.querySelector(".labels");
const leaders = labelsEl.querySelector(".leaders");
const layerList = stage.querySelector(".layer-list");
const beadLabelsEl = stage.querySelector(".bead-labels");
const beadLeaders = beadLabelsEl.querySelector(".leaders");
const labelItems = [];
const beadItems = [];

function buildLabels(points) {
  // when each label appears; where its dot sits comes from the survey (hero-data.json)
  const AT = { tape: TL.open[0][0], shell: TL.open[0][1] - 0.03, membrane: TL.open[1][1] - 0.03, lining: TL.open[2][1] - 0.03 };
  content.layers.forEach((L) => {
    if (!points[L.id]) return;
    const pos = new THREE.Vector3().fromArray(points[L.id]);
    const dot = document.createElement("span");
    dot.className = "dot pin";
    const tag = document.createElement("div");
    tag.className = "tag name";
    tag.innerHTML = "<b></b>";
    tag.querySelector("b").textContent = L.name;
    const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
    line.setAttribute("pathLength", "1");
    leaders.append(line);
    labelsEl.append(tag, dot);
    const li = document.createElement("li");
    li.textContent = L.name;
    layerList.append(li);
    labelItems.push({ at: AT[L.id], dot, tag, line, li, pos });
  });
  content.beads.forEach((B) => {
    const tag = document.createElement("div");
    tag.className = "tag bead name";
    tag.dataset.id = B.id;
    tag.innerHTML = "<b></b>";
    tag.querySelector("b").textContent = B.name;
    const dot = document.createElement("span");
    dot.className = "dot pin";
    dot.dataset.id = B.id;
    const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
    line.setAttribute("pathLength", "1");
    beadLeaders.append(line);
    beadLabelsEl.append(tag, dot);
    beadItems.push({ id: B.id, tag, dot, line });
  });
}

function toScreen(v, cam, w, h) {
  tmp.copy(v).project(cam);
  return [((tmp.x + 1) / 2) * w, ((1 - tmp.y) / 2) * h];
}

// The names line up in one column just right of the window, each joined to its dot.
function updateLabels(p) {
  if (!win || !labelItems.length) return;
  const w = stage.clientWidth, h = stage.clientHeight;
  const small = isSmall();
  leaders.setAttribute("viewBox", `0 0 ${w} ${h}`);
  const out = 1 - smooth(TL.labelsOut[0], TL.labelsOut[1], p);
  const [edge] = toScreen(tmp.copy(win.O).addScaledVector(win.V, -win.hv * 2.2), camera, w, h);
  const colX = Math.max(edge - (small ? 12 : 56), small ? 140 : 220);
  const pts = labelItems.map((it) => {
    const [x, y] = toScreen(it.pos, camera, w, h);
    return { it, x, y, ty: y };
  });
  const col = [...pts].sort((a, b) => a.y - b.y);
  const MIN = small ? 32 : 40;
  if (col.length) col[0].ty = Math.max(col[0].ty, small ? 0 : 128); // clear of the header
  for (let i = 1; i < col.length; i++) col[i].ty = Math.max(col[i].ty, col[i - 1].ty + MIN);
  for (const { it, x, y, ty } of pts) {
    const v = smooth(it.at, it.at + 0.025, p) * out;
    it.dot.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(${0.5 + 0.5 * v})`;
    it.dot.style.opacity = v;
    it.tag.style.transform = `translate3d(${colX}px, ${ty}px, 0) translate(-100%, -50%)`;
    it.tag.style.opacity = v;
    it.line.setAttribute("d", `M${x - 5},${y}L${colX + 28},${ty}H${colX + 8}`);
    it.line.style.strokeDashoffset = 1 - v;
    it.li.style.opacity = 0.25 + 0.75 * v;
  }
}

function updateBeadLabels(k, beadsCam) {
  if (!patch3) return;
  const w = stage.clientWidth, h = stage.clientHeight;
  beadLeaders.setAttribute("viewBox", `0 0 ${w} ${h}`);
  const small = isSmall();
  // Callouts in a column on the right (desktop), spread so they never overlap; the headlight
  // label sits beside the lamp.
  const colX = small ? w - 16 - 132 : w - 64 - 150; // names only: a narrow column at the right edge
  const pts = beadItems.map((it) => {
    const [x, y] = toScreen(patch3.anchors[it.id], beadsCam, w, h);
    return { it, x, y, ty: y };
  });
  // phones show three callouts; binder and backing would cover the beam
  const shown = (q) => !small || (q.it.id !== "binder" && q.it.id !== "backing");
  const col = pts.filter((q) => q.it.id !== "light" && shown(q)).sort((a, b) => a.y - b.y);
  const MIN = small ? 56 : 84;
  for (let i = 1; i < col.length; i++) col[i].ty = Math.max(col[i].ty, col[i - 1].ty + MIN);
  const overflow = col.length ? col[col.length - 1].ty - (small ? h * 0.5 : h - 120) : 0;
  if (overflow > 0) col.forEach((q) => (q.ty -= overflow));
  pts.forEach(({ it, x, y, ty }) => {
    const i = beadItems.indexOf(it);
    const v = smooth(0.1 + i * 0.08, 0.2 + i * 0.08, k) * (shown({ it }) ? 1 : 0);
    it.dot.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
    it.dot.style.opacity = v;
    it.tag.style.opacity = v;
    if (it.id === "light" && small) {
      it.tag.style.transform = `translate3d(${x + 32}px, ${y}px, 0) translate(0, -50%)`;
      it.line.setAttribute("d", `M${x + 6},${y}H${x + 28}`);
    } else if (it.id === "light") {
      // left of the lamp: the beams leave it to the right
      it.tag.style.transform = `translate3d(${x - 32}px, ${y}px, 0) translate(-100%, -50%)`;
      it.line.setAttribute("d", `M${x - 6},${y}H${x - 28}`);
    } else {
      it.tag.style.transform = `translate3d(${colX}px, ${ty}px, 0) translate(0, -50%)`;
      it.line.setAttribute("d", `M${x + 6},${y}L${colX - 24},${ty}H${colX - 4}`);
    }
    it.line.style.strokeDashoffset = 1 - v;
  });
}

/* ================================================================ loop */
const clock = new THREE.Clock();
function frame(now) {
  if (isStills()) return; // switched to still images: stop drawing
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  if (!state.ready || !state.visible) return quality.pause();
  quality.tick(now);

  state.pSmooth += (state.p - state.pSmooth) * (reduceMotion ? 1 : 1 - Math.exp(-dt * 7));
  state.mxS += (state.mx - state.mxS) * (1 - Math.exp(-dt * 2.5));
  state.myS += (state.my - state.myS) * (1 - Math.exp(-dt * 2.5));
  if (state.intro < 1) state.intro = Math.min(1, state.intro + dt / TUNE.introSeconds);

  state.t = t;
  const p = updateCamera(dt);
  updateLabels(p);

  // Chapter 3 (same scene, same camera): beads, cut and rays on the tape.
  if (patch3 && patch3.group.visible) {
    let k = smooth(TL.beads[0], TL.beads[1], p);
    if (reduceMotion && k > 0) k = 1;
    patch3.update({ rise: smooth(TL.rise[0], TL.rise[1], p), k, t, cut: look.U.uSecOn.value });
    updateBeadLabels(k, camera);
  }
  beadLabelsEl.style.opacity = patch3 && p >= TL.beads[0] ? 1 : 0;
  renderer.render(scene, camera);
}
frame();

window.__hero = { quality, state, camera, scene, TUNE, TL, get look() { return look; }, get patch() { return patch3; }, renderer };

// Screen 3, the shoe: its own section and canvas, right after this one.
// Started once David is up, so the two never compete while the page opens.
function startShoe() { startShoePage({ token, reduceMotion, isSmall, lowPower, loader }); }
