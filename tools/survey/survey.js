/* One-time survey of the jacket: everything the page needs to know about the sleeve and the tape,
 * worked out here once and saved to assets/hero-data.json (node tools/survey.mjs). Run it again if
 * the jacket's shape changes. rig-source.glb = the jacket as exported by tools/export_hero.py. */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { createArm } from "./layers.js";
const GAP = 2.06, lowPower = false;
function tapeSurvey(arm, viewHint) {
  const tapeMeshes = (arm.layers.shell || []).filter((o) => o.name.startsWith("Jacket_ReflectiveTape"));
  const ray = new THREE.Raycaster();
  const tmp = new THREE.Vector3(), tri = new THREE.Triangle(), bary = new THREE.Vector3();

  // A point of the tape surface, rest pose → its place on the lifted arm.
  // t: distance along the arm; dir: rest-pose radial direction.
  const tA = arm.tapeBands.length >= 2 ? arm.tapeBands[0] + (arm.tapeBands[1] - arm.tapeBands[0]) * 0.55 : 0.42;
  const axisRest = arm.lineAt(tA + 0.05, new THREE.Vector3()).sub(arm.lineAt(tA - 0.05, new THREE.Vector3())).normalize();
  function surface(t, dir, meshes = tapeMeshes, all = false) {
    const o = arm.lineAt(t, new THREE.Vector3()).addScaledVector(dir, 0.6);
    ray.set(o, dir.clone().negate());
    ray.far = 1.2;
    const hits = ray.intersectObjects(meshes, false);
    const out = hits.map((h) => {
      const g = h.object.geometry, f = h.face;
      const P = (i) => new THREE.Vector3().fromBufferAttribute(g.attributes.position, i);
      tri.set(P(f.a), P(f.b), P(f.c)).getBarycoord(h.point, bary);
      const att = (name, i) => new THREE.Vector3().fromBufferAttribute(g.attributes[name], i);
      const w = att("armRig", f.a).x * bary.x + att("armRig", f.b).x * bary.y + att("armRig", f.c).x * bary.z;
      const s = att("armStraight", f.a).multiplyScalar(bary.x).addScaledVector(att("armStraight", f.b), bary.y).addScaledVector(att("armStraight", f.c), bary.z);
      return { name: h.object.name, world: arm.deform(h.point, w, new THREE.Vector3(), s, true), out: f.normal.dot(dir) > 0 };
    });
    return all ? out : out[0]?.world || null;
  }

  // Rest-pose radial direction that ends up facing between "up" and the camera once lifted.
  const lifted = new THREE.Vector3().copy(viewHint).add(new THREE.Vector3(0, 1.4, 0)).normalize();
  const inv = lifted.clone().applyAxisAngle(arm.A.uAxis.value, -arm.state.full);
  const dir0 = inv.sub(axisRest.clone().multiplyScalar(inv.dot(axisRest))).normalize();
  const S0 = surface(tA, dir0);
  if (!S0) return null;
  const rArm = S0.distanceTo(arm.axisPoint(tA, tmp, true));

  // World frame at the anchor.
  const Y = S0.clone().sub(arm.axisPoint(tA, new THREE.Vector3(), true)).normalize();
  const X = arm.axisPoint(tA + 0.05, new THREE.Vector3(), true).sub(arm.axisPoint(tA - 0.05, new THREE.Vector3(), true));
  X.sub(Y.clone().multiplyScalar(X.dot(Y))).normalize();
  let Z = new THREE.Vector3().crossVectors(X, Y);
  if (Z.dot(viewHint) < 0) X.negate(), Z.negate(); // z toward the camera, x to screen right

  // Depth of the shell under the tape at the anchor (world).
  const shellHit = surface(tA, dir0, arm.layers.shell || [], true).find((h) => h.name.startsWith("Jacket_Shell") && h.out);
  const shellOut = shellHit ? S0.distanceTo(shellHit.world) : 0.0051;
  // Bead radius: binder (1.1 R) + backing (1.0 R) make up the tape's thickness above the shell.
  const R = shellOut / 2.1;

  // Surface grid in patch units: x along the arm, z around it (arc length).
  const COLS = lowPower ? 15 : 21, ROWS = lowPower ? 9 : 13;
  // Which way round the arm (rest pose) is +z, and which way along it is +x.
  let zSign = 1, xSign = 1;
  {
    const b = surface(tA, dir0.clone().applyAxisAngle(axisRest, 0.05));
    if (b && b.clone().sub(S0).dot(Z) < 0) zSign = -1;
    if (arm.axisPoint(tA + 0.05, new THREE.Vector3(), true).sub(arm.axisPoint(tA, tmp, true)).dot(X) < 0) xSign = -1;
  }
  // x spans the whole tape band (edge to edge, a hair inside its stitched edges), so the cut goes
  // straight across the band and never ends in the middle of the tape.
  const fieldX = ((COLS - 1) / 2) * GAP + 2;
  const tb = arm.tapeBands;
  let X0 = -fieldX, X1 = fieldX + GAP;
  for (let i = 0; i + 1 < tb.length; i += 2)
    if (tA > tb[i] && tA < tb[i + 1]) {
      const xa = (xSign * (tb[i] - tA)) / R, xb = (xSign * (tb[i + 1] - tA)) / R;
      X0 = Math.min(Math.min(xa, xb) + 0.4, -fieldX);
      X1 = Math.max(Math.max(xa, xb) - 0.4, fieldX + GAP);
    }
  const Z0 = -(ROWS - 1) * GAP * 0.866 - 2, Z1 = 1;
  const NX = Math.ceil((X1 - X0) / 1.8), NZ = 18;
  const grid = [];
  for (let j = 0; j <= NZ; j++) {
    const row = [];
    for (let i = 0; i <= NX; i++) {
      const x = X0 + ((X1 - X0) * i) / NX, z = Z0 + ((Z1 - Z0) * j) / NZ;
      const t = tA + xSign * x * R;
      const d = dir0.clone().applyAxisAngle(axisRest, zSign * ((z * R) / rArm));
      const p = surface(t, d) || (row[i - 1] ? row[i - 1].clone() : S0.clone());
      row.push(p);
    }
    grid.push(row);
  }
  return { X: X.toArray(), Y: Y.toArray(), Z: Z.toArray(), R, shellOut, X0, X1, Z0, Z1, NX, NZ, grid: grid.flat().flatMap((p) => p.toArray()) };
}
const round = (o, d = 1e6) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === "number" ? Math.round(v * d) / d : v)));
const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.7/"));
loader.load("rig-source.glb", (gltf) => {
  const model = gltf.scene, arm = createArm(model, model.getObjectByName("ArmRig_R").userData);
  const forearm = arm.buildForearm(new THREE.MeshBasicMaterial());
  arm.setRest();
  const W = { az: -0.38, el: 0.06 }, S = { hv: 0.08, radius: 0.026, margin: 0.07 };
  const toward = new THREE.Vector3(Math.sin(W.az) * Math.cos(W.el), Math.sin(W.el), Math.cos(W.az) * Math.cos(W.el));
  const b = arm.tapeBands, t = (b[1] + b[2]) / 2, hu = (b[2] - b[1]) / 2 - S.margin, hv = S.hv;
  const right = new THREE.Vector3().crossVectors(toward.clone().negate(), THREE.Object3D.DEFAULT_UP).normalize();
  const win = arm.setWindow({ t, hu, hv, radius: S.radius, toward, screenRight: right });
  const tape = (b[0] + b[1]) / 2 - t, ins = (k) => arm.wins[k].value.y;
  const tapeMeshes = arm.layers.shell.filter((o) => o.name.startsWith("Jacket_ReflectiveTape"));
  const P = (m, u, v) => arm.windowPoint(m, u, v, new THREE.Vector3())?.toArray();
  const labels = {
    tape: P(tapeMeshes, tape + 0.045, -hv * 0.9),
    shell: P("shell", -hu * 0.4, -hv - 0.035),
    membrane: P("membrane", -hu * 0.1, -(hv - ins("membrane") / 2)),
    lining: P("lining", hu * 0.25, -(hv - (ins("membrane") + ins("lining")) / 2)),
  };
  const box = (n) => new THREE.Box3().setFromObject(model.getObjectByName(n)), hat = box("HardHat_Shell"), hc = hat.getCenter(new THREE.Vector3());
  window.__out = {
    data: round({
      head: [hc.x, hat.max.y - 0.4, hc.z + 0.04], pivot: arm.pivot.toArray(),
      window: { O: win.O.toArray(), A: win.A.toArray(), V: win.V.toArray(), N: win.N.toArray(), hu, hv, radius: S.radius, depth: 0.05, tape },
      labels, bead: tapeSurvey(arm, toward),
    }),
    forearm: { p: [...forearm.geometry.attributes.position.array], i: [...forearm.geometry.index.array] },
  };
}, undefined, (e) => (window.__out = { error: String(e) }));
