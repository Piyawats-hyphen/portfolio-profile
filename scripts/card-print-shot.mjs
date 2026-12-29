// Review aid (not part of the site): draws the flat pop-up CV and two building strips in the
// browser (through the Vite dev server) and saves them as PNGs in the home folder.
// Usage: node scripts/card-print-shot.mjs <playwright index.mjs path>
import { pathToFileURL } from "node:url";
import { writeFileSync } from "node:fs";
const [, , pwPath] = process.argv;
const { chromium } = await import(pathToFileURL(pwPath).href);
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
page.on("pageerror", (e) => console.log("PAGEERROR", String(e)));
await page.goto("http://localhost:5173/src/card/print.js");
const shots = await page.evaluate(async () => {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300..700;1,9..144,300..600&family=JetBrains+Mono:wght@400;500&display=swap";
  document.head.append(link);
  await new Promise((r) => (link.onload = r));
  await Promise.all(['600 40px "Fraunces"', '400 40px "Fraunces"', 'italic 400 40px "Fraunces"', '500 40px "Fraunces"', '500 40px "JetBrains Mono"'].map((f) => document.fonts.load(f)));
  const s = document.createElement("script");
  s.src = "/data.js";
  document.head.append(s);
  await new Promise((r) => (s.onload = r));
  const P = await import("/src/card/print.js");
  const L = await import("/src/card/layout.js");
  const D = window.PORTFOLIO;
  const buildings = L.buildBuildings(D);
  const print = L.buildPrint(D, buildings);
  const draw = (region, k) => {
    const c = P.regionCanvas(region, k);
    const g = c.getContext("2d");
    P.drawPaper(g, region, k);
    const p = P.pen(g, region, k);
    print.ops.forEach((op) => { if (p.sees(0, op.y0, 210, op.y1)) op.draw(p); });
    return c.toDataURL("image/png");
  };
  const out = { flat: draw({ x0: 0, y0: 0, x1: 210, y1: 297 }, 7) };
  out.band = draw({ x0: 0, y0: 100, x1: 210, y1: 245 }, 12);
  buildings.slice(0, 6).forEach((b) => { out["strip-" + b.id] = draw(b.strip, 22); });
  out.signs = buildings.map((b) => `${b.id}: ${b.signLines ? b.signLines.size.toFixed(2) + "mm " + JSON.stringify(b.signLines.lines) : "DOES NOT FIT"} e=${b.e.toFixed(1)}`).join("\n");
  return out;
});
for (const [name, url] of Object.entries(shots)) {
  if (name === "signs") { console.log(url); continue; }
  writeFileSync(`C:/Users/piyawats/card-${name}.png`, Buffer.from(url.split(",")[1], "base64"));
}
console.log("saved:", Object.keys(shots).filter((k) => k !== "signs").join(", "));
await browser.close();
