// Review aid (not part of the site): loads the pop-up card with ?probe, clicks "Click to start",
// checks that the opening follows the music's clock, then holds the opening and takes a screenshot
// at each cue. Playwright starts Chrome muted, so nothing is heard.
// Usage: node scripts/card-beats.mjs <playwright index.mjs path> [mobile|lamp|reduced|reader|start|mstart|folio]
import { pathToFileURL } from "node:url";
const [, , pwPath, mode, size] = process.argv;
const { chromium } = await import(pathToFileURL(pwPath).href);
const mobile = mode === "mobile" || mode === "mstart";
// a desktop window of another size: a last argument such as 1024x768
const [vw, vh] = (size || "1440x900").split("x").map(Number);
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage(mobile
  ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
  : { viewport: { width: vw, height: vh } });
const errors = [];
// each different error once, with how many times it came
const report = () => {
  const n = new Map();
  errors.forEach((e) => n.set(e, (n.get(e) || 0) + 1));
  return n.size ? [...n].map(([e, k]) => (k > 1 ? `${e}  (x${k})` : e)).join("\n") : "no errors";
};
// every error on a page goes into `errors`
const watch = (p) => {
  p.on("pageerror", (e) => errors.push("PAGEERROR " + String(e)));
  p.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(`${m.type()} ${m.text()} [${m.location().url || "no url"}]`); });
  p.on("requestfailed", (r) => errors.push(`FAILED ${r.url()} ${r.failure()?.errorText}`));
  p.on("response", (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`); });
};
watch(page);
await page.goto("http://localhost:5173/?probe");
if (mode === "folio") {
  // the text version (what reduced motion opens): its header button and the Letter's button, wide and on a phone
  for (const [tag, opts] of [["d", { viewport: { width: 1440, height: 900 } }],
    ["m", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]]) {
    const ctx = await browser.newContext({ ...opts, reducedMotion: "reduce" });
    const pg = await ctx.newPage();
    watch(pg);
    await pg.goto("http://localhost:5173/");
    await pg.waitForTimeout(2500);
    console.log(`folio ${tag}:`, JSON.stringify(await pg.evaluate(() => {
      const box = (el) => { const b = el.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; };
      const mast = document.querySelector(".mast"), seal = document.querySelector(".seal-btn"), ink = document.querySelector(".ink-btn");
      return {
        seal: seal.textContent, sealBox: box(seal), mastOverflow: mast.scrollWidth - mast.clientWidth,
        pageOverflow: document.documentElement.scrollWidth - innerWidth, letter: ink.textContent, letterBox: box(ink)
      };
    })));
    await pg.screenshot({ path: `C:/Users/piyawats/c-folio-${tag}.png` });
    await ctx.close();
  }
  console.log(report());
  await browser.close();
  process.exit(0);
}
if (mode === "reduced") {
  // prefers-reduced-motion: no button, no music, the finished card straight away
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await page.waitForFunction(() => !!(window.__card && window.__card.S.phase === "ready"), null, { timeout: 40000, polling: 100 });
  const r = await page.evaluate(() => ({
    phase: window.__card.S.phase, playing: window.__card.score.playing,
    startShown: !document.querySelector(".c-start").hidden, a: window.__card.S.a, guide: window.__card.S.guide
  }));
  await page.waitForTimeout(700);
  await page.screenshot({ path: "C:/Users/piyawats/c-reduced.png" });
  console.log("reduced motion:", JSON.stringify(r));
  console.log(report());
  await browser.close();
  process.exit(0);
}
await page.waitForSelector(".c-start:not([hidden])", { timeout: 40000 });
if (mode === "start" || mode === "mstart") {
  // the start page covers the screen; the sound controls stay on top of it and work before the click
  const tag = mobile ? "m" : "d";
  await page.waitForTimeout(1300);
  await page.screenshot({ path: `C:/Users/piyawats/c-start-${tag}.png` });
  console.log("start page:", JSON.stringify(await page.evaluate(() => {
    const r = (el) => { const b = el.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; };
    const start = document.querySelector(".c-start"), slider = document.querySelector(".c-volume input"), snd = document.getElementById("exp-sound");
    const at = (el) => { const b = el.getBoundingClientRect(); return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); };
    return {
      view: [innerWidth, innerHeight], start: r(start), audio: r(document.querySelector(".c-audio")), opacity: getComputedStyle(start).opacity,
      centreIsStart: !!document.elementFromPoint(innerWidth / 2, innerHeight / 2).closest(".c-start"),
      sliderOnTop: at(slider) === slider, soundOnTop: at(snd) === snd, text: start.innerText.replace(/\n+/g, " | ")
    };
  })));
  const vol = () => page.evaluate(() => {
    const c = window.__card, s = c.sound;
    return {
      slider: +document.querySelector(".c-volume input").value, on: s.on, gain: s.volume ? +s.volume.gain.value.toFixed(3) : null,
      button: document.getElementById("exp-sound").textContent, phase: c.S.phase, p: +c.tour.p.toFixed(3)
    };
  });
  // before the click: four steps down with the keys
  await page.focus(".c-volume input");
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(400);
  console.log("volume after 4 x ArrowLeft:", JSON.stringify(await vol()));
  await page.click(".c-start");
  await page.waitForTimeout(1500);
  console.log("after the click:", JSON.stringify({ ...(await vol()), playing: await page.evaluate(() => window.__card.score.playing) }));
  // Sound off; then the slider going up turns it on again
  await page.click("#exp-sound");
  await page.waitForTimeout(300);
  console.log("after Sound off:", JSON.stringify(await vol()));
  await page.focus(".c-volume input");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(400);
  console.log("after 1 x ArrowRight:", JSON.stringify(await vol()));
  // in the walk, the arrow keys on the slider move the slider, not the guide
  await page.click(".c-bar button:not([hidden])");
  await page.waitForTimeout(1200);
  const cueState = () => page.evaluate(() => {
    const c = document.getElementById("j-cue"), b = document.querySelector(".c-cue-big");
    return { big: !b.hidden && b.classList.contains("on"), small: !c.hidden && !c.classList.contains("gone") };
  });
  console.log("walk, 1.2 s in:", JSON.stringify(await cueState()));
  await page.focus(".c-volume input");
  const before = await vol();
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(700);
  console.log("walk, ArrowRight on the slider:", JSON.stringify({ before, after: await vol(), cue: await cueState() }));
  if (!mobile) {
    // a wheel turn while the big cue shows ends it at once, and the small one does not come
    await page.mouse.move(700, 450);
    await page.mouse.wheel(0, 450);
    await page.waitForTimeout(600);
    console.log("walk, 0.6 s after a wheel turn:", JSON.stringify({ ...(await cueState()), p: (await vol()).p }));
  }
  if (mobile) {
    // a finger dragged up on the slider must not walk; the same drag on the picture does
    const drag = (sel) => page.evaluate(async (sel) => {
      const c = window.__card, el = document.querySelector(sel), b = el.getBoundingClientRect();
      const t = (y) => new Touch({ identifier: 7, target: el, clientX: b.left + 10, clientY: y });
      const y0 = b.top + b.height / 2, p0 = c.tour.p;
      el.dispatchEvent(new TouchEvent("touchstart", { touches: [t(y0)], bubbles: true, cancelable: true }));
      for (let i = 1; i <= 6; i++) el.dispatchEvent(new TouchEvent("touchmove", { touches: [t(y0 - i * 30)], bubbles: true, cancelable: true }));
      el.dispatchEvent(new TouchEvent("touchend", { touches: [], bubbles: true }));
      await new Promise((r) => setTimeout(r, 1800));
      return { from: +p0.toFixed(3), to: +c.tour.p.toFixed(3) };
    }, sel);
    console.log("walk, finger drag on the slider:", JSON.stringify(await drag(".c-volume input")));
    console.log("walk, finger drag on the picture:", JSON.stringify(await drag("#exp-canvas")));
  }
  await page.screenshot({ path: `C:/Users/piyawats/c-start-${tag}-walk.png` });
  console.log(report());
  await browser.close();
  process.exit(0);
}
const label = await page.textContent(".c-start");
await page.click(".c-start");
if (mode === "reader") {
  // straight to the reader: skip the film, go to the last stop, open the reader, take the page in thirds
  await page.waitForFunction(() => !!(window.__card && window.__card.tl), null, { timeout: 10000, polling: 100 });
  await page.click(".c-bar button:not([hidden])");
  await page.evaluate(() => window.__card.tour.go(window.__card.tour.stops));
  await page.waitForTimeout(2500);
  await page.click(".c-contact .j-ink");
  await page.waitForTimeout(3000);
  for (const [i, key] of [[1, null], [2, "PageDown"], [3, "End"]]) {
    if (key) { await page.keyboard.press(key); await page.waitForTimeout(1300); }
    await page.screenshot({ path: `C:/Users/piyawats/c-read-${i}.png` });
  }
  console.log(report());
  await browser.close();
  process.exit(0);
}
try {
  await page.waitForFunction(() => !!(window.__card && window.__card.tl), null, { timeout: 10000, polling: 100 });
} catch (err) {
  console.log("the opening did not start.", JSON.stringify(await page.evaluate(() => {
    const c = window.__card;
    return c && { phase: c.S.phase, t: c.S.t, keys: Object.keys(c), tl: typeof c.tl, playing: c.score.playing };
  })));
  console.log(report());
  await browser.close();
  process.exit(1);
}

// the opening should be set from the music: sample both clocks for 3 s while it plays
const samples = [];
for (let i = 0; i < 15; i++) {
  await page.waitForTimeout(200);
  samples.push(await page.evaluate(() => {
    const c = window.__card;
    return { m: c.score.time(), t: c.tl.time(), state: c.score.ctx && c.score.ctx.state, offset: c.score.offset };
  }));
}
const live = samples.filter((s) => s.m !== null && s.m > 0.1);
const worst = Math.max(...live.map((s) => Math.abs(s.m - s.t)));
console.log(`start button: "${label}"`);
console.log(`music: ${samples[0].state}, decoder offset ${(samples[0].offset * 1000).toFixed(1)} ms, `
  + `${live.length}/${samples.length} samples playing, clock ${samples[0].m?.toFixed(2)} s to ${samples.at(-1).m?.toFixed(2)} s, `
  + `largest gap between music and animation ${(worst * 1000).toFixed(1)} ms`);

await page.evaluate(() => window.__card.hold());
const END = await page.evaluate(() => window.__card.END);
if (mode === "lamp") {
  // where the lamp's own light goes once it is behind the card: every other light off,
  // seen from the glowing-card view and from the street
  await page.evaluate(() => {
    const c = window.__card;
    c.tl.progress(1);
    c.scene.traverse((o) => { if (o.isLight && o !== c.lamp) o.visible = false; });
  });
  for (const [i, t] of [12.6, END].entries()) {
    await page.evaluate((t) => (window.__card.S.t = t), t);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `C:/Users/piyawats/c-lamp-${i + 1}.png` });
  }
  console.log(report());
  await browser.close();
  process.exit(0);
}
const tag = mobile ? "m" : "d";
const plan = await page.evaluate(() => {
  const c = window.__card;
  const mids = c.shots.list.map((s, i) => ({ t: (s.at + s.end) / 2, what: `shot ${i + 1}` }));
  return [...mids, { t: c.CUE.impact + 0.03, what: "impact" }, { t: c.CUE.hit2, what: "hit 2" }]
    .sort((a, b) => a.t - b.t);
});
const beats = plan.map((p) => p.t);
for (const [i, t] of beats.entries()) {
  // step through in small increments so the paper spring sees real speeds
  await page.evaluate(async (t) => {
    const tl = window.__card.tl;
    const from = tl.time();
    const steps = Math.max(1, Math.round(Math.abs(t - from) / (1 / 60)));
    for (let i = 1; i <= steps; i++) {
      tl.time(from + ((t - from) * i) / steps);
      await new Promise((r) => requestAnimationFrame(r));
    }
  }, t);
  await page.waitForTimeout(700);
  // the time, printed into the corner of the frame for the contact sheet
  await page.evaluate((t) => {
    let n = document.getElementById("review-time");
    if (!n) {
      n = document.createElement("div");
      n.id = "review-time";
      n.style.cssText = "position:fixed;left:10px;top:10px;z-index:9999;font:600 22px monospace;color:#fff;background:#000a;padding:4px 8px";
      document.body.append(n);
    }
    n.textContent = t.toFixed(2) + " s";
  }, t);
  await page.screenshot({ path: `C:/Users/piyawats/c-${tag}-${String(i + 1).padStart(2, "0")}.png` });
}
console.log("frames:", plan.map((p, i) => `${String(i + 1).padStart(2, "0")}=${p.t.toFixed(2)}s ${p.what}`).join(", "));

// the walk: the film runs out, the big cue shows for a few seconds and then the small one; one real
// turn of the mouse wheel, then every stop
await page.evaluate(() => window.__card.tl.progress(1));
await page.waitForTimeout(1000);
const cues = () => page.evaluate(() => {
  const c = document.getElementById("j-cue"), b = document.querySelector(".c-cue-big");
  return { big: !b.hidden && b.classList.contains("on"), bigText: b.textContent, small: !c.hidden && !c.classList.contains("gone"), smallText: c.textContent };
});
console.log("after the film:", JSON.stringify({ phase: await page.evaluate(() => window.__card.S.phase), cue: await cues() }));
const walkShot = (i) => page.screenshot({ path: `C:/Users/piyawats/c-${tag}w-${i}.png` });
await walkShot("0big");
await page.waitForTimeout(3500);
console.log("4.5 s after the film:", JSON.stringify(await cues()));
await walkShot(0);
await page.mouse.move(mobile ? 200 : 700, mobile ? 300 : 450);
await page.mouse.wheel(0, 450);
await page.waitForTimeout(1800);
console.log("one wheel turn (450 px) took the walk to stop", (await page.evaluate(() => window.__card.tour.p)).toFixed(3));
await walkShot(1);
const stops = await page.evaluate(() => window.__card.tour.stops);
for (let i = 2; i <= stops; i++) {
  await page.evaluate((i) => window.__card.tour.go(i), i);
  await page.waitForTimeout(1600);
  await walkShot(i);
}
// the houses spring up when the last stop is reached: once more when they have all settled
await page.waitForTimeout(2000);
await walkShot(stops + 1);
console.log("houses up:", JSON.stringify(await page.evaluate(() => window.__card.card.houses.map((h) => +h.up.toFixed(2)))));
const notes = await page.evaluate(() => [...document.querySelectorAll(".c-note")].map((n) => n.classList.contains("on")));
console.log("notes shown at the end:", JSON.stringify(notes), "end line shown:", await page.evaluate(() => !document.querySelector(".c-end:not(.c-read-hint)").hidden));
if (!mobile) {
  // at the end, a house and a building under the pointer give their names
  const pts = await page.evaluate(() => {
    const c = window.__card, V = c.camera.position.constructor;
    const toPx = (p) => ({ x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight });
    const hs = c.card.print.houses[3], b = c.card.buildings[2];
    return {
      house: { ...toPx(new V((hs.x - 105) * 0.01, 0.045, (hs.base - 148.5) * 0.01).project(c.camera)), name: hs.name },
      building: { ...toPx(new V(b.x, b.Hbm * 0.5, b.Dm).project(c.camera)), name: b.name }
    };
  });
  for (const k of ["house", "building"]) {
    await page.mouse.move(pts[k].x, pts[k].y);
    await page.waitForTimeout(200);
    const tip = await page.evaluate(() => { const t = document.getElementById("j-tip"); return t.hidden ? null : t.textContent; });
    console.log(`pointer on the ${k} "${pts[k].name}": tooltip ${JSON.stringify(tip)}`);
  }
  // the paper itself at the end: the resume's intro on the wall
  const wallPt = await page.evaluate(() => {
    const c = window.__card, V = c.camera.position.constructor;
    const p = new V(-0.4, 0.85, 0).project(c.camera);
    return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
  });
  await page.mouse.move(wallPt.x, wallPt.y);
  await page.waitForTimeout(200);
  console.log("pointer on the paper:", JSON.stringify(await page.evaluate(() => { const t = document.getElementById("j-tip"); return t.hidden ? null : t.textContent; })));
}
// the reader: the contact card's button folds the card flat; scroll down the page; stand it up again
console.log("contact card shown:", await page.evaluate(() => document.querySelector(".c-contact").classList.contains("on")));
await page.click(".c-contact .j-ink");
await page.waitForTimeout(2800);
await page.screenshot({ path: `C:/Users/piyawats/c-${tag}r-1.png` });
const readState = () => page.evaluate(() => ({ phase: window.__card.S.phase, a: +window.__card.S.a.toFixed(3), z: +window.__card.cam.z.toFixed(3), up: window.__card.camera.up.toArray().map((v) => +v.toFixed(2)) }));
console.log("reader open:", JSON.stringify(await readState()));
if (mobile) {
  // a finger dragging up the page
  await page.mouse.move(200, 600); await page.mouse.down(); await page.mouse.move(200, 250, { steps: 8 }); await page.mouse.up();
} else {
  for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, 400); await page.waitForTimeout(120); }
}
await page.waitForTimeout(1200);
await page.screenshot({ path: `C:/Users/piyawats/c-${tag}r-2.png` });
await page.keyboard.press("End");
await page.waitForTimeout(1200);
await page.screenshot({ path: `C:/Users/piyawats/c-${tag}r-3.png` });
console.log("reader scrolled to the foot:", JSON.stringify(await readState()));
await page.click(".c-bar button:not([hidden])");
await page.waitForTimeout(3000);
console.log("stood up again:", JSON.stringify({ ...(await readState()), houses: await page.evaluate(() => window.__card.card.houses.every((h) => h.up > 0.99)) }));
await page.screenshot({ path: `C:/Users/piyawats/c-${tag}r-4.png` });
if (!mobile) {
  // Skip ends the opening and fades the music; "Fold it again" starts both again, still in step
  const state = () => page.evaluate(() => {
    const c = window.__card;
    return {
      phase: c.S.phase, playing: c.score.playing, music: c.score.time(), t: c.tl && c.tl.time(),
      bars: [...document.querySelectorAll(".c-bars i")].map((b) => b.getBoundingClientRect().height),
      replay: !![...document.querySelectorAll(".c-bar button")].find((b) => b.textContent === "Fold it again" && !b.hidden)
    };
  });
  await page.evaluate(() => window.__card.release());
  await page.waitForTimeout(300);
  console.log("walk state:", JSON.stringify(await state()));
  await page.click(".c-bar button:not([hidden])");
  await page.waitForTimeout(2500);
  console.log("after Fold it again:", JSON.stringify(await state()));
  await page.click(".c-bar button:not([hidden])");
  await page.waitForTimeout(1500);
  console.log("after Skip:", JSON.stringify(await state()));
}
console.log(report());
await browser.close();
