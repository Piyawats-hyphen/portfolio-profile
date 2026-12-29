/*
  The world that stands up out of the unfolded sheet, built like a pop-up book.
  Every piece is a flat paper cut-out hinged at its base: it lies printed on the page,
  then swings upright with a little spring as the page opens.

  The six buildings are the six highlight projects, each shaped after what the project does:
    thoth      a library tower (the AI assistant over company documents)
    twin       a steel mill shed with a chimney (the Plant 2 digital twin)
    radar      a globe on a plinth (the supply chain digital twin with shipping lanes)
    sysight    a printing press (dashboards printed on demand)
    helpdesk   a small office with a 3-day calendar on the roof ("live on Azure in 3 days")
    modernize  half an old house, half a new one (legacy systems rebuilt)
  Their windows are the letters of each project's name, flown in from the CV.
*/
import {
  Group, Mesh, PlaneGeometry, MeshStandardMaterial, MeshDepthMaterial, RGBADepthPacking,
  CanvasTexture, SRGBColorSpace, DoubleSide, BufferGeometry, BufferAttribute, ShaderMaterial,
  CatmullRomCurve3, Vector3, Matrix4, Quaternion, Points, PointsMaterial, AdditiveBlending, Color
} from "three";
import { INK, CELL_PAD_X, CELL_BASE_Y } from "./cv.js";
import { cutoutCanvas, hatch, BUILDINGS } from "./cutouts.js";
import { paperShader, SHEET_W, SHEET_H } from "./paper.js";

const PX = 512; // canvas pixels per world unit for cut-outs

function seeded(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- cut-out drawing (shared with the Quick view, see cutouts.js) ---------- */
function cutout(wWorld, hWorld, shape, details, opts) {
  const c = cutoutCanvas(wWorld * PX, hWorld * PX, shape, details, opts);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/* ---------- a hinged piece ---------- */
function piece(tex, w, h, x, z, uniforms, { delay = 0, lean = 0, yaw = 0 } = {}) {
  const geo = new PlaneGeometry(w, h);
  geo.translate(0, h / 2, 0);
  const mat = new MeshStandardMaterial({ map: tex, roughness: 0.92, side: DoubleSide, alphaTest: 0.5 });
  mat.shadowSide = DoubleSide;
  paperShader(mat, uniforms);
  const mesh = new Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.customDepthMaterial = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map: tex, alphaTest: 0.5 });
  const hinge = new Group();
  hinge.position.set(x, 0.0015, z);
  hinge.rotation.y = yaw;
  const arm = new Group();
  arm.add(mesh);
  hinge.add(arm);
  return { hinge, arm, mesh, w, h, delay, lean, rise: 0 };
}

/* ---------- buildings: defined in cutouts.js (BUILDINGS), shared with the Quick view ---------- */

/*
  The project name set as a sign on its building: real letter spacing, whole words, centred lines.
  `letters` are the printed letters of the name in reading order ({x, adv, px} in CV pixels),
  `cell` is the glyph-atlas cell size in the same pixels. Returns one slot per letter, in the
  piece's own plane (x centred, y up from the ground), sized so the atlas cell lands on the letter.
*/
const SIGN_PAD = 0.1;        // inner margin of the board, fraction of its shorter side
const SIGN_LEAD = 1.22;      // line height, in font sizes
const SIGN_MAX_PX = 0.034;   // largest letter (font size) in world units, so short names stay a sign
function signLayout(def, letters, cell) {
  if (!letters.length) return [];
  // split into words wherever the printed line had a gap
  const words = [];
  letters.forEach((g, i) => {
    const prev = letters[i - 1];
    if (!prev || g.x - (prev.x + prev.adv) > g.px * 0.12) words.push([]);
    words[words.length - 1].push(i);
  });
  const px = letters[0].px;
  const space = px * 0.3;
  const wordW = words.map((w) => { const a = letters[w[0]], b = letters[w[w.length - 1]]; return b.x + b.adv - a.x; });

  const { x0, x1, y0, y1 } = def.sign;
  const pad = Math.min((x1 - x0) * def.w, (y1 - y0) * def.h) * SIGN_PAD;
  const rw = (x1 - x0) * def.w - pad * 2, rh = (y1 - y0) * def.h - pad * 2;

  // try every way of breaking the words into lines (names are short) and keep the largest type
  let best = null;
  const n = words.length;
  for (let mask = 0; mask < 1 << (n - 1); mask++) {
    const lines = [[0]];
    for (let i = 1; i < n; i++) (mask & (1 << (i - 1)) ? lines.push([i]) : lines[lines.length - 1].push(i));
    if (lines.length > 4) continue;
    const widths = lines.map((l) => l.reduce((s, wi) => s + wordW[wi], 0) + space * (l.length - 1));
    const s = Math.min(rw / Math.max(...widths), rh / (lines.length * px * SIGN_LEAD), SIGN_MAX_PX / px);
    if (!best || s > best.s * 1.0001) best = { s, lines, widths };
  }

  const { s, lines, widths } = best;
  const lh = px * SIGN_LEAD * s;
  const cx = ((x0 + x1) / 2) * def.w - def.w / 2;
  const cy = def.h - ((y0 + y1) / 2) * def.h;
  const top = cy + (lines.length * lh) / 2;
  const size = cell * s;
  const slots = new Array(letters.length);
  lines.forEach((l, li) => {
    const base = top - li * lh - (lh + px * 0.62 * s) / 2; // optical centre of the line on its baseline
    let x = cx - (widths[li] * s) / 2;
    l.forEach((wi) => {
      const first = letters[words[wi][0]];
      words[wi].forEach((gi) => {
        const g = letters[gi];
        const left = x + (g.x - first.x) * s;
        slots[gi] = {
          x: left + (0.5 - CELL_PAD_X) * size,
          y: base + (CELL_BASE_Y - 0.5) * size,
          size
        };
      });
      x += (wordW[wi] + space) * s;
    });
  });
  return slots;
}

// the board the name is set on: paper with an ink rule by day, ink with a paper rule after dusk
function signBoard(def, dark, uniforms) {
  const { x0, x1, y0, y1 } = def.sign;
  const w = (x1 - x0) * def.w, h = (y1 - y0) * def.h;
  const c = document.createElement("canvas");
  c.width = Math.ceil(w * PX * 2); c.height = Math.ceil(h * PX * 2);
  const g = c.getContext("2d");
  g.fillStyle = dark ? "#1b1d24" : "#f7f2e8";
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = dark ? "rgba(244,239,230,0.55)" : INK;
  g.lineWidth = Math.max(2, c.height * 0.03);
  const i = g.lineWidth * 1.6;
  g.strokeRect(i, i, c.width - i * 2, c.height - i * 2);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new MeshStandardMaterial({ map: tex, roughness: 0.92, side: DoubleSide });
  // lit like the building it hangs on (the sun shines through the paper from behind)
  paperShader(mat, uniforms);
  if (dark) { mat.emissive = new Color("#1b1d24"); mat.emissiveIntensity = 0.6; }
  const geo = new PlaneGeometry(w, h);
  const mesh = new Mesh(geo, mat);
  mesh.position.set(((x0 + x1) / 2) * def.w - def.w / 2, def.h - ((y0 + y1) / 2) * def.h, 0.002);
  mesh.receiveShadow = true;
  return mesh;
}

/* ---------- the river and roads ---------- */
const RIVER_VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RIVER_FRAG = /* glsl */`
uniform float uReveal;
uniform float uTime;
uniform float uLight;
uniform vec3 uInk;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
void main() {
  float along = vUv.x, across = abs(vUv.y - 0.5) * 2.0;
  float edge = 0.78 + 0.22 * noise(vec2(along * 60.0, vUv.y * 3.0));
  float head = uReveal - along;
  if (head < 0.0) discard;
  float bleed = smoothstep(0.0, 0.03, head);
  float a = (1.0 - smoothstep(edge - 0.12, edge, across)) * bleed;
  if (a < 0.02) discard;
  float flow = noise(vec2(along * 90.0 - uTime * 1.6, vUv.y * 6.0));
  float sheen = smoothstep(0.72, 0.95, flow) * (1.0 - across) * 0.35;
  vec3 c = uInk * (0.75 + 0.5 * noise(vec2(along * 20.0, vUv.y * 2.0))) + sheen;
  gl_FragColor = vec4(c * uLight, a * 0.96);
}`;

function ribbon(curve, w0, w1, segments = 260) {
  const pos = new Float32Array((segments + 1) * 2 * 3);
  const uv = new Float32Array((segments + 1) * 2 * 2);
  const idx = [];
  const p = new Vector3(), t = new Vector3(), n = new Vector3();
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    curve.getPointAt(u, p);
    curve.getTangentAt(u, t);
    n.set(-t.z, 0, t.x).normalize();
    const w = (w0 + (w1 - w0) * u) / 2;
    const ax = p.x + n.x * w, az = p.z + n.z * w, bx = p.x - n.x * w, bz = p.z - n.z * w;
    // follow the sheet: its edges rise a little (the cockle in paper.js)
    const gy = (x, z) => { const e = Math.max(Math.abs(x) / 1.05, Math.abs(z) / 1.485); return p.y + 0.002 + 0.014 * e ** 4; };
    pos.set([ax, gy(ax, az), az, bx, gy(bx, bz), bz], i * 6);
    uv.set([u, 0, u, 1], i * 4);
    if (i < segments) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("uv", new BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export function buildWorld(D, uniforms, { small, tod = "day" }) {
  const root = new Group();
  const pieces = [];
  const rand = seeded(21);
  const Y = 0.0015;

  // the sky: one tall sheet of tinted paper behind everything, lit from behind by the sun.
  // Tall enough that the journey can look up at the birds without seeing over its top.
  const skyW = 2.9, skyH = 1.9;
  const SKY = {
    day: ["rgba(214,226,232,0.55)", "rgba(244,236,222,0.2)"],
    golden: ["rgba(232,170,120,0.55)", "rgba(246,214,170,0.25)"],
    night: ["rgba(28,36,62,0.92)", "rgba(58,64,92,0.75)"]
  }[tod];
  const sky = piece(cutout(skyW, skyH, (g, w, h) => {
    g.moveTo(0, h);
    g.lineTo(0, h * 0.06);
    g.quadraticCurveTo(w * 0.25, 0, w * 0.5, h * 0.02);
    g.quadraticCurveTo(w * 0.75, 0.04 * h, w, h * 0.05);
    g.lineTo(w, h);
  }, tod === "night" ? (g, w, h) => {
    g.fillStyle = "rgba(244,239,230,0.9)";
    for (let i = 0; i < 90; i++) { g.beginPath(); g.arc(rand() * w, rand() * h * 0.7, 0.6 + rand() * 1.8, 0, Math.PI * 2); g.fill(); }
  } : (g, w, h) => {
    g.globalAlpha = 0.35;
    for (let i = 0; i < 7; i++) {
      const x = rand() * w, y = h * (0.12 + rand() * 0.4), l = w * (0.06 + rand() * 0.1);
      g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + l * 0.3, y - h * 0.03, x + l * 0.7, y - h * 0.03, x + l, y); g.stroke();
    }
  }, {
    seed: 30,
    fill: (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, SKY[0]); gr.addColorStop(1, SKY[1]); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  }), skyW, skyH, 0, -1.5, uniforms, { delay: 0 });
  sky.mesh.castShadow = false; // it stands between the sun and the world
  pieces.push(sky);

  // far mountains
  const mW = SHEET_W * 0.96, mH = 0.6;
  const mountain = piece(cutout(mW, mH, (g, w, h) => {
    g.moveTo(0, h);
    const peaks = [[0, 0.62], [0.08, 0.38], [0.16, 0.5], [0.27, 0.12], [0.38, 0.42], [0.47, 0.3], [0.58, 0.05], [0.7, 0.4], [0.8, 0.22], [0.9, 0.46], [1, 0.3]];
    peaks.forEach(([x, y]) => g.lineTo(x * w, y * h));
    g.lineTo(w, h);
  }, (g, w, h) => {
    [[0.27, 0.12], [0.58, 0.05], [0.8, 0.22]].forEach(([x, y]) => {
      g.beginPath(); g.moveTo(x * w, y * h); g.lineTo(x * w - w * 0.03, y * h + h * 0.14); g.moveTo(x * w, y * h); g.lineTo(x * w + w * 0.025, y * h + h * 0.12); g.stroke();
    });
    hatch(g, 0, h * 0.7, w, h, w * 0.012, 0.35);
  }, { seed: 31 }), mW, mH, 0, -1.12, uniforms, { delay: 0 });
  pieces.push(mountain);

  // rolling hills, middle distance
  const hW = SHEET_W * 0.98, hH = 0.28;
  pieces.push(piece(cutout(hW, hH, (g, w, h) => {
    g.moveTo(0, h);
    g.lineTo(0, h * 0.55);
    g.bezierCurveTo(w * 0.15, h * 0.05, w * 0.28, h * 0.1, w * 0.4, h * 0.5);
    g.bezierCurveTo(w * 0.5, h * 0.75, w * 0.6, h * 0.0, w * 0.75, h * 0.25);
    g.bezierCurveTo(w * 0.86, h * 0.45, w * 0.94, h * 0.2, w, h * 0.35);
    g.lineTo(w, h);
  }, (g, w, h) => { hatch(g, 0, h * 0.6, w, h, w * 0.015, 0.5); }, { seed: 32 }), hW, hH, 0, -0.6, uniforms, { delay: 0.12 }));

  // the sun, or the moon at night (set later by the time of day)
  const disc = (fill) => cutout(0.36, 0.36, (g, w, h) => { g.arc(w / 2, h / 2, w * 0.46, 0, Math.PI * 2); }, null, { fill, seed: 33 });
  const sun = piece(disc("rgba(200,70,44,0.82)"), 0.36, 0.36, 0.5, -1.3, uniforms, { delay: 0.5 });
  sun.lift = 0;
  pieces.push(sun);

  // the six project buildings
  const highlights = D.projects.filter((p) => p.highlight).sort((a, b) => a.highlight - b.highlight);
  const xs = [-0.8, -0.47, -0.15, 0.2, 0.52, 0.83];
  const zs = [0.22, 0.34, 0.12, 0.3, 0.16, 0.32];
  const buildings = {};
  highlights.forEach((p, i) => {
    const def = BUILDINGS[p.id];
    if (!def) return;
    const b = piece(cutout(def.w, def.h, def.shape, def.details, { seed: 40 + i }), def.w, def.h, xs[i], zs[i], uniforms, { delay: 0.3 + i * 0.07, yaw: (rand() - 0.5) * 0.25 });
    b.id = p.id;
    b.def = def;
    b.board = signBoard(def, tod !== "day", uniforms);
    b.arm.add(b.board);
    pieces.push(b);
    buildings[p.id] = b;
  });

  // the rest of the works: one small paper house for every project that is not a highlight,
  // a village on both banks of the river behind the six buildings, index number over each door
  const others = D.projects.filter((p) => !p.highlight).sort((a, b) => b.start.localeCompare(a.start));
  const houses = {};
  const VILLAGE = [
    [-0.62, -0.27], [-0.38, -0.27], [-0.14, -0.27], [-0.52, -0.43], [-0.28, -0.43], [-0.04, -0.43],
    [0.46, -0.27], [0.66, -0.27], [0.86, -0.27], [0.56, -0.43], [0.76, -0.43], [-0.82, -0.35]
  ];
  others.forEach((p, i) => {
    const w = 0.1 + rand() * 0.035, h = 0.13 + rand() * 0.07;
    const [x, z0] = VILLAGE[i % VILLAGE.length];
    const z = z0 - Math.floor(i / VILLAGE.length) * 0.12;
    const roof = 0.3 + rand() * 0.12;
    const num = String(highlights.length + i + 1).padStart(2, "0");
    const tex = cutout(w, h, (g, ww, hh) => {
      g.moveTo(0, hh); g.lineTo(0, hh * roof); g.lineTo(ww * 0.5, 0); g.lineTo(ww, hh * roof); g.lineTo(ww, hh);
    }, (g, ww, hh) => {
      g.strokeRect(ww * 0.38, hh * 0.7, ww * 0.24, hh * 0.3);
      g.globalAlpha = 0.9;
      g.font = `600 ${Math.round(ww * 0.3)}px Fraunces, Georgia, serif`;
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(num, ww * 0.5, hh * (roof + (0.7 - roof) / 2));
      g.globalAlpha = 0.3;
      hatch(g, 0, hh * roof * 0.4, ww, hh * roof, ww * 0.07, 0.9);
    }, { seed: 70 + i });
    const hp = piece(tex, w, h, x, z, uniforms, { delay: 0.42 + i * 0.03, yaw: (rand() - 0.5) * 0.3 });
    hp.id = p.id;
    hp.num = num;
    pieces.push(hp);
    houses[p.id] = hp;
  });

  // a row of trees in front, rising like a wave
  const tree = (h) => cutout(0.12, h, (g, w, hh) => {
    g.moveTo(w * 0.46, hh); g.lineTo(w * 0.46, hh * 0.82);
    g.lineTo(w * 0.08, hh * 0.82); g.lineTo(w * 0.32, hh * 0.55); g.lineTo(w * 0.16, hh * 0.55);
    g.lineTo(w * 0.4, hh * 0.28); g.lineTo(w * 0.28, hh * 0.28); g.lineTo(w * 0.5, 0);
    g.lineTo(w * 0.72, hh * 0.28); g.lineTo(w * 0.6, hh * 0.28); g.lineTo(w * 0.84, hh * 0.55);
    g.lineTo(w * 0.68, hh * 0.55); g.lineTo(w * 0.92, hh * 0.82); g.lineTo(w * 0.54, hh * 0.82); g.lineTo(w * 0.54, hh);
  }, (g, w, hh) => { g.beginPath(); g.moveTo(w * 0.5, hh * 0.1); g.lineTo(w * 0.5, hh * 0.8); g.stroke(); }, { seed: 50 + Math.round(h * 100) });
  const treeCount = small ? 12 : 18;
  for (let i = 0; i < treeCount; i++) {
    const x = -0.98 + (i / (treeCount - 1)) * 1.96 + (rand() - 0.5) * 0.05;
    if (Math.abs(x - 0.02) < 0.1) continue; // leave the river mouth open
    const h = 0.12 + rand() * 0.1;
    pieces.push(piece(tree(h), 0.12, h, x, 0.9 + rand() * 0.25, uniforms, { delay: 0.55 + Math.abs(x) * 0.25, yaw: (rand() - 0.5) * 0.6 }));
  }

  pieces.forEach((p) => root.add(p.hinge));

  // ink river from the front edge, between the buildings, up into the hills
  const riverCurve = new CatmullRomCurve3([
    new Vector3(-0.34, Y, 1.48), new Vector3(0.1, Y, 1.05), new Vector3(-0.06, Y, 0.62),
    new Vector3(0.02, Y, 0.24), new Vector3(0.3, Y, -0.18), new Vector3(0.06, Y, -0.55), new Vector3(0.32, Y, -1.0)
  ]);
  const riverMat = new ShaderMaterial({
    vertexShader: RIVER_VERT, fragmentShader: RIVER_FRAG, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    uniforms: { uReveal: { value: 0 }, uTime: { value: 0 }, uLight: { value: 1 }, uInk: { value: new Color(INK).convertLinearToSRGB() } }
  });
  const river = new Mesh(ribbon(riverCurve, 0.17, 0.06), riverMat);
  river.renderOrder = 1;
  root.add(river);

  // roads (the intro paragraph will become their markings)
  const roads = [
    new CatmullRomCurve3([new Vector3(-0.98, Y, 1.42), new Vector3(-0.72, Y, 0.95), new Vector3(-0.62, Y, 0.62), new Vector3(-0.5, Y, 0.44)]),
    new CatmullRomCurve3([new Vector3(0.98, Y, 1.36), new Vector3(0.74, Y, 0.98), new Vector3(0.62, Y, 0.66), new Vector3(0.52, Y, 0.42)]),
    new CatmullRomCurve3([new Vector3(-0.5, Y, 0.44), new Vector3(-0.2, Y, 0.5), new Vector3(0.2, Y, 0.5), new Vector3(0.52, Y, 0.42)])
  ];

  // dust in the lamp light: only inside the cone, few, small and faint
  const dustN = small ? 70 : 130;
  const dp = new Float32Array(dustN * 3);
  for (let i = 0; i < dustN; i++) {
    const k = rand();                        // 0 at the lamp, 1 at the desk
    const r = Math.sqrt(rand()) * (0.15 + k * 1.0);
    const a = rand() * Math.PI * 2;
    dp.set([1.4 * (1 - k) + Math.cos(a) * r, 0.25 + 3.6 * (1 - k), 1.7 * (1 - k) + Math.sin(a) * r], i * 3);
  }
  const dustGeo = new BufferGeometry();
  dustGeo.setAttribute("position", new BufferAttribute(dp, 3));
  const dust = new Points(dustGeo, new PointsMaterial({ color: "#ffd9ad", size: 0.007, transparent: true, opacity: 0.32, depthWrite: false, blending: AdditiveBlending }));
  dust.userData.base = dp.slice();

  const mtx = new Matrix4(), q = new Quaternion(), sc = new Vector3(), v = new Vector3();
  return {
    root, pieces, river, riverMat, roads, dust, buildings, houses, sun,
    setVisible(on) { pieces.forEach((p) => { p.hinge.visible = on; }); river.visible = on; },
    // rise 0..1 for every piece, driven by one master value with each piece's delay
    pose(master) {
      pieces.forEach((p) => {
        const t = Math.min(1, Math.max(0, (master - p.delay) / 0.9));
        // spring: overshoot a little, then settle upright
        const e = t <= 0 ? 0 : 1 - Math.exp(-6 * t) * Math.cos(9 * t);
        p.rise = t;
        p.arm.rotation.x = -Math.PI / 2 * (1 - e);
      });
      sun.arm.position.y = sun.lift;
    },
    signSlots(id, letters, cell) { const b = buildings[id]; return b ? signLayout(b.def, letters, cell) : []; },
    // world matrix of a window slot on a building, live (the building may still be rising)
    slotMatrix(id, slot, out) {
      const b = buildings[id];
      b.arm.updateWorldMatrix(true, false);
      out.makeScale(slot.size, slot.size, slot.size);
      out.setPosition(slot.x, slot.y, 0.004);
      out.premultiply(b.arm.matrixWorld);
      return out;
    },
    // points spread along the roads for n letters, two lanes per road
    roadSlots(n) {
      const total = roads.reduce((s, c) => s + c.getLength(), 0);
      const out = [];
      const t = new Vector3(), p = new Vector3();
      for (let i = 0; i < n; i++) {
        let d = (i / n) * total;
        let c = 0;
        while (c < roads.length - 1 && d > roads[c].getLength()) { d -= roads[c].getLength(); c++; }
        const u = Math.min(1, d / roads[c].getLength());
        roads[c].getPointAt(u, p);
        roads[c].getTangentAt(u, t);
        const lane = (i % 2 ? 1 : -1) * 0.014;
        const nx = -t.z, nz = t.x;
        const m = new Matrix4();
        const x = new Vector3(t.x, 0, t.z).normalize();
        const y = new Vector3(0, 0, 0).set(nx, 0, nz).normalize().negate();
        const z = new Vector3().crossVectors(x, y);
        if (z.y < 0) y.negate();
        m.makeBasis(x.multiplyScalar(0.022), y.multiplyScalar(0.012), new Vector3(0, 1, 0).multiplyScalar(0.02));
        m.setPosition(p.x + nx * lane, 0.004, p.z + nz * lane);
        out.push(m);
      }
      return out;
    },
    updateDust(time) {
      const a = dustGeo.attributes.position.array, b = dust.userData.base;
      for (let i = 0; i < a.length; i += 3) {
        a[i] = b[i] + Math.sin(time * 0.13 + i) * 0.08;
        a[i + 1] = b[i + 1] + Math.sin(time * 0.09 + i * 0.7) * 0.06;
        a[i + 2] = b[i + 2] + Math.cos(time * 0.11 + i * 1.3) * 0.08;
      }
      dustGeo.attributes.position.needsUpdate = true;
    },
    disc
  };
}

/* ---------- the desk ---------- */
export function deskTexture(size) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  const rand = seeded(77);
  g.fillStyle = "#2a1a10";
  g.fillRect(0, 0, size, size);
  // long walnut grain: many wavy lines, a few darker streaks
  for (let i = 0; i < 900; i++) {
    const y0 = rand() * size;
    const amp = 2 + rand() * 9, freq = 0.002 + rand() * 0.006, ph = rand() * 6.28;
    const dark = rand() < 0.55;
    g.strokeStyle = dark ? `rgba(10,5,2,${0.08 + rand() * 0.18})` : `rgba(140,90,50,${0.04 + rand() * 0.08})`;
    g.lineWidth = 0.6 + rand() * 2.4;
    g.beginPath();
    for (let x = 0; x <= size; x += 8) {
      const y = y0 + Math.sin(x * freq + ph) * amp + Math.sin(x * freq * 3.1 + ph * 2) * amp * 0.3;
      if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
  }
  // knots
  for (let i = 0; i < 4; i++) {
    const x = rand() * size, y = rand() * size;
    for (let r = 4; r < 40; r += 4) {
      g.strokeStyle = `rgba(10,5,2,${0.12})`;
      g.beginPath(); g.ellipse(x, y, r * 2.2, r * 0.7, 0, 0, Math.PI * 2); g.stroke();
    }
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

export { SHEET_H, ribbon };
