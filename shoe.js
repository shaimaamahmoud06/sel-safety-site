import * as THREE from "three";
import { lampMaterial } from "./lamps.js";

/**
 * Screen 3: Sel Safety's own safety trainer, floating in front of the property it is showing.
 *
 * Its own section and canvas (shoe-page.js), straight after the hero: the bead macro scrolls away
 * like a page and this one comes up under it, the shoe already turning in, the headline up. Then
 * the shoe makes one turn, stopping on each property it really has:
 *   breathable       the dotted mesh upper, with warm air rising off it
 *   waterproof       drops land on the toe cap and run off
 *   anti-static      the ESD badge on the tongue pulses
 *   high-visibility  the reflective heel strip flares back
 * It ends on a three-quarter view for the closing words.
 *
 * q: 0..1 through the shoe's turn; it runs from SQ.enter (< 0) while the page scrolls in and the
 * company statement holds.
 * Timings and framing: SQ (window.__shoe.SQ for live tuning).
 */
export const SQ = {
  enter: -1,                  // q when the page starts scrolling in: −(1 viewport + LEAD) / PIN, shoe-page.js
  // pinned from q = −0.41 (−LEAD / PIN): the company statement holds first, then the headline
  lead: [-2, -2, -0.15, -0.09], // company statement: up as the page arrives, out (c,d)
  intro: [-0.09, -0.03, 0.06, 0.12], // headline: in (a,b), out (c,d)
  leadLift: 0.07,             // phones: the shoe sits this much higher (of the screen) while the statement is up
  turnedIn: -0.2,             // the shoe has finished turning in
  // the turn: [arrive, leave] per feature; the shoe glides between them
  stops: { breathable: [0.13, 0.2], waterproof: [0.27, 0.34], static: [0.41, 0.48], hivis: [0.55, 0.62] },
  // per stop: how far the camera moves toward the feature (0..1), how close it gets (x distance), extra tilt down
  focus: {
    breathable: { toward: 0.15, zoom: 0.95, el: 0 },
    waterproof: { toward: 0.4, zoom: 0.82, el: 0.05 },
    static: { toward: 0.5, zoom: 0.74, el: 0.2 },
    hivis: { toward: 0.5, zoom: 0.72, el: 0 },
  },
  settle: [0.63, 0.76],       // to the closing three-quarter view
  list: [0.06, 0.12, 0.78, 0.82],
  close: [0.8, 0.88],         // identity + pillars
  shoe: { h: 1.15, w: 1.7, wSmall: 1.1, el: 0.3, sx: -0.17, sy: 0.02, sySmall: 0.03 },
  end: { h: 1.45, w: 2.0, wSmall: 1.2, el: 0.2, sx: -0.24, sy: 0.04, sySmall: 0.22 },
  view: 0.5,                  // the side being shown turns this far toward camera-left (a three-quarter view)
  endYaw: 0.75,               // closing view: the outside of the shoe, toe to the right
};

// Measured once on the finished shoe (in the pivot's space), so nothing is worked out at load.
const SURVEY = {"size": [0.87, 0.38453, 0.32534], "c": [0.145, 0.06394, 0], "min": -0.00015, "anchors": {"breathable": [-0.2088, 0.1615, 0.09988], "waterproof": [0.348, 0.1487, 0], "static": [-0.04388, 0.33193, 0.0293], "hivis": [-0.33625, 0.23031, 0]}, "toePath": [[0.1914, 0.18624, 0.06], [0.2088, 0.1642, 0.06], [0.2262, 0.15467, 0.06], [0.2436, 0.15039, 0.06], [0.261, 0.15538, 0.06], [0.2784, 0.15322, 0.06], [0.2958, 0.15209, 0.06], [0.3132, 0.15008, 0.06], [0.3306, 0.14457, 0.06], [0.348, 0.13891, 0.06], [0.3654, 0.13155, 0.06], [0.3828, 0.11921, 0.06], [0.4002, 0.0979, 0.06], [0.4176, 0.07139, 0.06]]};

const SCALE = 3;          // the statue is ~3x life size, so is the shoe

// floor: the point under the middle of the shoe.
export function createShoe({ gltf, token, floor = new THREE.Vector3(), fit, lowPower, reduceMotion, renderer, camera }) {
  const group = new THREE.Group();
  group.name = "Screen3Shoe";
  group.visible = true;
  const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  /* ------------------------------------------------------------ ground */
  const top = floor.y;
  const base = floor.clone();
  // no stand: on the light page the shoe floats in front of the giant property word
  // soft contact shadow under the sole
  const sh = document.createElement("canvas");
  sh.width = sh.height = 128;
  const sg = sh.getContext("2d");
  const grd = sg.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, "rgba(31,61,138,0.5)");
  grd.addColorStop(0.5, "rgba(31,61,138,0.2)");
  grd.addColorStop(1, "rgba(31,61,138,0)");
  sg.fillStyle = grd;
  sg.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(sh);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(base.x, top + 0.002, base.z);
  group.add(shadow);

  /* ------------------------------------------------------------ the shoe */
  const pivot = new THREE.Group(); // turns around its own vertical axis
  pivot.position.copy(base);
  group.add(pivot);
  const shoe = gltf.scene;
  const size = new THREE.Vector3(...SURVEY.size);
  shoe.scale.setScalar(SCALE);
  shoe.position.set(-SURVEY.c[0] * SCALE, -SURVEY.min * SCALE, -SURVEY.c[2] * SCALE);
  pivot.add(shoe);
  shadow.scale.set(size.x * 1.25, size.z * 2.2, 1);
  const mats = {};
  shoe.traverse((o) => { if (o.isMesh) o.material = mats[o.name] = lampMaterial(token, o.name === "Shoe_Body" ? null : o.material); });
  const flare = (name, color, v) => { const u = mats[name]?.uniforms.uEmit.value; if (u) u.copy(color).multiplyScalar(v); };
  const anchors = Object.fromEntries(Object.entries(SURVEY.anchors).map(([k, v]) => [k, new THREE.Vector3(...v)]));
  // the direction each feature faces (shoe space, horizontal), for the turn
  const facing = {
    breathable: Math.atan2(0, 1),       // the outside (+z, where the logo is)
    waterproof: Math.atan2(1, 0.35),    // the toe, a little from outside
    static: Math.atan2(0.7, 0.6),       // the tongue, from the front-outside and above
    hivis: Math.atan2(-1, 0.15),        // the heel
  };

  /* ------------------------------------------------------------ effects */
  const softDot = (() => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const g = cv.getContext("2d");
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.4, "rgba(255,255,255,0.4)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(cv);
  })();

  // breathable: warm air rising off the mesh
  const AIR = lowPower ? 40 : 80;
  const airSeed = Float32Array.from({ length: AIR * 3 }, () => Math.random());
  const airGeo = new THREE.BufferGeometry();
  airGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(AIR * 3), 3));
  airGeo.setAttribute("aSeed", new THREE.BufferAttribute(airSeed, 3));
  const airMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, // normal blending: this is seen against a light page
    uniforms: { uT: { value: 0 }, uAmt: { value: 0 }, uScale: { value: 600 }, uL: { value: size.x }, uH: { value: size.y }, uZ: { value: size.z }, uCol: { value: token("--blue-glow") } },
    vertexShader: /* glsl */ `
attribute vec3 aSeed; uniform float uT, uAmt, uScale, uL, uH, uZ; varying float vA;
void main() {
  float life = fract(aSeed.z + uT * (0.12 + aSeed.y * 0.08));
  vec3 p = vec3((aSeed.x - 0.55) * uL * 0.7, uH * (0.35 + life * 1.1), (aSeed.y - 0.5) * uZ * 0.9);
  p.x += sin(uT * 0.6 + aSeed.y * 17.0) * 0.06 * life;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uScale * (0.03 + aSeed.y * 0.05) * (0.6 + life * 1.4) / -mv.z;
  vA = uAmt * smoothstep(0.0, 0.2, life) * (1.0 - smoothstep(0.5, 1.0, life)) * 0.2;
}`,
    fragmentShader: /* glsl */ `
varying float vA; uniform vec3 uCol;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(uCol, vA * exp(-d * d * 4.0) * (1.0 - smoothstep(0.85, 1.0, d)));
  #include <colorspace_fragment>
}`,
  });
  const air = new THREE.Points(airGeo, airMat);
  air.frustumCulled = false;
  pivot.add(air);

  // waterproof: drops land on the toe cap and run off the front
  const toePath = SURVEY.toePath.map((p) => new THREE.Vector3(...p));
  const DROPS = 3;
  const dropMat = lampMaterial(token, { color: token("--blue-sky").lerp(token("--cyan-ice"), 0.5) }, { shine: 2.2, rough: 0.14 });
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 12), dropMat, DROPS);
  drops.frustumCulled = false;
  pivot.add(drops);
  const M = new THREE.Matrix4(), Qt = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), tmp = new THREE.Vector3();
  function along(s, out) {
    // s: 0..1 along the toe (+ beyond: falling off the front)
    const n = toePath.length - 1;
    if (n < 1) return out.set(0, 0, 0);
    if (s >= 1) {
      const e = toePath[n], d = s - 1;
      return out.set(e.x + d * 0.25, e.y - d * d * 3.5, e.z);
    }
    const f = s * n, i = Math.min(Math.floor(f), n - 1);
    return out.lerpVectors(toePath[i], toePath[i + 1], f - i);
  }
  function updateDrops(t, amt) {
    for (let i = 0; i < DROPS; i++) {
      const ph = reduceMotion ? 0.35 + i * 0.12 : (t * 0.45 + i / DROPS) % 1;
      const land = smooth(0, 0.12, ph); // lands
      const s = 0.15 + 0.25 * i + Math.max(0, ph - 0.25) ** 2 * 3.2; // beads, then runs, faster and faster
      along(Math.min(s, 1.6), P);
      const r = 0.0055 * SCALE * (0.8 + 0.3 * i); // a few millimetres, at the shoe's scale
      P.y += r * 0.45;
      const run = Math.min(Math.max(0, ph - 0.25) * 3, 1);
      S.set(r * (1 + 0.5 * run), r * 0.6, r * (1 - 0.15 * run)).multiplyScalar(land * amt * (s > 1.5 ? 0 : 1));
      M.compose(P, Qt, S);
      drops.setMatrixAt(i, M);
    }
    drops.instanceMatrix.needsUpdate = true;
  }

  // anti-static: a pulse rings out from the ESD badge
  const pulseMat = new THREE.SpriteMaterial({ map: ringTexture(), color: token("--blue-glow"), transparent: true, depthWrite: false, opacity: 0 });
  const pulse = new THREE.Sprite(pulseMat);
  pulse.position.copy(anchors.static);
  pivot.add(pulse);
  const ice = token("--cyan-ice"), white = token("--white");

  // high-visibility: the reflective strip flares, a glint on it
  const glintMat = new THREE.SpriteMaterial({ map: starTexture(), color: token("--sel-yellow"), transparent: true, depthWrite: false, opacity: 0 });
  const glint = new THREE.Sprite(glintMat);
  glint.position.copy(anchors.hivis);
  pivot.add(glint);

  /* ------------------------------------------------------------ shots and turn */
  const shots = { shoe: {}, end: {} };
  function set(o, target, h, w, az, el, sx, sy) {
    o.target = (o.target || new THREE.Vector3()).copy(target);
    o.dist = fit(h, w);
    Object.assign(o, { az, el, sx, sy });
    return o;
  }
  const keys = Object.keys(SQ.stops);
  // one turn: each stop's yaw puts its feature toward the camera (camera azimuth 0 = +z),
  // always turning the same way
  const yaws = [];
  {
    let prev = -Infinity;
    for (const k of keys) {
      let y = -facing[k] + SQ.view;
      while (y <= prev + 0.2) y += Math.PI * 2;
      yaws.push(y);
      prev = y;
    }
    let e = SQ.endYaw;
    while (e <= prev + 0.6) e += Math.PI * 2;
    yaws.push(e);
  }
  function yawAt(q) {
    const st = keys.map((k) => SQ.stops[k]);
    if (q <= st[0][0]) return yaws[0] - 0.9 * (1 - smooth(SQ.enter, SQ.turnedIn, q)); // still turning in as the page arrives
    for (let i = 0; i < st.length; i++) {
      if (q <= st[i][1]) return yaws[i];
      const nextA = i + 1 < st.length ? st[i + 1][0] : SQ.settle[1];
      if (q <= nextA) return THREE.MathUtils.lerp(yaws[i], yaws[i + 1], ease(smooth(st[i][1], nextA, q)));
    }
    return yaws[yaws.length - 1];
  }

  const shoeT = new THREE.Vector3(base.x, top + size.y * 0.5, base.z);
  function updateShots(small, qNow) {
    const H = SQ.shoe, E = SQ.end;
    const centred = smooth(SQ.intro[2], SQ.stops.breathable[0], qNow); // headline on the left first, then the words behind
    set(shots.shoe, shoeT, H.h, small ? H.wSmall : H.w, 0, H.el, small ? 0 : H.sx * (1 - centred), small ? H.sySmall + SQ.leadLift * (1 - smooth(SQ.lead[2], SQ.intro[1], qNow)) : H.sy);
    // lean in on the feature being shown
    let zoom = 1;
    for (const k of keys) {
      const a = activation[k] * (small ? 0.45 : 1), F = SQ.focus[k]; // phones: the shoe already fills the width
      if (!a || !worldAnchor[k]) continue;
      shots.shoe.target.lerp(worldAnchor[k], F.toward * a);
      zoom *= THREE.MathUtils.lerp(1, F.zoom, a);
      shots.shoe.el += F.el * a;
    }
    shots.shoe.dist *= zoom;
    set(shots.end, shoeT, E.h, small ? E.wSmall : E.w, 0, E.el, small ? 0 : E.sx, small ? E.sySmall : E.sy);
  }

  // The camera follows the stops, then settles on the closing view.
  function cameraAt(q, mix, out) {
    if (q < SQ.settle[0]) return mix(shots.shoe, shots.shoe, 0, out);
    return mix(shots.shoe, shots.end, ease(smooth(SQ.settle[0], SQ.settle[1], q)), out);
  }

  /* ------------------------------------------------------------ per frame */
  const activation = { flame: 0, static: 0, breathable: 0, waterproof: 0, hivis: 0 };
  const worldAnchor = {};
  function update(q, t, small) {
    pivot.rotation.y = yawAt(q);
    pivot.updateMatrixWorld(true);
    const tt = reduceMotion ? 1.5 : t;
    for (const k of keys) {
      const [a, b] = SQ.stops[k];
      activation[k] = smooth(a - 0.03, a, q) * (1 - smooth(b, b + 0.03, q));
      worldAnchor[k] = pivot.localToWorld((worldAnchor[k] || new THREE.Vector3()).copy(anchors[k]));
    }
    updateShots(small, q);
    airMat.uniforms.uT.value = tt;
    airMat.uniforms.uAmt.value = activation.breathable;
    airMat.uniforms.uScale.value = renderer.domElement.height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    air.visible = activation.breathable > 0.002;
    drops.visible = activation.waterproof > 0.002;
    if (drops.visible) updateDrops(tt, activation.waterproof);
    {
      const a = activation.static;
      const ph = reduceMotion ? 0.3 : (t * 0.8) % 1;
      pulse.scale.setScalar((0.05 + ph * 0.35) * SCALE * 0.3);
      pulseMat.opacity = a * (1 - ph);
      pulse.visible = a > 0.002;
      flare("Shoe_ESDBadge", ice, a * (0.25 + 0.25 * Math.sin(t * 5)));
    }
    {
      const a = activation.hivis;
      const ph = reduceMotion ? 0.5 : (t * 0.5) % 1;
      const flash = a * Math.exp(-Math.pow((ph - 0.5) / 0.2, 2));
      flare("Shoe_ReflectiveStrip", white, 0.5 * a + 4 * flash);
      glintMat.opacity = flash;
      glint.scale.setScalar(0.16 * (0.6 + flash));
      glint.visible = flash > 0.01;
    }
    return activation;
  }

  return { group, update, cameraAt, shots, activation, anchors: worldAnchor };
}

function ringTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  g.strokeStyle = "rgba(255,255,255,1)";
  g.lineWidth = 5;
  g.shadowColor = "white";
  g.shadowBlur = 10;
  g.beginPath();
  g.arc(64, 64, 50, 0, Math.PI * 2);
  g.stroke();
  return new THREE.CanvasTexture(c);
}
function starTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.15, "rgba(255,255,255,0.5)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  // short spikes that fade out, so the glint stays a glint
  for (const [w, h] of [[128, 3], [3, 128]]) {
    const l = g.createLinearGradient(w > h ? 0 : 64, w > h ? 64 : 0, w > h ? 128 : 64, w > h ? 64 : 128);
    l.addColorStop(0, "rgba(255,255,255,0)");
    l.addColorStop(0.5, "rgba(255,255,255,0.9)");
    l.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = l;
    g.fillRect(64 - w / 2, 64 - h / 2, w, h);
  }
  return new THREE.CanvasTexture(c);
}
