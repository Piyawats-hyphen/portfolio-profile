/*
  Paper cut-outs drawn on a 2D canvas: shape (a path) filled with paper fibre, an ink outline,
  and ink details inside. No Three.js here, so the Quick view can draw the same buildings
  as the paper world without loading the 3D code.

  The six buildings are the six highlight projects, each shaped after what the project does:
    thoth      a library tower with an ibis finial (the AI assistant over company documents)
    twin       a steel mill shed with a chimney (the Plant 2 digital twin)
    radar      a globe on a plinth (the supply chain digital twin with shipping lanes)
    sysight    a printing press (dashboards printed on demand)
    helpdesk   a small office with a 3-day calendar on the roof ("live on Azure in 3 days")
    modernize  half an old house, half a new one (legacy systems rebuilt)
*/
import { drawPaper, INK, ACCENT } from "./cv.js";

export function hatch(g, x0, y0, x1, y1, step, slope = 0.6) {
  g.beginPath();
  for (let x = x0 - (y1 - y0); x < x1; x += step) {
    g.moveTo(x, y1);
    g.lineTo(x + (y1 - y0) * slope, y0);
  }
  g.stroke();
}

// w, h in pixels. fill: a colour, or a function(g, w, h) painting over the paper inside the shape.
export function cutoutCanvas(w, h, shape, details, { fill = null, seed = 1 } = {}) {
  w = Math.max(8, Math.round(w)); h = Math.max(8, Math.round(h));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  const paper = document.createElement("canvas");
  paper.width = w; paper.height = h;
  drawPaper(paper.getContext("2d"), w, h, seed);
  g.save();
  g.beginPath(); shape(g, w, h); g.closePath(); g.clip();
  g.drawImage(paper, 0, 0);
  if (typeof fill === "function") fill(g, w, h);
  else if (fill) { g.fillStyle = fill; g.fillRect(0, 0, w, h); }
  g.restore();
  g.save();
  g.beginPath(); shape(g, w, h); g.closePath();
  g.strokeStyle = INK; g.lineWidth = Math.max(2, w / 260); g.lineJoin = "round"; g.globalAlpha = 0.85;
  g.stroke();
  g.restore();
  if (details) {
    g.save();
    g.beginPath(); shape(g, w, h); g.closePath(); g.clip();
    g.strokeStyle = INK; g.fillStyle = INK;
    g.lineWidth = Math.max(1.5, w / 380); g.lineCap = "round"; g.globalAlpha = 0.7;
    details(g, w, h);
    g.restore();
  }
  return c;
}

export const BUILDINGS = {
  thoth: {
    w: 0.3, h: 0.66,
    shape(g, w, h) {
      const t = h * 0.12;
      g.moveTo(w * 0.12, h);
      g.lineTo(w * 0.12, h * 0.32);
      g.lineTo(w * 0.2, h * 0.32);
      g.lineTo(w * 0.2, h * 0.2);
      g.lineTo(w * 0.36, h * 0.2);
      g.lineTo(w * 0.36, t + h * 0.02);
      g.quadraticCurveTo(w * 0.5, t - h * 0.04, w * 0.52, t * 0.55);
      g.quadraticCurveTo(w * 0.7, t * 0.35, w * 0.9, t * 0.75); // the beak
      g.quadraticCurveTo(w * 0.68, t * 0.75, w * 0.62, t + h * 0.02);
      g.lineTo(w * 0.64, h * 0.2);
      g.lineTo(w * 0.8, h * 0.2);
      g.lineTo(w * 0.8, h * 0.32);
      g.lineTo(w * 0.88, h * 0.32);
      g.lineTo(w * 0.88, h);
    },
    details(g, w, h) {
      for (let i = 0; i < 5; i++) { const x = w * (0.2 + i * 0.15); g.beginPath(); g.moveTo(x, h * 0.36); g.lineTo(x, h * 0.98); g.stroke(); }
      g.beginPath(); g.arc(w * 0.5, h * 0.27, w * 0.06, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.moveTo(w * 0.12, h * 0.36); g.lineTo(w * 0.88, h * 0.36); g.stroke();
    },
    sign: { x0: 0.13, x1: 0.87, y0: 0.44, y1: 0.74 }
  },
  twin: {
    w: 0.48, h: 0.34,
    shape(g, w, h) {
      g.moveTo(0, h);
      g.lineTo(0, h * 0.42);
      for (let i = 0; i < 4; i++) { const x = (w * 0.78 / 4) * i; g.lineTo(x + w * 0.195, h * 0.18); g.lineTo(x + w * 0.195, h * 0.42); }
      g.lineTo(w * 0.84, h * 0.42);
      g.lineTo(w * 0.84, 0);
      g.lineTo(w * 0.94, 0);
      g.lineTo(w * 0.94, h * 0.42);
      g.lineTo(w, h * 0.42);
      g.lineTo(w, h);
    },
    details(g, w, h) {
      hatch(g, w * 0.84, h * 0.02, w * 0.94, h * 0.4, w * 0.02, 0.4);
      g.beginPath(); g.moveTo(0, h * 0.5); g.lineTo(w, h * 0.5); g.stroke();
    },
    sign: { x0: 0.05, x1: 0.95, y0: 0.58, y1: 0.93 }
  },
  radar: {
    w: 0.36, h: 0.4,
    shape(g, w, h) {
      g.moveTo(w * 0.18, h);
      g.lineTo(w * 0.18, h * 0.78);
      g.lineTo(w * 0.32, h * 0.78);
      g.lineTo(w * 0.36, h * 0.74);
      g.arc(w * 0.5, h * 0.42, w * 0.38, Math.PI * 0.62, Math.PI * 2.38);
      g.lineTo(w * 0.68, h * 0.78);
      g.lineTo(w * 0.82, h * 0.78);
      g.lineTo(w * 0.82, h);
    },
    details(g, w, h) {
      const cx = w * 0.5, cy = h * 0.42, r = w * 0.38;
      [0.35, 0.7].forEach((k) => { g.beginPath(); g.ellipse(cx, cy, r * k, r, 0, 0, Math.PI * 2); g.stroke(); });
      [-0.5, 0, 0.5].forEach((k) => { g.beginPath(); g.moveTo(cx - r * Math.sqrt(1 - k * k), cy + r * k); g.lineTo(cx + r * Math.sqrt(1 - k * k), cy + r * k); g.stroke(); });
      g.save(); g.strokeStyle = ACCENT; g.globalAlpha = 0.9; g.setLineDash([w * 0.02, w * 0.015]);
      g.beginPath(); g.moveTo(cx - r * 0.8, cy - r * 0.1); g.quadraticCurveTo(cx, cy - r * 0.75, cx + r * 0.75, cy + r * 0.2); g.stroke(); g.restore();
    },
    sign: { x0: 0.05, x1: 0.95, y0: 0.66, y1: 0.97 }
  },
  sysight: {
    w: 0.38, h: 0.38,
    shape(g, w, h) {
      g.moveTo(0, h);
      g.lineTo(0, h * 0.3);
      g.lineTo(w * 0.5, h * 0.08);
      g.lineTo(w, h * 0.3);
      g.lineTo(w, h);
    },
    details(g, w, h) {
      [0.3, 0.7].forEach((k) => { g.beginPath(); g.arc(w * k, h * 0.4, w * 0.09, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(w * k, h * 0.4, w * 0.02, 0, Math.PI * 2); g.fill(); });
      g.beginPath(); g.moveTo(w * 0.3, h * 0.31); g.lineTo(w * 0.7, h * 0.31); g.moveTo(w * 0.3, h * 0.49); g.lineTo(w * 0.7, h * 0.49); g.stroke();
      g.save(); g.fillStyle = ACCENT; g.globalAlpha = 0.85; g.fillRect(w * 0.44, h * 0.5, w * 0.12, h * 0.05); g.restore();
    },
    sign: { x0: 0.07, x1: 0.93, y0: 0.62, y1: 0.95 }
  },
  helpdesk: {
    w: 0.28, h: 0.36,
    shape(g, w, h) {
      g.moveTo(0, h);
      g.lineTo(0, h * 0.42);
      g.lineTo(w * 0.28, h * 0.42);
      g.lineTo(w * 0.28, h * 0.06);
      g.lineTo(w * 0.72, h * 0.06);
      g.lineTo(w * 0.72, h * 0.42);
      g.lineTo(w, h * 0.42);
      g.lineTo(w, h);
    },
    details(g, w, h) {
      g.strokeRect(w * 0.34, h * 0.1, w * 0.32, h * 0.27);
      g.save(); g.fillStyle = ACCENT; g.globalAlpha = 0.9; g.fillRect(w * 0.34, h * 0.1, w * 0.32, h * 0.06); g.restore();
      g.font = `600 ${Math.round(h * 0.16)}px "Fraunces", Georgia, serif`;
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("3", w * 0.5, h * 0.275);
      g.beginPath(); g.moveTo(0, h * 0.5); g.lineTo(w, h * 0.5); g.stroke();
    },
    sign: { x0: 0.06, x1: 0.94, y0: 0.56, y1: 0.93 }
  },
  modernize: {
    w: 0.46, h: 0.34,
    shape(g, w, h) {
      g.moveTo(0, h);
      g.lineTo(0, h * 0.42);
      g.lineTo(w * 0.25, h * 0.1);
      g.lineTo(w * 0.5, h * 0.42);
      g.lineTo(w * 0.5, h * 0.22);
      g.lineTo(w, h * 0.22);
      g.lineTo(w, h);
    },
    details(g, w, h) {
      hatch(g, w * 0.02, h * 0.45, w * 0.48, h, w * 0.025, 0.9);
      g.beginPath(); g.moveTo(w * 0.5, h * 0.22); g.lineTo(w * 0.5, h); g.stroke();
      g.beginPath(); g.moveTo(w * 0.5, h * 0.3); g.lineTo(w, h * 0.3); g.stroke();
    },
    sign: { x0: 0.04, x1: 0.96, y0: 0.56, y1: 0.95 }
  }
};

// One building as a canvas, `px` pixels per world unit (the world uses 512).
export function buildingCanvas(id, px = 512, seed = 40) {
  const def = BUILDINGS[id];
  if (!def) return null;
  return cutoutCanvas(def.w * px, def.h * px, def.shape, def.details, { seed });
}

// The six buildings standing side by side on a ground line, as in the paper world.
export function skylineCanvas(ids, px = 640) {
  const parts = ids.map((id, i) => ({ id, c: buildingCanvas(id, px, 40 + i) })).filter((p) => p.c);
  const gap = px * 0.03;
  const W = parts.reduce((s, p) => s + p.c.width, 0) + gap * (parts.length - 1) + px * 0.08;
  const H = Math.max(...parts.map((p) => p.c.height)) + px * 0.1;
  const c = document.createElement("canvas");
  c.width = Math.round(W); c.height = Math.round(H);
  const g = c.getContext("2d");
  const ground = H - px * 0.06;
  let x = px * 0.04;
  parts.forEach((p) => {
    // a soft contact shadow under each standing piece
    const sh = g.createRadialGradient(x + p.c.width / 2, ground, 0, x + p.c.width / 2, ground, p.c.width * 0.6);
    sh.addColorStop(0, "rgba(40,28,16,0.22)");
    sh.addColorStop(1, "rgba(40,28,16,0)");
    g.fillStyle = sh;
    g.fillRect(x - p.c.width * 0.2, ground - px * 0.02, p.c.width * 1.4, px * 0.06);
    g.drawImage(p.c, x, ground - p.c.height);
    x += p.c.width + gap;
  });
  g.strokeStyle = INK; g.globalAlpha = 0.6; g.lineWidth = Math.max(1.5, px / 320);
  g.beginPath(); g.moveTo(0, ground + 0.5); g.lineTo(W, ground + 0.5); g.stroke();
  return c;
}
