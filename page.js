import { content } from "./content.js";

/* Shared by the live 3D and the still-image version: device flags, page copy, and the two
 * places where the 3D talks to the rest of the page. No three.js in here. */
export const root = document.documentElement;
const params = new URLSearchParams(location.search);

export const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches || params.has("reduce");
// Stacked layout (model on top, copy below) for phones and portrait tablets. Same test as hero.css.
export const isSmall = () => innerWidth < 768 || innerWidth / innerHeight < 0.9;
export const lowPower = innerWidth < 768 || (navigator.deviceMemory && navigator.deviceMemory < 4);

export const link = {
  setHat() {},   // hero.js hands David's hat to the founder's-quote page
  fail() {},     // the 3D could not start, stopped, or is too slow here: main.js switches to stills
};
// The shoe page's scroll budget, in viewport heights: LEAD on the company statement, then PIN for the
// shoe's turn. Keep .shoe-page's height in hero.css at 100vh + both.
export const LEAD = 0.7, PIN = 1.7;
export const isStills = () => document.body.classList.contains("stills");

/* Can this device show the live 3D? ?stills and ?3d force either version for testing. */
export function can3D() {
  if (params.has("stills")) return false;
  if (params.has("3d")) return true;
  try { if (sessionStorage.getItem("sel-3d") === "off") return false; } catch {}
  if (navigator.connection?.saveData) return false;
  if (navigator.deviceMemory && navigator.deviceMemory <= 1) return false;
  try {
    // false too when the browser would draw 3D on the processor instead of the graphics chip
    const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch { return false; }
}

export function fillCopy() {
  const get = (path) => path.split(".").reduce((o, k) => (o == null ? o : o[k]), content);
  document.querySelectorAll("[data-copy]").forEach((el) => (el.textContent = get(el.dataset.copy)));
  // headlines with set line breaks: one span per line, with real spaces between for screen readers
  document.querySelectorAll("[data-lines]").forEach((el) =>
    el.replaceChildren(...get(el.dataset.lines).flatMap((text, i) => {
      const line = Object.assign(document.createElement("span"), { className: "line", textContent: text });
      line.style.setProperty("--i", i);
      return i ? [" ", line] : [line];
    }))
  );
  document.querySelectorAll("[data-list]").forEach((ul) => {
    ul.replaceChildren(
      ...get(ul.dataset.list).map((item) => {
        const li = document.createElement("li");
        if (ul.dataset.list === "nav") {
          const a = document.createElement("a");
          a.href = item.href;
          a.textContent = item.name;
          li.append(a);
        } else li.textContent = typeof item === "string" ? item : item.name;
        return li;
      })
    );
  });
  fetch("assets/logo.svg")
    .then((r) => r.text())
    .then((svg) => (document.querySelector(".logo").innerHTML = svg.replace(/<\?xml[^>]*>/, "")));
  fetch("assets/brand-mark.svg")
    .then((r) => r.text())
    .then((svg) => document.querySelector(".brand-mark").insertAdjacentHTML("beforeend", svg));
}
