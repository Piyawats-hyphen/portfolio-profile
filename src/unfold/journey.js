/*
  The journey: after the sheet has unfolded into the paper world, the visitor scrolls and the
  camera walks one continuous route through it. A vermilion dashed line is drawn on the paper
  ground as they go (the "journey line"); it connects every stop of the story:

    0  Arrival          the whole town, with my name, role, intro and the record
    1-6 the six buildings, one highlight project each, in the order of data.js
    7  The village      one small house per other project, with its index number
    8  The flock        the skills, which flew off the CV as paper birds
    9  The river        the method: how every project is built
    10 The letter       contact, under the sun (or the moon)
    11 Return           the whole sheet again, and an offer to fold it once more

  Every stop has a paper card next to its subject. All text comes from public/data.js.
  Page scroll is the only input: a tall, invisible spacer gives the page its length, so the
  wheel, trackpad, touch, keyboard and scrollbar all work the native way.
*/
import {
  Mesh, ShaderMaterial, BufferGeometry, BufferAttribute, CatmullRomCurve3, Vector3, Color,
  RingGeometry, MeshBasicMaterial
} from "three";
import { BUILDINGS } from "./cutouts.js";
import { ACCENT, INK } from "./cv.js";

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => x * x * (3 - 2 * x);
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

function el(tag, attrs, children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "text") n.textContent = v;
    else if (k === "class") n.className = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const c of [].concat(children || [])) if (c !== null && c !== undefined && c !== false) n.append(c);
  return n;
}
function media(p) {
  const img = (p.images || [])[0];
  if (img) return el("img", { src: img.src, alt: img.caption || p.name, loading: "lazy", decoding: "async", class: img.fit === "contain" ? "fit-contain" : null });
  const box = document.createElement("div");
  box.innerHTML = window.COVERS ? window.COVERS(p.cover) : "";
  return box.firstElementChild || el("span");
}

/* ---------- the line on the ground ---------- */
const LINE_VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const LINE_FRAG = /* glsl */`
uniform float uReveal;
uniform float uLen;
uniform float uAlpha;
uniform vec3 uDone;
uniform vec3 uTodo;
varying vec2 vUv;
void main() {
  float along = vUv.x, across = abs(vUv.y - 0.5) * 2.0;
  float done = step(along, uReveal);
  float d = fract(along * uLen * 30.0);
  // walked: long dashes in vermilion. Still ahead: short pencil dots.
  float dash = mix(step(d, 0.3), step(d, 0.66), done);
  float edge = 1.0 - smoothstep(0.55, 1.0, across);
  float a = dash * edge * mix(0.32, 0.95, done) * uAlpha;
  if (a < 0.02) discard;
  gl_FragColor = vec4(mix(uTodo, uDone, done), a);
}`;

// height of the opened sheet at (x, z): its edges rise a little (the cockle in paper.js), plus a hair
const groundY = (x, z) => { const e = Math.max(Math.abs(x) / 1.05, Math.abs(z) / 1.485); return 0.004 + 0.014 * e ** 4; };

// a flat ribbon whose uv.x is the curve parameter (not arc length), so stop k sits at t = k / n
function ribbon(curve, width, segments) {
  const pos = new Float32Array((segments + 1) * 6);
  const uv = new Float32Array((segments + 1) * 4);
  const idx = [];
  const p = new Vector3(), t = new Vector3();
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    curve.getPoint(u, p);
    curve.getTangent(u, t);
    const nx = -t.z, nz = t.x, l = Math.hypot(nx, nz) || 1;
    const w = width / 2;
    const ax = p.x + (nx / l) * w, az = p.z + (nz / l) * w, bx = p.x - (nx / l) * w, bz = p.z - (nz / l) * w;
    pos.set([ax, groundY(ax, az), az, bx, groundY(bx, bz), bz], i * 6);
    uv.set([u, 0, u, 1], i * 4);
    if (i < segments) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("uv", new BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/* ---------- camera framing ---------- */
// look at `t` from the front, a little to one side, so a subject of size w x h fills its half of the screen.
// side +1: the card is on the left, the subject is shifted to the right half.
function frame(t, w, h, aspect, side, { fov, up = 0.36, fill = 0.62 } = {}) {
  const portrait = aspect < 0.8;
  fov = fov || (portrait ? 46 : 32);
  const vt = Math.tan((fov * Math.PI) / 360);
  const dist = portrait
    ? Math.max(h / (2 * vt * 0.4), w / (2 * vt * aspect * 0.82))
    : Math.max(h / (2 * vt * fill), w / (2 * vt * aspect * 0.4));
  const d = new Vector3(side * 0.26, up, 1).normalize();
  return {
    x: t.x + d.x * dist, y: t.y + d.y * dist, z: t.z + d.z * dist, tx: t.x, ty: t.y, tz: t.z, fov,
    sx: portrait ? 0 : side * 0.21, sy: portrait ? 0.2 : 0
  };
}
const KEYS = ["x", "y", "z", "tx", "ty", "tz", "fov", "sx", "sy"];

export function buildJourney({ data: D, world, ui, openDetail, onArrive }) {
  const P = D.person;
  const highlights = D.projects.filter((p) => p.highlight).sort((a, b) => a.highlight - b.highlight);
  const others = D.projects.filter((p) => !p.highlight).sort((a, b) => b.start.localeCompare(a.start));
  const stops = [];

  /* 0. arrival */
  stops.push({
    key: "arrival", label: "Arrival", ground: [0.0, 1.36], side: "left",
    cam(aspect, K) {
      const portrait = aspect < 0.8;
      return { ...K.k6, sx: portrait ? 0 : 0.13, sy: portrait ? 0.17 : 0 };
    },
    card: el("article", { class: "j-card j-arrival" }, [
      el("p", { class: "j-label", text: P.company }),
      el("h1", { class: "j-name", text: P.name }),
      el("p", { class: "j-role", text: P.title }),
      el("p", { class: "j-intro", text: P.intro }),
      el("dl", { class: "j-ledger" }, D.proof.map(([num, unit, label]) => el("div", {}, [
        el("dd", {}, [el("b", { text: num }), unit ? el("span", { text: " " + unit }) : null]),
        el("dt", { text: label })
      ])))
    ])
  });

  /* 1-6. the six buildings */
  highlights.forEach((p, i) => {
    const b = world.buildings[p.id];
    if (!b) return;
    const def = BUILDINGS[p.id];
    const bx = b.hinge.position.x, bz = b.hinge.position.z;
    const side = i % 2 ? -1 : 1;
    stops.push({
      key: p.id, label: p.name, ground: [bx, bz + 0.17], side: side > 0 ? "left" : "right", building: p.id,
      cam(aspect) { return frame(new Vector3(bx, def.h * 0.5, bz), def.w, def.h, aspect, side); },
      card: el("article", { class: "j-card j-work" }, [
        el("p", { class: "j-label" }, [el("span", { class: "j-no", text: "Plate " + ROMAN[i] }), " \u00b7 ", D.CATEGORIES[p.category]]),
        el("h2", { class: "j-title", text: p.name }),
        el("p", { class: "j-sum", text: p.summary }),
        el("p", { class: "j-meta" }, [el("b", { text: p.role }), " ", el("span", { text: p.period })]),
        p.facts && p.facts.length ? el("dl", { class: "j-facts" }, p.facts.map(([v, l]) => el("div", {}, [el("dd", { text: v }), el("dt", { text: l })]))) : null,
        el("button", { type: "button", class: "j-photo", "aria-haspopup": "dialog", "aria-label": "Open " + p.name, onclick: () => openDetail(p.id) }, media(p)),
        el("ul", { class: "j-made" }, p.stack.map((s) => el("li", { text: s }))),
        el("button", { type: "button", class: "j-more", "aria-haspopup": "dialog", onclick: () => openDetail(p.id), text: "Read the full story \u2192" })
      ])
    });
  });

  /* 7. the village */
  stops.push({
    key: "village", label: "The village", ground: [0.2, -0.12], side: "bottom",
    cam(aspect) {
      const portrait = aspect < 0.8;
      const t = new Vector3(0.12, 0.06, -0.36);
      return portrait
        ? { x: 0.12, y: 1.55, z: 1.9, tx: t.x, ty: t.y, tz: t.z, fov: 46, sx: 0, sy: 0.2 }
        : { x: 0.12, y: 0.98, z: 1.2, tx: t.x, ty: t.y, tz: t.z, fov: 36, sx: 0, sy: 0.16 };
    },
    card: el("article", { class: "j-card j-village" }, [
      el("p", { class: "j-label", text: "The village" }),
      el("h2", { class: "j-title", text: `${others.length} more works` }),
      el("p", { class: "j-sum", text: "Every house is a project. The number over its door is its place in the index. Open one for the full story." }),
      el("ol", { class: "j-index" }, others.map((p, k) => el("li", {}, el("button", {
        type: "button", "aria-haspopup": "dialog", "data-id": p.id,
        onclick: () => openDetail(p.id),
        onpointerenter: () => (api.hot = p.id), onpointerleave: () => (api.hot = null),
        onfocus: () => (api.hot = p.id), onblur: () => (api.hot = null)
      }, [
        el("span", { class: "j-index-no", text: String(highlights.length + k + 1).padStart(2, "0") }),
        el("span", { class: "j-index-name", text: p.name }),
        el("span", { class: "j-index-cat", text: D.CATEGORIES[p.category] })
      ]))))
    ])
  });

  /* 8. the flock: skills */
  const used = (s) => D.projects.filter((p) => p.stack.includes(s));
  const usedBox = el("div", { class: "j-used", "aria-live": "polite" });
  function showUsed(s, btn) {
    const list = used(s);
    usedBox.replaceChildren(
      el("p", { class: "j-label" }, ["Made with ", el("b", { text: s })]),
      list.length
        ? el("ul", {}, list.map((p) => el("li", {}, el("button", { type: "button", "aria-haspopup": "dialog", onclick: () => openDetail(p.id), text: p.name }))))
        : el("p", { class: "j-sum", text: "Used outside the listed projects." })
    );
    skillsCard.querySelectorAll(".j-skill").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
  }
  const skillsCard = el("article", { class: "j-card j-skills" }, [
    el("p", { class: "j-label", text: "The flock" }),
    el("h2", { class: "j-title", text: "Skills" }),
    el("p", { class: "j-sum", text: "These flew off the CV when it folded. Pick one to see the works made with it." }),
    ...Object.entries(D.skills).map(([group, items]) => el("div", { class: "j-skill-group" }, [
      el("h3", { class: "j-label", text: group }),
      el("p", {}, items.map((s) => {
        const n = used(s).length;
        const b = el("button", { type: "button", class: "j-skill", "aria-pressed": "false" }, [s, n ? el("sup", { text: String(n) }) : null]);
        b.addEventListener("click", () => showUsed(s, b));
        return b;
      }))
    ])),
    usedBox
  ]);
  stops.push({
    key: "skills", label: "Skills", ground: [0.08, -0.62], side: "left",
    cam(aspect) {
      const portrait = aspect < 0.8;
      return portrait
        ? { x: 0, y: 0.32, z: 1.15, tx: 0, ty: 1.02, tz: -0.95, fov: 62, sx: 0, sy: 0.18 }
        : { x: -0.05, y: 0.3, z: 0.62, tx: 0.05, ty: 0.98, tz: -0.95, fov: 54, sx: 0.15, sy: 0 };
    },
    card: skillsCard
  });

  /* 9. the river: method */
  const steps = D.process.map(([h, t], i) => el("li", { class: "j-step" }, [
    el("span", { class: "j-step-no", text: String(i + 1) }),
    el("div", {}, [el("h3", { text: h }), el("p", { text: t })]),
    el("span", { class: "j-step-tick", "aria-hidden": "true", text: "\u2713" })
  ]));
  stops.push({
    key: "method", label: "Method", ground: [0.24, -0.88], side: "right",
    cam(aspect) {
      const portrait = aspect < 0.8;
      return portrait
        ? { x: 0.0, y: 0.34, z: 0.55, tx: 0.26, ty: 0.16, tz: -1.05, fov: 56, sx: 0, sy: 0.18 }
        : { x: -0.08, y: 0.24, z: 0.2, tx: 0.3, ty: 0.16, tz: -1.05, fov: 44, sx: -0.16, sy: 0 };
    },
    card: el("article", { class: "j-card j-method" }, [
      el("p", { class: "j-label", text: "Down the river" }),
      el("h2", { class: "j-title", text: "Method" }),
      el("p", { class: "j-sum", text: "How I build with AI: solo, from the first spec to the server. Every project goes through the same four steps." }),
      el("ol", { class: "j-steps" }, steps)
    ]),
    arrive() {
      steps.forEach((s, i) => { s.classList.remove("done"); setTimeout(() => s.classList.add("done"), 250 + i * 420); });
    }
  });

  /* 10. the letter */
  const photo = el("figure", { class: "j-portrait" }, el("img", { src: "person.jpeg", alt: P.name, width: "400", height: "400", loading: "lazy" }));
  stops.push({
    key: "letter", label: "Letter", ground: [0.36, -1.2], side: "left",
    cam(aspect) {
      const portrait = aspect < 0.8;
      return portrait
        ? { x: 0.3, y: 0.5, z: 0.2, tx: 0.46, ty: 0.42, tz: -1.3, fov: 52, sx: 0, sy: 0.2 }
        : { x: 0.2, y: 0.42, z: -0.32, tx: 0.46, ty: 0.38, tz: -1.3, fov: 42, sx: 0.18, sy: 0 };
    },
    card: el("article", { class: "j-card j-letter" }, [
      photo,
      el("p", { class: "j-label", text: "A letter" }),
      el("h2", { class: "j-big" }, [el("span", { text: "Let's build " }), el("em", { text: "something." })]),
      el("a", { class: "j-mail", href: "mailto:" + P.email, text: P.email }),
      el("ul", { class: "j-contact" }, [
        el("li", {}, el("a", { href: "tel:" + P.phone.replace(/[^\d+]/g, ""), text: P.phone })),
        el("li", {}, el("a", { href: P.linkedin, rel: "noopener", target: "_blank", text: "LinkedIn" })),
        el("li", { text: P.location })
      ]),
      el("a", { class: "j-ink", href: P.resumePdf, download: true, text: "Download the CV (PDF)" }),
      el("p", { class: "j-sign", text: "\u2014 " + P.name })
    ])
  });

  /* 11. return */
  const replay = el("button", { type: "button", class: "j-ink", text: "Fold it again" });
  stops.push({
    key: "return", label: "Return", ground: [0.4, -1.42], side: "bottom",
    cam(aspect, K) { return { ...K.k5, sx: 0, sy: aspect < 0.8 ? 0.16 : 0.12 }; },
    card: el("article", { class: "j-card j-end" }, [
      el("p", { class: "j-big-line", text: "This world is folded from my CV." }),
      el("p", { class: "j-sum", text: "Every bird was a skill, every window a project name, every house a work, every road a line of my story." }),
      el("p", { class: "j-actions" }, [replay, el("a", { class: "j-more", href: P.resumePdf, download: true, text: "or keep the flat copy (PDF)" })])
    ])
  });

  /* ---------- the line ---------- */
  const Y = 0.0026;
  const pts = stops.map((s) => new Vector3(s.ground[0], Y, s.ground[1]));
  const curve = new CatmullRomCurve3(pts, false, "centripetal");
  const lineMat = new ShaderMaterial({
    vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    uniforms: {
      uReveal: { value: 0 }, uLen: { value: curve.getLength() }, uAlpha: { value: 0 },
      uDone: { value: new Color(ACCENT).convertLinearToSRGB() }, uTodo: { value: new Color(INK).convertLinearToSRGB() }
    }
  });
  const line = new Mesh(ribbon(curve, 0.022, 900), lineMat);
  line.renderOrder = 3;
  line.visible = false;
  world.root.add(line);
  const ringGeo = new RingGeometry(0.018, 0.03, 40);
  ringGeo.rotateX(-Math.PI / 2);
  const rings = pts.map((p) => {
    const m = new Mesh(ringGeo, new MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0, depthWrite: false }));
    m.position.copy(p).setY(groundY(p.x, p.z) + 0.0006);
    m.renderOrder = 3;
    m.visible = false;
    world.root.add(m);
    return m;
  });

  /* ---------- DOM: cards, rail, spacer ---------- */
  stops.forEach((s, i) => {
    s.card.classList.add("j-" + s.side);
    s.card.inert = true;
    s.card.setAttribute("aria-hidden", "true");
    s.card.dataset.stop = i;
    ui.cards.append(s.card);
    s.o = -1;
  });
  replay.addEventListener("click", () => api.onReplay && api.onReplay());

  const railList = el("ol", {}, stops.map((s, i) => el("li", {}, el("button", {
    type: "button", "data-stop": i, "aria-label": `${i + 1}. ${s.label}`, onclick: () => api.go(i)
  }, [el("span", { class: "j-dot", "aria-hidden": "true" }), el("span", { class: "j-rail-label", text: s.label })]))));
  ui.rail.append(el("span", { class: "j-rail-track", "aria-hidden": "true" }, el("span", { class: "j-rail-fill" })), railList);
  const railFill = ui.rail.querySelector(".j-rail-fill");
  const railBtns = [...railList.querySelectorAll("button")];

  function layoutSpace() {
    const h = window.innerHeight;
    ui.space.replaceChildren(...stops.map(() => el("div", { class: "j-snap", style: `height:${h}px` })));
  }

  /* ---------- api ---------- */
  let active = -1, cue = true;
  const api = {
    stops, hot: null, P: 0, onReplay: null,
    target() { return window.scrollY / window.innerHeight; },
    enable() {
      layoutSpace();
      document.documentElement.classList.add("exp-scroll");
      window.scrollTo(0, 0);
      line.visible = true;
      rings.forEach((r) => (r.visible = true));
      ui.rail.hidden = false;
      ui.cue.hidden = false;
      cue = true;
    },
    disable() {
      document.documentElement.classList.remove("exp-scroll");
      window.scrollTo(0, 0);
      ui.space.replaceChildren();
      line.visible = false;
      rings.forEach((r) => (r.visible = false));
      lineMat.uniforms.uAlpha.value = 0;
      ui.rail.hidden = true;
      ui.cue.hidden = true;
      stops.forEach((s) => { s.o = -1; s.card.style.opacity = 0; s.card.inert = true; s.card.setAttribute("aria-hidden", "true"); s.card.classList.remove("on"); });
      active = -1; api.P = 0;
    },
    resize() { if (document.documentElement.classList.contains("exp-scroll")) layoutSpace(); },
    go(i) {
      window.scrollTo({ top: i * window.innerHeight, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    },
    stopOf(id) { return stops.findIndex((s) => s.building === id); },
    // camera for progress P (0 .. stops-1). Between stops it rests for a moment, then travels with a small hop.
    camera(Pv, aspect, K, out) {
      const n = stops.length;
      Pv = Math.min(n - 1, Math.max(0, Pv));
      const i = Math.min(n - 2, Math.floor(Pv));
      const e = smooth(clamp01((Pv - i - 0.12) / 0.76));
      const a = stops[i].cam(aspect, K), b = stops[i + 1].cam(aspect, K);
      KEYS.forEach((k) => (out[k] = a[k] + (b[k] - a[k]) * e));
      const far = Math.hypot(a.x - b.x, a.z - b.z);
      out.y += Math.sin(Math.PI * e) * Math.min(0.35, 0.05 + far * 0.16);
      return out;
    },
    // fade cards, draw the line, move the rail
    update(Pv, fadeIn) {
      const n = stops.length;
      api.P = Pv;
      lineMat.uniforms.uAlpha.value = fadeIn;
      lineMat.uniforms.uReveal.value = Math.min(1, Pv / (n - 1) + 0.0005);
      rings.forEach((r, i) => {
        const k = clamp01(1.2 - Math.abs(Pv - i) * 1.6);
        r.material.opacity = fadeIn * (i <= Pv + 0.02 ? 0.9 : 0.35);
        r.scale.setScalar(1 + k * 0.9);
      });
      stops.forEach((s, i) => {
        const d = Pv - i;
        const o = fadeIn * (1 - smooth(clamp01((Math.abs(d) - 0.14) / 0.26)));
        if (Math.abs(o - s.o) < 0.002) return;
        s.o = o;
        s.card.style.opacity = o.toFixed(3);
        s.card.style.setProperty("--dy", (-d * 60).toFixed(1) + "px");
        const on = o > 0.6;
        if (on !== s.card.classList.contains("on")) {
          s.card.classList.toggle("on", on);
          s.card.inert = !on;
          s.card.setAttribute("aria-hidden", String(!on));
        }
      });
      const now = Math.round(Pv);
      if (now !== active) {
        active = now;
        railBtns.forEach((b, i) => { b.toggleAttribute("aria-current", i === now); b.classList.toggle("past", i < now); });
        if (stops[now].arrive) stops[now].arrive();
        if (onArrive) onArrive(now, stops[now]);
      }
      railFill.style.transform = `scaleY(${(Pv / (n - 1)).toFixed(4)})`;
      if (cue && Pv > 0.25) { cue = false; ui.cue.classList.add("gone"); }
      if (!cue && Pv < 0.05) { cue = true; ui.cue.classList.remove("gone"); }
    }
  };
  return api;
}
