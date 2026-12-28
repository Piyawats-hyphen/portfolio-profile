/*
  Hero skill graph: every skill in data.js (skills) and every project, linked by the project's stack.

  Motion rules (same as the rest of the page):
  - the graph builds once on load (nodes fly in and connect), then stops
  - after that it moves only while the visitor drags it; no inertia, no idle spin, no loop
  - with reduced motion it appears already built
  Frames are drawn on demand only: during the build, while dragging, and on hover changes.
*/
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, InstancedMesh, SphereGeometry, MeshBasicMaterial,
  Object3D, Color, Vector3, BufferGeometry, BufferAttribute, LineSegments, LineBasicMaterial,
  Points, PointsMaterial, CanvasTexture, AdditiveBlending
} from "three";

// One colour per skill group, in the order the groups appear in data.js.
const PALETTE = ["#38d6c8", "#6b9bff", "#ffc26b", "#ff7a1a", "#b28dff", "#5fd38d", "#8ea0b8"];
const PROJECT_COLOR = "#e9eff7";
const RADIUS = 2.1;
const LABEL_MIN_PROJECTS = 4; // skills used by this many projects keep their label on screen

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

// Points spread evenly over a sphere.
function fib(n, i, r) {
  const y = 1 - ((i + 0.5) / n) * 2;
  const ring = Math.sqrt(1 - y * y);
  const a = i * Math.PI * (3 - Math.sqrt(5));
  return new Vector3(Math.cos(a) * ring * r, y * r, Math.sin(a) * ring * r);
}

// Seeded random, so the fly-in looks the same on every visit.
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

/**
 * @param {HTMLElement} box   container; the canvas and labels are added inside it
 * @param {{projects: object[], skills: Record<string, string[]>}} data
 * @param {{reduced: boolean, onSkill: (name: string) => void, onProject: (id: string) => void}} opts
 * @returns {boolean} false when WebGL is not available
 */
export function initGraph(box, data, opts) {
  const canvas = document.createElement("canvas");
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  } catch {
    return false;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  /* ---------- nodes and edges ---------- */
  const rand = seeded(7);
  const nodes = [];
  const edges = [];
  const skillIndex = new Map();
  const flat = Object.entries(data.skills).flatMap(([group, items], gi) => items.map((name) => ({ group, gi, name })));

  flat.forEach(({ group, gi, name }, i) => {
    const count = data.projects.filter((p) => p.stack.includes(name)).length;
    skillIndex.set(name, nodes.length);
    nodes.push({
      kind: "skill", key: name, label: name, group, count, links: [],
      color: new Color(PALETTE[gi % PALETTE.length]),
      size: 0.045 + 0.014 * Math.min(count, 8),
      target: fib(flat.length, i, RADIUS)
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
      target: pos
    });
    linked.forEach((j) => { nodes[j].links.push(idx); edges.push([idx, j]); });
  });

  nodes.forEach((n) => {
    const dir = new Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize();
    n.start = dir.multiplyScalar(6 + rand() * 3);
    n.cur = n.start.clone();
    n.grow = 0;
  });

  /* ---------- scene ---------- */
  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 50);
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
    size: 0.55, map: glowTexture(), vertexColors: true, transparent: true, opacity: 0,
    depthWrite: false, blending: AdditiveBlending, sizeAttenuation: true
  });
  pivot.add(new Points(glowGeo, glowMat));

  function edgeGeometry(list) {
    const pos = new Float32Array(list.length * 6);
    const col = new Float32Array(list.length * 6);
    list.forEach(([a, b], k) => {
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
      const p = nodes[a].cur, q = nodes[b].cur;
      pos.set([p.x, p.y, p.z, q.x, q.y, q.z], k * 6);
    });
    geo.attributes.position.needsUpdate = true;
  }
  const lineMat = new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending });
  const lines = new LineSegments(edgeGeometry(edges), lineMat);
  pivot.add(lines);

  const hiMat = new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, blending: AdditiveBlending });
  let hiEdges = [];
  const hiLines = new LineSegments(new BufferGeometry(), hiMat);
  pivot.add(hiLines);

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
  const hint = document.createElement("p");
  hint.className = "graph-hint";
  hint.textContent = "drag to rotate \u00b7 click a node";
  box.append(canvas, labelLayer, tip, hint);

  /* ---------- view ---------- */
  let w = 1, h = 1;
  let rotX = 0.22, rotY = 0.5, buildTurn = opts.reduced ? 0 : 1;
  const dummy = new Object3D();
  const v = new Vector3();
  let hover = -1;

  function resize() {
    w = Math.max(1, box.clientWidth);
    h = Math.max(1, box.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.set(0, 0, camera.aspect < 1 ? 7.2 / camera.aspect : 7.2);
    camera.updateProjectionMatrix();
    invalidate();
  }

  function screen(n) {
    v.copy(n.cur).applyMatrix4(pivot.matrixWorld);
    const dist = camera.position.z - v.z;
    v.project(camera);
    const focal = h / 2 / Math.tan((camera.fov * Math.PI) / 360);
    return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, z: v.z, r: (n.size * n.grow * focal) / dist };
  }

  function isNear(i) {
    return hover < 0 || i === hover || nodes[hover].links.includes(i);
  }

  function paintColors() {
    const dim = new Color();
    nodes.forEach((n, i) => {
      const c = isNear(i) ? n.color : dim.copy(n.color).multiplyScalar(0.22);
      mesh.setColorAt(i, c);
      glowCol.set([c.r, c.g, c.b], i * 3);
    });
    mesh.instanceColor.needsUpdate = true;
    glowGeo.attributes.color.needsUpdate = true;
  }

  function render() {
    pivot.rotation.set(rotX, rotY - 0.9 * buildTurn, 0);
    nodes.forEach((n, i) => {
      dummy.position.copy(n.cur);
      dummy.scale.setScalar(n.size * n.grow * (i === hover ? 1.7 : 1));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      glowPos.set([n.cur.x, n.cur.y, n.cur.z], i * 3);
    });
    mesh.instanceMatrix.needsUpdate = true;
    glowGeo.attributes.position.needsUpdate = true;
    writeEdges(lines.geometry, edges);
    if (hiEdges.length) writeEdges(hiLines.geometry, hiEdges);
    scene.updateMatrixWorld();
    renderer.render(scene, camera);
    placeLabels();
  }

  function placeLabels() {
    nodes.forEach((n, i) => {
      const show = n.grow > 0.95 && (hover >= 0 ? isNear(i) : n.pinned);
      if (!show) { n.el.style.opacity = "0"; return; }
      const s = screen(n);
      // labels on the far side of the graph fade out
      const depth = clamp01((0.985 - s.z) * 40);
      n.el.style.opacity = String(hover >= 0 ? 1 : 0.35 + 0.65 * depth);
      // sit just above the node, clear of its circle
      n.el.style.transform = `translate(${s.x.toFixed(1)}px, ${(s.y - s.r - 6).toFixed(1)}px) translate(-50%, -100%)`;
    });
    if (hover >= 0) {
      const n = nodes[hover];
      const s = screen(n);
      tip.hidden = false;
      tip.textContent = n.kind === "skill"
        ? `${n.label} \u00b7 ${n.count} project${n.count === 1 ? "" : "s"} \u00b7 click to filter`
        : `${n.label} \u00b7 click for the story`;
      tip.style.transform = `translate(${Math.min(Math.max(s.x, 120), w - 120).toFixed(1)}px, ${(s.y + 18).toFixed(1)}px) translateX(-50%)`;
    } else tip.hidden = true;
  }

  let queued = false;
  function invalidate() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; render(); });
  }

  /* ---------- picking, hover, drag ---------- */
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    pivot.rotation.set(rotX, rotY - 0.9 * buildTurn, 0);
    pivot.updateMatrixWorld();
    let best = -1, bestD = Infinity;
    nodes.forEach((n, i) => {
      if (n.grow < 0.95) return;
      const s = screen(n);
      const d = Math.hypot(s.x - x, s.y - y) + s.z * 4; // nearer nodes win ties
      if (Math.hypot(s.x - x, s.y - y) < 16 && d < bestD) { best = i; bestD = d; }
    });
    return best;
  }

  function setHover(i) {
    if (i === hover) return;
    hover = i;
    hiEdges = i < 0 ? [] : edges.filter(([a, b]) => a === i || b === i);
    hiLines.geometry.dispose();
    hiLines.geometry = edgeGeometry(hiEdges);
    lineMat.opacity = i < 0 ? 0.3 : 0.07;
    canvas.classList.toggle("is-pointer", i >= 0);
    paintColors();
    invalidate();
  }

  let drag = null;
  canvas.addEventListener("pointerdown", (e) => {
    drag = { x: e.clientX, y: e.clientY, rx: rotX, ry: rotY, moved: false, id: e.pointerId };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 4) { drag.moved = true; canvas.classList.add("is-dragging"); setHover(-1); }
      if (drag.moved) {
        rotY = drag.ry + dx * 0.006;
        rotX = Math.min(0.8, Math.max(-0.8, drag.rx + dy * 0.004));
        invalidate();
      }
      return;
    }
    if (e.pointerType === "mouse") setHover(pick(e));
  });
  function endDrag(e, cancelled) {
    if (!drag) return;
    const wasClick = !drag.moved && !cancelled;
    drag = null;
    canvas.classList.remove("is-dragging");
    if (!wasClick) return;
    const i = pick(e);
    if (i < 0) { setHover(-1); return; }
    const n = nodes[i];
    if (n.kind === "skill") opts.onSkill(n.key); else opts.onProject(n.key);
  }
  canvas.addEventListener("pointerup", (e) => endDrag(e, false));
  canvas.addEventListener("pointercancel", (e) => endDrag(e, true));
  canvas.addEventListener("pointerleave", () => { if (!drag) setHover(-1); });

  new ResizeObserver(resize).observe(box);
  resize();
  paintColors();

  /* ---------- the one build animation ---------- */
  if (opts.reduced) {
    nodes.forEach((n) => { n.cur.copy(n.target); n.grow = 1; });
    lineMat.opacity = 0.3;
    glowMat.opacity = 0.55;
    invalidate();
    return true;
  }
  const DUR = 1700, STAGGER = 800, TOTAL = DUR + STAGGER;
  const t0 = performance.now();
  function step(now) {
    const t = now - t0;
    nodes.forEach((n, i) => {
      const k = easeOut(clamp01((t - (i / nodes.length) * STAGGER) / DUR));
      n.cur.lerpVectors(n.start, n.target, k);
      n.grow = k;
    });
    if (hover < 0) lineMat.opacity = 0.3 * clamp01((t - 700) / 1500);
    glowMat.opacity = 0.55 * clamp01(t / 1200);
    buildTurn = 1 - easeOut(clamp01(t / TOTAL));
    render();
    if (t < TOTAL) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
  return true;
}
