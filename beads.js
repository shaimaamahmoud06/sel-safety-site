import * as THREE from "three";

/* Chapter 3: the reflective tape, magnified, without leaving the jacket.
 *
 * A patch of glass microbeads is built on the real tape of the lifted arm (upper tape band),
 * so the camera can dive from the arm into the beads in one continuous move:
 *   1. the beads rise out of the tape surface as they come into resolution,
 *   2. a glowing cut opens the tape (and the layers under it) in front of the first row,
 *   3. the camera settles on the cut face: beads half-sunk in the binder, mirror coat on their
 *      back half, binder and fabric backing, sewn onto the jacket's yellow shell.
 * A headlight beam is traced through the front bead for real (Snell's law, n = 1.9, the index
 * commonly used for exposed-lens beads): it is focused onto the coat and leaves parallel to the
 * way it came in.
 *
 * Patch units: bead radius = 1 (R world units). Local frame at the front-centre bead:
 *   x along the arm (screen right), y the tape's outward normal, z toward the camera (the cut face
 *   is the plane z = +1).
 */

const N_GLASS = 1.9;
const BEAM_ANGLE = THREE.MathUtils.degToRad(30); // from the surface normal, toward -x
const RAY_OFFSETS = [-0.62, -0.31, 0, 0.31, 0.62];
const SOURCE_DIST = 4.6;
const GAP = 2.06; // centre spacing, a little over one diameter

function refract(d, n, eta) {
  const cosi = -n.dot(d);
  const k = 1 - eta * eta * (1 - cosi * cosi);
  if (k < 0) return null;
  return d.clone().multiplyScalar(eta).add(n.clone().multiplyScalar(eta * cosi - Math.sqrt(k))).normalize();
}

function hitSphere(o, d, c, r, inside) {
  const oc = o.clone().sub(c);
  const b = oc.dot(d), cc = oc.lengthSq() - r * r;
  const disc = b * b - cc;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  const t = inside ? -b + s : -b - s;
  return t > 1e-5 ? o.clone().add(d.clone().multiplyScalar(t)) : null;
}

// Path of one ray of the beam (local units, bead centre at the origin).
function tracePath(offset) {
  const center = new THREE.Vector3();
  const toSource = new THREE.Vector3(-Math.sin(BEAM_ANGLE), Math.cos(BEAM_ANGLE), 0);
  const dir = toSource.clone().negate();
  const side = new THREE.Vector3(-dir.y, dir.x, 0);
  const start = toSource.clone().multiplyScalar(SOURCE_DIST).add(side.multiplyScalar(offset));
  const p1 = hitSphere(start, dir, center, 1, false);
  const d1 = refract(dir, p1.clone().normalize(), 1 / N_GLASS);
  const p2 = hitSphere(p1, d1, center, 1, true);
  const d2 = d1.clone().reflect(p2.clone().normalize()); // mirror coat on the back half
  const p3 = hitSphere(p2, d2, center, 1, true);
  const d3 = refract(d2, p3.clone().normalize().negate(), N_GLASS) || d2;
  const end = p3.clone().add(d3.clone().multiplyScalar(SOURCE_DIST + 0.4));
  return [start, p1, p2, p3, end];
}

function wovenTexture(base, thread, cells = 8) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = base;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = thread;
  const s = 64 / cells;
  for (let i = 0; i < 64; i += s) {
    g.fillRect(i, 0, s * 0.4, 64);
    g.fillRect(0, i + s / 2, 64, s * 0.4);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const BEAD_VS = /* glsl */ `
varying vec3 vN; varying vec3 vUp; varying vec3 vP;
void main() {
  vN = normalize(mat3(instanceMatrix) * position); vUp = normalize(instanceMatrix[1].xyz);
  vec4 w = instanceMatrix * vec4(position, 1.0); vP = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const BEAD_FS = /* glsl */ `
uniform vec3 uX, uY, uZ, uDeep, uSel, uGlow, uIce;
varying vec3 vN; varying vec3 vUp; varying vec3 vP;
// the painted room: navy floor, brand blue walls, a pale ceiling
vec3 room(vec3 d) {
  vec3 c = mix(uDeep * 0.5, uSel * 1.1, smoothstep(-0.7, 0.1, d.y));
  return mix(c, mix(uGlow, uIce, 0.55), smoothstep(0.0, 1.0, d.y) * 0.85);
}
// crisp studio windows: only ever seen as reflections on the glass
float pane(vec3 d, vec3 at, vec2 size) {
  vec3 s = normalize(cross(vec3(0.0, 1.0, 0.0), at)), t = cross(at, s);
  vec2 p = abs(vec2(dot(d, s), dot(d, t))) - size;
  return smoothstep(0.05, -0.02, max(p.x, p.y)) * step(0.0, dot(d, at));
}
void main() {
  mat3 F3 = mat3(uX, uY, uZ); // into the tape's own frame: x along the arm, y out of the tape, z to the camera
  vec3 N = normalize(vN) * F3, V = normalize(cameraPosition - vP) * F3, U = normalize(vUp) * F3;
  float nv = max(dot(N, V), 0.0);
  float F = 0.06 + 0.94 * pow(1.0 - nv, 4.0);
  vec3 r = refract(-V, N, 1.0 / 1.9);
  vec3 b = N - 2.0 * dot(N, r) * r;                 // where the ray meets the far side of the bead
  float coat = smoothstep(0.10, -0.12, dot(b, U));  // the mirror covers the back half
  vec3 L = normalize(vec3(-0.5, 0.8, 0.45));
  float edge = sqrt(max(1.0 - nv * nv, 0.0));       // 0 in the middle of the bead, 1 at its rim
  vec3 through = room(r) * 0.55;                    // clear glass: the room, upside down
  // the mirror behind the glass: deep blue, with the light pooled opposite the lamp
  float pool = pow(max(dot(b, -L) * 0.5 + 0.5, 0.0), 3.0) * smoothstep(1.0, 0.45, edge);
  vec3 silver = mix(uDeep * 1.1, uGlow * 0.75, 0.25 + 0.5 * pow(max(dot(N, L), 0.0), 1.5));
  vec3 c = mix(through, silver, coat);
  float far = pow(max(dot(N, normalize(vec3(0.5, -0.1, 0.55))), 0.0), 5.0);
  c += mix(uGlow, uIce, 0.7) * far * 0.85 * (0.35 + 0.65 * pool); // the light it focuses, on the side away from the lamp
  c += uIce * 0.55 * smoothstep(0.80, 0.90, edge) * smoothstep(0.99, 0.92, edge) * (0.4 + 0.6 * max(N.y, 0.0)); // bright inner rim
  vec3 R = reflect(-V, N);
  float win = pane(R, normalize(vec3(-0.55, 0.75, 0.45)), vec2(0.2, 0.26)) + 0.35 * pane(R, normalize(vec3(0.8, 0.5, 0.1)), vec2(0.07, 0.4));
  c = mix(c, room(R), F) + vec3(win) * (0.8 + 0.4 * F);
  // below its equator you see the coat itself from outside: brushed silver
  vec3 metal = mix(uDeep, uIce, 0.18 + 0.6 * smoothstep(-0.5, 0.5, R.y)) * (0.4 + 0.6 * nv);
  c = mix(metal, c, smoothstep(-0.03, 0.03, dot(N, U)));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/* Soft light beams: camera-facing ribbons with a bright core, a wide glow, pulses running along
 * the direction of travel and a hot leading edge while the beam is drawing in. */
const BEAM_VS = /* glsl */ `
attribute vec3 aDir; attribute float aSide; attribute float aS;
uniform float uWidth;
varying float vSide; varying float vS;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec3 d = normalize(mat3(modelMatrix) * aDir);
  vec3 side = normalize(cross(d, normalize(cameraPosition - wp.xyz)));
  wp.xyz += side * aSide * uWidth;
  vSide = aSide; vS = aS;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const BEAM_FS = /* glsl */ `
uniform vec3 uColor; uniform float uHead; uniform float uTime; uniform float uOpacity; uniform float uCore;
varying float vSide; varying float vS;
void main() {
  if (vS > uHead) discard;
  float x = vSide;
  float core = exp(-x * x * uCore) + exp(-x * x * 2.2) * 0.42;
  float pulse = 0.72 + 0.28 * sin(vS * 70.0 - uTime * 9.0);
  float head = 1.0 + 2.2 * exp(-pow((uHead - vS) / 0.025, 2.0)) * step(uHead, 0.999);
  float a = core * pulse * head * smoothstep(0.0, 0.05, vS) * uOpacity;
  gl_FragColor = vec4(uColor * a, a);
}`;
// The fan between neighbouring rays: shows the beam narrowing to a focus inside the bead.
const SHEET_FS = /* glsl */ `
uniform vec3 uColor; uniform float uHead; uniform float uTime; uniform float uOpacity;
varying float vSide; varying float vS;
void main() {
  if (vS > uHead) discard;
  float pulse = 0.8 + 0.2 * sin(vS * 70.0 - uTime * 9.0);
  float a = 0.24 * pulse * smoothstep(0.0, 0.08, vS) * uOpacity;
  gl_FragColor = vec4(uColor * a, a);
}`;
const SHEET_VS = /* glsl */ `
attribute float aS;
varying float vSide; varying float vS;
void main() { vS = aS; vSide = 0.0; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`;

function beamMaterial(color, core, width) {
  return new THREE.ShaderMaterial({
    vertexShader: BEAM_VS, fragmentShader: BEAM_FS,
    uniforms: { uColor: { value: color }, uHead: { value: 0 }, uTime: { value: 0 }, uOpacity: { value: 1 }, uCore: { value: core }, uWidth: { value: width } },
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
}

// Ribbon geometry for a polyline (local units); aS runs 0..1 by distance travelled.
function ribbon(pts) {
  const lens = [0];
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const L = lens[lens.length - 1];
  const pos = [], dir = [], side = [], s = [], idx = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], d = b.clone().sub(a);
    const base = pos.length / 3;
    for (const [p, l] of [[a, lens[i]], [b, lens[i + 1]]])
      for (const sd of [-1, 1]) pos.push(p.x, p.y, p.z), dir.push(d.x, d.y, d.z), side.push(sd), s.push(l / L);
    idx.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aDir", new THREE.Float32BufferAttribute(dir, 3));
  g.setAttribute("aSide", new THREE.Float32BufferAttribute(side, 1));
  g.setAttribute("aS", new THREE.Float32BufferAttribute(s, 1));
  g.setIndex(idx);
  return g;
}

// Filled fan between consecutive rays (all rays have the same number of points).
function sheet(rays) {
  const pos = [], s = [], idx = [];
  const fr = rays.map((pts) => {
    const lens = [0];
    for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + pts[i].distanceTo(pts[i - 1]));
    return lens.map((l) => l / lens[lens.length - 1]);
  });
  const n = rays[0].length;
  rays.forEach((pts, r) => pts.forEach((p, i) => (pos.push(p.x, p.y, p.z), s.push(fr[r][i]))));
  for (let r = 0; r < rays.length - 1; r++)
    for (let i = 0; i < n - 1; i++) {
      const a = r * n + i, b = (r + 1) * n + i;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aS", new THREE.Float32BufferAttribute(s, 1));
  g.setIndex(idx);
  return g;
}

/** data: the tape's surface around the anchor, surveyed once (tools/survey, assets/hero-data.json). */
export function createBeadPatch({ data, token, lowPower }) {
  const group = new THREE.Group();
  group.name = "BeadPatch";
  const tmp = new THREE.Vector3();
  const { R, shellOut, X0, X1, Z0, Z1, NX, NZ } = data;
  const X = new THREE.Vector3().fromArray(data.X), Y = new THREE.Vector3().fromArray(data.Y), Z = new THREE.Vector3().fromArray(data.Z);
  const COLS = lowPower ? 15 : 21, ROWS = lowPower ? 9 : 13;
  const grid = [];
  for (let j = 0, k = 0; j <= NZ; j++) {
    const row = [];
    for (let i = 0; i <= NX; i++, k += 3) row.push(new THREE.Vector3().fromArray(data.grid, k));
    grid.push(row);
  }
  // Bilinear lookup of the surface point and normal at patch coordinates (x, z).
  function at(x, z, out, nOut) {
    const fi = THREE.MathUtils.clamp(((x - X0) / (X1 - X0)) * NX, 0, NX - 1e-4);
    const fj = THREE.MathUtils.clamp(((z - Z0) / (Z1 - Z0)) * NZ, 0, NZ - 1e-4);
    const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j;
    const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i], d = grid[j + 1][i + 1];
    out.copy(a).multiplyScalar((1 - u) * (1 - v)).addScaledVector(b, u * (1 - v)).addScaledVector(c, (1 - u) * v).addScaledVector(d, u * v);
    if (nOut) {
      const dx = b.clone().sub(a).lerp(d.clone().sub(c), v);
      const dz = c.clone().sub(a).lerp(d.clone().sub(b), u);
      nOut.crossVectors(dz, dx).normalize();
      if (nOut.dot(Y) < 0) nOut.negate();
    }
    return out;
  }
  const hero = at(0, 0, new THREE.Vector3());
  // Local → world, in the flat frame at the front-centre bead (used for rays, labels, camera).
  const toWorld = (x, y, z, out = new THREE.Vector3()) => out.copy(hero).addScaledVector(X, x * R).addScaledVector(Y, y * R).addScaledVector(Z, z * R);

  /* ---- the beads: painted glass. One pass per bead: the shader bends the view ray through the
   * sphere, finds the mirror coat on its back half, and looks both up in a small painted sky. */
  const glass = new THREE.ShaderMaterial({
    vertexShader: BEAD_VS, fragmentShader: BEAD_FS,
    uniforms: {
      uY: { value: Y }, uX: { value: X }, uZ: { value: Z },
      uDeep: { value: token("--blue-deep") }, uSel: { value: token("--sel-blue") }, uGlow: { value: token("--blue-glow") }, uIce: { value: token("--cyan-ice") },
    },
  });
  const seg = lowPower ? 20 : 28;
  const beadGeo = new THREE.SphereGeometry(1, seg, seg / 2);
  const seats = [];
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const x = (c - (COLS - 1) / 2) * GAP + (r % 2 ? GAP / 2 : 0);
      const z = -r * GAP * 0.866;
      const p = at(x, z, new THREE.Vector3()), n = new THREE.Vector3();
      at(x, z, tmp, n);
      // beads near the edge of the patch stay sunk deeper: the field fades into plain tape
      const ex = Math.abs(x) / (((COLS - 1) / 2) * GAP + 1), ez = -z / ((ROWS - 1) * GAP * 0.866 + 1);
      const edge = 1 - THREE.MathUtils.smoothstep(Math.max(ex, ez), 0.55, 1);
      const jitter = Math.sin(c * 12.9898 + r * 78.233) * 0.5 + 0.5;
      seats.push({ p, n, edge, delay: jitter * 0.35, isHero: r === 0 && c === Math.floor(COLS / 2) });
    }
  const beads = new THREE.InstancedMesh(beadGeo, glass, seats.length);
  beads.frustumCulled = false;
  group.add(beads);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(R, R, R), up = new THREE.Vector3(0, 1, 0);
  function placeBeads(rise) {
    seats.forEach((s, i) => {
      const k = THREE.MathUtils.smoothstep(rise, s.delay, s.delay + 0.65) * (0.25 + 0.75 * s.edge);
      tmp.copy(s.p).addScaledVector(s.n, (-1.25 + 1.25 * k) * R);
      q.setFromUnitVectors(up, s.n);
      m4.compose(tmp, q, sc);
      beads.setMatrixAt(i, m4);
    });
    beads.instanceMatrix.needsUpdate = true;
  }

  /* ---- the cut face: binder, backing, then the jacket's own layers, following the surface */
  const bands = [
    { name: "binder", from: 0, to: 1.1, mat: new THREE.MeshBasicMaterial({ color: token("--blue-glow"), transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide }) },
    { name: "backing", from: 1.1, to: shellOut / R, mat: new THREE.MeshBasicMaterial({ map: wovenTexture("#8f9bc0", "#c3cdea"), side: THREE.DoubleSide }) },
  ];
  const n = new THREE.Vector3(), p = new THREE.Vector3();
  const FX = Math.ceil((X1 - X0) / 1.2);
  for (const b of bands) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= FX; i++) {
      const x = X0 + ((X1 - X0) * i) / FX;
      at(x, Z1, p, n);
      for (const d of [b.from, b.to]) {
        tmp.copy(p).addScaledVector(n, -d * R);
        pos.push(tmp.x, tmp.y, tmp.z);
        uv.push(x / 6, d / 6);
      }
      if (i < FX) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    }
    if (b.mat.map) b.mat.map.repeat.set(1, 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, b.mat);
    mesh.frustumCulled = false;
    if (b.name === "binder") (mesh.renderOrder = 2), mesh.position.copy(Z).multiplyScalar(0.06 * R); // just clear of the front beads
    group.add(mesh);
  }
  // Top of the backing behind the cut face (seen through the translucent binder).
  {
    const pos = [], uv = [], idx = [];
    const NXb = 40, NZb = 12;
    for (let j = 0; j <= NZb; j++)
      for (let i = 0; i <= NXb; i++) {
        const x = X0 + ((X1 - X0) * i) / NXb, z = Z1 - ((Z1 - Z0) * 0.5 * j) / NZb;
        at(x, z, p, n);
        tmp.copy(p).addScaledVector(n, -1.1 * R);
        pos.push(tmp.x, tmp.y, tmp.z);
        uv.push(x / 6, z / 6);
      }
    for (let j = 0; j < NZb; j++)
      for (let i = 0; i < NXb; i++) {
        const a = j * (NXb + 1) + i, b = a + NXb + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, bands[1].mat);
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  const faceMeshes = group.children.slice(1);

  /* ---- light: five rays through the front bead, drawn as soft beams */
  const paths = RAY_OFFSETS.map((o) => tracePath(o).map((v) => toWorld(v.x, v.y, v.z)));
  const inPaths = paths.map((pts) => pts.slice(0, 3));
  const outPaths = paths.map((pts) => pts.slice(2));
  const white = token("--white").lerp(token("--cyan-ice"), 0.25);
  const yellow = token("--sel-yellow");
  const beamParts = [];
  const addPart = (polys, color, from, to) => {
    const mats = [];
    const sh = new THREE.ShaderMaterial({
      vertexShader: SHEET_VS, fragmentShader: SHEET_FS,
      uniforms: { uColor: { value: color }, uHead: { value: 0 }, uTime: { value: 0 }, uOpacity: { value: 1 } },
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
    });
    const sheetMesh = new THREE.Mesh(sheet(polys), sh);
    mats.push(sh);
    group.add(sheetMesh);
    // the two edge rays and the centre ray carry visible cores
    [0, Math.floor(polys.length / 2), polys.length - 1].forEach((i) => {
      const mat = beamMaterial(color, i === Math.floor(polys.length / 2) ? 40 : 26, (i === Math.floor(polys.length / 2) ? 0.16 : 0.11) * R);
      group.add(new THREE.Mesh(ribbon(polys[i]), mat));
      mats.push(mat);
    });
    group.children.slice(-4).forEach((o) => ((o.renderOrder = 5), (o.frustumCulled = false)));
    beamParts.push({ mats, from, to });
  };
  addPart(inPaths, white, 0, 0.5);
  addPart(outPaths, yellow, 0.5, 1);

  // Headlight marker at the source.
  const lampTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, "rgba(255,255,255,1)");
    grd.addColorStop(0.22, "rgba(255,255,255,0.55)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: lampTex, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, toneMapped: false }));
  lamp.scale.setScalar(1.8 * R);
  lamp.renderOrder = 6;
  const src = paths[0][0].clone().lerp(paths[paths.length - 1][0], 0.5);
  lamp.position.copy(src);
  group.add(lamp);

  // Label anchors (world).
  const anchors = {
    bead: toWorld(0.55, 0.84, 0),
    coat: toWorld(0.7, -0.72, 0.1),
    binder: toWorld(-1.1, -0.45, 1),
    backing: toWorld(-0.4, -1.6, 1),
    light: src.clone(),
  };

  // The section box for the jacket shader (in front of the cut face, through all the layers).
  const section = {
    origin: toWorld((X0 + X1) / 2, 0, 1),
    X, Y, Z,
    // x: the band plus its stitched edges; y: the cut line's glow band; z: how far forward the tape comes off
    size: new THREE.Vector3(((X1 - X0) / 2 + 1.2) * R, shellOut * 0.96, 0.12),
  };

  /* ---- camera shots (world target / distance / az / el around the target, plus frame up) */
  const look = new THREE.Vector3();
  function shotFrom(lookLocal, dist, az, el, out = {}) {
    toWorld(lookLocal.x, lookLocal.y, lookLocal.z, look);
    const off = new THREE.Vector3()
      .addScaledVector(X, Math.cos(el) * Math.sin(az))
      .addScaledVector(Y, Math.sin(el))
      .addScaledVector(Z, Math.cos(el) * Math.cos(az));
    out.target = (out.target || new THREE.Vector3()).copy(look);
    out.dist = dist * R;
    out.az = Math.atan2(off.x, off.z);
    out.el = Math.asin(THREE.MathUtils.clamp(off.y, -1, 1));
    return out;
  }
  const FOV_K = Math.tan(THREE.MathUtils.degToRad(15)) / Math.tan(THREE.MathUtils.degToRad(13)); // framed for 30°, shown at 26°
  // Over the field, looking down onto the tape (end of the dive from the arm).
  function overShot(narrow, out) {
    shotFrom(new THREE.Vector3(0, 0, -5), (narrow ? 56 : 40) * FOV_K, 0.2, 0.95, out);
    out.sx = 0; out.sy = 0;
    return out;
  }
  // On the cut face (k: 0..1 through the chapter, a slow pull back).
  function beadShot(k, narrow, t, out) {
    const lookL = new THREE.Vector3(narrow ? 0.1 : -0.6, 1.1, 0);
    const dist = THREE.MathUtils.lerp(narrow ? 25 : 13, narrow ? 28 : 15.5, k) * FOV_K;
    const az = THREE.MathUtils.lerp(0.28, 0.1, k) + Math.sin(t * 0.2) * 0.015;
    const el = THREE.MathUtils.lerp(0.3, 0.16, k);
    shotFrom(lookL, dist, az, el, out);
    out.sx = narrow ? 0 : -0.14;
    out.sy = narrow ? 0.2 : 0;
    return out;
  }

  // rise: 0..1 beads come up out of the tape. k: 0..1 chapter progress (rays).
  // cut: how far the tape in front is off (the jacket shader's uSecOn); the cut face shows exactly
  // while the tape is open, so the beads never hang over a hole.
  let lastRise = -1;
  function update({ rise, k, t, cut = 0 }) {
    if (Math.abs(rise - lastRise) > 1e-4) placeBeads(rise), (lastRise = rise);
    const open = cut > 0.001;
    for (const f of faceMeshes) f.visible = open;
    const draw = THREE.MathUtils.clamp((k - 0.15) / 0.7, 0, 1);
    for (const part of beamParts) {
      const f = THREE.MathUtils.clamp((draw - part.from) / (part.to - part.from), 0, 1);
      for (const m of part.mats) {
        m.uniforms.uHead.value = f;
        m.uniforms.uTime.value = t;
        // once the light is on its way back, the way in dims a little so the return reads
        m.uniforms.uOpacity.value = part.from === 0 ? 1 - 0.45 * THREE.MathUtils.smoothstep(draw, 0.5, 0.75) : 1;
      }
      for (const m of part.mats) m.visible = f > 0;
    }
    lamp.material.opacity = THREE.MathUtils.smoothstep(k, 0.05, 0.2) * (0.85 + 0.15 * Math.sin(t * 2.2));
    lamp.visible = k > 0.04;
  }

  return { group, update, anchors, section, overShot, beadShot, R, frame: { X, Y, Z, hero } };
}
