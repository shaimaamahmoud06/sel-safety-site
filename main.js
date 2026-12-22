import { content } from "./content.js";
import { can3D, fillCopy, isSmall, isStills, link, lowPower, reduceMotion } from "./page.js";
import { startPages } from "./pages.js";

/* Entry point. The page (copy, menu, light pages) always starts, with no 3D in the way.
 * Then either the live 3D (hero.js) or the still images (stills.js) fill the hero and the shoe. */
fillCopy();
if (reduceMotion) document.body.classList.add("still-copy");
// the headline lights up as David starts to turn; on a slow connection it doesn't wait for him
setTimeout(() => document.body.classList.add("headline-on"), 2500);
const pages = startPages({ content, reduceMotion, isSmall, lowPower });
link.setHat = pages.setHat;

async function toStills(live) {
  if (isStills()) return;
  document.body.classList.add("stills");
  const { startStills } = await import("./stills.js");
  startStills({ live });
}
link.fail = (reason) => {
  if (isStills()) return;
  console.info("Sel Safety: showing still images,", reason);
  try { sessionStorage.setItem("sel-3d", "off"); } catch {}
  toStills(true);
};

if (can3D()) import("./hero.js").catch((e) => link.fail(`3D could not start (${e.message})`));
else toStills(false);
