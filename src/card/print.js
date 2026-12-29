/*
  Paper and ink for the pop-up card, drawn in millimetres so that any part of the sheet can be
  drawn into its own canvas at any resolution, and still match the rest of the sheet exactly.

  Why: the six building fronts are seen close up, so they get their own sharp canvases.
  The wall and the floor use one canvas each at a lower resolution. Because the paper (colour,
  mottling, fibres) and the ink are defined in sheet millimetres, the pieces line up when the
  card lies flat, and the cut between them is the only thing you see.

  A region is { x0, y0, x1, y1 } in mm, measured from the top-left corner of the A4 sheet.
  A canvas for a region at k px/mm maps a sheet point (X, Y) to ((X - x0) * k, (Y - y0) * k).
*/

export const SHEET_W_MM = 210;
export const SHEET_H_MM = 297;
export const CREASE_MM = 148.5;
export const PAPER_HEX = "#f4efe6";
export const INK = "#14161c";
export const ACCENT = "#c8462c";
export const SERIF = '"Fraunces", Georgia, serif';
export const MONO = '"JetBrains Mono", ui-monospace, monospace';

export function seeded(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- the paper: one fixed set of blobs and fibres for the whole sheet ---------- */
let FIELD = null;
function field() {
  if (FIELD) return FIELD;
  const rand = seeded(3);
  const blobs = [];
  for (let i = 0; i < 26; i++) {
    blobs.push({
      x: rand() * SHEET_W_MM, y: rand() * SHEET_H_MM, r: (0.15 + rand() * 0.35) * SHEET_W_MM,
      dark: rand() < 0.5
    });
  }
  // about 0.18 fibres per square mm, 0.4 to 2.3 mm long
  const n = Math.round(SHEET_W_MM * SHEET_H_MM * 0.18);
  const fibres = new Float32Array(n * 7);
  for (let i = 0; i < n; i++) {
    const len = 0.4 + rand() * 1.9;
    fibres.set([
      rand() * SHEET_W_MM, rand() * SHEET_H_MM, len, rand() * Math.PI * 2, (rand() - 0.5) * len,
      rand() < 0.62 ? -(0.05 + rand() * 0.07) : (0.12 + rand() * 0.15), // <0 dark, >0 light (alpha)
      0.05 + rand() * 0.11 // width, mm
    ], i * 7);
  }
  FIELD = { blobs, fibres, n };
  return FIELD;
}

// Paint the paper of `region` into g at k px/mm. The canvas must be (x1-x0)*k by (y1-y0)*k.
export function drawPaper(g, region, k) {
  const { x0, y0, x1, y1 } = region;
  const W = (x1 - x0) * k, H = (y1 - y0) * k;
  const F = field();
  g.save();
  g.fillStyle = PAPER_HEX;
  g.fillRect(0, 0, W, H);
  for (const b of F.blobs) {
    const cx = (b.x - x0) * k, cy = (b.y - y0) * k, r = b.r * k;
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, b.dark ? "rgba(120,96,60,0.035)" : "rgba(255,255,250,0.05)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  }
  g.lineCap = "round";
  const f = F.fibres;
  for (let i = 0; i < F.n; i++) {
    const o = i * 7, x = f[o], y = f[o + 1], len = f[o + 2];
    if (x < x0 - len || x > x1 + len || y < y0 - len || y > y1 + len) continue;
    const a = f[o + 3], bend = f[o + 4], al = f[o + 5], w = f[o + 6];
    g.strokeStyle = al < 0 ? `rgba(110,88,58,${-al})` : `rgba(255,255,255,${al})`;
    g.lineWidth = Math.max(0.6, w * k * 0.5);
    const px = (x - x0) * k, py = (y - y0) * k, ca = Math.cos(a), sa = Math.sin(a);
    g.beginPath();
    g.moveTo(px, py);
    g.quadraticCurveTo(
      px + (ca * len * 0.5 - sa * bend) * k, py + (sa * len * 0.5 + ca * bend) * k,
      px + ca * len * k, py + sa * len * k
    );
    g.stroke();
  }
  // the edges of a sheet are a little darker
  const cx = (SHEET_W_MM / 2 - x0) * k, cy = (SHEET_H_MM / 2 - y0) * k;
  const edge = g.createRadialGradient(cx, cy, 0.45 * SHEET_W_MM * k, cx, cy, Math.hypot(SHEET_W_MM, SHEET_H_MM) * 0.56 * k);
  edge.addColorStop(0, "rgba(0,0,0,0)");
  edge.addColorStop(1, "rgba(96,72,40,0.10)");
  g.fillStyle = edge;
  g.fillRect(0, 0, W, H);
  g.restore();
}

/* ---------- canvases for regions ---------- */
export function regionCanvas(region, k) {
  const c = document.createElement("canvas");
  c.width = Math.max(4, Math.round((region.x1 - region.x0) * k));
  c.height = Math.max(4, Math.round((region.y1 - region.y0) * k));
  return c;
}

// The pen: drawing helpers that take sheet millimetres. One pen per canvas.
export function pen(g, region, k) {
  const X = (mm) => (mm - region.x0) * k;
  const Y = (mm) => (mm - region.y0) * k;
  return {
    g, k, X, Y, region,
    font(size, weight = 400, style = "normal", family = SERIF) { g.font = `${style} ${weight} ${(size * k).toFixed(2)}px ${family}`; },
    // true when the box (mm) touches this canvas; ops skip work outside it
    sees(x0, y0, x1, y1) { return x1 >= region.x0 && x0 <= region.x1 && y1 >= region.y0 && y0 <= region.y1; },
    text(str, x, y, { size = 3, weight = 400, style = "normal", color = INK, align = "left", track = 0, family = SERIF } = {}) {
      this.font(size, weight, style, family);
      g.fillStyle = color;
      g.textBaseline = "alphabetic";
      g.textAlign = "left";
      let w = g.measureText(str).width + (track ? track * k * (str.length - 1) : 0);
      let px = X(x);
      if (align === "right") px -= w;
      else if (align === "center") px -= w / 2;
      if (!track) { g.fillText(str, px, Y(y)); return w / k; }
      for (const ch of str) { g.fillText(ch, px, Y(y)); px += g.measureText(ch).width + track * k; }
      return w / k;
    },
    line(x0, y0, x1, y1, { color = INK, width = 0.25, dash = null, alpha = 1 } = {}) {
      g.save();
      g.globalAlpha = alpha;
      g.strokeStyle = color; g.lineWidth = Math.max(0.6, width * k); g.lineCap = "round";
      if (dash) g.setLineDash(dash.map((d) => d * k));
      g.beginPath(); g.moveTo(X(x0), Y(y0)); g.lineTo(X(x1), Y(y1)); g.stroke();
      g.restore();
    },
    // a path given in mm: fn receives (moveTo, lineTo, quad, arc) that take mm
    path(fn) {
      g.beginPath();
      fn({
        moveTo: (x, y) => g.moveTo(X(x), Y(y)),
        lineTo: (x, y) => g.lineTo(X(x), Y(y)),
        quad: (cx, cy, x, y) => g.quadraticCurveTo(X(cx), Y(cy), X(x), Y(y)),
        bezier: (ax, ay, bx, by, x, y) => g.bezierCurveTo(X(ax), Y(ay), X(bx), Y(by), X(x), Y(y)),
        arc: (x, y, r, a0, a1, ccw) => g.arc(X(x), Y(y), r * k, a0, a1, ccw),
        ellipse: (x, y, rx, ry, rot, a0, a1) => g.ellipse(X(x), Y(y), rx * k, ry * k, rot, a0, a1),
        rect: (x, y, w, h) => g.rect(X(x), Y(y), w * k, h * k),
        close: () => g.closePath()
      });
    },
    measure(str, size, weight = 400, style = "normal", family = SERIF) {
      this.font(size, weight, style, family);
      return g.measureText(str).width / k;
    },
    // a box with rounded corners, in mm: outlined, and filled if asked
    box(x, y, w, h, { r = 0.8, color = INK, width = 0.2, fill = null } = {}) {
      g.save();
      g.beginPath();
      g.roundRect(X(x), Y(y), w * k, h * k, r * k);
      if (fill) { g.fillStyle = fill; g.fill(); }
      g.strokeStyle = color; g.lineWidth = Math.max(0.6, width * k);
      g.stroke();
      g.restore();
    },
    // a photograph printed on the paper: cut to a circle, its ink multiplied into the paper so the
    // paper's own grain shows through, with a fine ink ring around it
    photo(img, cx, cy, r, { ring = 0.22 } = {}) {
      const s = (2 * r * k) / Math.min(img.naturalWidth, img.naturalHeight);
      const w = img.naturalWidth * s, h = img.naturalHeight * s;
      g.save();
      g.beginPath(); g.arc(X(cx), Y(cy), r * k, 0, Math.PI * 2); g.clip();
      g.globalCompositeOperation = "multiply";
      g.globalAlpha = 0.94;
      g.drawImage(img, X(cx) - w / 2, Y(cy) - h / 2, w, h);
      g.restore();
      g.save();
      g.strokeStyle = INK; g.globalAlpha = 0.75; g.lineWidth = Math.max(0.6, ring * k);
      g.beginPath(); g.arc(X(cx), Y(cy), r * k, 0, Math.PI * 2); g.stroke();
      g.restore();
    }
  };
}

// Word-wrap `text` to lines no wider than maxMm, measured with a throwaway canvas.
const measurer = document.createElement("canvas").getContext("2d");
export function wrap(text, maxMm, size, weight = 400, style = "normal", family = SERIF) {
  const k = 20;
  measurer.font = `${style} ${weight} ${size * k}px ${family}`;
  const words = text.split(/\s+/);
  const out = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (measurer.measureText(t).width / k > maxMm && cur) { out.push(cur); cur = w; } else cur = t;
  }
  if (cur) out.push(cur);
  return out;
}
export function measureMm(text, size, weight = 400, style = "normal", family = SERIF) {
  const k = 20;
  measurer.font = `${style} ${weight} ${size * k}px ${family}`;
  return measurer.measureText(text).width / k;
}
