// Review aid (temporary): find which part of the world hides some sign letters.
import { pathToFileURL } from "node:url";
const [, , pwPath] = process.argv;
const { chromium } = await import(pathToFileURL(pwPath).href);
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => console.log("PAGEERROR", String(e)));
await page.goto("http://localhost:5173/?probe");
await page.waitForFunction(() => document.documentElement.classList.contains("exp-scroll"), null, { timeout: 40000 });
await page.evaluate(() => window.scrollTo(0, 5 * window.innerHeight));
await page.waitForTimeout(3500);
console.log(await page.evaluate(() => {
  const { world } = window.__probe;
  const keep = new Set(Object.values(world.buildings).map((b) => b.hinge));
  return world.root.children.map((c, i) => {
    let info = `${i} ${c.type} pos(${c.position.x.toFixed(2)},${c.position.y.toFixed(3)},${c.position.z.toFixed(2)})`;
    c.traverse((o) => {
      if (o.isMesh || o.isPoints) {
        const g = o.geometry; g.computeBoundingBox();
        const b = g.boundingBox;
        info += ` [${o.material.type} tr=${o.material.transparent} dw=${o.material.depthWrite} at=${o.material.alphaTest} ro=${o.renderOrder} bbY ${b.min.y.toFixed(3)}..${b.max.y.toFixed(3)} bbZ ${b.min.z.toFixed(3)}..${b.max.z.toFixed(3)}]`;
      }
    });
    return (keep.has(c) ? "B " : "  ") + info;
  }).join("\n");
}));
// hide children in halves to find the culprit
for (const [a, b] of [[0, 25], [25, 51]]) {
  await page.evaluate(([a, b]) => {
    const { world } = window.__probe;
    const keep = new Set(Object.values(world.buildings).map((x) => x.hinge));
    world.root.children.forEach((c, i) => { c.visible = keep.has(c) || !(i >= a && i < b); });
  }, [a, b]);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `C:/Users/piyawats/probe-hide-${a}-${b}.png` });
}
await browser.close();
