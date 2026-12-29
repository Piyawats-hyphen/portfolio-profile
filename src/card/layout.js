/*
  The resume as a pop-up card: what is printed where, in millimetres from the top-left corner of A4.
  All text comes from data.js. See docs/card-storyboard.md for the folding rules.

  Each building is a strip of the sheet across the main crease. In its own drawing coordinates,
  x runs right from the building's centre and h runs up from its ground line (the floor fold).
  The strip covers h = 0 .. Hb + D:
    h 0 .. Hb          the front face (the box), where the sign is printed
    h Hb .. Hb + D     the top face, except for the roof shapes, which stay with the front face
  A roof shape is a polygon above h = Hb, no higher than Hb + D, whose base is narrower than
  the box, so the front face stays hinged to the top face at the sides.
*/
import { CREASE_MM, SHEET_W_MM, INK, ACCENT, MONO, wrap, measureMm } from "./print.js";

export const DEPTH = 30;                    // every building stands 30 mm in front of the wall
export const GROUND_MM = CREASE_MM + DEPTH; // the ground line (floor fold of every building)
const SOFT = "rgba(20,22,28,0.62)";
const FAINT = "rgba(20,22,28,0.38)";

/* ---------- small geometry helpers, in a building's own coordinates ---------- */
const arc = (cx, ch, r, a0, a1, n = 40) => {
  const out = [];
  for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; out.push([cx + Math.cos(a) * r, ch + Math.sin(a) * r]); }
  return out;
};
const DEG = Math.PI / 180;

// the six highlight buildings, left to right, in the order of data.js highlights
const SHAPES = {
  thoth: {
    W: 24, Hb: 34,
    roofs: [[
      [-9, 34], [-9, 40], [-6.5, 40], [-6.5, 52], [-4, 52], [-4, 55], [-1.6, 55],
      [-1.4, 57.5], [-0.4, 59.8], [1.4, 61.2], [3.2, 61.1], [5.4, 59.6], [8.6, 56.6], // the ibis beak
      [5.2, 58.4], [3.4, 59.2], [2.4, 58.2], [2, 55], [4, 55], [4, 52], [6.5, 52], [6.5, 40], [9, 40], [9, 34]
    ]],
    sign: [21.5, 31.5],
    draw(q) {
      // colonnade of the library
      q.line(-12, 1, 12, 1); q.line(-11, 2.2, 11, 2.2); q.line(-11, 18.6, 11, 18.6); q.line(-12, 19.8, 12, 19.8);
      [-8.4, -4.2, 4.2, 8.4].forEach((x) => { q.line(x - 0.9, 2.2, x - 0.9, 18.6); q.line(x + 0.9, 2.2, x + 0.9, 18.6); });
      q.poly([[-1.8, 2.2], [-1.8, 9.5], ...arc(0, 9.5, 1.8, 180 * DEG, 0, 16), [1.8, 2.2]], { close: false });
      // tower
      q.line(-6.5, 40, 6.5, 40); q.line(-4, 52, 4, 52);
      q.circle(0, 46, 2.3); q.line(0, 46, 0, 47.6); q.line(0, 46, 1.1, 46);
      [[-4.6, 42], [3.4, 42]].forEach(([x, h]) => q.rect(x, h, 1.2, 2.8));
      q.dot(3.1, 60.2, 0.45); // the ibis eye
    }
  },
  twin: {
    W: 30, Hb: 24,
    roofs: [
      [[-13, 24], [-13, 30], [-6.8, 25.6], [-6.8, 30], [-0.6, 25.6], [-0.6, 30], [5.6, 25.6], [5.6, 24]],
      [[8.4, 24], [8.4, 48.6], [7.8, 48.6], [7.8, 50], [12.6, 50], [12.6, 48.6], [12, 48.6], [12, 24]]
    ],
    sign: [13.2, 22],
    draw(q) {
      q.line(-15, 11.6, 15, 11.6);
      [[-11.5, -3], [3, 11.5]].forEach(([a, b]) => {
        q.rect(a, 0, b - a, 9.8);
        for (let x = a + 1.4; x < b - 0.5; x += 1.4) q.line(x, 0.4, x, 9.4, { alpha: 0.55 });
      });
      // glazing of the sawtooth roof, soot on the chimney
      [-13, -6.8, -0.6].forEach((x) => { q.line(x + 0.9, 25.2, x + 0.9, 29); q.line(x + 2, 24.6, x + 2, 28.3); });
      q.hatch(8.4, 44, 12, 48.6, 0.9);
      q.line(8.4, 30, 12, 30); q.line(8.4, 37, 12, 37);
    }
  },
  radar: {
    W: 24, Hb: 18,
    roofs: [[
      [-2.5, 18], [-2.5, 20.79],
      ...arc(0, 31.5, 11, (180 + 76.9) * DEG, -76.9 * DEG, 64),
      [2.5, 20.79], [2.5, 18]
    ]],
    sign: [3.2, 16.4],
    draw(q) {
      const cx = 0, ch = 31.5, r = 11;
      [0.38, 0.74].forEach((k) => q.ellipse(cx, ch, r * k, r));
      [-0.5, 0, 0.5].forEach((k) => { const w = r * Math.sqrt(1 - k * k); q.line(cx - w, ch + r * k, cx + w, ch + r * k); });
      q.poly(arc(cx + 1.5, ch - 8, 11.5, 150 * DEG, 52 * DEG, 30), { close: false, color: ACCENT, dash: [0.9, 0.7], width: 0.32 });
      q.dot(cx - 8.4, ch - 2.3, 0.55, ACCENT); q.dot(cx + 8.6, ch + 1.0, 0.55, ACCENT);
      q.line(-12, 1.2, 12, 1.2);
    }
  },
  sysight: {
    W: 26, Hb: 28,
    roofs: [[[-11, 28], [0, 37.6], [11, 28]]],
    sign: [15.6, 27.2],
    draw(q) {
      q.circle(0, 31.6, 1.8);
      q.line(-13, 14.6, 13, 14.6);
      [-5, 5].forEach((x) => { q.circle(x, 9, 3.8); q.circle(x, 9, 0.8, true); });
      q.line(-5, 12.8, 5, 12.8); q.line(-5, 5.2, 5, 5.2);
      q.fillRect(-3.2, 1.2, 6.4, 3.2, ACCENT, 0.85); // the printed dashboard comes out of the rollers
      q.line(-2.2, 2.2, 2.2, 2.2, { color: "#f4efe6", width: 0.3 }); q.line(-2.2, 3.2, 0.8, 3.2, { color: "#f4efe6", width: 0.3 });
    }
  },
  helpdesk: {
    W: 22, Hb: 26,
    roofs: [[
      [-6, 26], [-6, 29], [-7.6, 29], [-7.6, 44], [7.6, 44], [7.6, 29], [6, 29], [6, 26],
      [4.8, 26], [4.8, 29], [-4.8, 29], [-4.8, 26]
    ]],
    sign: [17.4, 24.8],
    draw(q) {
      // the calendar on the roof: "live in 3 days" (data.js: live on Azure in 3 days)
      q.fillRect(-7.6, 41, 15.2, 3, ACCENT, 0.9);
      q.circle(-3.6, 42.5, 0.55, true, "#f4efe6"); q.circle(3.6, 42.5, 0.55, true, "#f4efe6");
      q.text("LIVE IN", 0, 39, { size: 1.3, family: MONO, weight: 500, track: 0.12 });
      q.text("3", 0, 31.6, { size: 8.6, weight: 600 });
      q.text("DAYS", 0, 29.9, { size: 1.3, family: MONO, weight: 500, track: 0.12 });
      q.rect(-2, 0, 4, 8);
      [[-8.4, 3.4], [5.2, 3.4], [-8.4, 10], [5.2, 10]].forEach(([x, h]) => q.rect(x, h, 3.2, 4.2));
      q.line(-11, 15.6, 11, 15.6);
    }
  },
  modernize: {
    W: 28, Hb: 26,
    roofs: [
      [[-12.6, 26], [-6.7, 37.8], [-0.8, 26]],
      [[0.8, 26], [0.8, 41], [12.6, 41], [12.6, 26]]
    ],
    sign: [10.4, 25],
    draw(q) {
      q.line(0, 0, 0, 9.8);
      q.line(-14, 9.8, 14, 9.8);
      q.hatchBricks(-14, 0, 0, 9.8);
      q.poly([[-9.4, 1.8], [-9.4, 5.6], ...arc(-7.6, 5.6, 1.8, 180 * DEG, 0, 14), [-5.8, 1.8]]);
      q.rect(2.4, 1.4, 10, 7); q.line(5.7, 1.4, 5.7, 8.4); q.line(9.1, 1.4, 9.1, 8.4); q.line(2.4, 4.9, 12.4, 4.9);
      q.hatch(-12, 27.2, -1.4, 36, 1.1, 0.45, [[-12.6, 26], [-6.7, 37.8], [-0.8, 26]]);
      for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) q.rect(2.3 + c * 3.6, 29.2 + r * 5.4, 2.4, 3.6);
    }
  }
};
/*
  Place the six buildings across the sheet and return their full definitions.
  ids: highlight ids in data.js order. Missing shapes are skipped.
*/
export function buildBuildings(D) {
  const highlights = D.projects.filter((p) => p.highlight).sort((a, b) => a.highlight - b.highlight);
  const list = highlights.filter((p) => SHAPES[p.id]).map((p) => ({ id: p.id, name: p.name, ...SHAPES[p.id] }));
  const left = 12, right = SHEET_W_MM - 12;
  const total = list.reduce((s, b) => s + b.W, 0);
  const gap = (right - left - total) / Math.max(1, list.length - 1);
  let x = left;
  list.forEach((b) => {
    b.cx = x + b.W / 2;
    x += b.W + gap;
    b.D = DEPTH;
    b.e = Math.max(...b.roofs.flat().map(([, h]) => h)) - b.Hb;
    if (b.e > b.D + 1e-6) throw new Error(`${b.id}: roof ${b.e} mm is taller than the depth ${b.D} mm`);
    // the strip on the flat sheet, in mm
    b.strip = { x0: b.cx - b.W / 2, x1: b.cx + b.W / 2, y0: GROUND_MM - b.Hb - b.D, y1: GROUND_MM };
    b.signLines = fitSign(b);
  });
  return list;
}

// The name, set as large as it fits on the sign board: whole words, centred lines.
// Among sizes within 4% of the largest, the most even line lengths win (so "Plant 2 / digital twin",
// not "Plant / 2 digital twin").
function fitSign(b) {
  const [h0, h1] = b.sign;
  const pad = 1.3;
  const maxW = b.W - 2 * (1.5 + pad), maxH = h1 - h0 - 2 * pad;
  const words = b.name.split(/\s+/);
  const n = words.length;
  const cands = [];
  for (let mask = 0; mask < 1 << (n - 1); mask++) {
    const lines = [[words[0]]];
    for (let i = 1; i < n; i++) (mask & (1 << (i - 1)) ? lines.push([words[i]]) : lines[lines.length - 1].push(words[i]));
    if (lines.length > 4) continue;
    const texts = lines.map((l) => l.join(" "));
    const w1 = texts.map((t) => measureMm(t, 1, 600)); // widths at 1 mm type
    const size = Math.min(4.4, maxW / Math.max(...w1), maxH / (0.74 + (texts.length - 1) * 1.12));
    const wMax = Math.max(...w1);
    const ragged = w1.reduce((s, w) => s + ((wMax - w) / wMax) ** 2, 0) / texts.length;
    // a line that is only a short token ("2", "AI") reads badly
    const orphan = texts.some((t) => t.length <= 2) ? 0.5 : 0;
    cands.push({ size, lead: size * 1.12, lines: texts, score: ragged + orphan + texts.length * 0.02 });
  }
  const top = Math.max(...cands.map((c) => c.size));
  const near = cands.filter((c) => c.size >= top * 0.96);
  near.sort((a, b) => a.score - b.score || b.size - a.size);
  return near[0];
}

/* ---------- the guide: a small paper figure printed at the start of the route ---------- */
export const GUIDE = { x: 17.5, feet: GROUND_MM + 13.4, h: 12.6 };

// the watermark sun in the wall (card.js), upper right, and the portrait printed inside it: in
// front light a round resume photo; with the lamp behind the wall, the thin paper around it glows
export const SUN = { x: 168, y: 33, r: 12.5 };
export const PORTRAIT_R = 10.4;

// outline of the figure in its own coordinates: x right of centre, h up from the feet
export function guideOutline() {
  const hh = GUIDE.h;
  return [
    [-1.9, 0], [-1.6, 4.8], [-2.6, 4.9], [-3.4, 8.2], [-2.6, 9.4], [-1.0, 9.6],
    ...arc(0, hh - 1.75, 1.75, 240 * DEG, -60 * DEG, 30), // the head, over the top
    [1.0, 9.6], [2.6, 9.4], [3.4, 8.2], [2.6, 4.9], [1.6, 4.8], [1.9, 0], [0.5, 0], [0.2, 4.2], [-0.2, 4.2], [-0.5, 0]
  ];
}

/* ---------- the printed resume: a list of operations, top to bottom ---------- */
/*
  Each op is { y0, y1, draw(p) } where p is a pen from print.js. The print-in runs them in order.
  The building drawings are ops too, so a building is printed with the rest of its line.
*/
export function buildPrint(D, buildings, { photo = null } = {}) {
  const P = D.person;
  const L = 18, R = 192, TW = R - L;
  const ops = [];
  const add = (y0, y1, draw) => ops.push({ y0, y1, draw });

  add(10, 15, (p) => {
    p.text("RESUME", L, 13.5, { size: 2.4, weight: 500, color: SOFT, track: 0.85 });
    p.text(P.location, R, 13.5, { size: 2.4, color: SOFT, align: "right" });
  });
  add(19, 34, (p) => p.text(P.name, L - 0.8, 31, { size: 13.6, weight: 600 }));
  if (photo) add(SUN.y - PORTRAIT_R - 0.5, SUN.y + PORTRAIT_R + 0.5, (p) => p.photo(photo, SUN.x, SUN.y, PORTRAIT_R));
  add(35, 42, (p) => p.text(P.title, L, 40.2, { size: 5.3, style: "italic", color: ACCENT }));
  add(43, 51, (p) => {
    p.text(P.company, L, 46.6, { size: 3.1, color: "rgba(20,22,28,0.72)" });
    p.line(L, 50.6, R, 50.6, { color: "rgba(20,22,28,0.55)", width: 0.22 });
  });
  let y = 57.6;
  wrap(P.intro, TW, 3.6).forEach((t) => { const yy = y; add(yy - 3.4, yy + 1, (p) => p.text(t, L, yy, { size: 3.6 })); y += 5.25; });

  // the record: four numbers
  y += 3.6;
  const colW = TW / 4;
  const yNum = y + 5.6;
  D.proof.forEach(([num, unit, label], i) => {
    const x = L + i * colW;
    add(yNum - 7, yNum + 13, (p) => {
      p.text(num + (unit ? " " + unit : ""), x, yNum, { size: 8.2, weight: 600, color: i === 0 ? ACCENT : INK });
      wrap(label, colW - 6, 2.45).slice(0, 3).forEach((t, j) => p.text(t, x, yNum + 4.4 + j * 3.3, { size: 2.45, color: "rgba(20,22,28,0.75)" }));
    });
  });
  const yRule = yNum + 4.4 + 3 * 3.3 + 1.6;
  add(yRule - 1, yRule + 8, (p) => {
    p.line(L, yRule, R, yRule, { color: "rgba(20,22,28,0.55)", width: 0.22 });
    p.text("SELECTED WORK", L, yRule + 6.8, { size: 2.4, weight: 500, color: SOFT, track: 0.85 });
  });

  // the six buildings (drawings with their signs), then the ground line under them
  buildings.forEach((b) => add(b.strip.y0, b.strip.y1, (p) => drawBuilding(p, b)));
  add(GROUND_MM - 1, GROUND_MM + 1, (p) => p.line(6, GROUND_MM, SHEET_W_MM - 6, GROUND_MM, { color: INK, width: 0.3, alpha: 0.8 }));

  // the route along the street, and the guide at its start
  const yRoute = GROUND_MM + 9.2;
  add(yRoute - 14, yRoute + 6, (p) => {
    drawGuide(p);
    p.line(GUIDE.x + 4.5, yRoute, SHEET_W_MM - 10, yRoute, { color: INK, width: 0.42, dash: [0.01, 1.6], alpha: 0.7 });
  });

  // more work: the other projects, each a small house on the bank of an ink river
  const others = D.projects.filter((p) => !p.highlight).sort((a, b) => b.start.localeCompare(a.start));
  const yRiver = GROUND_MM + 24;
  add(yRiver - 9, yRiver + 4, (p) => {
    p.text("MORE WORK", L, yRiver - 5.6, { size: 2.4, weight: 500, color: SOFT, track: 0.85 });
    drawRiver(p, 6, SHEET_W_MM - 6, yRiver);
  });
  const hx0 = 10, hx1 = SHEET_W_MM - 10, step = (hx1 - hx0) / others.length;
  const houses = others.map((pr, i) => ({ id: pr.id, name: pr.name, num: String(buildings.length + i + 1).padStart(2, "0"), x: hx0 + step * (i + 0.5), base: yRiver + 15.6 }));
  houses.forEach((hs) => add(hs.base - 10, hs.base + 9, (p) => drawHouse(p, hs, step - 1.6)));

  // skills: each one in its own printed tag, with space around it, so they read one at a time.
  // Tags that do not fit the column carry on in a second row under the first.
  const ySk = yRiver + 30.5;
  add(ySk - 2, ySk + 6, (p) => {
    p.line(L, ySk - 1.2, R, ySk - 1.2, { color: "rgba(20,22,28,0.55)", width: 0.22 });
    p.text("SKILLS", L, ySk + 4.8, { size: 2.4, weight: 500, color: SOFT, track: 0.85 });
  });
  const SK = 2.7, TAG_H = 4.1, PAD = 1.3, GAP = 1.5, ROW = 4.9, colX = L + 40;
  let ys = ySk + 8;                       // top of the next row of tags
  Object.entries(D.skills).forEach(([group, items]) => {
    const rows = [[]];
    let x = 0;
    items.forEach((s) => {
      const w = measureMm(s, SK) + 2 * PAD;
      if (x > 0 && x + w > R - colX) { rows.push([]); x = 0; }
      rows[rows.length - 1].push({ s, x, w });
      x += w + GAP;
    });
    const top = ys;
    add(top - 0.5, top + (rows.length - 1) * ROW + TAG_H + 0.5, (p) => {
      p.text(group, L, top + 3.0, { size: SK, weight: 600 });
      rows.forEach((row, r) => row.forEach((t) => {
        p.box(colX + t.x, top + r * ROW, t.w, TAG_H, { r: 0.9, width: 0.2, color: "rgba(20,22,28,0.5)", fill: "rgba(20,22,28,0.035)" });
        p.text(t.s, colX + t.x + PAD, top + r * ROW + 3.0, { size: SK });
      }));
    });
    ys += (rows.length - 1) * ROW + TAG_H + 1.7;
  });

  // contact
  const yC = Math.min(292, Math.max(286.6, ys + 6.5));
  add(yC - 6, yC + 2, (p) => {
    p.line(L, yC - 5.6, R, yC - 5.6, { color: "rgba(20,22,28,0.55)", width: 0.22 });
    const contact = [P.email, P.phone, P.linkedin.replace(/^https?:\/\/(www\.)?/, "")].join("   \u00b7   ");
    p.text(contact, L, yC, { size: 2.7, color: "rgba(20,22,28,0.75)" });
  });
  return { ops, houses, yRoute, yRiver };
}

/* ---------- drawing pieces with the pen ---------- */
// a pen in a building's own coordinates (x from the centre, h up from the ground line)
function local(p, cx, base) {
  const X = (x) => cx + x, Y = (h) => base - h;
  const q = {
    line(x0, h0, x1, h1, o = {}) { p.line(X(x0), Y(h0), X(x1), Y(h1), { width: 0.22, alpha: 0.85, ...o }); },
    poly(pts, { close = true, color = INK, width = 0.22, dash = null, alpha = 0.85, fill = null } = {}) {
      const g = p.g;
      g.save();
      g.globalAlpha = alpha;
      if (dash) g.setLineDash(dash.map((d) => d * p.k));
      p.path((d) => { pts.forEach(([x, h], i) => (i ? d.lineTo(X(x), Y(h)) : d.moveTo(X(x), Y(h)))); if (close) d.close(); });
      if (fill) { g.fillStyle = fill; g.fill(); }
      g.strokeStyle = color; g.lineWidth = Math.max(0.6, width * p.k); g.lineJoin = "round"; g.lineCap = "round";
      g.stroke();
      g.restore();
    },
    rect(x, h, w, hh, o) { q.poly([[x, h], [x + w, h], [x + w, h + hh], [x, h + hh]], o); },
    fillRect(x, h, w, hh, color, alpha = 1) { const g = p.g; g.save(); g.globalAlpha = alpha; g.fillStyle = color; g.fillRect(p.X(X(x)), p.Y(Y(h + hh)), w * p.k, hh * p.k); g.restore(); },
    circle(x, h, r, fill = false, color = INK) {
      const g = p.g; g.save(); g.globalAlpha = 0.85;
      p.path((d) => d.arc(X(x), Y(h), r, 0, Math.PI * 2));
      if (fill) { g.fillStyle = color; g.fill(); } else { g.strokeStyle = color; g.lineWidth = Math.max(0.6, 0.22 * p.k); g.stroke(); }
      g.restore();
    },
    dot(x, h, r, color = INK) { q.circle(x, h, r, true, color); },
    ellipse(x, h, rx, rh) {
      const g = p.g; g.save(); g.globalAlpha = 0.85;
      p.path((d) => d.ellipse(X(x), Y(h), rx, rh, 0, 0, Math.PI * 2));
      g.strokeStyle = INK; g.lineWidth = Math.max(0.6, 0.2 * p.k); g.stroke(); g.restore();
    },
    text(str, x, h, o = {}) { if ((o.size || 3) < 0.1) return; p.text(str, X(x), Y(h), { align: "center", ...o }); },
    // diagonal hatching inside a box, optionally clipped to a polygon
    hatch(x0, h0, x1, h1, step, slope = 0.6, clip = null) {
      const g = p.g;
      g.save();
      if (clip) { p.path((d) => { clip.forEach(([x, h], i) => (i ? d.lineTo(X(x), Y(h)) : d.moveTo(X(x), Y(h)))); d.close(); }); g.clip(); }
      p.path((d) => d.rect(X(x0), Y(h1), x1 - x0, h1 - h0));
      g.clip();
      g.strokeStyle = INK; g.globalAlpha = 0.5; g.lineWidth = Math.max(0.6, 0.16 * p.k);
      p.path((d) => { for (let x = x0 - (h1 - h0); x < x1; x += step) { d.moveTo(X(x), Y(h0)); d.lineTo(X(x + (h1 - h0) * slope), Y(h1)); } });
      g.stroke();
      g.restore();
    },
    hatchBricks(x0, h0, x1, h1) {
      const g = p.g; g.save();
      p.path((d) => d.rect(X(x0), Y(h1), x1 - x0, h1 - h0)); g.clip();
      g.strokeStyle = INK; g.globalAlpha = 0.42; g.lineWidth = Math.max(0.6, 0.14 * p.k);
      p.path((d) => {
        let row = 0;
        for (let h = h0 + 1.3; h < h1; h += 1.3, row++) {
          d.moveTo(X(x0), Y(h)); d.lineTo(X(x1), Y(h));
          for (let x = x0 + (row % 2 ? 1.4 : 0); x < x1; x += 2.8) { d.moveTo(X(x), Y(h)); d.lineTo(X(x), Y(h - 1.3)); }
        }
      });
      g.stroke(); g.restore();
    }
  };
  return q;
}

export function drawBuilding(p, b) {
  if (!p.sees(b.strip.x0 - 1, b.strip.y0 - 1, b.strip.x1 + 1, b.strip.y1 + 1)) return;
  const q = local(p, b.cx, GROUND_MM);
  const outline = buildingOutline(b);
  // the outline of the standing shape: the box and its roofs as one line
  outline.forEach((pts) => q.poly(pts, { width: 0.3, alpha: 0.9 }));
  b.draw(q, p);
  // the sign board and the name
  const [h0, h1] = b.sign;
  const x0 = -b.W / 2 + 1.5, x1 = b.W / 2 - 1.5;
  q.rect(x0, h0, x1 - x0, h1 - h0, { width: 0.26, alpha: 0.9, fill: "rgba(255,252,244,0.55)" });
  q.rect(x0 + 0.55, h0 + 0.55, x1 - x0 - 1.1, h1 - h0 - 1.1, { width: 0.12, alpha: 0.6 });
  const s = b.signLines;
  if (!s) return;
  const blockH = s.size * 0.74 + (s.lines.length - 1) * s.lead;
  const top = (h0 + h1) / 2 + blockH / 2; // cap height of the first line
  s.lines.forEach((t, i) => q.text(t, 0, top - s.size * 0.74 - i * s.lead, { size: s.size, weight: 600 }));
}

// The visible outline of a building: the box with each roof joined on (polygons, building coords).
export function buildingOutline(b) {
  const hw = b.W / 2;
  const roofs = b.roofs.slice().sort((r1, r2) => r1[0][0] - r2[0][0]);
  const pts = [[-hw, 0], [-hw, b.Hb]];
  roofs.forEach((r) => r.forEach((pt) => pts.push(pt)));
  pts.push([hw, b.Hb], [hw, 0]);
  return [pts];
}

function drawGuide(p) {
  const q = local(p, GUIDE.x, GUIDE.feet);
  const o = guideOutline();
  q.poly(o, { width: 0.24, alpha: 0.9, fill: "rgba(255,252,244,0.4)" });
  // jacket, scarf (the one red thing), a satchel strap
  q.line(-1.6, 4.8, 1.6, 4.8, { alpha: 0.5 });
  q.poly([[-1.1, 9.3], [0, 8.4], [1.1, 9.3]], { close: false, color: ACCENT, width: 0.5, alpha: 0.95 });
  q.line(0.4, 8.6, 1.8, 6.4, { color: ACCENT, width: 0.4, alpha: 0.95 });
  q.line(-2.3, 9.0, 2.0, 5.2, { alpha: 0.55 });
  q.dot(-0.55, GUIDE.h - 1.6, 0.18); q.dot(0.55, GUIDE.h - 1.6, 0.18);
}

function drawRiver(p, x0, x1, y) {
  const g = p.g;
  g.save();
  const wave = (x, k) => y + Math.sin(x * 0.11) * 0.9 + Math.sin(x * 0.037 + 1.3) * 1.3 + k;
  const bankA = (x) => wave(x, -3.1) + Math.sin(x * 0.53) * 0.18;
  const bankB = (x) => wave(x, 3.1) + Math.sin(x * 0.07) * 0.5 + Math.sin(x * 0.61 + 2) * 0.16;
  p.path((d) => {
    for (let x = x0; x <= x1; x += 0.8) (x === x0 ? d.moveTo(x, bankA(x)) : d.lineTo(x, bankA(x)));
    for (let x = x1; x >= x0; x -= 0.8) d.lineTo(x, bankB(x));
    d.close();
  });
  // ink pooled a little darker towards the far bank, like a brush stroke
  const gr = g.createLinearGradient(0, p.Y(y - 4), 0, p.Y(y + 4));
  gr.addColorStop(0, "rgba(16,18,26,0.9)");
  gr.addColorStop(1, "rgba(24,28,40,0.74)");
  g.fillStyle = gr;
  g.fill();
  // ripples: short soft curves, never in a row
  const rand = (i) => { const s = Math.sin(i * 12.9898) * 43758.5453; return s - Math.floor(s); };
  g.strokeStyle = "rgba(244,239,230,0.32)"; g.lineWidth = Math.max(0.6, 0.16 * p.k); g.lineCap = "round";
  p.path((d) => {
    for (let i = 0; i < 46; i++) {
      const x = x0 + 4 + rand(i) * (x1 - x0 - 10), off = (rand(i + 99) - 0.5) * 3.6, l = 1.6 + rand(i + 7) * 3;
      const yy = wave(x, off);
      d.moveTo(x, yy); d.quad(x + l / 2, yy - 0.45, x + l, yy);
    }
  });
  g.stroke();
  g.restore();
}

// a house of MORE WORK, in its own coordinates: x right of its centre, h up from its base line.
// The drawing and the knife cut that lets it stand up share this outline.
export const HOUSE = { w: 8.6, wall: 5.4, roof: 3.6 };
export function houseOutline() {
  const hw = HOUSE.w / 2 + 0.12, wall = HOUSE.wall + 0.08, top = HOUSE.wall + HOUSE.roof + 0.17;
  return [[-hw, 0], [-hw, wall], [0, top], [hw, wall], [hw, 0]];
}

function drawHouse(p, hs, cellW) {
  const q = local(p, hs.x, hs.base);
  const { w, wall, roof } = HOUSE;
  q.poly([[-w / 2, 0], [-w / 2, wall], [0, wall + roof], [w / 2, wall], [w / 2, 0]], { width: 0.24, alpha: 0.9, fill: "rgba(255,252,244,0.5)" });
  q.rect(-1, 0, 2, 3.2, { width: 0.18 });
  q.text(hs.num, 0, wall - 1.4, { size: 1.9, weight: 600, family: MONO, color: ACCENT });
  const lines = wrap(hs.name, cellW, 1.8).slice(0, 3);
  lines.forEach((t, i) => p.text(t, hs.x, hs.base + 3.2 + i * 2.25, { size: 1.8, align: "center", color: "rgba(20,22,28,0.82)" }));
}
