/*
  The CV printed on the sheet, drawn into a canvas from data.js. Nothing here is invented:
  every line comes from window.PORTFOLIO.

  It also records where each letter of three groups sits, so those letters can leave the page:
    "skills" -> birds     "work" (project names) -> windows     "intro" -> roads
  Letters leave by being redrawn as separate 3D pieces at exactly the same spot, while the
  canvas paints clean paper (from the fibre-only copy) over the printed letter.
*/

export const INK = "#14161c";
export const ACCENT = "#c8462c";   // vermilion seal red (working choice, see README of the branch)
const PAPER_HEX = "#f4efe6";
// where a letter sits inside its glyph-atlas cell, as fractions of the cell (left edge, baseline)
export const CELL_PAD_X = 0.22, CELL_BASE_Y = 0.7;
const SERIF = '"Fraunces", Georgia, serif';

function seeded(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Paper fibre: warm base, soft mottling, thousands of short fibres, slightly darker edges.
export function drawPaper(ctx, w, h, seed = 3) {
  const rand = seeded(seed);
  ctx.fillStyle = PAPER_HEX;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
    const x = rand() * w, y = rand() * h, r = (0.15 + rand() * 0.35) * w;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const dark = rand() < 0.5;
    g.addColorStop(0, dark ? "rgba(120,96,60,0.035)" : "rgba(255,255,250,0.05)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  const n = Math.round((w * h) / 520);
  ctx.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const x = rand() * w, y = rand() * h;
    const len = (2 + rand() * 9) * (w / 1000);
    const a = rand() * Math.PI * 2, bend = (rand() - 0.5) * len;
    const dark = rand() < 0.62;
    ctx.strokeStyle = dark ? `rgba(110,88,58,${0.05 + rand() * 0.07})` : `rgba(255,255,255,${0.12 + rand() * 0.15})`;
    ctx.lineWidth = (0.4 + rand() * 0.9) * (w / 1600);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5 - Math.sin(a) * bend, y + Math.sin(a) * len * 0.5 + Math.cos(a) * bend, x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  const edge = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.56);
  edge.addColorStop(0, "rgba(0,0,0,0)");
  edge.addColorStop(1, "rgba(96,72,40,0.10)");
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);
}

// Small tileable-looking grain for the bump map.
export function fibreBump(size = 512) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  const rand = seeded(11);
  g.fillStyle = "#808080";
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < size * 14; i++) {
    const x = rand() * size, y = rand() * size, a = rand() * Math.PI, l = 2 + rand() * 7;
    g.strokeStyle = rand() < 0.5 ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.18)";
    g.lineWidth = 0.6 + rand();
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  return c;
}

export function buildCV(D, W) {
  const H = Math.round(W * 297 / 210);
  const k = W / 210; // px per mm
  const base = document.createElement("canvas");
  base.width = W; base.height = H;
  drawPaper(base.getContext("2d"), W, H);
  const comp = document.createElement("canvas");
  comp.width = W; comp.height = H;
  const ctx = comp.getContext("2d");
  ctx.drawImage(base, 0, 0);

  const ops = [];      // one entry per printed line, drawn in order (the print-in)
  const glyphs = [];   // letters that can leave the page
  const font = (size, weight = 400, style = "normal") => `${style} ${weight} ${(size * k).toFixed(1)}px ${SERIF}`;

  // Print one line. When group is set, every letter is recorded.
  function line(text, xmm, ymm, size, { weight = 400, style = "normal", color = INK, align = "left", group = null, key = null, track = 0 } = {}) {
    const f = font(size, weight, style);
    const styleKey = `${weight}|${style}|${size}`;
    ops.push(() => {
      ctx.font = f;
      ctx.fillStyle = color;
      ctx.textBaseline = "alphabetic";
      let x = xmm * k;
      const width = measure(text, f, track);
      if (align === "right") x -= width;
      if (track) {
        let cx = x;
        for (const ch of text) { ctx.fillText(ch, cx, ymm * k); cx += ctx.measureText(ch).width + track * k; }
      } else ctx.fillText(text, x, ymm * k);
    });
    if (group) {
      ctx.font = f;
      let x0 = xmm * k;
      if (align === "right") x0 -= measure(text, f, 0);
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (!ch.trim()) continue;
        const x = x0 + ctx.measureText(text.slice(0, i)).width;
        glyphs.push({
          ch, group, key, styleKey, font: f, px: size * k,
          x, base: ymm * k, adv: ctx.measureText(ch).width, order: glyphs.length
        });
      }
    }
  }
  function measure(text, f, track) {
    ctx.font = f;
    return ctx.measureText(text).width + (track ? track * k * (text.length - 1) : 0);
  }
  function wrap(text, maxMm, size, weight = 400, style = "normal") {
    ctx.font = font(size, weight, style);
    const words = text.split(/\s+/);
    const out = [];
    let cur = "";
    for (const w of words) {
      const t = cur ? cur + " " + w : w;
      if (ctx.measureText(t).width > maxMm * k && cur) { out.push(cur); cur = w; } else cur = t;
    }
    if (cur) out.push(cur);
    return out;
  }
  function rule(ymm, x0 = 18, x1 = 192, color = "rgba(20,22,28,0.55)", widthMm = 0.25) {
    ops.push(() => {
      ctx.strokeStyle = color;
      ctx.lineWidth = widthMm * k;
      ctx.beginPath();
      ctx.moveTo(x0 * k, ymm * k);
      ctx.lineTo(x1 * k, ymm * k);
      ctx.stroke();
    });
  }

  const P = D.person;
  const L = 18, R = 192, TW = R - L;

  line("CURRICULUM VITAE", L, 22, 2.6, { weight: 500, color: "rgba(20,22,28,0.6)", track: 0.9 });
  line(P.location, R, 22, 2.6, { weight: 400, color: "rgba(20,22,28,0.6)", align: "right" });
  line(P.name, L - 0.8, 41, 15.5, { weight: 600 });
  line(P.title, L, 51, 6, { weight: 400, style: "italic", color: ACCENT });
  line(P.company, L, 58.5, 3.4, { weight: 400, color: "rgba(20,22,28,0.72)" });
  rule(64);

  let y = 72;
  wrap(P.intro, TW, 4.1).forEach((t) => { line(t, L, y, 4.1, { group: "intro" }); y += 5.9; });

  // proof numbers, four columns
  y += 5;
  const colW = TW / 4;
  D.proof.forEach(([num, unit, label], i) => {
    const x = L + i * colW;
    line(num + (unit ? " " + unit : ""), x, y + 9, 10, { weight: 600, color: i === 0 ? ACCENT : INK });
    wrap(label, colW - 6, 2.8).slice(0, 3).forEach((t, j) => line(t, x, y + 15 + j * 3.8, 2.8, { color: "rgba(20,22,28,0.75)" }));
  });
  y += 33;
  rule(y);

  y += 9;
  line("SELECTED WORK", L, y, 2.6, { weight: 500, color: "rgba(20,22,28,0.6)", track: 0.9 });
  y += 8;
  const highlights = D.projects.filter((p) => p.highlight).sort((a, b) => a.highlight - b.highlight);
  highlights.forEach((p) => {
    line(p.name, L, y, 4.5, { weight: 600, group: "work", key: p.id });
    line(p.period, R, y, 2.9, { color: "rgba(20,22,28,0.65)", align: "right" });
    const s = wrap(p.summary, TW - 30, 3.1)[0];
    line(s, L, y + 4.6, 3.1, { color: "rgba(20,22,28,0.72)" });
    y += 11.2;
  });
  y += 1;
  rule(y);

  y += 9;
  line("SKILLS", L, y, 2.6, { weight: 500, color: "rgba(20,22,28,0.6)", track: 0.9 });
  y += 7.5;
  const labelW = 46;
  Object.entries(D.skills).forEach(([group, items]) => {
    line(group, L, y, 3.2, { weight: 600 });
    wrap(items.join(", "), TW - labelW, 3.2).forEach((t, j) => line(t, L + labelW, y + j * 4.6, 3.2, { group: "skills" }));
    y += 4.6 * wrap(items.join(", "), TW - labelW, 3.2).length + 1.6;
  });

  rule(276);
  const contact = [P.email, P.phone, P.linkedin.replace(/^https?:\/\/(www\.)?/, "")].join("   \u00b7   ");
  line(contact, L, 283, 2.9, { color: "rgba(20,22,28,0.75)" });

  /* glyph atlas: one cell per (style, letter) */
  const styles = new Map();
  glyphs.forEach((g) => {
    if (!styles.has(g.styleKey)) styles.set(g.styleKey, { font: g.font, px: g.px, chars: new Map() });
    styles.get(g.styleKey).chars.set(g.ch, null);
  });
  const maxPx = Math.max(...glyphs.map((g) => g.px));
  const cell = Math.ceil(maxPx * 1.6);
  const cellsNeeded = [...styles.values()].reduce((n, s) => n + s.chars.size, 0);
  let AW = 512;
  while (Math.floor(AW / cell) ** 2 < cellsNeeded) AW *= 2;
  const atlas = document.createElement("canvas");
  atlas.width = atlas.height = AW;
  const actx = atlas.getContext("2d");
  const cols = Math.floor(AW / cell);
  const padX = cell * CELL_PAD_X, baseY = cell * CELL_BASE_Y;
  let n = 0;
  actx.fillStyle = "#fff";
  actx.textBaseline = "alphabetic";
  styles.forEach((s) => {
    actx.font = s.font;
    s.chars.forEach((_, ch) => {
      const col = n % cols, row = Math.floor(n / cols);
      actx.fillText(ch, col * cell + padX, row * cell + baseY);
      s.chars.set(ch, [col * cell / AW, 1 - (row + 1) * cell / AW, (col + 1) * cell / AW, 1 - row * cell / AW]);
      n++;
    });
  });
  glyphs.forEach((g) => {
    g.uv = styles.get(g.styleKey).chars.get(g.ch);
    // centre of the atlas cell, placed so the atlas letter lands on the printed letter
    g.cx = g.x - padX + cell / 2;
    g.cy = g.base - baseY + cell / 2;
    g.u = g.cx / W;
    g.v = g.cy / H;
  });

  let printed = 0;
  return {
    canvas: comp, W, H, glyphs, atlas, cellPx: cell,
    get total() { return ops.length; },
    get printed() { return printed; },
    // print the next n lines; returns true when something was drawn
    printNext(count = 1) {
      let drew = false;
      while (count-- > 0 && printed < ops.length) { ops[printed++](); drew = true; }
      return drew;
    },
    printAll() { while (printed < ops.length) ops[printed++](); },
    reset() { ctx.drawImage(base, 0, 0); printed = 0; },
    // paint clean paper over letters that left the page
    erase(list) {
      list.forEach((g) => {
        const x = g.x - g.px * 0.08, y = g.base - g.px * 0.95, w = g.adv + g.px * 0.16, h = g.px * 1.25;
        ctx.drawImage(base, x, y, w, h, x, y, w, h);
      });
    }
  };
}
