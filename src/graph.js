/*
  Full-screen 3D stage behind the page.

  1. Intro (once per visit): particles fly in and spell the name, the title appears,
     then the name explodes into the skill graph and the page fades in. Skippable.
  2. The skill graph: every skill in data.js (skills) and every project, linked by the project's stack.
     It follows the page as you scroll:
       hero      sits in the hero's right column, spins slowly, drag to rotate, hover and click nodes
       ambient   (Highlights, All projects, How I work) large and dim; the project in view lights up
       clusters  (Skills) skills regroup by category, projects fade out
       finale    (Timeline, Contact) centred and bright
  With reduced motion: no intro, no spin, no parallax; the graph still changes with the section.
*/
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, InstancedMesh, SphereGeometry, MeshBasicMaterial,
  Object3D, Color, Vector2, Vector3, BufferGeometry, BufferAttribute, LineSegments, LineBasicMaterial,
  Points, PointsMaterial, CanvasTexture, AdditiveBlending
} from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

// One colour per skill group, in the order the groups appear in data.js.
const PALETTE = ["#38d6c8", "#6b9bff", "#ffc26b", "#ff7a1a", "#b28dff", "#5fd38d", "#8ea0b8"];
const PROJECT_COLOR = "#c9d6ea";
const NIGHT = "#070f1d";
const RADIUS = 2.1;
const CAM_Z = 10;
const FOV = 45;
const LABEL_MIN_PROJECTS = 4; // skills used by this many projects keep their label in the hero

// Intro timing, in seconds.
const GATHER = 1.3;   // particles fly into the name
const SUB_ON = 1.3;   // title appears
const EXPLODE = 3.0;  // name breaks into the graph
const PDUR = 1.6;     // particles drift out to the background
const NDUR = 1.5;     // graph nodes fly into place
const NSTAG = 0.6;

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, k) => a + (b - a) * k;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));

function fib(n, i, r) {
  const y = 1 - ((i + 0.5) / n) * 2;
  const ring = Math.sqrt(1 - y * y);
  const a = i * Math.PI * (3 - Math.sqrt(5));
  return new Vector3(Math.cos(a) * ring * r, y * r, Math.sin(a) * ring * r);
}

function seeded(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(255,255,255,.35)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

// Points inside the letters of `lines`, in world units, centred on the origin.
function sampleText(lines, count, maxW, maxH, rand) {
  const c = document.createElement("canvas");
  const g = c.getContext("2d", { willReadFrequently: true });
  const family = document.fonts && document.fonts.check('900 100px "Archivo"') ? '"Archivo", sans-serif' : '"Arial Black", Arial, sans-serif';
  const cw = 1200;
  g.font = `900 200px ${family}`;
  const widest = Math.max(...lines.map((l) => g.measureText(l).width));
  const fs = (200 * cw * 0.96) / widest;
  const lh = fs * 0.92;
  const ch = Math.ceil(lh * lines.length + fs * 0.12);
  c.width = cw; c.height = ch;
  g.font = `900 ${fs}px ${family}`;
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff";
  lines.forEach((l, i) => g.fillText(l, cw / 2, lh * (i + 0.5) + fs * 0.06));
  const img = g.getImageData(0, 0, cw, ch).data;
  const pts = [];
  for (let y = 0; y < ch; y += 3) for (let x = 0; x < cw; x += 3) if (img[(y * cw + x) * 4 + 3] > 140) pts.push(x, y);
  const worldW = Math.min(maxW, (maxH * cw) / ch);
  const k = worldW / cw;
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    if (!pts.length) { out[i * 3] = (rand() - 0.5) * worldW; continue; }
    const j = Math.floor(rand() * (pts.length / 2)) * 2;
    out[i * 3] = (pts[j] - cw / 2 + (rand() - 0.5) * 3) * k;
    out[i * 3 + 1] = -(pts[j + 1] - ch / 2 + (rand() - 0.5) * 3) * k + 0.3;
    out[i * 3 + 2] = (rand() - 0.5) * 0.25;
  }
  return { points: out, worldW };
}

/**
 * @param {HTMLElement} root  fixed full-screen layer for the canvas and labels
 * @param {{projects: object[], skills: Record<string, string[]>}} data
 * @param {object} opts reduced, intro, name, subtitle, spacer, sections {hero, skills, timeline}, shows,
 *                      onSkill(name), onProject(id), onReveal()
 * @returns {object|null} null when WebGL is not available
 */
export function initStage(root, data, opts) {
  const canvas = document.createElement("canvas");
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75));
  renderer.setClearColor(new Color(NIGHT), 1);

  const rand = seeded(7);
  const scene = new Scene();
  scene.background = new Color(NIGHT);
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 100);
  camera.position.set(0, 0, CAM_Z);
  const halfH = Math.tan((FOV / 2) * Math.PI / 180) * CAM_Z;
  let w = 1, h = 1, halfW = halfH;

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new Vector2(256, 256), 0.8, 0.5, 0.35);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  function resize() {
    // the stage box, not window.innerWidth: the box leaves out the scrollbar
    w = Math.max(1, root.clientWidth || window.innerWidth);
    h = Math.max(1, root.clientHeight || window.innerHeight);
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    halfW = halfH * camera.aspect;
  }
  resize();
  new ResizeObserver(resize).observe(root);

  const glowTex = glowTexture();

  // Background colour as a scene background, so it goes through the same colour pipeline as the scene.
  // (The soft colour washes of the old CSS background were dropped: in linear light they lit the whole screen.)

  /* ---------- graph nodes and edges ---------- */
  const nodes = [];
  const edges = [];
  const skillIndex = new Map();
  const groupNames = Object.keys(data.skills);
  const flat = Object.entries(data.skills).flatMap(([group, items], gi) => items.map((name, k) => ({ group, gi, k, n: items.length, name })));
  const centers = groupNames.map((_, gi) => {
    const a = (gi / groupNames.length) * Math.PI * 2 + Math.PI / 2;
    return new Vector3(Math.cos(a) * 3.1, Math.sin(a) * 1.9, 0);
  });

  flat.forEach(({ group, gi, k, n, name }, i) => {
    const count = data.projects.filter((p) => p.stack.includes(name)).length;
    skillIndex.set(name, nodes.length);
    const target = fib(flat.length, i, RADIUS);
    nodes.push({
      kind: "skill", key: name, label: name, group, count, links: [],
      color: new Color(PALETTE[gi % PALETTE.length]),
      size: 0.045 + 0.014 * Math.min(count, 8),
      target, cluster: centers[gi].clone().add(fib(n, k, 0.35 + 0.05 * n))
    });
  });

  data.projects.forEach((p, i) => {
    const linked = p.stack.map((s) => skillIndex.get(s)).filter((v) => v !== undefined);
    const pos = new Vector3();
    linked.forEach((j) => pos.add(nodes[j].target));
    const jitter = fib(data.projects.length, i, 0.45);
    if (pos.lengthSq() < 1e-4) pos.copy(jitter);
    else pos.setLength(RADIUS * 0.5).add(jitter);
    const idx = nodes.length;
    nodes.push({
      kind: "project", key: p.id, label: p.name, links: linked.slice(),
      color: new Color(PROJECT_COLOR),
      size: p.highlight ? 0.1 : 0.075,
      target: pos, cluster: pos.clone().multiplyScalar(0.2)
    });
    linked.forEach((j) => { nodes[j].links.push(idx); edges.push([idx, j]); });
  });
  const projectIndex = new Map(nodes.map((n, i) => [n.kind === "project" ? n.key : null, i]));

  nodes.forEach((n) => {
    n.start = n.target.clone();
    n.base = n.target.clone();
    n.pos = n.target.clone();
    n.grow = 0;
    n.bright = 1;
    n.paint = new Color();
  });

  const pivot = new Group();
  scene.add(pivot);

  const mesh = new InstancedMesh(new SphereGeometry(1, 18, 14), new MeshBasicMaterial(), nodes.length);
  nodes.forEach((n, i) => mesh.setColorAt(i, n.color));
  pivot.add(mesh);

  const glowPos = new Float32Array(nodes.length * 3);
  const glowCol = new Float32Array(nodes.length * 3);
  const glowGeo = new BufferGeometry();
  glowGeo.setAttribute("position", new BufferAttribute(glowPos, 3));
  glowGeo.setAttribute("color", new BufferAttribute(glowCol, 3));
  const glowMat = new PointsMaterial({
    size: 0.45, map: glowTex, vertexColors: true, transparent: true, opacity: 0.4,
    depthWrite: false, blending: AdditiveBlending, sizeAttenuation: true
  });
  pivot.add(new Points(glowGeo, glowMat));

  function edgeGeometry(list) {
    const pos = new Float32Array(list.length * 6);
    const col = new Float32Array(list.length * 6);
    list.forEach(([, b], k) => {
      const c = nodes[b].color;
      col.set([c.r, c.g, c.b, c.r, c.g, c.b], k * 6);
    });
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    g.setAttribute("color", new BufferAttribute(col, 3));
    return g;
  }
  function writeEdges(geo, list) {
    const pos = geo.attributes.position.array;
    list.forEach(([a, b], k) => {
      const p = nodes[a].pos, q = nodes[b].pos;
      pos.set([p.x, p.y, p.z, q.x, q.y, q.z], k * 6);
    });
    geo.attributes.position.needsUpdate = true;
  }
  const lineMat = new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending });
  const lines = new LineSegments(edgeGeometry(edges), lineMat);
  pivot.add(lines);
  const hiMat = new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending });
  let hiEdges = [];
  const hiLines = new LineSegments(new BufferGeometry(), hiMat);
  pivot.add(hiLines);

  /* ---------- particles: the name, then background dust ---------- */
  const N = small ? 3000 : 7000;
  const lines2 = String(opts.name || "").toUpperCase().split(/\s+/).filter(Boolean);
  const text = sampleText(lines2.length ? lines2 : [" "], N, halfW * 2 * 0.86, halfH * 2 * 0.5, rand);
  const pText = text.points;
  const pScatter = new Float32Array(N * 3);
  const pDust = new Float32Array(N * 3);
  const pFrom = new Float32Array(N * 3);
  const pPos = new Float32Array(N * 3);
  const pCol = new Float32Array(N * 3);
  const pDelay = new Float32Array(N);
  const cGlow = new Color("#ffc26b"), cMolten = new Color("#ff7a1a"), cWhite = new Color("#ffffff"), cTeal = new Color("#38d6c8");
  const tmp = new Color();
  for (let i = 0; i < N; i++) {
    const d = new Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize();
    pScatter.set([d.x * (14 + rand() * 10), d.y * (10 + rand() * 8), d.z * 6 + 2], i * 3);
    const r = 3.2 + Math.pow(rand(), 0.7) * 8;
    const e = new Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize();
    pDust.set([e.x * r * 1.5, e.y * r, e.z * r * 0.7 - 1], i * 3);
    pDelay[i] = rand() * 0.5;
    const u = clamp01(pText[i * 3] / text.worldW + 0.5);
    const roll = rand();
    if (roll < 0.1) tmp.copy(cWhite);
    else if (roll < 0.16) tmp.copy(cTeal);
    else tmp.copy(cGlow).lerp(cMolten, u);
    pCol.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  const pGeo = new BufferGeometry();
  pGeo.setAttribute("position", new BufferAttribute(pPos, 3));
  pGeo.setAttribute("color", new BufferAttribute(pCol, 3));
  const pMat = new PointsMaterial({
    size: 0.09, map: glowTex, vertexColors: true, transparent: true, opacity: 1,
    depthWrite: false, blending: AdditiveBlending, sizeAttenuation: true
  });
  const dust = new Group();
  dust.add(new Points(pGeo, pMat));
  scene.add(dust);

  /* ---------- labels and tooltip (HTML, so text stays sharp) ---------- */
  const labelLayer = document.createElement("div");
  labelLayer.className = "graph-labels";
  nodes.forEach((n) => {
    n.el = document.createElement("span");
    n.el.className = "graph-label" + (n.kind === "project" ? " is-project" : "");
    n.el.textContent = n.label;
    n.el.style.setProperty("--c", "#" + n.color.getHexString());
    n.pinned = n.kind === "skill" && n.count >= LABEL_MIN_PROJECTS;
    labelLayer.append(n.el);
  });
  const tip = document.createElement("p");
  tip.className = "graph-tip";
  tip.hidden = true;
  root.append(canvas, labelLayer, tip);

  /* ---------- intro overlay ---------- */
  const html = document.documentElement;
  let t = opts.intro && !opts.reduced ? 0 : EXPLODE;
  let exploded = false, revealed = false, introDone = false;
  let overlay = null, sub = null;
  const skipKeys = (e) => { if (!["Shift", "Control", "Alt", "Meta", "Tab"].includes(e.key)) skip(); };
  function skip() { if (t < EXPLODE) t = EXPLODE; }
  if (t < EXPLODE) {
    overlay = document.createElement("div");
    overlay.className = "intro";
    sub = document.createElement("p");
    sub.className = "intro-sub";
    sub.textContent = opts.subtitle || "";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-line btn-small intro-skip";
    btn.textContent = "Skip intro";
    btn.addEventListener("click", skip);
    overlay.append(sub, btn);
    document.body.append(overlay);
    html.classList.add("intro-lock");
    window.addEventListener("wheel", skip, { passive: true });
    window.addEventListener("touchmove", skip, { passive: true });
    window.addEventListener("keydown", skipKeys);
    pPos.set(pScatter);
  } else {
    pPos.set(pScatter);
  }
  function releaseIntro() {
    html.classList.remove("intro-lock");
    window.removeEventListener("wheel", skip);
    window.removeEventListener("touchmove", skip);
    window.removeEventListener("keydown", skipKeys);
    if (overlay) {
      overlay.classList.add("is-out");
      const o = overlay;
      setTimeout(() => o.remove(), 700);
      overlay = null;
    }
  }

  /* ---------- view state ---------- */
  const view = { x: 0, y: 0, s: 1, dim: 1, layout: 0, edge: 0.3, bloom: 0.8 };
  let rotX = 0.22, rotY = 0.5, buildTurn = 1, dustRot = 0;
  let mode = "hero";
  let hover = -1, focus = -1, active = -1;
  let pointer = { x: 0, y: 0 }, camX = 0, camY = 0;
  const dummy = new Object3D();
  const v = new Vector3();
  const focal = () => h / 2 / Math.tan((FOV * Math.PI) / 360);

  function screen(n) {
    v.copy(n.pos).applyMatrix4(pivot.matrixWorld);
    const dist = Math.max(0.1, camera.position.z - v.z);
    v.project(camera);
    return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, z: v.z, r: (n.size * n.grow * pivot.scale.x * focal()) / dist };
  }
  const isNear = (a, i) => i === a || nodes[a].links.includes(i);

  function readMode() {
    const mid = h * 0.5;
    const S = opts.sections || {};
    const rect = (el) => (el ? el.getBoundingClientRect() : null);
    const hr = rect(S.hero), sr = rect(S.skills), tr = rect(S.timeline);
    let m = "ambient";
    if (hr && hr.bottom > mid) m = "hero";
    else if (sr && sr.top < mid && sr.bottom > mid) m = "clusters";
    else if (tr && tr.top < mid) m = "finale";
    let f = -1;
    if (m === "ambient" && opts.shows) {
      for (const s of opts.shows) {
        const r = s.getBoundingClientRect();
        if (r.top < mid && r.bottom > mid) { f = projectIndex.get(s.dataset.id) ?? -1; break; }
      }
    }
    return { m, f };
  }

  function params(m) {
    if (m === "hero" && opts.spacer && opts.spacer.isConnected) {
      const r = opts.spacer.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const worldH = (Math.min(r.height, r.width * 1.1) / h) * 2 * halfH;
      return { x: (cx / w * 2 - 1) * halfW, y: -(cy / h * 2 - 1) * halfH, s: (worldH * 0.44) / RADIUS, dim: 1, layout: 0, spin: 0.07, edge: 0.3, bloom: 0.55 };
    }
    if (m === "clusters") return { x: 0, y: 0, s: Math.min(1.05, halfW / 3.8), dim: 0.75, layout: 1, spin: 0, edge: 0.3, bloom: 0.9 };
    if (m === "finale") return { x: 0, y: 0, s: small ? 0.8 : 1.2, dim: 0.9, layout: 0, spin: 0.14, edge: 0.32, bloom: 1.0 };
    return { x: 0, y: 0, s: small ? 0.9 : 1.25, dim: 0.14, layout: 0, spin: 0.03, edge: 0.08, bloom: 0.45 };
  }

  function setActive(a) {
    if (a === active) return;
    active = a;
    hiEdges = a < 0 ? [] : edges.filter(([x, y]) => x === a || y === a);
    hiLines.geometry.dispose();
    hiLines.geometry = edgeGeometry(hiEdges);
  }

  /* ---------- per-frame work ---------- */
  function updateIntro() {
    if (introDone) return;
    if (t < EXPLODE) {
      for (let i = 0; i < N; i++) {
        const k = easeInOut(clamp01((t - pDelay[i]) / GATHER));
        const j = i * 3;
        const sh = k === 1 ? Math.sin(t * 2.4 + i * 0.37) * 0.012 : 0;
        pPos[j] = lerp(pScatter[j], pText[j], k) + sh;
        pPos[j + 1] = lerp(pScatter[j + 1], pText[j + 1], k) + sh;
        pPos[j + 2] = lerp(pScatter[j + 2], pText[j + 2], k);
      }
      pGeo.attributes.position.needsUpdate = true;
      if (sub) sub.classList.toggle("is-on", t > SUB_ON);
      return;
    }
    if (!exploded) {
      exploded = true;
      pFrom.set(pPos);
      pivot.position.set(0, 0, 0);
      pivot.scale.setScalar(1);
      pivot.rotation.set(rotX, rotY - 0.9, 0);
      pivot.updateMatrixWorld();
      nodes.forEach((n) => {
        const j = Math.floor(rand() * N) * 3;
        n.start = pivot.worldToLocal(new Vector3(pFrom[j], pFrom[j + 1], pFrom[j + 2]));
      });
      if (sub) sub.classList.remove("is-on");
      releaseIntro();
    }
    const te = t - EXPLODE;
    for (let i = 0; i < N; i++) {
      const k = easeOut(clamp01((te - pDelay[i] * 0.3) / PDUR));
      const j = i * 3;
      pPos[j] = lerp(pFrom[j], pDust[j], k);
      pPos[j + 1] = lerp(pFrom[j + 1], pDust[j + 1], k);
      pPos[j + 2] = lerp(pFrom[j + 2], pDust[j + 2], k);
    }
    pGeo.attributes.position.needsUpdate = true;
    const pk = clamp01(te / PDUR);
    pMat.size = lerp(0.09, 0.042, pk);
    pMat.opacity = lerp(1, 0.55, pk);
    nodes.forEach((n, i) => {
      const k = easeOut(clamp01((te - 0.1 - (i / nodes.length) * NSTAG) / NDUR));
      n.base.lerpVectors(n.start, n.target, k);
      n.grow = k;
    });
    buildTurn = 1 - easeOut(clamp01(te / (NDUR + NSTAG)));
    if (!revealed && te > 0.2) { revealed = true; if (opts.onReveal) opts.onReveal(); }
    if (te > Math.max(PDUR, NDUR + NSTAG) + 0.3) {
      introDone = true;
      nodes.forEach((n) => { n.base.copy(n.target); n.grow = 1; });
      pPos.set(pDust);
      pGeo.attributes.position.needsUpdate = true;
      pMat.size = 0.042; pMat.opacity = 0.55; buildTurn = 0;
    }
  }

  function finishNow() {
    // reduced motion: everything in its final place
    introDone = exploded = revealed = true;
    nodes.forEach((n) => { n.base.copy(n.target); n.grow = 1; });
    pPos.set(pDust);
    pGeo.attributes.position.needsUpdate = true;
    pMat.size = 0.042; pMat.opacity = 0.55; buildTurn = 0;
    releaseIntro();
  }

  function draw() {
    const L = view.layout;
    pivot.position.set(view.x, view.y, 0);
    pivot.scale.setScalar(view.s);
    pivot.rotation.set(rotX * (1 - L), (rotY - 0.9 * buildTurn) * (1 - L), 0);
    nodes.forEach((n, i) => {
      n.pos.lerpVectors(n.base, n.cluster, L);
      const g = n.grow * (n.kind === "project" ? 1 - L : 1);
      dummy.position.copy(n.pos);
      dummy.scale.setScalar(Math.max(1e-4, n.size * g * (i === hover ? 1.7 : 1)));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      n.paint.copy(n.color).multiplyScalar(n.bright);
      mesh.setColorAt(i, n.paint);
      glowPos.set([n.pos.x, n.pos.y, n.pos.z], i * 3);
      glowCol.set([n.paint.r * g, n.paint.g * g, n.paint.b * g], i * 3);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    glowGeo.attributes.position.needsUpdate = true;
    glowGeo.attributes.color.needsUpdate = true;
    writeEdges(lines.geometry, edges);
    if (hiEdges.length) writeEdges(hiLines.geometry, hiEdges);
    dust.rotation.y = dustRot;
    dust.rotation.x = dustRot * 0.3;
    camera.position.x = camX;
    camera.position.y = camY;
    camera.lookAt(0, 0, 0);
    bloom.strength = view.bloom;
    scene.updateMatrixWorld();
    composer.render();
    placeLabels();
  }

  function placeLabels() {
    nodes.forEach((n, i) => {
      let show = n.grow > 0.95 && view.layout < 0.5;
      if (show) {
        if (hover >= 0) show = isNear(hover, i);
        else if (mode === "hero") show = n.pinned;
        else show = false; // outside the hero, labels would sit under the page text
      }
      if (!show) { if (n.shown) { n.el.style.opacity = "0"; n.shown = false; } return; }
      const s = screen(n);
      const depth = clamp01((0.985 - s.z) * 40);
      n.el.style.opacity = String(hover >= 0 || mode === "ambient" ? 1 : 0.35 + 0.65 * depth);
      n.el.style.transform = `translate(${s.x.toFixed(1)}px, ${(s.y - s.r - 6).toFixed(1)}px) translate(-50%, -100%)`;
      n.shown = true;
    });
    if (hover >= 0) {
      const n = nodes[hover];
      const s = screen(n);
      tip.hidden = false;
      tip.textContent = n.kind === "skill"
        ? `${n.label} \u00b7 ${n.count} project${n.count === 1 ? "" : "s"} \u00b7 click to filter`
        : `${n.label} \u00b7 click for the story`;
      tip.style.transform = `translate(${Math.min(Math.max(s.x, 140), w - 140).toFixed(1)}px, ${(s.y + s.r + 12).toFixed(1)}px) translateX(-50%)`;
    } else tip.hidden = true;
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!introDone) t += dt;
    updateIntro();

    const { m, f } = readMode();
    mode = m;
    if (m !== "hero" && hover >= 0) hover = -1;
    focus = f;
    setActive(hover >= 0 ? hover : focus);

    const P = params(m);
    if (!exploded) { P.x = 0; P.y = 0; P.s = 1; P.bloom = 1.0; }
    const lam = opts.reduced ? 60 : 2.4;
    view.x = damp(view.x, P.x, lam, dt);
    view.y = damp(view.y, P.y, lam, dt);
    view.s = damp(view.s, P.s, lam, dt);
    view.layout = damp(view.layout, P.layout, lam * 0.8, dt);
    view.bloom = damp(view.bloom, P.bloom, 2, dt);
    lineMat.opacity = damp(lineMat.opacity, exploded ? P.edge * (1 - view.layout) * (active >= 0 ? 0.35 : 1) : 0, 3, dt);
    hiMat.opacity = damp(hiMat.opacity, active >= 0 ? (hover >= 0 ? 0.9 : 0.5) : 0, 6, dt);
    nodes.forEach((n, i) => {
      const target = active < 0 ? P.dim : isNear(active, i) ? (hover >= 0 ? 1 : 0.7) : P.dim * (hover >= 0 ? 0.25 : 1);
      n.bright = damp(n.bright, target, opts.reduced ? 60 : 5, dt);
    });

    if (!opts.reduced) {
      if (!drag) rotY += P.spin * dt;
      dustRot += dt * 0.012;
      camX = damp(camX, pointer.x * 0.45, 2, dt);
      camY = damp(camY, -pointer.y * 0.3, 2, dt);
    }
    draw();
    requestAnimationFrame(frame);
  }

  /* ---------- picking, hover, drag (on the hero's graph column) ---------- */
  function pick(e) {
    pivot.updateMatrixWorld();
    let best = -1, bestD = Infinity;
    nodes.forEach((n, i) => {
      if (n.grow < 0.95) return;
      const s = screen(n);
      const d = Math.hypot(s.x - e.clientX, s.y - e.clientY);
      if (d < Math.max(14, s.r + 6) && d + s.z * 4 < bestD) { best = i; bestD = d + s.z * 4; }
    });
    return best;
  }
  const sp = opts.spacer;
  let drag = null;
  window.addEventListener("pointermove", (e) => {
    pointer.x = e.clientX / w * 2 - 1;
    pointer.y = e.clientY / h * 2 - 1;
  }, { passive: true });
  if (sp) {
    sp.addEventListener("pointerdown", (e) => {
      if (mode !== "hero") return;
      drag = { x: e.clientX, y: e.clientY, rx: rotX, ry: rotY, moved: false };
      sp.setPointerCapture(e.pointerId);
    });
    sp.addEventListener("pointermove", (e) => {
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) > 4) { drag.moved = true; sp.classList.add("is-dragging"); hover = -1; }
        if (drag.moved) {
          rotY = drag.ry + dx * 0.006;
          rotX = Math.min(0.8, Math.max(-0.8, drag.rx + dy * 0.004));
        }
        return;
      }
      if (e.pointerType === "mouse" && mode === "hero") {
        hover = pick(e);
        sp.classList.toggle("is-pointer", hover >= 0);
      }
    });
    const end = (e, cancelled) => {
      if (!drag) return;
      const wasClick = !drag.moved && !cancelled;
      drag = null;
      sp.classList.remove("is-dragging");
      if (!wasClick) return;
      const i = pick(e);
      if (i < 0) return;
      const n = nodes[i];
      hover = -1;
      if (n.kind === "skill") opts.onSkill(n.key); else opts.onProject(n.key);
    };
    sp.addEventListener("pointerup", (e) => end(e, false));
    sp.addEventListener("pointercancel", (e) => end(e, true));
    sp.addEventListener("pointerleave", () => { if (!drag) { hover = -1; sp.classList.remove("is-pointer"); } });
  }

  if (opts.reduced) finishNow();
  else pivot.rotation.set(rotX, rotY - 0.9, 0);
  requestAnimationFrame(frame);
  return { skip };
}
