import * as THREE from "three";
export { THREE };
import { lampMaterial } from "./lamps.js";

/* The two small 3D objects on the light pages: David's hard hat (founder's quote)
 * and the logo cube in clear acrylic with three light lines, like the showroom desk (contact).
 * Each has its own small canvas, made only when its page is close. */
function view({ canvas, lowPower, fov = 24 }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 50);
  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, lowPower ? 1.5 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(size).observe(canvas);
  size();
  return { renderer, scene, camera };
}

export function startHat({ canvas, token, lowPower }) {
  let v = null, model = null;
  const pivot = new THREE.Group();
  const HAT = { yaw: [-0.75, 1.15], tilt: 0.3, dist: 5.6 }; // window.__pages.hat.HAT to tune
  function init() {
    if (v || !model) return;
    v = view({ canvas, lowPower });
    v.scene.add(pivot);
  }
  let wanted = false;
  return {
    HAT,
    init() { wanted = true; init(); },
    // a copy of the hero's hat with clean materials (the hero's carry its own shader and reflections)
    setModel(src) {
      src.updateWorldMatrix(true, true);
      const g = new THREE.Group();
      src.traverse((o) => {
        if (!o.isMesh) return;
        const m = o.userData.src, shell = /OrangeYellow/.test(m.name);
        const mat = lampMaterial(token, { color: shell ? token("--hat-plastic") : m.color.clone() }, shell ? { shine: 1.3, rough: 0.34 } : { shine: 0.5, rough: 0.6 });
        const c = new THREE.Mesh(o.geometry, mat);
        c.applyMatrix4(o.matrixWorld);
        g.add(c);
      });
      const bb = new THREE.Box3().setFromObject(g), c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3());
      const k = 1.9 / Math.max(s.x, s.z);
      g.position.copy(c).multiplyScalar(-k);
      g.scale.setScalar(k);
      pivot.add(g);
      model = g;
      if (wanted) init();
    },
    render({ p, enter, t }) {
      if (!v) return;
      pivot.rotation.y = THREE.MathUtils.lerp(HAT.yaw[0], HAT.yaw[1], p) - (1 - enter) * 0.6;
      pivot.position.y = Math.sin(t * 0.8) * 0.025;
      const d = HAT.dist;
      v.camera.position.set(0, Math.sin(HAT.tilt) * d, Math.cos(HAT.tilt) * d);
      v.camera.lookAt(0, 0, 0);
      v.renderer.render(v.scene, v.camera);
    },
  };
}

export function startCube({ canvas, token, lowPower, reduceMotion }) {
  let v = null, group = null, mx = 0, my = 0, sx = 0, sy = 0;
  function init() {
    if (v) return;
    v = view({ canvas, lowPower });
    group = new THREE.Group();
    const A = 1; // half edge
    // clear acrylic box
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(A * 2.16, A * 2.16, A * 2.16),
      new THREE.MeshBasicMaterial({ color: token("--white"), transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false })
    );
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box.geometry), new THREE.LineBasicMaterial({ color: token("--white"), transparent: true, opacity: 0.9 }));
    group.add(box, edges);
    // the logo: a blue frame on top, red on the left, yellow on the right
    const r = 0.055, i = A - 0.09;
    const frame = (name, place) => {
      const mat = lampMaterial(token, { color: token(name) }, { shine: 1.2, rough: 0.35 });
      mat.uniforms.uEmit.value.copy(token(name)).multiplyScalar(0.25);
      const f = new THREE.Group();
      const bar = new THREE.CapsuleGeometry(r, i * 2, 8, 20);
      for (const [x, y, z] of [[-i, 0, 0], [i, 0, 0], [0, -i, 1], [0, i, 1]]) {
        const b = new THREE.Mesh(bar, mat);
        b.position.set(x, y, 0);
        if (z) b.rotation.z = Math.PI / 2;
        f.add(b);
      }
      place(f);
      group.add(f);
    };
    frame("--sel-red", (f) => (f.position.z = A));
    frame("--sel-yellow", (f) => { f.rotation.y = Math.PI / 2; f.position.x = A; });
    frame("--sel-blue", (f) => { f.rotation.x = Math.PI / 2; f.position.y = A; });
    v.scene.add(group);
    if (!reduceMotion) addEventListener("pointermove", (e) => { if (e.pointerType !== "touch") { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; } });
  }
  return {
    init,
    render({ through, t }) {
      if (!v) return;
      sx += (mx - sx) * 0.05; sy += (my - sy) * 0.05;
      // rests on the logo's own view, swaying around it
      group.rotation.set(0, -Math.PI / 4 + (reduceMotion ? 0 : Math.sin(t * 0.5) * 0.16 + sx * 0.5 + (0.6 - through) * 1.6), 0);
      group.position.y = reduceMotion ? 0 : Math.sin(t * 0.9) * 0.05;
      const el = 0.6155 + sy * 0.3, d = 9.6;
      v.camera.position.set(0, Math.sin(el) * d, Math.cos(el) * d);
      v.camera.lookAt(0, 0, 0);
      v.renderer.render(v.scene, v.camera);
    },
  };
}
