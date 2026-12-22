import { isStills } from "./page.js";

/* The hat and the cube are 3D: three.js is only fetched for them when their page is close,
 * and never on a device that shows still images. */
function lazy3D(make) {
  let obj = null, asked = false;
  const queue = [];
  return {
    init() {
      if (asked || isStills()) return;
      asked = true;
      import("./objects.js").then((m) => { if (isStills()) return; obj = make(m); queue.forEach((f) => f(obj)); obj.init(); }).catch(() => {});
    },
    then3D: (f) => (obj ? f(obj) : queue.push(f)),
    render(a) { if (obj && !isStills()) obj.render(a); },
  };
}
const token3D = (THREE) => (name) => new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim());

/* The light pages after the hero and the shoe.
 *
 *   products        the range circles in front of a giant running line
 *   thread          one stitched thread sews the production steps together
 *   statement       the founder's quote, split around the hard hat
 *   sectors         a sideways reel, the middle card largest; then client logos
 *   reach           a dotted globe turning west to east, routes leaving Perugia
 *   certifications  six certificates fold up into the cube of the logo
 *   showroom        photos drifting past a still headline
 *   contact, footer
 *
 * One animation loop drives every scene; a scene only runs while it is on screen.
 * Heights (how long each scene stays pinned) live in pages.css.
 * Reduced motion: body.still, every scene becomes a plain, readable layout.
 */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const RAD = Math.PI / 180;

const photo = (img, alt = "", pos = "") => `<img src="assets/photos/${img}.webp" alt="${alt}" loading="lazy" decoding="async"${pos ? ` style="object-position:${pos}"` : ""}>`;

export function startPages({ content, reduceMotion, isSmall, lowPower }) {
  const $ = (s, el = document) => el.querySelector(s);
  const get = (path) => path.split(".").reduce((o, k) => o[k], content);
  const main = $(".pages");
  document.body.classList.toggle("still", reduceMotion);

  /* ---------------------------------------------------------------- loop */
  const scenes = [];
  // p: 0..1 while pinned. enter: 0..1 while the section comes up. through: 0..1 from first to last pixel on screen.
  function scene(el, update, { near } = {}) {
    const s = { el, update, near, on: false, p: null, enter: 0, through: 0 };
    scenes.push(s);
    new IntersectionObserver(([e]) => { s.on = e.isIntersecting; if (!s.on) s.p = null; }).observe(el);
    if (near) {
      const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); near(); } }, { rootMargin: "120% 0px" });
      io.observe(el);
    }
    return s;
  }
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const vh = innerHeight, small = isSmall();
    // measure first, then write: no layout thrash between scenes
    const live = scenes.filter((s) => s.on);
    for (const s of live) {
      const r = s.el.getBoundingClientRect();
      const goal = { p: clamp(-r.top / Math.max(1, r.height - vh)), enter: clamp(1 - r.top / vh), through: clamp((vh - r.top) / (vh + r.height)) };
      const k = s.p === null || reduceMotion ? 1 : 1 - Math.exp(-dt * 9);
      s.p ??= goal.p;
      for (const key in goal) s[key] = lerp(s[key], goal[key], k);
    }
    for (const s of live) s.update({ p: s.p, enter: s.enter, through: s.through, t: reduceMotion ? 0 : now / 1000, dt, small, vw: innerWidth, vh });
  }

  /* ---------------------------------------------------------------- the pill menu */
  {
    const pill = $(".pill"), head = $(".site-header"), shoe = $("#shoe"), btn = $(".pill-menu");
    const setOpen = (open) => {
      pill.classList.toggle("open", open);
      btn.setAttribute("aria-expanded", String(open));
      btn.textContent = open ? content.menu.close : content.menu.open;
    };
    setOpen(false);
    btn.addEventListener("click", () => setOpen(!pill.classList.contains("open")));
    pill.addEventListener("click", (e) => e.target.closest("a") && setOpen(false));
    addEventListener("keydown", (e) => { if (e.key === "Escape" && pill.classList.contains("open")) { setOpen(false); btn.focus(); } });
    const sync = () => {
      const on = shoe.getBoundingClientRect().top < 72;
      if (on === pill.classList.contains("on")) return;
      pill.classList.toggle("on", on);
      pill.inert = !on;
      head.classList.toggle("off", on);
      head.inert = on;
      if (!on) setOpen(false);
    };
    addEventListener("scroll", sync, { passive: true });
    sync();
  }

  /* ---------------------------------------------------------------- running lines */
  // repeats its children until they cover twice the width, then moves them; returns move(px)
  function runner(track, html) {
    track.innerHTML = `<div class="run">${html}</div>`;
    const first = track.firstElementChild;
    let w = 0;
    const fill = () => {
      w = first.offsetWidth;
      if (!w) return;
      while (track.children.length > 1) track.lastElementChild.remove();
      const n = Math.ceil(innerWidth / w) + 1;
      for (let i = 0; i < n; i++) { const c = first.cloneNode(true); c.setAttribute("aria-hidden", "true"); track.append(c); }
    };
    new ResizeObserver(fill).observe(first);
    addEventListener("resize", fill);
    return (x) => { if (w) track.style.transform = `translate3d(${-(((x % w) + w) % w)}px,0,0)`; };
  }

  /* ---------------------------------------------------------------- products: the ring */
  {
    const C = content.products, sec = $(".ring"), N = C.cards.length;
    const list = $(".ring-cards", sec), dots = $(".ring-dots", sec);
    list.innerHTML = C.cards.map((c) => `<li class="card">${photo(c.img, "", c.pos)}<span class="card-tag">${c.tag}</span><div class="card-text"><h3>${c.name}</h3><p>${c.text}</p></div></li>`).join("");
    dots.innerHTML = "<i></i>".repeat(N);
    const cards = [...list.children], dotEls = [...dots.children];
    const move = runner($(".marquee-track", sec), C.marquee.map((w) => `<span>${w}</span><b></b>`).join(""));
    if (!reduceMotion) {
      // a side card comes to the front when clicked
      cards.forEach((el, i) => el.addEventListener("click", () => {
        const r = sec.getBoundingClientRect();
        scrollTo({ top: scrollY + r.top + (i / (N - 1)) * (r.height - innerHeight), behavior: "smooth" });
      }));
      scene(sec, ({ p, enter, t, small, vw }) => {
        const f = p * (N - 1), i = Math.floor(f);
        // hold on each card, glide between; the ring is still turning in as the page arrives
        const at = i + smooth(0.18, 0.82, f - i) - (1 - enter) * 1.1;
        const R = small ? vw * 0.86 : Math.min(vw * 0.36, 620);
        cards.forEach((el, k) => {
          const d = ((((k - at + N / 2) % N) + N) % N) - N / 2; // the short way round
          const a = d * 58 * RAD, front = Math.cos(a);
          el.style.transform = `translate(-50%,-50%) translate3d(${(Math.sin(a) * R).toFixed(1)}px,0,${((front - 1) * R).toFixed(1)}px) rotateY(${(d * 58).toFixed(2)}deg)`;
          el.style.opacity = smooth(-0.15, 0.3, front).toFixed(3);
          el.style.visibility = front < -0.15 ? "hidden" : "visible";
          el.style.zIndex = Math.round(front * 100) + 100;
        });
        const now = Math.round(clamp(at, 0, N - 1));
        dotEls.forEach((el, k) => el.classList.toggle("on", k === now));
        move(t * 28 + p * vw * 1.6);
      });
    }
  }

  /* ---------------------------------------------------------------- thread */
  {
    const C = content.thread, sec = $(".thread"), field = $(".thread-field"), svg = $(".thread-line");
    $(".thread-steps").innerHTML = C.steps.map((s, i) => `<li class="step"><div class="step-photo">${photo(s.img)}</div><h3><span>${i + 1}</span>${s.name}</h3><p>${s.text}</p></li>`).join("");
    const steps = [...sec.querySelectorAll(".step")];
    svg.innerHTML = `<defs><mask id="sewn" maskUnits="userSpaceOnUse"><path class="sewn"/></mask></defs><path class="ghost"/><g mask="url(#sewn)"><path class="stitch"/></g><g class="needle"><path d="M0 -1.6 L34 -0.8 Q40 0 34 0.8 L0 1.6 Q-6 0 0 -1.6Z"/><ellipse cx="4" cy="0" rx="2.6" ry="0.7"/></g>`;
    const sewn = $(".sewn", svg), needle = $(".needle", svg);
    let len = 0, stops = [];
    function layout() {
      const F = field.getBoundingClientRect();
      // the thread passes behind every photo, in order
      const pts = steps.map((el) => {
        const r = el.firstElementChild.getBoundingClientRect();
        return { x: r.left - F.left + r.width / 2, y: r.top - F.top + r.height / 2, w: r.width, h: r.height };
      });
      const oneColumn = Math.abs(pts[0].x - pts[1].x) < pts[0].w * 0.8 && pts[1].y > pts[0].y + 40;
      let d;
      if (oneColumn) {
        d = `M${pts[0].x} 0 L${pts[0].x} ${pts[0].y}`;
        pts.forEach((b, i) => {
          if (!i) return;
          const a = pts[i - 1], dir = i % 2 ? 1 : -1, bend = Math.min(F.width / 2 - 8, a.w * 0.62);
          d += ` C${a.x + dir * bend} ${lerp(a.y, b.y, 0.3)} ${b.x + dir * bend} ${lerp(a.y, b.y, 0.7)} ${b.x} ${b.y}`;
        });
      } else {
        const m = (innerWidth - F.width) / 2 + 40;
        d = `M${-m} ${pts[0].y + 60} C${-m / 2} ${pts[0].y + 100} ${pts[0].x - pts[0].w} ${pts[0].y} ${pts[0].x} ${pts[0].y}`;
        pts.forEach((b, i) => {
          if (!i) return;
          const a = pts[i - 1];
          if (b.y - a.y > a.h * 1.1) {
            // down to the next row: a wide loop round the outside
            const side = a.x > F.width / 2 ? 1 : -1, out = a.w * 0.75;
            d += ` C${a.x + side * out} ${a.y} ${b.x + side * out} ${b.y} ${b.x} ${b.y}`;
          } else {
            const mid = (a.x + b.x) / 2, sag = (i % 2 ? 1 : -1) * a.h * 0.32;
            d += ` C${mid} ${a.y + sag} ${mid} ${b.y - sag} ${b.x} ${b.y}`;
          }
        });
        const e = pts[pts.length - 1], out = e.x > F.width / 2 ? F.width + m : -m;
        d += ` C${lerp(e.x, out, 0.4)} ${e.y} ${lerp(e.x, out, 0.7)} ${e.y + 80} ${out} ${e.y + 40}`;
      }
      for (const el of svg.querySelectorAll(".ghost,.stitch,.sewn")) el.setAttribute("d", d);
      len = sewn.getTotalLength();
      sewn.style.strokeDasharray = `${len} ${len}`;
      // where along the thread each step sits
      const along = Array.from({ length: 121 }, (_, i) => sewn.getPointAtLength((i / 120) * len));
      stops = pts.map((q) => {
        let best = 0, bd = Infinity;
        for (let i = 0; i <= 120; i++) {
          const o = along[i], dd = (o.x - q.x) ** 2 + (o.y - q.y) ** 2;
          if (dd < bd) { bd = dd; best = i / 120; }
        }
        return best;
      });
    }
    const show = (k) => {
      if (!len) return;
      sewn.style.strokeDashoffset = len * (1 - k);
      const at = clamp(k, 0.001, 0.999) * len, a = sewn.getPointAtLength(at - 1), b = sewn.getPointAtLength(at + 1);
      needle.setAttribute("transform", `translate(${b.x} ${b.y}) rotate(${Math.atan2(b.y - a.y, b.x - a.x) / RAD})`);
      steps.forEach((el, i) => el.classList.toggle("in", k > stops[i] - 0.05));
    };
    if (reduceMotion) { new ResizeObserver(() => { layout(); show(1); }).observe(field); needle.style.display = "none"; }
    else scene(field, ({ through, vh }) => {
      // starts when the first photo is well in view, done as the last row settles
      const H = field.offsetHeight, travelled = through * (vh + H);
      show(clamp((travelled - vh * 0.35) / Math.max(1, H - vh * 0.15)));
    }, { near: () => new ResizeObserver(layout).observe(field) }); // measured when the page gets close, not at load
  }

  /* ---------------------------------------------------------------- the founder's quote */
  const hat = lazy3D(({ startHat, THREE }) => startHat({ canvas: $(".statement-hat"), token: token3D(THREE), lowPower }));
  {
    const sec = $(".statement");
    for (const el of sec.querySelectorAll("[data-words]")) {
      const text = get(el.dataset.words);
      el.innerHTML = `<span class="sr-only">${text}</span>` + text.split(" ").map((w) => `<span class="w" aria-hidden="true">${w}</span>`).join(" ");
    }
    const words = [...sec.querySelectorAll(".w")], note = $(".statement-note", sec), a = $(".statement-a", sec), b = $(".statement-b", sec);
    scene(sec, ({ p, enter, t, small }) => {
      // 0..0.7 while the page comes up (from a third of the way), the rest during the short hold
      const q = reduceMotion ? 0.95 : 0.7 * clamp((enter - 0.35) / 0.65) + 0.3 * p;
      const lit = smooth(0, 0.9, q) * (words.length + 1);
      words.forEach((w, i) => (w.style.opacity = (0.16 + 0.84 * clamp(lit - i)).toFixed(3)));
      if (!reduceMotion && !small) {
        // the two halves drift apart as they are read, and land on the margins
        a.style.transform = `translate3d(${((1 - q) * 3).toFixed(2)}vw,0,0)`;
        b.style.transform = `translate3d(${((q - 1) * 3).toFixed(2)}vw,0,0)`;
      }
      const n = smooth(0.6, 0.85, q);
      note.style.opacity = n.toFixed(3);
      note.style.transform = `translate3d(0,${((1 - n) * 24).toFixed(1)}px,0)`;
      hat.render({ p: q, enter, t });
    }, { near: () => hat.init() });
  }

  /* ---------------------------------------------------------------- sectors: the reel */
  {
    const C = content.sectors, sec = $(".reel"), track = $(".reel-track");
    track.innerHTML = C.items.map((s) => `<li class="frame"><div class="frame-photo">${photo(s.img, "", s.pos)}</div><h3>${s.name}</h3></li>`).join("");
    const frames = [...track.children];
    if (!reduceMotion) {
      let centres = [], span = 0;
      const layout = () => {
        centres = frames.map((el) => el.offsetLeft + el.offsetWidth / 2);
        span = centres[centres.length - 1] - centres[0];
      };
      new ResizeObserver(layout).observe(track);
      layout();
      scene(sec, ({ p, enter, small, vw }) => {
        // the first card starts in the middle, the last one ends there
        const x = vw / 2 - centres[0] - p * span + (1 - enter) * vw * 0.35;
        track.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
        frames.forEach((el, i) => {
          const d = clamp(Math.abs(centres[i] + x - vw / 2) / (small ? vw * 0.8 : vw * 0.32));
          const s = 1 - smooth(0, 1, d) * 0.26;
          el.style.transform = `scale(${s.toFixed(4)})`;
          el.lastElementChild.style.opacity = (1 - smooth(0.2, 0.9, d) * 0.55).toFixed(3);
        });
      });
    }
    const move = runner($(".clients .marquee-track"), C.clients.map(([name, file]) => `<img src="assets/photos/clients/${file}.webp" alt="${name}" decoding="async">`).join(""));
    if (!reduceMotion) scene($(".clients"), ({ t, through, vw }) => move(t * 32 + through * vw * 0.4));
  }

  /* ---------------------------------------------------------------- reach: the globe */
  {
    const C = content.reach, sec = $(".reach");
    $(".reach-stats").innerHTML = C.stats.map(([n, l]) => `<div><dt>${l}</dt><dd>${n}</dd></div>`).join("");
    const list = $(".reach-offices");
    list.innerHTML = C.offices.map((o) => `<li>${o.name}</li>`).join("");
    const items = [...list.children];
    const globe = createGlobe({ canvas: $(".reach-globe"), home: C.home, offices: C.offices, lowPower });
    scene(sec, ({ p, enter, t, small }) => {
      const lit = globe.draw({ p: reduceMotion ? 1 : p, enter, t, small, still: reduceMotion });
      items.forEach((el, i) => el.style.setProperty("--on", lit[i].toFixed(3)));
    }, { near: () => globe.load() });
  }

  /* ---------------------------------------------------------------- certifications: the cube */
  {
    const C = content.certifications, sec = $(".certs"), net = $(".net"), stage = $(".certs-stage");
    const face = (id) => { const f = C.faces.find((x) => x.id === id); return `<div class="face-card"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><h3>${f.name}</h3><p>${f.text}</p></div>`; };
    // the back hangs off the right face on wide screens, off the bottom face on phones (CSS moves it)
    net.innerHTML = `<li class="face front">${face("front")}</li><li class="face left">${face("left")}</li><li class="face top">${face("top")}</li><li class="face right">${face("right")}</li><li class="face bottom">${face("bottom")}</li><li class="face back">${face("back")}</li>`;
    const F = Object.fromEntries([...net.children].map((el) => [el.classList[1], el]));
    if (!reduceMotion) scene(sec, ({ p, enter, t, small }) => {
      const S = F.front.offsetWidth;
      const fold = ease(smooth(0.1, 0.62, p)), a = 90 * fold;
      const back = ease(smooth(0.06, 0.5, p)) * 90;
      F.left.style.transform = `translateX(-100%) rotateY(${-a}deg)`;
      F.right.style.transform = `translateX(100%) rotateY(${a}deg)`;
      F.top.style.transform = `translateY(-100%) rotateX(${a}deg)`;
      F.bottom.style.transform = `translateY(100%) rotateX(${-a}deg)`;
      F.back.style.transform = small
        ? `translateY(100%) rotateX(${-a}deg) translateY(100%) rotateX(${-back}deg)`
        : `translateX(100%) rotateY(${a}deg) translateX(100%) rotateY(${back}deg)`;
      const turn = ease(smooth(0.22, 0.8, p));
      // the net is wider than the cube: slide the front face to the middle as it folds
      const nx = small ? 0 : -S * 0.5 * (1 - turn), ny = small ? -S * 0.5 * (1 - turn) : 0;
      const grow = lerp(1, small ? 1.45 : 1.6, turn) * lerp(0.92, 1, smooth(0.2, 1, enter));
      net.style.transform = `translate3d(${nx.toFixed(1)}px,${ny.toFixed(1)}px,0) scale3d(${grow},${grow},${grow}) translateZ(${-S / 2}px) rotateX(${(-35.26 * turn).toFixed(2)}deg) rotateY(${(-45 * turn + Math.sin(t * 0.6) * 4 * turn).toFixed(2)}deg) translateZ(${S / 2}px)`;
      stage.style.setProperty("--shade", smooth(0.5, 0.85, p).toFixed(3));
    });
  }

  /* ---------------------------------------------------------------- showroom: the drifting photos */
  {
    const C = content.showroom, sec = $(".showroom"), wrap = $(".showroom-photos");
    wrap.innerHTML = C.photos.map((p) => `<li>${photo(p.img, p.alt)}</li>`).join("");
    const tiles = [...wrap.children];
    const DEPTH = [0.5, 1.25, 0.25, 1.0, 0.65, 0.35, 1.35, 0.45, 0.9]; // bigger = nearer = faster
    if (!reduceMotion) scene(sec, ({ through, small, vh }) => {
      tiles.forEach((el, i) => (el.style.transform = small ? "" : `translate3d(0,${((0.5 - through) * vh * 0.55 * DEPTH[i % DEPTH.length]).toFixed(1)}px,0)`));
    });
  }

  /* ---------------------------------------------------------------- contact + footer */
  {
    const C = content.contact, tel = `tel:${C.phone.replace(/\s/g, "")}`;
    $(".contact-actions").innerHTML = `<a class="button" href="mailto:${C.email}">${C.cta}</a><a class="link" href="${tel}">${C.phone}</a>`;
    const cube = lazy3D(({ startCube, THREE }) => startCube({ canvas: $(".contact-cube"), token: token3D(THREE), lowPower, reduceMotion }));
    scene($(".contact"), ({ through, t }) => cube.render({ through, t }), { near: () => cube.init() });

    const F = content.footer;
    const cell = (c) => c.items === "nav" ? content.nav.map((n) => `<a href="${n.href}">${n.name}</a>`).join("")
      : c.items === "contact" ? `<a href="${tel}">${C.phone}</a><a href="mailto:${C.email}">${C.email}</a>`
      : c.lines.map((l) => `<span>${l}</span>`).join("");
    $(".footer").innerHTML = `<div class="footer-brand"><a class="footer-logo" href="#hero" aria-label="Sel Safety, back to top"></a></div>${F.columns.map((c) => `<div class="footer-col"><h2>${c.title}</h2>${cell(c)}</div>`).join("")}<p class="footer-legal">${F.legal}</p>`;
    fetch("assets/logo.svg").then((r) => r.text()).then((svg) => {
      for (const s of [".pill-logo", ".footer-logo"]) $(s).innerHTML = svg.replace(/<\?xml[^>]*>/, "");
    });
  }

  requestAnimationFrame(frame);
  window.__pages = { scenes, hat, main };
  return { setHat: (o) => o && hat.then3D((h) => h.setModel(o)) };
}

/* ================================================================ the globe */
// Dots on land, drawn on a plain 2D canvas. Coastlines: Natural Earth (public domain) via world-atlas.
function createGlobe({ canvas, home, offices, lowPower }) {
  const g = canvas.getContext("2d");
  const probe = document.createElement("canvas").getContext("2d"), rgb = {};
  const css = (name, a) => {
    if (!rgb[name]) {
      probe.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); // reads back as #rrggbb
      rgb[name] = [1, 3, 5].map((i) => parseInt(probe.fillStyle.slice(i, i + 2), 16)).join(",");
    }
    return `rgba(${rgb[name]},${a})`;
  };
  const vec = (lat, lon) => [Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)];
  const H = vec(home.lat, home.lon);
  const routes = offices.map((o) => {
    const V = vec(o.lat, o.lon), w = Math.acos(clamp(H[0] * V[0] + H[1] * V[1] + H[2] * V[2], -1, 1)), pts = [];
    for (let i = 0; i <= 48; i++) {
      const k = i / 48, a = Math.sin((1 - k) * w) / Math.sin(w), b = Math.sin(k * w) / Math.sin(w), up = 1 + Math.sin(k * Math.PI) * w * 0.16;
      pts.push([0, 1, 2].map((j) => (H[j] * a + V[j] * b) * up));
    }
    return { V, pts, name: o.name };
  });
  let dots = [], W = 0, Hh = 0, started = false;

  async function load() {
    if (started) return;
    started = true;
    try {
      const topo = await (await fetch("vendor/land-110m.json")).json();
      const { scale, translate } = topo.transform;
      const arcs = topo.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]); });
      // paint the land flat, then keep the sphere points that land on it
      const m = document.createElement("canvas");
      m.width = 1440; m.height = 720;
      const c = m.getContext("2d", { willReadFrequently: true });
      c.beginPath();
      for (const geo of topo.objects.land.geometries ?? [topo.objects.land])
        for (const poly of geo.type === "Polygon" ? [geo.arcs] : geo.arcs)
          for (const ring of poly) {
            // islands on the date line: follow the coast past 180° instead of jumping across the map,
            // and draw them again one turn over so both halves land
            const line = [];
            for (const i of ring) for (let [lon, lat] of i < 0 ? [...arcs[~i]].reverse() : arcs[i]) {
              const prev = line.length ? line[line.length - 1][0] : lon;
              while (lon - prev > 180) lon -= 360;
              while (lon - prev < -180) lon += 360;
              line.push([lon, lat]);
            }
            for (const turn of line.some(([x]) => Math.abs(x) > 180) ? [-360, 0, 360] : [0]) {
              line.forEach(([lon, lat], j) => c[j ? "lineTo" : "moveTo"]((lon + turn + 180) * 4, (90 - lat) * 4));
              c.closePath();
            }
          }
      c.fill("evenodd");
      const px = c.getImageData(0, 0, 1440, 720).data, N = lowPower ? 9000 : 16000, out = [];
      for (let i = 0; i < N; i++) {
        const y = 1 - (2 * (i + 0.5)) / N, lat = Math.asin(y) / RAD, lon = ((i * 137.50776405) % 360) - 180;
        if (lat < -60) continue; // no Antarctica
        if (px[((Math.floor((90 - lat) * 4) * 1440 + Math.floor((lon + 180) * 4)) * 4) + 3] > 127) out.push(vec(lat, lon));
      }
      dots = out;
    } catch (e) { console.warn("Globe coastlines did not load; routes still show.", e); }
  }

  function draw({ p, enter, t, small, still }) {
    const dpr = Math.min(devicePixelRatio, 2), w = canvas.clientWidth, h = canvas.clientHeight;
    if (W !== w * dpr || Hh !== h * dpr) { canvas.width = W = Math.round(w * dpr); canvas.height = Hh = Math.round(h * dpr); W = w * dpr; Hh = h * dpr; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const R = Math.min(w, h) * 0.43, cx = w / 2, cy = h / 2;
    // west to east: the Americas, Europe, the Gulf, Singapore
    const lon = still ? 30 : lerp(-52, 62, smooth(0.04, 0.92, p)) - (1 - enter) * 60, tilt = 22 * RAD;
    const cl = Math.cos(-lon * RAD), sl = Math.sin(-lon * RAD), ct = Math.cos(tilt), st = Math.sin(tilt);
    const proj = ([x, y, z]) => { const X = x * cl + z * sl, Z = -x * sl + z * cl; return [cx + X * R, cy - (y * ct - Z * st) * R, y * st + Z * ct]; };

    const ball = g.createRadialGradient(cx - R * 0.35, cy - R * 0.45, R * 0.1, cx, cy, R);
    ball.addColorStop(0, css("--white", 1));
    ball.addColorStop(0.7, css("--white-ice", 1));
    ball.addColorStop(1, css("--blue-ice", 1));
    g.save();
    g.shadowColor = css("--sel-blue", 0.28); g.shadowBlur = R * 0.22 * dpr; g.shadowOffsetY = R * 0.1 * dpr;
    g.fillStyle = ball; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
    g.restore();

    const r = Math.max(0.9, R * 0.0042);
    // three passes of alpha: dots thin out toward the edge
    for (const [lo, hi, a] of [[0.02, 0.25, 0.25], [0.25, 0.55, 0.55], [0.55, 2, 0.9]]) {
      g.fillStyle = css("--sel-blue", a);
      g.beginPath();
      for (const d of dots) { const [x, y, z] = proj(d); if (z > lo && z <= hi) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); } }
      g.fill();
    }

    const lit = routes.map((rt, i) => {
      const k = still ? 1 : smooth(0, 1, (p - (0.06 + i * 0.115)) / 0.14);
      if (k <= 0) return 0;
      const n = Math.max(1, Math.round(k * 48));
      g.strokeStyle = css("--sel-red", 1); g.lineWidth = 2; g.lineCap = "round";
      g.beginPath();
      let pen = false;
      for (let j = 0; j <= n; j++) {
        const [x, y, z] = proj(rt.pts[j]);
        if (z < 0 && Math.hypot(x - cx, y - cy) < R) { pen = false; continue; } // behind the globe
        g[pen ? "lineTo" : "moveTo"](x, y); pen = true;
      }
      g.stroke();
      const [x, y, z] = proj(rt.V);
      if (k > 0.98 && z > 0.05) {
        g.fillStyle = css("--white", 1); g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill();
        g.fillStyle = css("--sel-red", 1); g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill();
      }
      return k;
    });

    const [hx, hy, hz] = proj(H);
    if (hz > 0) {
      const beat = still ? 0.5 : (t * 0.6) % 1;
      g.strokeStyle = css("--sel-blue", (1 - beat) * 0.7); g.lineWidth = 2;
      g.beginPath(); g.arc(hx, hy, 8 + beat * 18, 0, 7); g.stroke();
      g.fillStyle = css("--white", 1); g.beginPath(); g.arc(hx, hy, 10, 0, 7); g.fill();
      g.fillStyle = css("--sel-blue", 1); g.beginPath(); g.arc(hx, hy, 7, 0, 7); g.fill();
      // name tag
      g.font = `500 14px ${getComputedStyle(document.body).fontFamily}`;
      const tw = g.measureText(home.name).width, bx = hx - tw / 2 - 12, by = hy - 48;
      g.fillStyle = css("--sel-blue", 1); g.beginPath(); g.roundRect(bx, by, tw + 24, 28, 14); g.fill();
      g.fillStyle = css("--white", 1); g.textBaseline = "middle"; g.fillText(home.name, bx + 12, by + 14.5);
    }
    return lit;
  }
  return { load, draw };
}
