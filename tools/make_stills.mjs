/* Photographs the live 3D for the still-image version: node tools/make_stills.mjs [page url]
 * Needs the dev server running, a local Chromium and cwebp. Run it again whenever the 3D changes. */
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const URL_ = process.argv[2] || "http://localhost:5178/index.html";
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "stills");
const cache = join(homedir(), "Library/Caches/ms-playwright");
const dir = readdirSync(cache).find((d) => d.startsWith("chromium_headless_shell"));
const sub = readdirSync(join(cache, dir)).find((d) => d.startsWith("chrome"));
const bin = join(cache, dir, sub, readdirSync(join(cache, dir, sub)).find((f) => /^(chrome-)?headless[-_]shell$/.test(f)));
const tmp = mkdtempSync(join(tmpdir(), "stills-"));
const chrome = spawn(bin, ["--remote-debugging-port=0", `--user-data-dir=${tmp}`, "--use-angle=metal", "--enable-gpu", "--hide-scrollbars", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const stop = () => { chrome.kill(); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => { console.error("timed out"); stop(); process.exit(1); }, 100000).unref();
const port = await new Promise((ok) => { let s = ""; chrome.stderr.on("data", (d) => { s += d; const m = s.match(/ws:\/\/[^:]+:(\d+)/); if (m) ok(m[1]); }); });
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let n = 0; const open = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.method === "Runtime.exceptionThrown") console.error("PAGE ERROR", m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); const p = open.get(m.id); if (p) { open.delete(m.id); m.error ? p[1](new Error(m.error.message)) : p[0](m.result); } };
const send = (method, params = {}) => new Promise((a, b) => { open.set(++n, [a, b]); ws.send(JSON.stringify({ id: n, method, params })); });
const run = async (expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
await send("Page.enable"); await send("Runtime.enable");
const json = { shoe: null };
const HIDE = `html,body{background:none!important}body *{visibility:hidden!important}body *:not(canvas){background:none!important}canvas.webgl,canvas.statement-hat,canvas.contact-cube{visibility:visible!important}`;
async function shoot(name, width, clip) {
  const { data } = await send("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
  const png = join(tmp, "s.png"), out = join(OUT, name + ".webp"); mkdirSync(dirname(out), { recursive: true });
  writeFileSync(png, Buffer.from(data, "base64"));
  execFileSync("cwebp", ["-quiet", "-q", "80", "-alpha_q", "85", "-m", "6", "-resize", String(width), "0", png, "-o", out]);
}
const show = (css) => run(`(()=>{let s=document.getElementById('cap')||document.head.appendChild(Object.assign(document.createElement('style'),{id:'cap'}));s.textContent=${JSON.stringify(css)}})()`);
for (const [kind, w, h, dpr, outW] of [["desktop", 1440, 900, 2, 1920], ["mobile", 390, 844, 3, 900]]) {
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile: kind === "mobile" });
  await send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
  await send("Page.navigate", { url: URL_ + "?3d&capture=" + kind });
  for (let i = 0; i < 100 && !(await run(`!!(window.__hero?.state.ready && window.__shoe?.shoe)`)); i++) await wait(200);
  if (kind === "desktop") console.log("graphics:", await run(`(()=>{const g=__hero.renderer.getContext(),e=g.getExtension('WEBGL_debug_renderer_info');return g.getParameter(e?e.UNMASKED_RENDERER_WEBGL:g.RENDERER)})()`));
  // full sharpness for the stills, whatever the speed guard decided
  await run(`for(const r of [__hero.renderer,__shoe.renderer]){r.setPixelRatio(${dpr});r.setPixelRatio=()=>{}}`);
  const heroAt = (p, intro) => run(`(async()=>{const h=document.getElementById('hero');__hero.TUNE.introSeconds=1e9;scrollTo({top:h.offsetTop+(h.offsetHeight-innerHeight)*${p},behavior:'instant'});await new Promise(r=>setTimeout(r,250));__hero.state.intro=${intro};__hero.state.pSmooth=__hero.state.p;await new Promise(r=>setTimeout(r,900))})()`);
  const labels = (box) => run(`(()=>{const o={},N=${JSON.stringify(box)};const L=document.querySelector(N),tags=[...L.querySelectorAll('.tag')],dots=[...L.querySelectorAll('.dot')];const xy=(e)=>e.style.transform.match(/-?[\\d.]+(?=px)/g).slice(0,2).map(v=>+(+v).toFixed(1));tags.forEach((t,i)=>{if(+t.style.opacity<.5)return;o[t.textContent]={dot:xy(dots[i]),tag:xy(t),left:t.style.transform.includes('-100%')}});return o})()`);
  const names = await run(`import(new URL('content.js',location.href)).then(({content:c})=>({layers:Object.fromEntries(c.layers.map(l=>[l.name,l.id])),beads:Object.fromEntries(c.beads.map(l=>[l.name,l.id]))}))`);
  const byId = (o, m) => Object.fromEntries(Object.entries(o).map(([k, v]) => [m[k], v]));
  json[kind] = { w, h };
  await heroAt(0, 0); await show(HIDE); await shoot(`${kind}/first`, outW);
  await heroAt(0.66, 1); json[kind].layers = byId(await labels(".labels"), names.layers); await shoot(`${kind}/layers`, outW);
  await heroAt(0.985, 1); json[kind].beads = byId(await labels(".bead-labels"), names.beads); await shoot(`${kind}/beads`, outW);
  const qs = await run(`__shoe.STILLS`), ids = await run(`Object.keys(__shoe.SQ.stops)`);
  json.shoe = qs.map((q, i) => ({ id: i === 0 ? "intro" : i === qs.length - 1 ? "close" : ids[i - 1], q }));
  for (const s of json.shoe) {
    await run(`(async()=>{const h=document.getElementById('shoe');scrollTo({top:h.getBoundingClientRect().top+scrollY+innerHeight*(__shoe.LEAD+__shoe.PIN*${s.q}),behavior:'instant'});await new Promise(r=>setTimeout(r,250));__shoe.state.qS=${s.q};await new Promise(r=>setTimeout(r,600))})()`);
    await shoot(`${kind}/shoe-${s.id}`, outW);
  }
  if (kind === "desktop") for (const c of ["statement-hat", "contact-cube"]) {
    const clip = await run(`(async()=>{const e=document.querySelector('.${c}'),s=e.closest('section');s.scrollIntoView({behavior:'instant'});scrollBy({top:(s.offsetHeight-innerHeight)/2,behavior:'instant'});await new Promise(r=>setTimeout(r,2600));const b=e.getBoundingClientRect();return{x:b.x+scrollX,y:b.y+scrollY,width:b.width,height:b.height}})()`);
    await shoot(c, 900, clip);
  }
}
writeFileSync(join(OUT, "stills.json"), JSON.stringify(json));
stop(); await wait(300); rmSync(tmp, { recursive: true, force: true });
console.log("done", JSON.stringify(json));
process.exit(0);
