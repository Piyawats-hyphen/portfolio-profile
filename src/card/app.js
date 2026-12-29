/*
  UNFOLD, option A: the resume is a pop-up card (docs/card-storyboard.md). Prototype of beats 0 to 4.

  0 Desk     a lamp switches on, the resume slides into the light and prints itself (the loading bar)
  1 Cuts     a glint runs along the knife cuts around the six drawings
  2 Fold-up  the top half lifts along the crease; the six drawings stand up as buildings
  3 Sunset   the lamp swings over the card and sets behind it; the wall glows, a watermark sun appears
  4 Guide    a small paper figure printed at the start of the route peels up off the floor and stands

  The visitor clicks "Click to start" once the resume has printed. The click starts the music (score.js),
  and from then on the music is the opening's clock. The camera is a film edit (shots.js): shots cut
  on the music. Everything the card does comes from one value, the wall angle (card.js).
*/
import {
  WebGLRenderer, Scene, PerspectiveCamera, SpotLight, DirectionalLight, HemisphereLight, Mesh, PlaneGeometry,
  MeshStandardMaterial, Vector3, Vector2, Raycaster, Color, PCFShadowMap, ACESFilmicToneMapping,
  RepeatWrapping, FogExp2
} from "three";
import gsap from "gsap";
import "./card.css";
import { buildCard } from "./card.js";
import { PAPER_HEX, SHEET_W_MM as SHEET_W, SHEET_H_MM as SHEET_H, CREASE_MM as CREASE } from "./print.js";
import { deskTexture } from "../unfold/world.js";
import { Sound } from "../unfold/audio.js";
import { Score, CUE, onBeat } from "./score.js";
import { buildShots, shotCamera, flash } from "./shots.js";
import { createTour } from "./tour.js";

// the paper sounds of UNFOLD without its synth pad: the opening has its own music (score.js).
// Everything it plays, the music too, passes one more gain on the way out: the visitor's volume.
class CardSound extends Sound {
  constructor() { super(); this.level = 1; this.volume = null; }
  startPad() {}
  enable() {
    const first = !this.ctx;
    if (!super.enable()) return false;
    if (first) {
      this.volume = this.ctx.createGain();
      this.volume.gain.value = this.level * this.level;
      this.master.disconnect();
      this.master.connect(this.volume);
      this.volume.connect(this.ctx.destination);
    }
    return true;
  }
  // 0 to 1 from the volume slider, squared, as ears hear loudness: half way is -12 dB
  setLevel(v) {
    this.level = v;
    if (this.volume) this.volume.gain.setTargetAtTime(v * v, this.ctx.currentTime, 0.03);
  }
}

const RIGHT_ANGLE = Math.PI / 2;
// the wall starts to lift at LIFT_AT (music time), while the low tone falls
const LIFT_AT = 2.4;
const HOVER = new Color("#ffe1b8");
// the lamp's swing over the card: a curve from its desk position, over the top, to behind the wall.
// It ends straight behind the watermark sun (x 168 mm, 33 mm from the top), so the paper glows
// brightest there, and low enough that its light reaches the street through the cut-out holes.
const LAMP_A = new Vector3(1.4, 4.1, 1.7), LAMP_B = new Vector3(0.9, 5.0, -0.7), LAMP_C = new Vector3(0.63, 1.16, -3.0);
const AIM_A = new Vector3(0, 0, 0), AIM_C = new Vector3(0.63, 1.0, 1.0);

function timeOfDay() {
  const h = new Date().getHours();
  if (h >= 20 || h < 6) return "night";
  if (h >= 17 || h < 8) return "golden";
  return "day";
}
// back: the lamp once it is behind the card. fill: the room light that keeps the fronts readable.
// sun: how much more light the watermark lets through than plain paper (the moon at night is fainter).
const PALETTES = {
  day:    { back: "#ffdcb0", fill: "#fff3e4", fillI: 1.5, hemiSky: "#efe4d2", hemiI: 0.42, sun: 1.0, fog: "#120d09" },
  golden: { back: "#ffa75c", fill: "#ffe2c4", fillI: 1.35, hemiSky: "#f0c9a0", hemiI: 0.38, sun: 1.0, fog: "#140c07" },
  night:  { back: "#b9c8ff", fill: "#d9e0ff", fillI: 1.05, hemiSky: "#56628a", hemiI: 0.3, sun: 0.85, fog: "#07080d" }
};

// a camera key: look at `t` from direction `dir`, far enough that a box of half-size hw x hh fits
function fit(t, dir, hw, hh, aspect, fov) {
  const vt = Math.tan((fov * Math.PI) / 360);
  const dist = Math.max(hh / vt, hw / (vt * aspect));
  const d = new Vector3(...dir).normalize();
  return { x: t[0] + d.x * dist, y: t[1] + d.y * dist, z: t[2] + d.z * dist, tx: t[0], ty: t[1], tz: t[2], fov, roll: 0 };
}

export async function startUnfold({ data, canvas, ui, reduced, openDetail }) {
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const maxDpr = Math.min(window.devicePixelRatio || 1, small ? 1.75 : 2);
  let dpr = maxDpr;
  renderer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor("#050302", 1);

  const PAL = PALETTES[timeOfDay()];
  const html = document.documentElement;
  const scene = new Scene();
  scene.fog = new FogExp2(new Color(PAL.fog), 0);
  const camera = new PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.008, 60);
  const cam = { x: 0, y: 4.4, z: 3.0, tx: 0, ty: 0, tz: 0.08, fov: 38, roll: 0 };

  /* ---------- light ---------- */
  const lamp = new SpotLight("#ffe6c9", 0, 0, 0.62, 0.85, 2);
  lamp.position.copy(LAMP_A);
  lamp.target.position.copy(AIM_A);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  lamp.shadow.bias = -0.0006;
  lamp.shadow.normalBias = 0;
  lamp.shadow.camera.near = 0.4;
  lamp.shadow.camera.far = 14;
  scene.add(lamp, lamp.target);
  // the room light in front of the card: soft, from the upper left, so the fronts stay readable
  const fill = new DirectionalLight(PAL.fill, 0);
  fill.position.set(-1.6, 2.4, 3.2);
  fill.target.position.set(0, 0.3, 0);
  fill.castShadow = true;
  fill.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(fill.shadow.camera, { left: -1.4, right: 1.4, top: 1.4, bottom: -1.0, near: 0.5, far: 8 });
  fill.shadow.bias = -0.0005;
  fill.shadow.radius = 4;
  scene.add(fill, fill.target);
  const hemi = new HemisphereLight("#f1e2cc", "#1a110a", 0.18);
  scene.add(hemi);
  // light bounced off the lit floor onto everything that faces it (the wall, the building fronts).
  // Without it the lamp's shadows on the wall are pitch black, which white paper never is.
  // It comes from low in front, so it does not reach the desk, the floor or the tops.
  const bounce = new DirectionalLight("#f6e3c8", 0);
  bounce.position.set(0, 0.25, 2.2);
  bounce.target.position.set(0, 0.7, 0);
  scene.add(bounce, bounce.target);

  /* ---------- desk ---------- */
  const deskTex = deskTexture(small ? 1024 : 2048);
  deskTex.wrapS = deskTex.wrapT = RepeatWrapping;
  deskTex.repeat.set(2, 2);
  deskTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const deskMat = new MeshStandardMaterial({ map: deskTex, roughness: 0.62, metalness: 0 });
  const desk = new Mesh(new PlaneGeometry(16, 16), deskMat);
  desk.rotation.x = -Math.PI / 2;
  desk.position.y = -0.002;
  desk.receiveShadow = true;
  scene.add(desk);

  /* ---------- state ---------- */
  const S = { phase: "loading", t: 0, a: 0, guide: 0, turn: 0, desk: 1, fog: 0, lampT: 0 };
  const sound = new CardSound();
  const score = new Score();
  // what moves the opening on: "music" (the music's clock) or "gsap" (its own clock, without music)
  let clock = null;
  let manual = false;          // ?probe review scripts move the timeline themselves
  let soundChoice = null;      // the visitor's own choice on the Sound button, once they make one
  const stall = { t: -1, at: 0 };
  // the paper shader (card.js): light from the lamp behind a sheet passes through it
  const uniforms = {
    uGlowColor: { value: new Color("#ffeed1") }, // paper passes warm light: it holds back some blue
    uGlow: { value: 0.28 },                       // share of the light that passes through plain paper
    uPaper: { value: new Color(PAPER_HEX) },
    uSun: { value: PAL.sun }
  };
  let card = null, shots = null, tour = null, tl = null;
  let running = true, last = performance.now();
  let frames = 0, acc = 0, lastAdapt = last;
  const mouse = { x: 0, y: 0 };
  let parX = 0, parY = 0;
  // the wall bows while it moves: a small spring driven by the wall's speed
  const bend = { v: 0, x: 0, prevA: 0 };

  function applyCamera() {
    camera.fov = cam.fov;
    camera.updateProjectionMatrix();
    camera.position.set(cam.x + parX, cam.y + parY, cam.z);
    camera.lookAt(cam.tx, cam.ty, cam.tz);
    if (cam.roll) camera.rotateZ(cam.roll);
  }

  function frame(nowMs) {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (nowMs - last) / 1000);
    last = nowMs;
    if (S.phase === "playing" && clock === "music" && tl && !manual) followMusic(nowMs);
    if (card) {
      if (S.phase === "tour") tour.update(dt, cam, nowMs);
      else if (S.phase === "reading" || S.phase === "unreading") readerStep(dt);
      else if (shots && S.phase === "playing") {
        shotCamera(shots, S.t, cam);
        card.guide.rotation.y = S.turn * RIGHT_ANGLE;
      }
      // paper bows against the direction it moves, then springs back
      if (dt > 0) {
        const speed = (S.a - bend.prevA) / dt;
        bend.prevA = S.a;
        const target = reduced ? 0 : Math.max(-0.12, Math.min(0.12, -speed * 0.05));
        bend.v += ((target - bend.x) * 90 - bend.v * 11) * dt;
        bend.x += bend.v * dt;
      }
      card.pose(S.a, bend.x);
      card.poseGuide(S.guide);
      hoverGlow(dt);
    }
    if (S.lampT > 0) {
      const u = S.lampT, v = 1 - u;
      lamp.position.set(0, 0, 0).addScaledVector(LAMP_A, v * v).addScaledVector(LAMP_B, 2 * u * v).addScaledVector(LAMP_C, u * u);
      lamp.target.position.lerpVectors(AIM_A, AIM_C, u);
    }
    // the floor bounces the lamp only while the lamp shines on it, from the front
    bounce.intensity = 0.5 * (lamp.intensity / 55) * (1 - S.lampT);
    deskMat.color.setScalar(S.desk);
    scene.fog.density = S.fog;
    // the impact lights the picture up for a moment
    renderer.toneMappingExposure = 1 + (S.phase === "playing" ? flash(S.t) : 0);
    if (!reduced) {
      // the pointer moves the camera a little only once the opening is over: shots hold their frame
      const k = S.phase === "tour" ? 0.012 : S.phase === "playing" ? 0 : 0.03;
      parX += (mouse.x * k - parX) * Math.min(1, dt * 2);
      parY += (-mouse.y * k * 0.6 - parY) * Math.min(1, dt * 2);
    }
    applyCamera();
    renderer.render(scene, camera);
    adapt(nowMs, dt);
  }

  // keep 60 fps: lower the resolution when frames are slow, raise it again when there is room
  function adapt(nowMs, dt) {
    frames++; acc += dt;
    if (nowMs - lastAdapt < 2000) return;
    const avg = (acc / frames) * 1000;
    frames = 0; acc = 0; lastAdapt = nowMs;
    let next = dpr;
    if (avg > 24 && dpr > 1) next = Math.max(1, dpr - 0.25);
    else if (avg < 13 && dpr < maxDpr) next = Math.min(maxDpr, dpr + 0.25);
    if (next !== dpr) { dpr = next; renderer.setPixelRatio(dpr); renderer.setSize(window.innerWidth, window.innerHeight, false); }
  }

  // the opening is set to the time the visitor hears. If the music stops moving while the page is
  // in view (the audio device went away, for example), the opening goes on by its own clock.
  function followMusic(nowMs) {
    const t = score.time();
    if (t === null) { clock = "gsap"; tl.play(); return; }
    if (t > stall.t + 1e-4) { stall.t = t; stall.at = nowMs; }
    else if (!document.hidden && !score.suspended && nowMs - stall.at > 1500) { clock = "gsap"; tl.play(); return; }
    tl.time(Math.min(Math.max(t, tl.time()), tl.duration()));
  }

  /* ---------- the camera: the desk view before the click, then the film edit (shots.js) ---------- */
  const deskView = () => fit([0, 0, 0.08], [0, 0.78, 0.63], 1.16, 1.2, window.innerWidth / window.innerHeight, 38);
  const editShots = () => buildShots(card, window.innerWidth / window.innerHeight);

  /* ---------- the reader: the card folds flat again and the camera looks straight down at it ---------- */
  // The page lies on the desk: its top (the name) at z -1.485, its foot (the contact line) at z 1.485.
  // It fills the width of the screen; scrolling goes down the page, dragging moves it, pinching or
  // Ctrl and the wheel zoom in.
  const UP = new Vector3(0, 1, 0), DOWN_UP = new Vector3(0, 0, -1);
  const reader = { k: 0, from: null, z: 0, zt: 0, x: 0, xt: 0, zoom: 1, zoomT: 1 };
  let readTl = null;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  function readFit() {
    const aspect = window.innerWidth / window.innerHeight;
    const fov = 34, t = Math.tan((fov * Math.PI) / 360);
    const h = (2.1 + 0.16) / (2 * t * aspect) / reader.zoom;
    const vh = h * t, vw = vh * aspect;          // half of what is seen, measured on the paper
    // margins: room above the page for the hint, below it for the buttons
    return { fov, h, vh, zMin: -Math.max(0, 1.485 + 0.14 - vh), zMax: Math.max(0, 1.485 + 0.12 - vh), xMax: Math.max(0, 1.05 + 0.04 - vw) };
  }
  function readerStep(dt) {
    reader.zoom += (reader.zoomT - reader.zoom) * (1 - Math.exp(-dt * 8));
    const f = readFit();
    reader.zt = clamp(reader.zt, f.zMin, f.zMax);
    reader.xt = clamp(reader.xt, -f.xMax, f.xMax);
    reader.z += (reader.zt - reader.z) * (1 - Math.exp(-dt * 10));
    reader.x += (reader.xt - reader.x) * (1 - Math.exp(-dt * 10));
    // the hint has done its job once the page has moved
    if (!readHint.hidden && Math.abs(reader.z - reader.start) > 0.08) readHint.classList.add("gone");
    const a = reader.from, k = reader.k, m = (p, q) => p + (q - p) * k;
    cam.x = m(a.x, reader.x); cam.y = m(a.y, f.h); cam.z = m(a.z, reader.z);
    cam.tx = m(a.tx, reader.x); cam.ty = m(a.ty, 0); cam.tz = m(a.tz, reader.z);
    cam.fov = m(a.fov, f.fov); cam.roll = 0;
    camera.up.lerpVectors(UP, DOWN_UP, k).normalize();
  }
  function openReader() {
    if (S.phase !== "tour") return;
    S.phase = "reading";
    tour.suspend();
    hovered = null; if (ui.tip) ui.tip.hidden = true;
    canvas.style.cursor = "default";
    reader.from = tour.endView({ ...cam });
    reader.k = 0; reader.zoom = reader.zoomT = 1; reader.x = reader.xt = 0;
    reader.z = reader.zt = reader.start = readFit().zMin;      // start at the top of the page
    const H = { up: 1 };
    const C = (hex) => { const c = new Color(hex); return { r: c.r, g: c.g, b: c.b }; };
    if (readTl) readTl.kill();
    sound.rustle(1.4);
    // the houses and the guide lie down, the wall folds flat, the lamp swings back over the front
    readTl = gsap.timeline()
      .to(H, { up: 0, duration: 0.45, ease: "power2.in", onUpdate: () => card.houses.forEach((h, i) => card.poseHouse(i, Math.min(h.up, H.up))) }, 0)
      .to(S, { guide: 0, duration: 0.5, ease: "power2.in" }, 0)
      .to(S, { a: 0, duration: 1.5, ease: "power2.inOut" }, 0.3)
      .to(S, { lampT: 0, duration: 1.7, ease: "sine.inOut" }, 0.2)
      .to(lamp, { angle: 0.62, penumbra: 0.85, intensity: 55, duration: 1.7 }, 0.2)
      .to(lamp.color, { ...C("#ffe6c9"), duration: 1.7 }, 0.2)
      .to(reader, { k: 1, duration: reduced ? 0 : 1.6, ease: "power2.inOut" }, 0.7)
      .call(() => {
        readBar(true);
        ui.live.textContent = "The card folds flat. The whole resume, from the top: scroll to read on.";
      }, null, 1.2);
    if (reduced) readTl.progress(1);
  }
  function closeReader() {
    if (S.phase !== "reading") return;
    S.phase = "unreading";
    readBar(false);
    const C = (hex) => { const c = new Color(hex); return { r: c.r, g: c.g, b: c.b }; };
    if (readTl) readTl.kill();
    sound.rustle(1.2);
    readTl = gsap.timeline({ onComplete: () => { camera.up.copy(UP); S.phase = "tour"; tour.resume(); } })
      .to(reader, { k: 0, duration: 1.4, ease: "power2.inOut" }, 0)
      .to(S, { a: RIGHT_ANGLE, duration: 1.3, ease: "power2.inOut" }, 0.3)
      .to(S, { lampT: 1, duration: 1.6, ease: "sine.inOut" }, 0.2)
      .to(lamp, { angle: 0.85, penumbra: 0.9, intensity: 70, duration: 1.6 }, 0.2)
      .to(lamp.color, { ...C(PAL.back), duration: 1.6 }, 0.2)
      .to(S, { guide: 1, duration: 0.8, ease: "back.out(1.7)" }, 1.2)
      // the houses spring up again as the wall arrives, one after another
      .add(() => card.houses.forEach((h, i) => gsap.to(h, {
        up: 1, duration: reduced ? 0 : 0.55, delay: reduced ? 0 : i * 0.09, ease: "back.out(1.7)",
        onUpdate: () => card.poseHouse(i, h.up)
      })), 1.0);
    if (reduced) readTl.progress(1);
  }
  // reading: the wheel goes down the page (Ctrl and the wheel, as a trackpad pinch sends it, zooms)
  window.addEventListener("wheel", (e) => {
    if (S.phase !== "reading" || reader.k < 0.98 || html.classList.contains("modal-open")) return;
    if (e.ctrlKey) {
      e.preventDefault();
      reader.zoomT = clamp(reader.zoomT * Math.exp(-e.deltaY * 0.01), 1, 3.5);
      return;
    }
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 16; else if (e.deltaMode === 2) dy *= window.innerHeight;
    reader.zt += dy * ((2 * readFit().vh) / window.innerHeight);
  }, { passive: false });
  // reading: drag to move the page, two fingers to zoom
  const touches = new Map();
  let pinch = null;
  canvas.addEventListener("pointerdown", (e) => {
    if (S.phase !== "reading") return;
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) {
      const [p, q] = [...touches.values()];
      pinch = { d: Math.hypot(p.x - q.x, p.y - q.y), zoom: reader.zoomT };
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (S.phase !== "reading" || !touches.has(e.pointerId)) return;
    const was = touches.get(e.pointerId);
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2 && pinch) {
      const [p, q] = [...touches.values()];
      reader.zoomT = clamp(pinch.zoom * (Math.hypot(p.x - q.x, p.y - q.y) / pinch.d), 1, 3.5);
      return;
    }
    const s = (2 * readFit().vh) / window.innerHeight;
    reader.zt -= (e.clientY - was.y) * s;
    reader.xt -= (e.clientX - was.x) * s;
  });
  const lift = (e) => { touches.delete(e.pointerId); if (touches.size < 2) pinch = null; };
  canvas.addEventListener("pointerup", lift);
  canvas.addEventListener("pointercancel", lift);
  window.addEventListener("keydown", (e) => {
    if (S.phase !== "reading" || html.classList.contains("modal-open") || e.altKey || e.ctrlKey || e.metaKey) return;
    const page = 2 * readFit().vh;
    const onButton = document.activeElement && /^(BUTTON|A|INPUT)$/.test(document.activeElement.tagName);
    if (e.key === "Escape") closeReader();
    else if (e.key === "ArrowDown") reader.zt += page * 0.15;
    else if (e.key === "ArrowUp") reader.zt -= page * 0.15;
    else if (e.key === "PageDown" || (e.key === " " && !onButton)) reader.zt += page * 0.8;
    else if (e.key === "PageUp") reader.zt -= page * 0.8;
    else if (e.key === "Home") reader.zt = -1e3;
    else if (e.key === "End") reader.zt = 1e3;
    else if (e.key === "+" || e.key === "=") reader.zoomT = clamp(reader.zoomT * 1.25, 1, 3.5);
    else if (e.key === "-") reader.zoomT = clamp(reader.zoomT / 1.25, 1, 3.5);
    else return;
    e.preventDefault();
  });

  /* ---------- pointer ---------- */
  const ray = new Raycaster(), ndc = new Vector2();
  let hovered = null;
  canvas.addEventListener("pointermove", (e) => {
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = (e.clientY / window.innerHeight) * 2 - 1;
    if (S.phase !== "tour" && S.phase !== "reading") return;
    const b = pick(e);
    hovered = b;
    canvas.style.cursor = b ? "pointer" : S.phase === "reading" ? "grab" : "default";
    if (!ui.tip) return;
    if (!b) { ui.tip.hidden = true; return; }
    ui.tip.textContent = b.name;
    ui.tip.hidden = false;
    ui.tip.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 16}px)`;
  });
  canvas.addEventListener("pointerleave", () => { hovered = null; if (ui.tip) ui.tip.hidden = true; });
  let downAt = null;
  canvas.addEventListener("pointerdown", (e) => { downAt = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener("pointerup", (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8) return;
    if (S.phase === "idle") { begin(); return; }
    if (S.phase !== "tour" && S.phase !== "reading") return;
    const b = pick(e);
    if (!b) return;
    sound.click();
    if (b.read) openReader(); else openDetail(b.id);
  });
  canvas.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && S.phase === "idle") { e.preventDefault(); begin(); }
  });
  // Scrolling does not hurry the opening along: the music cannot speed up. Skip ends it.
  // After the opening, scrolling walks the guide (tour.js).

  // what is under the pointer: a building (inside its box or one of its roofs, in building
  // coordinates), a house (standing or still printed on the river bank), or, at the end of the walk,
  // the paper itself, which opens the reader
  const READ = { read: true, id: null, name: "Read the whole resume" };
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const paper = S.phase === "tour" && tour.atEnd ? READ : null;
    const hits = ray.intersectObjects([...card.buildings.map((b) => b.front), ...card.houses.map((h) => h.mesh), card.floor, card.wall], false);
    for (const h of hits) {
      if (h.object === card.wall) return paper;
      if (h.object === card.floor) return houseAt(h.uv.x * SHEET_W, SHEET_H - h.uv.y * (SHEET_H - CREASE)) || paper;
      const hs = h.object.userData.house;
      if (hs) {
        // the house's own sheet region: x across from its centre, height up from its base line
        const x = (h.uv.x - 0.5) * (hs.R.x1 - hs.R.x0), hh = h.uv.y * (hs.R.y1 - hs.R.y0) - 0.4;
        if (inside(hs.outline, x, hh)) return hs;
        continue;
      }
      const b = h.object.userData.building;
      // uv.y is 1 - (distance from the top of the strip) / span; height above ground = uv.y * span
      const x = (h.uv.x - 0.5) * b.W, hh = h.uv.y * (b.Hb + b.D);
      if (Math.abs(x) <= b.W / 2 && hh >= 0 && hh <= b.Hb) return b;
      if (b.roofs.some((poly) => inside(poly, x, hh))) return b;
    }
    return null;
  }
  // a house: its drawing and its name fill a cell of the river bank (layout.js, buildPrint)
  function houseAt(x, y) {
    const hs = card.print.houses;
    if (!hs.length) return null;
    const cell = hs.length > 1 ? hs[1].x - hs[0].x : SHEET_W;
    return hs.find((h) => Math.abs(x - h.x) <= (cell - 1.6) / 2 && y >= h.base - 10 && y <= h.base + 9) || null;
  }
  // the building or house under the pointer glows a little, like a lit window
  function hoverGlow(dt) {
    const k = Math.min(1, dt * 8);
    card.buildings.forEach((b) => {
      const m = b.front.material;
      m.emissiveIntensity += ((hovered && hovered.id === b.id ? 0.12 : 0) - m.emissiveIntensity) * k;
    });
    card.houses.forEach((h) => {
      const m = h.mesh.material;
      m.emissiveIntensity += ((hovered && hovered.id === h.id ? 0.16 : 0) - m.emissiveIntensity) * k;
    });
  }

  window.addEventListener("resize", () => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    if (card) {
      shots = editShots();
      if (tour) tour.resize(window.innerWidth / window.innerHeight);
      if (S.phase === "loading" || S.phase === "idle") Object.assign(cam, deskView());
    }
  });

  /* ---------- buttons: start, sound, volume, skip, replay ---------- */
  function markSound(on) {
    ui.sound.setAttribute("aria-pressed", String(on));
    ui.sound.textContent = on ? "Sound on" : "Sound off";
  }
  ui.sound.addEventListener("click", () => {
    if (sound.on) { sound.disable(); soundChoice = false; markSound(false); }
    else if (sound.enable()) { soundChoice = true; markSound(true); }
  });
  // a speaker in the page's ink; on the start page its waves beat
  const speaker = (beat) => {
    const wave = beat ? ' class="c-wave"' : "";
    return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">'
      + '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke="none"/>'
      + `<path${wave} d="M15.5 9a4 4 0 0 1 0 6"/><path${wave} d="M18.2 6.4a7.6 7.6 0 0 1 0 11.2"/></svg>`;
  };
  // the volume: a slider beside the Sound button, there from the start page on, for anyone who
  // wants the music quieter. It sets the level; the button still turns the sound on and off.
  const audioBox = document.createElement("div");
  audioBox.className = "c-audio";
  const volume = document.createElement("label");
  volume.className = "c-volume";
  volume.innerHTML = speaker(false);
  const slider = document.createElement("input");
  Object.assign(slider, { type: "range", min: "0", max: "100", step: "5", value: "100" });
  slider.setAttribute("aria-label", "Volume");
  volume.append(slider);
  ui.sound.before(audioBox);
  audioBox.append(volume, ui.sound);
  const showLevel = () => {
    slider.style.setProperty("--v", `${slider.value}%`);
    slider.setAttribute("aria-valuetext", `${slider.value}%`);
  };
  showLevel();
  slider.addEventListener("input", () => {
    const v = slider.value / 100;
    sound.setLevel(v);
    showLevel();
    // turning the volume up is asking to hear it: the sound comes on if it was off
    if (v > 0 && !sound.on && sound.enable()) { soundChoice = true; markSound(true); }
  });
  // on the slider the arrow keys and a finger move the slider, not the walk or the reader
  slider.addEventListener("keydown", (e) => { if (/^(Arrow|Page|Home$|End$)/.test(e.key)) e.stopPropagation(); });
  audioBox.addEventListener("touchstart", (e) => e.stopPropagation(), { passive: true });
  const layer = canvas.parentElement.querySelector(".exp-ui");
  // the film frame: black bars close in to 2.39:1 for the opening and open again after it
  const bars = document.createElement("div");
  bars.className = "c-bars";
  bars.setAttribute("aria-hidden", "true");
  bars.append(document.createElement("i"), document.createElement("i"));
  canvas.parentElement.insertBefore(bars, layer);
  const barSize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    // 2.39:1 on a wide screen; a phone held upright keeps a thin band, or it would see nothing
    return w / h < 1 ? Math.round(h * 0.06) : Math.max(0, Math.round((h - w / 2.39) / 2));
  };
  // black between shots: the opening starts from it on the first sound
  const blackout = document.createElement("div");
  blackout.className = "c-black";
  blackout.setAttribute("aria-hidden", "true");
  canvas.parentElement.insertBefore(blackout, layer);
  // the title on the heaviest hit, like a film's: the name and the job, from data.js
  const title = document.createElement("div");
  title.className = "c-title";
  title.setAttribute("aria-hidden", "true");
  const titleName = document.createElement("p");
  titleName.className = "c-title-name"; titleName.textContent = data.person.name;
  const titleJob = document.createElement("p");
  titleJob.className = "c-title-job"; titleJob.textContent = data.person.title;
  title.append(titleName, titleJob);
  canvas.parentElement.insertBefore(title, layer);
  // browsers let a page make sound only after a click, so the opening waits for one. The whole
  // page is the button, so no one misses it, and it reminds the visitor to turn the sound up.
  const startBtn = document.createElement("button");
  startBtn.type = "button"; startBtn.className = "c-start"; startBtn.hidden = true;
  const startIn = document.createElement("span");
  startIn.className = "c-start-in";
  const startLabel = document.createElement("span");
  startLabel.className = "c-start-title"; startLabel.textContent = "Click to start";
  const startSound = document.createElement("span");
  startSound.className = "c-start-sound";
  startSound.innerHTML = speaker(true);
  startSound.append("Don't forget to turn on your sound and turn up the volume.");
  const startNote = document.createElement("span");
  startNote.className = "c-start-note";
  startNote.textContent = "The opening plays with music. You can turn it down at the top right.";
  startIn.append(startLabel, startSound, startNote);
  startBtn.append(startIn);
  layer.append(startBtn);
  startBtn.addEventListener("click", () => begin());
  const bar = document.createElement("div");
  bar.className = "c-bar";
  const skipBtn = document.createElement("button");
  skipBtn.type = "button"; skipBtn.className = "exp-btn"; skipBtn.textContent = "Skip"; skipBtn.hidden = true;
  const replayBtn = document.createElement("button");
  replayBtn.type = "button"; replayBtn.className = "exp-btn"; replayBtn.textContent = "Fold it again"; replayBtn.hidden = true;
  bar.append(skipBtn, replayBtn);
  layer.append(bar);
  // the reader's own controls: back to the city, and the flat copy
  const backBtn = document.createElement("button");
  backBtn.type = "button"; backBtn.className = "exp-btn"; backBtn.textContent = "Stand it up again"; backBtn.hidden = true;
  const pdfBtn = document.createElement("a");
  pdfBtn.className = "exp-btn"; pdfBtn.href = data.person.resumePdf; pdfBtn.setAttribute("download", "");
  pdfBtn.textContent = "Download the resume (PDF)"; pdfBtn.hidden = true;
  bar.prepend(pdfBtn, backBtn);
  backBtn.addEventListener("click", () => closeReader());
  const readHint = document.createElement("p");
  readHint.className = "c-end c-read-hint"; readHint.hidden = true;
  const hintA = document.createElement("span"); hintA.textContent = "The whole resume";
  const hintB = document.createElement("span");
  hintB.textContent = window.matchMedia("(pointer: coarse)").matches
    ? "Drag to read, pinch to zoom. Tap a building or a house for its story."
    : "Scroll to read. Click a building or a house for its story.";
  readHint.append(hintA, hintB);
  layer.append(readHint);
  function readBar(on) {
    backBtn.hidden = pdfBtn.hidden = readHint.hidden = !on;
    readHint.classList.remove("gone");
    replayBtn.hidden = on;
  }
  skipBtn.addEventListener("click", () => { if (tl) { score.stop(1.2); tl.progress(1); } });
  replayBtn.addEventListener("click", () => {
    reset();
    // wake the sound inside the click: some browsers allow it only there
    if (sound.ctx) sound.ctx.resume();
    setTimeout(begin, 300);
  });
  // the music and its clock stop while the page is out of sight, so nothing is missed
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) score.suspend();
    else if (running) score.resume();
  });

  /* ---------- start: lamp on, then build the paper ---------- */
  applyCamera();
  requestAnimationFrame(frame);
  gsap.to(lamp, { intensity: 55, duration: 0.5, delay: 0.15, ease: "power2.out" });
  gsap.fromTo(hemi, { intensity: 0 }, { intensity: 0.18, duration: 0.8, delay: 0.15 });
  ui.live.textContent = "A desk lamp switches on. A sheet of paper slides into the light.";

  // the resume is set in Fraunces. Give up after 2.5 s and print in Georgia.
  // The portrait printed on the resume (public/person.jpeg) loads alongside; without it the resume prints without it.
  const portrait = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "person.jpeg";
  });
  await Promise.race([
    Promise.all(['600 40px "Fraunces"', '400 40px "Fraunces"', 'italic 400 40px "Fraunces"', '500 40px "Fraunces"', '500 40px "JetBrains Mono"']
      .map((f) => document.fonts.load(f))),
    new Promise((r) => setTimeout(r, 2500))
  ]);
  const photo = await Promise.race([portrait, new Promise((r) => setTimeout(() => r(null), 2500))]);

  card = buildCard(data, { renderer, uniforms, small, photo });
  scene.add(card.root);
  card.buildings.forEach((b) => { b.front.material.emissive = HOVER.clone(); b.front.material.emissiveIntensity = 0; });
  card.houses.forEach((h) => { h.mesh.material.emissive = HOVER.clone(); h.mesh.material.emissiveIntensity = 0; });
  shots = editShots();
  tour = createTour({ card, data, ui, layer, openDetail, sound, reduced, onRead: () => openReader() });
  Object.assign(cam, deskView());
  if (new URLSearchParams(location.search).has("probe")) {
    window.__card = { card, S, cam, camera, scene, lamp, score, sound, CUE, tour, get END() { return shots.end; }, get shots() { return shots; }, get tl() { return tl; }, hold() { manual = true; }, release() { manual = false; } };
  }

  // slide in from the far side of the desk, as if pushed across to you
  card.root.position.set(0.4, 0, -3.8);
  card.root.rotation.y = 0.24;
  gsap.timeline()
    .to(card.root.position, { x: 0, z: 0, duration: reduced ? 0 : 1.1, ease: "power3.out" }, 0)
    .to(card.root.rotation, { y: 0, duration: reduced ? 0 : 1.2, ease: "power3.out" }, 0)
    .call(() => sound.slide(), null, 0);

  // print the resume a few lines at a time (this is the loading bar)
  await new Promise((resolve) => {
    if (reduced) { card.printAll(); resolve(); return; }
    setTimeout(function tick() {
      card.printNext(2);
      if (!card.printedAll) setTimeout(tick, 70); else resolve();
    }, 650);
  });
  if (reduced) {
    S.phase = "idle";
    ui.live.textContent = "Your resume is on the desk.";
    begin();
  } else {
    // the music is usually in by now; the visitor does not wait more than 5 s for it
    await Promise.race([score.loaded, new Promise((r) => setTimeout(r, 5000))]);
    S.phase = "idle";
    showStart();
  }

  function showStart() {
    startBtn.hidden = false;
    ui.live.textContent = "Your resume is on the desk. Click to start. Don't forget to turn on your sound: the opening plays with music.";
    gsap.fromTo(startBtn, { opacity: 0 }, { opacity: 1, duration: 0.8, ease: "power1.out" });
    gsap.fromTo(startIn, { y: 14 }, { y: 0, duration: 0.9, ease: "power2.out" });
  }
  function hideStart() {
    if (startBtn.hidden) return;
    gsap.to(startBtn, { opacity: 0, duration: 0.3, onComplete: () => (startBtn.hidden = true) });
  }

  /* ---------- beats 1 to 4, timed to the music (score.js), filmed as cut shots (shots.js) ---------- */
  // The room goes dark at the click. The wall starts to lift while the low tone falls, speeds up on
  // the riser and slams upright on the impact. The lamp starts to swing on the impact and sets behind
  // the card on the second hit, which is when the guide snaps upright against the glowing paper.
  // Then the lights come up.
  function build() {
    const glint = card.cuts.material.uniforms;
    const C = (hex) => { const c = new Color(hex); return { r: c.r, g: c.g, b: c.b }; };
    const end = shots.end;
    const lift = CUE.impact - LIFT_AT;
    const over = 0.03 * lift;              // so the overshoot starts at the speed the wall hit upright
    const swingAt = CUE.impact + 0.02, swing = CUE.hit2 - swingAt;
    // the lamp eases in for 0.8 s, moves at one speed, and eases out over the last 0.6 s
    const easeIn = 0.8, easeOut = 0.6, speed = 1 / (swing - easeIn / 2 - easeOut / 2);
    const p1 = (easeIn * speed) / 2, p3 = (easeOut * speed) / 2;
    const lightsUp = onBeat(5, 3) - 0.7;
    tl = gsap.timeline({ paused: true, onComplete: ready });
    tl.to(S, { t: end, duration: end, ease: "none" }, 0)
      // 0. the house lights go down; black until the first sound
      .to(blackout, { opacity: 1, duration: 0.25 }, 0)
      .to(S, { desk: 0.35, duration: 0.5 }, 0)
      .to(hemi, { intensity: 0.07, duration: 0.5 }, 0)
      .to(blackout, { opacity: 0, duration: 0.35, ease: "power1.out" }, CUE.first)
      // 1. the first sound: the cuts catch the light
      .to(glint.uBase, { value: 0.1, duration: 0.5 }, CUE.first)
      .fromTo(glint.uHead, { value: -0.05 }, { value: 1.05, duration: 2.0, ease: "power1.inOut" }, CUE.first + 0.07)
      .call(() => (ui.live.textContent = "Fine knife cuts catch the light: the resume is a pop-up card."), null, CUE.first + 0.2)
      // 2. the fold-up: slow while the tone falls, faster on the riser, upright on the impact,
      //    a little past upright, then it settles
      .call(() => sound.rustle(3.0), null, LIFT_AT + 0.05)
      .to(S, { a: RIGHT_ANGLE, duration: lift, ease: "power2.in" }, LIFT_AT)
      .to(S, { a: RIGHT_ANGLE * 1.03, duration: over, ease: "power2.out" }, CUE.impact)
      .to(S, { a: RIGHT_ANGLE, duration: 0.62, ease: "sine.inOut" }, CUE.impact + over)
      .call(() => sound.crease(), null, CUE.impact)
      .call(() => (ui.live.textContent = "The top half slams upright. Six drawings stand up with it as buildings, each with its project name on its front."), null, CUE.impact + 0.1)
      // 3. sunset: the lamp swings up over the card and sets behind it. Its light comes through
      //    the paper (brightest through the watermark sun) and through the holes the strips left.
      .to(S, { lampT: p1, duration: easeIn, ease: "power1.in" }, swingAt)
      .to(S, { lampT: 1 - p3, duration: swing - easeIn - easeOut, ease: "none" }, swingAt + easeIn)
      .to(S, { lampT: 1, duration: easeOut, ease: "power1.out" }, CUE.hit2 - easeOut)
      .to(lamp, { angle: 0.85, penumbra: 0.9, intensity: 70, duration: swing }, swingAt)
      .to(lamp.color, { ...C(PAL.back), duration: swing }, swingAt)
      .to(S, { desk: 0.22, fog: 0.06, duration: CUE.hit2 - swingAt - 1.3, ease: "power1.inOut" }, swingAt + 1.3)
      .call(() => (ui.live.textContent = "The lamp sets behind the card. The paper glows, and a watermark sun appears in it."), null, CUE.hit2 - 1.5)
      // 4. the guide peels up off the floor and is upright on the second hit
      //    (back.out(1.7) first reaches upright at 37% of its run)
      .call(() => { sound.flutter(); ui.live.textContent = "A small paper figure peels up off the page and stands in front of the glowing card."; }, null, CUE.hit2 - 0.37)
      .to(S, { guide: 1, duration: 1.0, ease: "back.out(1.7)" }, CUE.hit2 - 0.37)
      // 5. the lights come up so every sign can be read
      .to(fill, { intensity: PAL.fillI, duration: 1.6, ease: "power1.inOut" }, lightsUp)
      .to(hemi, { intensity: PAL.hemiI, duration: 1.6 }, lightsUp)
      .to(hemi.color, { ...C(PAL.hemiSky), duration: 1.6 }, lightsUp)
      // 6. he turns to face along his street; on the heaviest hit, the title
      .to(S, { turn: 1, duration: 0.9, ease: "sine.inOut" }, onBeat(6) + 0.25)
      .fromTo(title, { opacity: 0, scale: 1.08 }, { opacity: 1, scale: 1, duration: 0.6, ease: "power3.out" }, CUE.hit3)
      .call(() => (ui.live.textContent = `${data.person.name}, ${data.person.title}.`), null, CUE.hit3 + 0.1)
      .to(title, { opacity: 0, duration: 0.7, ease: "power1.in" }, CUE.hit3 + 2.0);
  }

  function ready() {
    S.phase = "tour";
    skipBtn.hidden = true;
    replayBtn.hidden = false;
    canvas.style.cursor = "default";
    gsap.to([...bars.children], { height: 0, duration: 0.8, ease: "power2.inOut" });
    gsap.to(blackout, { opacity: 0, duration: 0.2 });
    gsap.set(title, { opacity: 0 });
    // the walk starts from the film's last frame, whether the film ran out, was skipped or was not shown
    shotCamera(shots, shots.end, cam);
    card.guide.rotation.y = S.turn * RIGHT_ANGLE;
    tour.start(cam, window.innerWidth / window.innerHeight);
  }

  function begin() {
    if (S.phase !== "idle") return;
    S.phase = "playing";
    S.t = 0;
    hideStart();
    replayBtn.hidden = true;
    build();
    if (reduced) { tl.progress(1); return; }
    skipBtn.hidden = false;
    gsap.to([...bars.children], { height: barSize(), duration: 0.6, ease: "power2.out" });
    // this runs inside the visitor's click, which is what lets the page make sound
    if (score.buffer && sound.enable()) {
      if (soundChoice === false) sound.disable(); else markSound(true);
      score.play(sound.ctx, sound.master);
      stall.t = -1; stall.at = performance.now();
      clock = "music";
    } else {
      clock = "gsap";
      tl.play();
    }
  }

  function reset() {
    if (tl) tl.kill();
    tl = null;
    clock = null;
    if (readTl) readTl.kill();
    readTl = null;
    gsap.killTweensOf(card.houses);
    readBar(false);
    reader.k = 0;
    camera.up.copy(UP);
    score.stop(0.3);
    gsap.killTweensOf([S, lamp, lamp.color, fill, hemi, hemi.color, blackout, title, ...bars.children]);
    blackout.style.opacity = 0;
    gsap.set(title, { opacity: 0 });
    [...bars.children].forEach((b) => (b.style.height = "0px"));
    tour.reset();
    Object.assign(S, { t: 0, a: 0, guide: 0, turn: 0, desk: 1, fog: 0, lampT: 0 });
    bend.v = bend.x = bend.prevA = 0;
    lamp.position.copy(LAMP_A); lamp.target.position.copy(AIM_A);
    lamp.angle = 0.62; lamp.penumbra = 0.85; lamp.intensity = 55; lamp.color.set("#ffe6c9");
    fill.intensity = 0; hemi.intensity = 0.18; hemi.color.set("#f1e2cc");
    const g = card.cuts.material.uniforms; g.uBase.value = 0; g.uHead.value = -1;
    hovered = null; if (ui.tip) ui.tip.hidden = true;
    replayBtn.hidden = true;
    Object.assign(cam, deskView());
    S.phase = "idle";
  }

  let pausedWithSound = false;
  return {
    pause() {
      running = false;
      score.suspend();
      pausedWithSound = sound.on;
      if (sound.on) { sound.disable(); markSound(false); }
    },
    resume() {
      if (running) return;
      running = true; last = performance.now(); requestAnimationFrame(frame);
      score.resume();
      // this runs inside the "Paper world" click, so the sound may come back as it was
      if (pausedWithSound && sound.enable()) markSound(true);
    },
    begin
  };
}

function inside(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
