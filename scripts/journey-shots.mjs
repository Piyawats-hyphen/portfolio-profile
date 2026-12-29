// Review aid (not part of the site): plays the fold, then scrolls to every journey stop and
// takes a screenshot of each. Usage: node scripts/journey-shots.mjs <playwright index.mjs path> [mobile]
const [, , pwPath, mode] = process.argv;
const { chromium } = await import(pathToFileURL(pwPath).href);
import { pathToFileURL } from "node:url";

const mobile = mode === "mobile";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage(mobile
  ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
  : { viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto("http://localhost:5173/");
await page.waitForFunction(() => document.documentElement.classList.contains("exp-scroll"), null, { timeout: 40000 });
await page.waitForTimeout(2000);
const n = await page.evaluate(() => document.querySelectorAll(".j-card").length);
const tag = mobile ? "m" : "d";
for (let i = 0; i < n; i++) {
  await page.evaluate((k) => window.scrollTo(0, k * window.innerHeight), i);
  await page.waitForTimeout(2600);
  await page.screenshot({ path: `C:/Users/piyawats/j-${tag}-${String(i).padStart(2, "0")}.png` });
}
// halfway between two buildings, to see the travel
await page.evaluate(() => window.scrollTo(0, 1.5 * window.innerHeight));
await page.waitForTimeout(2600);
await page.screenshot({ path: `C:/Users/piyawats/j-${tag}-mid.png` });
console.log("stops:", n, "errors:", errors.length ? errors.join("\n") : "none");
await browser.close();
