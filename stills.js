import { content } from "./content.js";
import { isSmall, LEAD, PIN, root } from "./page.js";

/* The same story in still images, for devices that can't run the live 3D (or not smoothly).
 * Images and label positions come from tools/make_stills.mjs, taken from the live 3D itself.
 * live: true when a visit switches over half way: the sections keep their height, so the page
 * doesn't jump under the reader. */
const MEDIA = "(max-width: 767px), (max-aspect-ratio: 9/10)";
const DIR = "assets/stills/";
const SVG = "http://www.w3.org/2000/svg";

function picture(name, cls) {
  const p = document.createElement("picture");
  p.className = `still ${cls}`;
  p.innerHTML = `<source media="${MEDIA}" srcset="${DIR}mobile/${name}.webp"><img src="${DIR}desktop/${name}.webp" alt="" decoding="async">`;
  return p;
}
const near = (el, fn) => {
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); fn(); } }, { rootMargin: "120% 0px" });
  io.observe(el);
};

export async function startStills({ live }) {
  document.body.classList.add("loaded");
  if (!live) document.body.classList.add("stills-short");
  const data = await fetch(`${DIR}stills.json`).then((r) => r.json());
  const updates = [];

  /* ---------------------------------------------------------------- hero: first frame, sleeve, beads */
  {
    const hero = document.getElementById("hero"), stage = hero.querySelector(".stage"), canvas = stage.querySelector(".webgl");
    const pics = [stage.querySelector(".poster"), picture("layers", "s2"), picture("beads", "s3")];
    canvas.after(pics[1], pics[2]);
    const copy = [null, stage.querySelector(".copy-2"), stage.querySelector(".copy-3")];
    stage.querySelectorAll(".labels .tag, .labels .dot, .bead-labels .tag, .bead-labels .dot, .leaders path").forEach((el) => el.remove());
    const list = stage.querySelector(".layer-list");
    list.replaceChildren(...content.layers.filter((L) => data.desktop.layers[L.id]).map((L) => Object.assign(document.createElement("li"), { textContent: L.name })));
    const sets = [
      labels(stage.querySelector(".labels"), "layers", content.layers),
      labels(stage.querySelector(".bead-labels"), "beads", content.beads),
    ];
    function labels(box, key, names) {
      const svg = box.querySelector(".leaders");
      const items = names.map((n) => {
        const tag = document.createElement("div"), dot = document.createElement("span"), line = document.createElementNS(SVG, "path");
        tag.className = key === "beads" ? "tag bead name" : "tag name";
        tag.dataset.id = n.id;
        tag.append(Object.assign(document.createElement("b"), { textContent: n.name }));
        dot.className = "dot pin";
        line.setAttribute("pathLength", "1");
        svg.append(line);
        box.append(tag, dot);
        return { id: n.id, tag, dot, line };
      });
      return { svg, items, key };
    }
    // the images fill the stage (object-fit: cover), so the labels follow the same crop
    function place() {
      const w = stage.clientWidth, h = stage.clientHeight, D = data[isSmall() ? "mobile" : "desktop"];
      const s = Math.max(w / D.w, h / D.h), ox = (w - D.w * s) / 2, oy = (h - D.h * s) / 2;
      for (const { svg, items, key } of sets) {
        svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
        for (const it of items) {
          const L = D[key][it.id], show = L ? 1 : 0;
          for (const el of [it.tag, it.dot]) el.style.opacity = show;
          it.line.style.strokeDashoffset = 1 - show;
          if (!L) continue;
          const x = L.dot[0] * s + ox, y = L.dot[1] * s + oy, tx = L.tag[0] * s + ox, ty = L.tag[1] * s + oy, dir = L.left ? 1 : -1;
          it.dot.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
          it.tag.style.transform = `translate3d(${tx}px, ${ty}px, 0) translate(${L.left ? "-100%" : "0"}, -50%)`;
          it.line.setAttribute("d", `M${x - 5 * dir},${y}L${tx + 28 * dir},${ty}H${tx + 6 * dir}`);
        }
      }
    }
    place();
    addEventListener("resize", place);
    const cuts = live ? [0.3, 0.72] : [0.3, 0.7];
    updates.push(() => {
      const r = hero.getBoundingClientRect();
      if (r.bottom < 0) return;
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
      const k = p < cuts[0] ? 0 : p < cuts[1] ? 1 : 2;
      pics.forEach((el, i) => el.style.setProperty("--show", +(i === k)));
      sets.forEach(({ svg }, i) => svg.parentNode.style.setProperty("--show", +(i + 1 === k)));
      copy.forEach((el, i) => el?.setAttribute("aria-hidden", String(i !== k)));
      [1, 2, 3].forEach((n) => stage.style.setProperty(`--c${n}`, +(n - 1 === k)));
      root.style.setProperty("--brand", +(k === 0));
    });
  }

  /* ---------------------------------------------------------------- the shoe: one image per stop */
  {
    const sec = document.getElementById("shoe"), stage = sec.querySelector(".stage"), canvas = stage.querySelector(".webgl");
    // [{ id, q }]: company statement (same picture as the headline), headline, the four stops, the close
    const states = [{ id: "lead", q: -1 }, ...data.shoe];
    const from = (s) => (s.id === "intro" ? -0.09 : s.q - 0.05);
    let pics = [];
    near(sec, () => { pics = data.shoe.map((s) => picture(`shoe-${s.id}`, "shoe-still")); canvas.after(...pics); update(); });
    const words = stage.querySelector(".prop-words");
    const word = {};
    words.replaceChildren(...content.screen3.fabrics.filter((f) => states.some((s) => s.id === f.id)).map((f) => (word[f.id] = Object.assign(document.createElement("span"), { textContent: f.name }))));
    for (const id in word) word[id].style.transform = "translate(-50%, -50%)";
    const chips = [...stage.querySelector(".fabric-list").children], pillars = [...stage.querySelector(".pillars").children];
    const copyLead = stage.querySelector(".copy-lead"), copy4 = stage.querySelector(".copy-4"), copy5 = stage.querySelector(".copy-5");
    stage.querySelector(".shoe-pin").style.opacity = 0;
    function update() {
      const r = sec.getBoundingClientRect();
      if (r.top > innerHeight || r.bottom < 0) return;
      const q = (-r.top / innerHeight - LEAD) / PIN;
      let k = 0;
      states.forEach((s, i) => { if (q >= from(s)) k = i; });
      const id = states[k].id, lead = k === 0, first = k === 1, close = k === states.length - 1;
      pics.forEach((el, i) => el.style.setProperty("--show", +(i === Math.max(0, k - 1))));
      stage.style.setProperty("--cl", +lead); stage.style.setProperty("--c4", +first); stage.style.setProperty("--c5", +close); stage.style.setProperty("--cf", +(!lead && !first && !close));
      copyLead.setAttribute("aria-hidden", String(!lead));
      copy4.setAttribute("aria-hidden", String(!first)); copy5.setAttribute("aria-hidden", String(!close));
      for (const w in word) word[w].style.opacity = +(w === id);
      chips.forEach((li, i) => li.style.setProperty("--on", +(content.screen3.fabrics[i].id === id)));
      pillars.forEach((li) => li.style.setProperty("--on", +close));
    }
    updates.push(update);
  }

  /* ---------------------------------------------------------------- the two small objects on the light pages */
  for (const cls of ["statement-hat", "contact-cube"]) {
    const canvas = document.querySelector(`.${cls}`);
    near(canvas.closest("section"), () => {
      const box = Object.assign(document.createElement("div"), { className: cls });
      box.append(Object.assign(document.createElement("img"), { src: `${DIR}${cls}.webp`, alt: "" }));
      canvas.replaceWith(box);
    });
  }

  let queued = false;
  const run = () => { queued = false; updates.forEach((f) => f()); };
  const ask = () => { if (!queued) { queued = true; requestAnimationFrame(run); } };
  addEventListener("scroll", ask, { passive: true });
  addEventListener("resize", ask);
  run();
}
