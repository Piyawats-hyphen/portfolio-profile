// Prints the formal resume (resume.html) to an A4 PDF with Chrome, the way the note in resume.html
// describes (A4, no margins, background graphics), saves a picture of the page, and reports the
// page count and anything that runs off the page (the page box clips it).
// Usage: node scripts/resume-pdf.mjs <playwright index.mjs> <resume.html> <out.pdf> <out.png>
import { pathToFileURL } from "node:url";
import { readFile } from "node:fs/promises";
const [, , pwPath, html, pdf, png] = process.argv;
const { chromium } = await import(pathToFileURL(pwPath).href);
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
await page.goto(pathToFileURL(html).href, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
await page.emulateMedia({ media: "print" });
const overflow = await page.evaluate(() => {
  const box = document.querySelector(".page").getBoundingClientRect();
  return [...document.querySelectorAll(".page *")]
    .filter((n) => { const r = n.getBoundingClientRect(); return r.height > 0 && (r.bottom > box.bottom + 0.5 || r.right > box.right + 0.5); })
    .map((n) => `${n.tagName.toLowerCase()}.${n.className}`)
    .slice(0, 10);
});
await page.pdf({ path: pdf, format: "A4", printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
await page.screenshot({ path: png, fullPage: true });
const pages = ((await readFile(pdf)).toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
console.log(JSON.stringify({ pages, overflow }));
await browser.close();
