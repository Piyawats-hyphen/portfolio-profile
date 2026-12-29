/*
  UNFOLD, scenes 0 and 1.

  Scene 0, the desk (0-2 s): a lamp switches on over a dark walnut desk, a sheet slides into the light,
  and the CV prints itself line by line while the rest loads.
  Scene 1, the sheet: the bottom-right corner breathes. Touch it and the page folds itself four times:
    1 the corner dog-ears          2 the bottom half folds up; the Skills letters slide to the crease and fly off as birds
    3 the right half folds over    4 the last fold makes a small packet
  then the packet blooms open, the page lies flat with its creases still showing, and a paper world
  pops up out of it: mountains, hills, the six project buildings, trees, an ink river and a sun.
  The project names fly into the buildings as windows; the intro paragraph lays itself down as roads.
  The lamp sinks behind the mountains and becomes the sun (or the moon, by the visitor's local time).
  The fold plays by itself. When it ends, the page scroll takes over and walks the camera through
  the world along a drawn journey line (journey.js): the six buildings, the village of other works,
  the flock of skills, the method by the river, the letter, and back to the whole sheet.
*/
import {
  WebGLRenderer, Scene, PerspectiveCamera, SpotLight, HemisphereLight, Mesh, PlaneGeometry,
  MeshStandardMaterial, CanvasTexture, SRGBColorSpace, Vector3, Vector2, Raycaster, Plane, Color,
  PCFSoftShadowMap, ACESFilmicToneMapping, RepeatWrapping, FogExp2, Matrix4, Group
} from "three";
import gsap from "gsap";
import { Sheet, openingFolds, resolveFolds, SHEET_W, SHEET_H, PAPER } from "./paper.js";
import { buildCV, fibreBump } from "./cv.js";
import { Glyphs } from "./glyphs.js";
import { buildWorld, deskTexture } from "./world.js";
import { buildJourney } from "./journey.js";
import { Sound } from "./audio.js";

const HW = SHEET_W / 2, HH = SHEET_H / 2;
const KEYS = ["x", "y", "z", "tx", "ty", "tz", "fov", "sx", "sy"];

function timeOfDay() {
  const h = new Date().getHours();
  if (h >= 20 || h < 6) return "night";
  if (h >= 17 || h < 8) return "golden";
  return "day";
}

const PALETTES = {
  day:    { lamp: "#fff1de", lampI: 70, hemiSky: "#efe4d2", hemiGround: "#2a1d14", hemiI: 0.55, glow: 0.35, win: [0.1, 0.1, 0.12], winGlow: 0, fog: "#120d09", moon: false },
  golden: { lamp: "#ffb46e", lampI: 80, hemiSky: "#f0c9a0", hemiGround: "#24160d", hemiI: 0.45, glow: 0.6, win: [1.0, 0.76, 0.42], winGlow: 0.55, fog: "#140c07", moon: false },
  night:  { lamp: "#a9bcff", lampI: 46, hemiSky: "#56628a", hemiGround: "#0c0a10", hemiI: 0.35, glow: 0.5, win: [1.0, 0.8, 0.5], winGlow: 1.0, fog: "#07080d", moon: true }
};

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
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor("#050302", 1);

  const tod = timeOfDay();
  const PAL = PALETTES[tod];
  const scene = new Scene();
  scene.fog = new FogExp2(new Color(PAL.fog), 0);

  const camera = new PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.05, 60);
  const cam = { x: 0, y: 4.2, z: 2.7, tx: 0, ty: 0, tz: 0.05, fov: 38, sx: 0, sy: 0 };

  /* ---------- light ---------- */
  const lamp = new SpotLight("#ffe6c9", 0, 0, 0.62, 0.85, 2);
  lamp.position.set(1.4, 4.1, 1.7);
  lamp.target.position.set(0, 0, 0);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  lamp.shadow.bias = -0.0007;
  lamp.shadow.normalBias = 0; // a normal offset pushes the flipped side of a fold into its own shadow
  lamp.shadow.camera.near = 0.5;
  lamp.shadow.camera.far = 14;
  scene.add(lamp, lamp.target);
  const hemi = new HemisphereLight("#f1e2cc", "#1a110a", 0.18);
  scene.add(hemi);

  /* ---------- desk ---------- */
  const deskTex = deskTexture(small ? 1024 : 2048);
  deskTex.wrapS = deskTex.wrapT = RepeatWrapping;
  deskTex.repeat.set(2, 2);
  deskTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const deskMat = new MeshStandardMaterial({ map: deskTex, roughness: 0.62, metalness: 0 });
  const desk = new Mesh(new PlaneGeometry(16, 16), deskMat);
  desk.rotation.x = -Math.PI / 2;
  desk.position.y = -0.003;
  desk.receiveShadow = true;
  scene.add(desk);

  /* ---------- state ---------- */
  const S = {
    phase: "loading", breathAmp: 1, hover: 0, desk: 1, fog: 0, world: 0, glyphLight: 1,
    lampGlow: 0.45, intro: 0, jb: 0
  };
  const lift = { x: 0, z: 0, amp: 0, radius: 0.42 };
  const folds = openingFolds();
  const sound = new Sound();
  const uniforms = {
    uLampPos: { value: lamp.position },
    uGlowColor: { value: new Color("#ffd2a0") },
    uGlow: { value: 0.45 },
    uPaper: { value: PAPER.clone() }
  };

  /* ---------- loop (starts now: the desk and lamp show before the paper is ready) ---------- */
  let sheet = null, glyphs = null, world = null, cv = null, sheetTex = null, paperGroup = null, journey = null;
  let running = true, last = performance.now(), t0 = last;
  let frames = 0, acc = 0, lastAdapt = last;
  const ray = new Raycaster(), ndc = new Vector2(), plane = new Plane(new Vector3(0, 1, 0), 0), hit = new Vector3();
  let pointerIn = false, parX = 0, parY = 0, panX = 0, panDrag = null;
  let Ps = 0;                       // journey progress, smoothed towards the scroll position
  const jc = {}, snap = {};         // journey camera, and the camera where the fold left it
  let K = null;                     // camera keyframes for the current screen

  function applyCamera() {
    camera.fov = cam.fov;
    const W = window.innerWidth, H = window.innerHeight;
    // shift the picture sideways (or up on phones) so the subject sits beside its card
    if (Math.abs(cam.sx) > 1e-4 || Math.abs(cam.sy) > 1e-4) camera.setViewOffset(W, H, -cam.sx * W, cam.sy * H, W, H);
    else if (camera.view && camera.view.enabled) camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.position.set(cam.x + parX + panX, cam.y + parY, cam.z);
    camera.lookAt(cam.tx + panX, cam.ty, cam.tz);
  }

  function frame(nowMs) {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (nowMs - last) / 1000);
    last = nowMs;
    const now = (nowMs - t0) / 1000;

    if (sheet) {
      const wave = 0.5 - 0.5 * Math.cos((now / 3.2) * Math.PI * 2);
      const breath = reduced ? 0 : S.breathAmp * (0.12 * wave + 0.34 * S.hover);
      resolveFolds(folds, breath);
      lift.amp += ((S.phase === "idle" && pointerIn && !reduced ? 0.03 : 0) - lift.amp) * Math.min(1, dt * 6);
      sheet.update(folds, lift);
      glyphs.update(now, folds, S.glyphLight);
    }
    if (world) {
      world.pose(S.world);
      world.riverMat.uniforms.uTime.value = now;
      world.riverMat.uniforms.uLight.value = S.glyphLight;
      if (!reduced) world.updateDust(now);
    }
    deskMat.color.setScalar(S.desk);
    scene.fog.density = S.fog;
    uniforms.uGlow.value = S.lampGlow;
    if (S.phase === "journey") {
      const Pt = journey.target();
      Ps += (Pt - Ps) * Math.min(1, dt * (reduced ? 60 : 4.5));
      if (Math.abs(Pt - Ps) < 1e-4) Ps = Pt;
      journey.camera(Ps, window.innerWidth / window.innerHeight, K, jc);
      for (const k in jc) cam[k] = snap[k] + (jc[k] - snap[k]) * S.jb;
      journey.update(Ps, S.jb);
      // a house rises a little when its line in the village card is pointed at
      for (const id in world.houses) {
        const a = world.houses[id].arm;
        a.position.y += ((journey.hot === id || hovered === id ? 0.03 : 0) - a.position.y) * Math.min(1, dt * 10);
      }
    }
    if (S.phase === "journey" && !reduced) {
      parX += (mouse.x * 0.025 - parX) * Math.min(1, dt * 2);
      parY += (-mouse.y * 0.015 - parY) * Math.min(1, dt * 2);
    } else if (!reduced) {
      parX += (mouse.x * 0.05 - parX) * Math.min(1, dt * 2);
      parY += (-mouse.y * 0.03 - parY) * Math.min(1, dt * 2);
    }
    applyCamera();
    renderer.render(scene, camera);
    placeHint();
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

  /* ---------- pointer ---------- */
  const mouse = { x: 0, y: 0 };
  function toTable(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(plane, hit) ? hit : null;
  }
  const onSheet = (p) => p && Math.abs(p.x) <= HW && Math.abs(p.z) <= HH;
  const nearCorner = (p) => p && Math.hypot(p.x - HW, p.z - HH) < 0.62;
  canvas.addEventListener("pointermove", (e) => {
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = (e.clientY / window.innerHeight) * 2 - 1;
    if (S.phase === "journey") { hoverPick(e); return; }
    if (S.phase !== "idle") return;
    const p = toTable(e);
    pointerIn = onSheet(p);
    if (pointerIn) { lift.x = p.x; lift.z = p.z; }
    const near = nearCorner(p);
    gsap.to(S, { hover: near ? 1 : 0, duration: 0.5, overwrite: "auto" });
    canvas.style.cursor = pointerIn ? "pointer" : "default";
  });
  canvas.addEventListener("pointerleave", () => { pointerIn = false; gsap.to(S, { hover: 0, duration: 0.5, overwrite: "auto" }); });
  let downAt = null;
  canvas.addEventListener("pointerdown", (e) => { downAt = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener("pointerup", (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8) return;
    if (S.phase === "idle" && onSheet(toTable(e))) begin();
    else if (S.phase === "journey") {
      const id = pick(e);
      if (!id) return;
      const stop = journey.stopOf(id);
      sound.click();
      if (stop >= 0 && Math.round(journey.P) !== stop) journey.go(stop);
      else openDetail(id);
    }
  });
  canvas.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && S.phase === "idle") { e.preventDefault(); begin(); }
  });
  // scrolling while the sheet folds hurries the fold along
  window.addEventListener("wheel", () => { if (S.phase === "folding" && tl) tl.timeScale(3); }, { passive: true });
  window.addEventListener("touchmove", () => { if (S.phase === "folding" && tl) tl.timeScale(3); }, { passive: true });

  // what is under the pointer in the world: a building or a house (returns a project id)
  let hovered = null;
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const list = [...Object.values(world.buildings), ...Object.values(world.houses)];
    const hits = ray.intersectObjects(list.map((p) => p.mesh), false);
    for (const h of hits) {
      // ignore the transparent paper around a cut-out
      const tex = h.object.material.map, img = tex && tex.image;
      if (img && h.uv) {
        const g = img.getContext && img.getContext("2d", { willReadFrequently: true });
        if (g) {
          const px = g.getImageData(Math.min(img.width - 1, h.uv.x * img.width) | 0, Math.min(img.height - 1, (1 - h.uv.y) * img.height) | 0, 1, 1).data;
          if (px[3] < 128) continue;
        }
      }
      return list.find((p) => p.mesh === h.object).id;
    }
    return null;
  }
  function hoverPick(e) {
    const id = pick(e);
    hovered = id;
    canvas.style.cursor = id ? "pointer" : "default";
    if (!ui.tip) return;
    if (!id) { ui.tip.hidden = true; return; }
    const p = data.projects.find((x) => x.id === id);
    const house = world.houses[id];
    ui.tip.textContent = (house ? house.num + "  " : "") + p.name;
    ui.tip.hidden = false;
    ui.tip.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 16}px)`;
  }

  function placeHint() {
    if (!ui.hint || ui.hint.hidden) return;
    const v = new Vector3(HW - 0.2, 0.02, HH - 0.2).project(camera);
    ui.hint.style.transform = `translate(${((v.x + 1) / 2 * window.innerWidth).toFixed(0)}px, ${((1 - v.y) / 2 * window.innerHeight).toFixed(0)}px)`;
  }

  window.addEventListener("resize", () => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    K = keyframes();
    if (S.phase === "idle" || S.phase === "loading") Object.assign(cam, K.k0);
    if (journey) journey.resize();
  });

  /* ---------- sound button ---------- */
  ui.sound.addEventListener("click", () => {
    if (sound.on) { sound.disable(); ui.sound.setAttribute("aria-pressed", "false"); ui.sound.textContent = "Sound off"; }
    else if (sound.enable()) {
      ui.sound.setAttribute("aria-pressed", "true"); ui.sound.textContent = "Sound on";
      if (S.phase === "journey") sound.addPlucks();
    }
  });

  /* ---------- camera keyframes, fitted to the screen ---------- */
  function keyframes() {
    const aspect = window.innerWidth / window.innerHeight;
    const vt = Math.tan((38 / 2) * Math.PI / 180);
    const dh = (HH * 1.12) / vt, dw = (HW * 1.14) / (vt * aspect);
    const s = Math.max(dh, dw) / 5.0;
    const k = (ox, oy, oz, tx, ty, tz, fov = 38) => ({ x: tx + ox * s, y: ty + oy * s, z: tz + oz * s, tx, ty, tz, fov });
    const portrait = aspect < 0.8;
    return {
      k0: k(0, 3.75, 3.35, 0, 0, 0.1),
      k1: k(0.5, 4.0, 2.6, 0.2, 0, 0.2),
      k2: k(-1.3, 3.3, 2.4, 0, 0, -0.55),
      k3: k(-2.1, 2.7, 1.0, -0.45, 0, -0.7),
      k4: k(-1.4, 2.0, 1.1, -0.52, 0, -1.08),
      k5: k(0.0, 4.5, 2.3, 0, 0, -0.1),
      k6: portrait
        ? { x: 0.08, y: 0.78, z: 2.6, tx: 0, ty: 0.3, tz: -0.6, fov: 54 }
        : { x: 0.1, y: 0.74, z: 2.45, tx: 0, ty: 0.36, tz: -0.65, fov: 42 }
    };
  }
  K = keyframes();
  Object.assign(cam, K.k0);
  applyCamera();
  requestAnimationFrame(frame);

  /* ---------- scene 0: lamp on ---------- */
  gsap.to(lamp, { intensity: 55, duration: 0.5, delay: 0.15, ease: "power2.out" });
  gsap.fromTo(hemi, { intensity: 0 }, { intensity: 0.18, duration: 0.8, delay: 0.15 });
  ui.live.textContent = "A desk lamp switches on. A sheet of paper slides into the light.";

  // fonts first: the CV is set in Fraunces. Give up after 2.5 s and print in Georgia.
  await Promise.race([
    Promise.all([
      document.fonts.load('600 40px "Fraunces"'), document.fonts.load('400 40px "Fraunces"'),
      document.fonts.load('italic 400 40px "Fraunces"'), document.fonts.load('500 40px "Fraunces"')
    ]),
    new Promise((r) => setTimeout(r, 2500))
  ]);

  /* ---------- build the paper ---------- */
  cv = buildCV(data, small ? 1536 : 2048);
  sheetTex = new CanvasTexture(cv.canvas);
  sheetTex.colorSpace = SRGBColorSpace;
  sheetTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const bump = new CanvasTexture(fibreBump(512));
  bump.wrapS = bump.wrapT = RepeatWrapping;
  bump.repeat.set(3, 4.2);
  const atlasTex = new CanvasTexture(cv.atlas);
  atlasTex.anisotropy = 4;
  sheet = new Sheet({ segX: small ? 72 : 112, segZ: small ? 102 : 158, texture: sheetTex, fibre: bump, uniforms });
  glyphs = new Glyphs(cv, atlasTex);
  paperGroup = new Group();
  paperGroup.add(sheet.mesh, glyphs.mesh);
  scene.add(paperGroup);
  world = buildWorld(data, uniforms, { small, tod });
  if (new URLSearchParams(location.search).has("probe")) window.__probe = { glyphs, world, paperGroup, camera };
  world.setVisible(false);
  scene.add(world.root, world.dust);
  if (PAL.moon) {
    const moon = world.disc("rgba(232,228,214,0.96)");
    world.sun.mesh.material.map = moon;
    world.sun.mesh.customDepthMaterial.map = moon;
  }
  journey = buildJourney({
    data, world, ui, openDetail,
    onArrive(i, stop) {
      ui.live.textContent = stop.label;
      if (i > 0) sound.click();
    }
  });
  journey.onReplay = () => { reset(); setTimeout(begin, 400); };

  // slide in from the far side of the desk, as if pushed across to you
  paperGroup.position.set(0.4, 0, -3.8);
  paperGroup.rotation.y = 0.24;
  const slide = gsap.timeline();
  slide.to(paperGroup.position, { x: 0, z: 0, duration: reduced ? 0 : 1.1, ease: "power3.out" }, 0)
    .to(paperGroup.rotation, { y: 0, duration: reduced ? 0 : 1.2, ease: "power3.out" }, 0)
    .call(() => sound.slide(), null, 0);

  // print the CV, a few lines at a time (this is the loading bar)
  await new Promise((resolve) => {
    if (reduced) { cv.printAll(); sheetTex.needsUpdate = true; resolve(); return; }
    const per = Math.max(2, Math.ceil(cv.total / 22));
    setTimeout(function tick() {
      if (cv.printNext(per)) sheetTex.needsUpdate = true;
      if (cv.printed < cv.total) setTimeout(tick, 60); else resolve();
    }, 700);
  });
  S.phase = "idle";
  ui.live.textContent = "Your CV is on the desk. It folds itself into a paper world.";
  // the fold plays by itself. A click or Enter on the paper starts it sooner.
  setTimeout(() => begin(), reduced ? 0 : 900);

  /* ---------- scene 1: the fold ---------- */
  let tl = null;
  function lettersToWorld(now) {
    // the name of each project is set as a sign on its building
    const work = glyphs.group("work");
    const byId = {};
    work.forEach((s) => (byId[s.g.key] = byId[s.g.key] || []).push(s));
    const slotFor = new Map();
    Object.entries(byId).forEach(([id, list]) => {
      list.sort((a, b) => a.g.order - b.g.order);
      const slots = world.signSlots(id, list.map((s) => s.g), cv.cellPx);
      list.forEach((s, i) => slotFor.set(s, { id, slot: slots[i] }));
    });
    const winList = work.filter((s) => slotFor.get(s) && slotFor.get(s).slot);
    cv.erase(winList.map((s) => s.g));
    glyphs.toSlots(winList, now + 0.1, (s) => { const o = slotFor.get(s); return world.slotMatrix(o.id, o.slot, s.slotM || (s.slotM = new Matrix4())); },
      { stagger: 0.018, dur: 1.7, arc: 0.5, finalTint: PAL.win, finalGlow: PAL.winGlow });
    // the intro paragraph lays itself down as road markings, in reading order
    const intro = glyphs.group("intro");
    const roadSlots = world.roadSlots(intro.length);
    cv.erase(intro.map((s) => s.g));
    glyphs.toSlots(intro, now + 0.2, (s) => roadSlots[intro.indexOf(s)], { stagger: 0.0045, dur: 1.2, arc: 0.06, finalTint: [0.1, 0.1, 0.12], finalGlow: 0 });
    sheetTex.needsUpdate = true;
  }

  function build() {
    const K = keyframes();
    const f = folds;
    tl = gsap.timeline({ paused: true });
    const nowS = () => (performance.now() - t0) / 1000;
    tl.to(S, { breathAmp: 0, hover: 0, duration: 0.35 }, 0)
      .to(f[0], { p: 1, duration: 1.0, ease: "none" }, 0)
      .call(() => sound.rustle(0.8), null, 0.05)
      .call(() => sound.crease(), null, 0.92)
      .to(cam, { ...K.k1, duration: 1.0, ease: "power2.inOut" }, 0)
      // fold 2, and the Skills take flight
      .to(f[1], { p: 1, duration: 1.15, ease: "none" }, 0.95)
      .call(() => {
        const birds = glyphs.group("skills");
        cv.erase(birds.map((s) => s.g));
        sheetTex.needsUpdate = true;
        glyphs.birds(birds, nowS(), 0.5);
        sound.rustle(1);
        setTimeout(() => sound.flutter(), 600);
        ui.live.textContent = "The page folds. Its skills lift off as paper birds.";
      }, null, 0.95)
      .call(() => sound.crease(), null, 2.02)
      .to(cam, { ...K.k2, duration: 1.1, ease: "power2.inOut" }, 1.0)
      // fold 3
      .to(f[2], { p: 1, duration: 1.0, ease: "none" }, 2.1)
      .call(() => sound.rustle(0.8), null, 2.12)
      .call(() => sound.crease(), null, 3.0)
      .to(cam, { ...K.k3, duration: 1.0, ease: "power2.inOut" }, 2.05)
      // fold 4
      .to(f[3], { p: 1, duration: 0.95, ease: "none" }, 3.1)
      .call(() => sound.crease(), null, 3.95)
      .to(cam, { ...K.k4, duration: 1.0, ease: "power2.inOut" }, 3.05)
      // the packet blooms open
      .call(() => sound.rustle(1.5), null, 4.3)
      .to(f[3], { p: 0, duration: 0.75, ease: "none" }, 4.35)
      .to(f[2], { p: 0, duration: 0.8, ease: "none" }, 4.7)
      .to(f[1], { p: 0, duration: 0.9, ease: "none" }, 5.0)
      .to([f[1], f[2], f[3]], { res: 1, duration: 0.5 }, 5.75)
      .to(cam, { ...K.k5, duration: 1.3, ease: "power2.inOut" }, 4.2)
      // the world stands up
      .call(() => {
        world.setVisible(true);
        lettersToWorld(nowS());
        sound.crease();
        ui.live.textContent = "The sheet opens into a paper world. Six buildings stand up, one for each highlight project, with their names on signs.";
      }, null, 5.85)
      .to(S, { world: 2.0, duration: 2.0, ease: "none" }, 5.85)
      .to(world.riverMat.uniforms.uReveal, { value: 1, duration: 2.4, ease: "power1.inOut" }, 6.0)
      .to(world.sun, { lift: 0.2, duration: 2.6, ease: "power2.out" }, 6.8)
      .to(cam, { ...K.k6, duration: 2.7, ease: "power3.inOut" }, 5.6)
      // the lamp sinks behind the mountains and becomes the sun
      .to(lamp.position, { x: 0.35, y: 0.95, z: -3.4, duration: 2.8, ease: "power2.inOut" }, 5.7)
      .to(lamp.target.position, { x: 0, y: 0.1, z: 0.7, duration: 2.8, ease: "power2.inOut" }, 5.7)
      .to(lamp, { angle: 0.95, penumbra: 0.9, intensity: PAL.lampI, duration: 2.8 }, 5.7)
      .to(lamp.color, { r: new Color(PAL.lamp).r, g: new Color(PAL.lamp).g, b: new Color(PAL.lamp).b, duration: 2.8 }, 5.7)
      .to(hemi, { intensity: PAL.hemiI, duration: 2.8 }, 5.7)
      .to(hemi.color, { r: new Color(PAL.hemiSky).r, g: new Color(PAL.hemiSky).g, b: new Color(PAL.hemiSky).b, duration: 2.8 }, 5.7)
      .to(S, { desk: 0.16, fog: 0.07, lampGlow: PAL.glow + 0.4, glyphLight: 0.92, duration: 2.8 }, 5.7)
      .call(() => {
        sound.addPlucks();
        if (PAL.winGlow) glyphs.setGlow(glyphs.group("work"), PAL.winGlow);
        enterJourney();
      }, null, 8.6);
  }

  // the fold has ended where the journey starts: from here the page scroll moves the camera
  function enterJourney() {
    KEYS.forEach((k) => (snap[k] = cam[k]));
    Ps = 0;
    S.jb = 0;
    S.phase = "journey";
    tl.timeScale(1);
    canvas.style.cursor = "default";
    canvas.style.touchAction = "pan-y";
    journey.enable();
    gsap.to(S, { jb: 1, duration: reduced ? 0 : 1.4, ease: "power2.inOut" });
  }

  function begin() {
    if (S.phase !== "idle") return;
    S.phase = "folding";
    canvas.style.cursor = "default";
    pointerIn = false;
    if (ui.hint && !ui.hint.hidden) gsap.to(ui.hint, { opacity: 0, duration: 0.3, onComplete: () => (ui.hint.hidden = true) });
    build();
    if (reduced) tl.progress(1); else tl.play();
  }

  function reset() {
    if (tl) tl.kill();
    gsap.killTweensOf(S);
    journey.disable();
    canvas.style.touchAction = "none";
    if (ui.tip) ui.tip.hidden = true;
    S.jb = 0;
    cam.sx = 0; cam.sy = 0;
    for (const id in world.houses) world.houses[id].arm.position.y = 0;
    sound.stopPlucks();
    folds.forEach((f) => { f.p = 0; f.res = 0; });
    Object.assign(S, { breathAmp: 1, hover: 0, desk: 1, fog: 0, world: 0, glyphLight: 1, lampGlow: 0.45 });
    lamp.position.set(1.4, 4.1, 1.7);
    lamp.target.position.set(0, 0, 0);
    lamp.angle = 0.62; lamp.penumbra = 0.85; lamp.intensity = 55; lamp.color.set("#ffe6c9");
    hemi.intensity = 0.18; hemi.color.set("#f1e2cc");
    world.riverMat.uniforms.uReveal.value = 0;
    world.sun.lift = 0;
    world.setVisible(false);
    world.pose(0);
    glyphs.reset();
    cv.reset(); cv.printAll(); sheetTex.needsUpdate = true;
    panX = 0;
    Object.assign(cam, keyframes().k0, { sx: 0, sy: 0 });
    S.phase = "idle";
  }

  return {
    pause() {
      running = false;
      if (sound.on) { sound.disable(); ui.sound.setAttribute("aria-pressed", "false"); ui.sound.textContent = "Sound off"; }
    },
    resume() { if (running) return; running = true; last = performance.now(); requestAnimationFrame(frame); },
    begin
  };
}
