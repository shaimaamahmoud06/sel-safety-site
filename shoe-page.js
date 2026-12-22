import * as THREE from "three";
import { content } from "./content.js";
import { createShoe, SQ } from "./shoe.js";
import { isStills, LEAD, link, PIN } from "./page.js";
import { governor } from "./quality.js";

/* Screen 3: Sel Safety's own safety trainer, in its own section straight after the hero.
 *
 * The hero ends on the bead macro and scrolls away like a page; this section comes up under it
 * (no fade, no zoom back out), the shoe already turning in on its plinth with the headline up.
 * Once it reaches the top it pins for PIN viewport heights: the shoe's turn and the close.
 *
 * A light page (2026-12-22): white studio light, the shoe floating in front of a giant word that
 * names the property it is showing. Keep .shoe-page's height in hero.css at 100vh + LEAD + PIN.
 * Before the turn it holds for LEAD viewport heights on what the company does.
 */
// Reduced motion: still states, cut between: headline, the four stops, the close.
const LEAD_STILL = -0.3; // the company statement, before them
const STILLS = [0.05, 0.165, 0.305, 0.445, 0.585, 1.0];

export function startShoePage({ token, reduceMotion, isSmall, lowPower, loader }) {
  const section = document.getElementById("shoe");
  if (!section) return;
  const stage = section.querySelector(".stage");
  const canvas = stage.querySelector(".webgl");

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;

  const quality = governor(renderer, Math.min(devicePixelRatio, lowPower ? 1.5 : 2), () => link.fail("the 3D ran too slowly"));
  canvas.addEventListener("webglcontextlost", () => link.fail("the graphics context was lost"));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.05, 80);
  function fit(h, w) {
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    return Math.max(h / (2 * t), w / (2 * t * camera.aspect));
  }
  function mixShot(a, b, m, out = {}) {
    out.target = (out.target || new THREE.Vector3()).lerpVectors(a.target, b.target, m);
    out.dist = Math.exp(THREE.MathUtils.lerp(Math.log(a.dist), Math.log(b.dist), m));
    for (const k of ["az", "el", "sx", "sy"]) out[k] = THREE.MathUtils.lerp(a[k], b[k], m);
    return out;
  }

  /* ---------------------------------------------------------------- copy */
  const copyLead = stage.querySelector(".copy-lead");
  const copy4 = stage.querySelector(".copy-4");
  const copy5 = stage.querySelector(".copy-5");
  const fabricList = stage.querySelector(".fabric-list");
  const pillarList = stage.querySelector(".pillars");
  const pin = stage.querySelector(".shoe-pin");
  // the giant words behind the shoe: one per stop, gliding slowly while the shoe holds still
  const words = Object.keys(SQ.stops).map((id) => {
    const el = document.createElement("span");
    el.textContent = content.screen3.fabrics.find((f) => f.id === id).name;
    stage.querySelector(".prop-words").append(el);
    const [a, b] = SQ.stops[id];
    return { id, el, mid: (a + b) / 2, half: (b - a) / 2 + 0.03 };
  });
  content.screen3.fabrics.forEach((f, i) => (fabricList.children[i].dataset.id = f.id));
  const fabricItems = [...fabricList.children];
  const pillarItems = [...pillarList.children];

  /* ---------------------------------------------------------------- scroll + layout */
  const state = { q: SQ.enter, qS: SQ.enter, mx: 0, my: 0, mxS: 0, myS: 0, visible: false };
  function readScroll() {
    const r = section.getBoundingClientRect();
    // < 0 while the page scrolls in (from SQ.enter) and the statement holds, then 0..1
    state.q = THREE.MathUtils.clamp((-r.top / innerHeight - LEAD) / PIN, SQ.enter, 1);
  }
  addEventListener("scroll", readScroll, { passive: true });
  if (!reduceMotion)
    addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      state.mx = (e.clientX / innerWidth) * 2 - 1;
      state.my = (e.clientY / innerHeight) * 2 - 1;
    });
  new IntersectionObserver(([e]) => (state.visible = e.isIntersecting)).observe(section);
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setPixelRatio(quality.ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    readScroll();
  }
  addEventListener("resize", resize);
  resize();

  const still = (q) => {
    if (!reduceMotion) return q;
    if (q < SQ.lead[3]) return LEAD_STILL;
    let s = STILLS[0];
    for (const v of STILLS) if (q >= v - 0.05) s = v;
    return s;
  };

  /* ---------------------------------------------------------------- the shoe */
  let shoe = null;
  loader.load(lowPower ? "assets/baked/sel-shoe-m.glb" : "assets/baked/sel-shoe.glb", (g) => {
    shoe = createShoe({ gltf: g, token, fit, lowPower, reduceMotion, renderer, camera });
    scene.add(shoe.group);
    renderer.compile(scene, camera);
  }, undefined, (e) => link.fail(`the shoe did not load (${e.message || e})`));

  /* ---------------------------------------------------------------- frame */
  const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
  const inOut = (r, q) => smooth(r[0], r[1], q) * (1 - smooth(r[2], r[3], q));
  const camNow = {};
  const target = new THREE.Vector3(), tmp = new THREE.Vector3();
  const toScreen = (v, w, h) => (tmp.copy(v).project(camera), [((tmp.x + 1) / 2) * w, ((1 - tmp.y) / 2) * h]);
  const clock = new THREE.Clock();

  function frame(now) {
    if (isStills()) return;
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    if (!shoe || !state.visible) return quality.pause();
    quality.tick(now);
    state.qS += (state.q - state.qS) * (reduceMotion ? 1 : 1 - Math.exp(-dt * 7));
    state.mxS += (state.mx - state.mxS) * (1 - Math.exp(-dt * 2.5));
    state.myS += (state.my - state.myS) * (1 - Math.exp(-dt * 2.5));
    const q = still(state.qS);
    const small = isSmall();
    const w = stage.clientWidth, h = stage.clientHeight;

    const activation = shoe.update(q, t, small);
    const cam = shoe.cameraAt(q, mixShot, camNow);
    target.copy(cam.target);
    const az = cam.az + state.mxS * 0.07, el = cam.el - state.myS * 0.04;
    camera.position.set(
      target.x + cam.dist * Math.cos(el) * Math.sin(az),
      target.y + cam.dist * Math.sin(el),
      target.z + cam.dist * Math.cos(el) * Math.cos(az)
    );
    camera.lookAt(target);
    camera.near = THREE.MathUtils.clamp(cam.dist * 0.03, 0.01, 0.05);
    camera.setViewOffset(w, h, cam.sx * w, cam.sy * h, w, h);
    camera.updateProjectionMatrix();

    // copy: headline (up as the page arrives), the fabric index, then the close
    const cl = inOut(SQ.lead, q), c4 = inOut(SQ.intro, q), cf = inOut(SQ.list, q), c5 = smooth(SQ.close[0], SQ.close[1], q);
    for (const [k, v] of [["--cl", cl], ["--c4", c4], ["--cf", cf], ["--c5", c5]]) stage.style.setProperty(k, v.toFixed(3));
    for (const [elx, v] of [[copyLead, cl], [copy4, c4], [fabricList, cf], [copy5, c5], [pillarList, c5]]) elx.setAttribute("aria-hidden", String(v < 0.5));
    fabricItems.forEach((li) => li.style.setProperty("--on", (activation[li.dataset.id] || 0).toFixed(3)));
    for (const W of words) {
      const u = (q - W.mid) / W.half; // -1 arriving .. 1 leaving
      W.el.style.opacity = (activation[W.id] || 0).toFixed(3);
      W.el.style.transform = `translate3d(calc(-50% - ${(reduceMotion ? 0 : u * 5).toFixed(2)}vw), -50%, 0)`;
    }
    pillarItems.forEach((li, i) => li.style.setProperty("--on", smooth(SQ.close[0] + 0.01 + i * 0.012, SQ.close[1] + i * 0.012, q).toFixed(3)));
    // a pin on the feature being shown
    let pinV = 0;
    for (const k in shoe.anchors) {
      const a = activation[k] || 0;
      if (a > pinV) {
        pinV = a;
        const [x, y] = toScreen(shoe.anchors[k], w, h);
        pin.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(${0.5 + 0.5 * a})`;
      }
    }
    pin.style.opacity = pinV.toFixed(3);
    renderer.render(scene, camera);
  }
  frame();

  window.__shoe = { STILLS, PIN, LEAD, quality, SQ, state, camera, scene, renderer, get shoe() { return shoe; } };
}
