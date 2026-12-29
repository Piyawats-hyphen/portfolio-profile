/*
  The walk after the film. The visitor scrolls (or swipes, or presses the arrow keys) and the guide
  walks along his street to the next building. A paper note beside it gives that project's facts,
  all from data.js. Stop 0 is where the film ends; the last stop pulls back to the whole card, where
  every building and every house on the river opens its full story.

  Scrolling moves the walk directly; when the visitor stops, it settles on the nearest stop in the
  direction they were going. The styles are the paper-world ones in unfold.css (.j-card, .j-rail,
  .j-cue) and card.css.
*/
const STRIDE = 0.022;   // one step of the guide: 2.2 mm
const GAP = 0.032;      // he stands in the gap to the right of the building he shows (6.4 mm gaps)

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
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, s) => a + (b - a) * s;

export function createTour({ card, data, ui, layer, openDetail, sound, reduced, onRead }) {
  const byId = Object.fromEntries(data.projects.map((p) => [p.id, p]));
  const B = [...card.buildings].sort((a, b) => a.x - b.x);
  const N = B.length + 1;                       // stops 0 .. N: start, one per building, everything
  const start = { x: card.guide.position.x, z: card.guide.position.z };
  const front = B[0].Dm;
  const guideX = [start.x, ...B.map((b) => b.x + b.Wm / 2 + GAP), B[B.length - 1].x + B[B.length - 1].Wm / 2 + GAP];
  const touch = window.matchMedia("(pointer: coarse)").matches;

  /* ----- camera keys ----- */
  function toward(look, dir, d, fov) {
    const n = Math.hypot(...dir);
    return { p: [look[0] + (dir[0] / n) * d, look[1] + (dir[1] / n) * d, look[2] + (dir[2] / n) * d], look, fov };
  }
  // a building from low at the front right, the whole of it in frame, room for the note beside it
  function buildingKey(b, aspect) {
    const H = b.Hbm + b.em;
    if (aspect < 0.8) {
      // an upright phone: the note covers the lower half, so the building sits in the upper half
      const fov = 57, d = Math.max(0.95, H * 2.1);
      const tall = 2 * d * Math.tan((fov * Math.PI) / 360);
      return toward([b.x + 0.03, H * 0.45 - tall * 0.2, front], [0.3, 0.16, 1], d, fov);
    }
    const fov = 38, d = Math.max(0.58, H * 1.65);
    return toward([b.x + 0.16 * d, H * 0.45, front], [0.38, 0.12, 1], d, fov);
  }
  // everything: the whole card from high in front. On a wide screen the card sits left of centre,
  // leaving room on the right for the contact card; on an upright phone it sits above the card.
  function endKey(aspect) {
    if (aspect < 0.8) return { p: [0, 3.9, 4.4], look: [0, -0.35, 0.55], fov: 52 };
    return { p: [0.55, 2.15, 3.95], look: [0.55, 0.52, 0.62], fov: 40 };
  }
  let keys = [];
  function fit(aspect, first) {
    keys = [first || keys[0], ...B.map((b) => buildingKey(b, aspect)), endKey(aspect)];
  }

  /* ----- the notes: one per building, and the end ----- */
  const notes = B.map((b, i) => {
    const p = byId[b.id];
    const img = p.images && p.images[0];
    return el("article", { class: "j-card j-right c-note", "aria-hidden": "true" }, [
      el("p", { class: "j-label" }, [el("span", { class: "j-no", text: `Station ${i + 1} of ${B.length}` }), " \u00b7 ", data.CATEGORIES[p.category]]),
      el("h2", { class: "j-title", text: p.name }),
      el("p", { class: "j-sum", text: p.summary }),
      el("p", { class: "j-meta" }, [el("b", { text: p.role }), " ", el("span", { text: p.period })]),
      p.facts && p.facts.length
        ? el("dl", { class: "j-facts" }, p.facts.slice(0, 3).map(([v, l]) => el("div", {}, [el("dd", { text: v }), el("dt", { text: l })])))
        : null,
      img
        ? el("button", { type: "button", class: "j-photo", "aria-haspopup": "dialog", "aria-label": "Open " + p.name, onclick: () => openDetail(p.id) },
          el("img", { src: img.src, alt: img.caption || p.name, loading: "lazy", decoding: "async", class: img.fit === "contain" ? "fit-contain" : null }))
        : null,
      el("button", { type: "button", class: "j-more", "aria-haspopup": "dialog", onclick: () => openDetail(p.id), text: "Read the full story \u2192" })
    ]);
  });
  ui.cards.replaceChildren(...notes);
  // the contact card, at the end of the walk: everything on it comes from data.js
  const P = data.person;
  const contact = el("article", { class: "j-card j-right j-letter c-contact", "aria-hidden": "true" }, [
    el("figure", { class: "j-portrait" }, el("img", { src: "person.jpeg", alt: P.name, width: "400", height: "400", loading: "lazy", decoding: "async" })),
    el("p", { class: "j-label", text: "Contact me" }),
    el("h2", { class: "j-title", text: P.name }),
    el("p", { class: "j-sum", text: P.title }),
    el("p", { class: "j-meta", text: P.company }),
    el("a", { class: "j-mail", href: "mailto:" + P.email, text: P.email }),
    el("ul", { class: "j-contact" }, [
      el("li", {}, el("a", { href: "tel:" + P.phone.replace(/[^\d+]/g, ""), text: P.phone })),
      el("li", {}, el("a", { href: P.linkedin, rel: "noopener", target: "_blank", text: "LinkedIn" })),
      el("li", { text: P.location })
    ]),
    el("p", { class: "j-actions c-contact-actions" }, [
      el("button", { type: "button", class: "j-ink", onclick: () => onRead && onRead(), text: "Read the whole resume" }),
      P.resumePdf ? el("a", { class: "j-more", href: P.resumePdf, download: true, text: "Download the resume (PDF)" }) : null
    ])
  ]);
  ui.cards.append(contact);
  const endLine = el("p", { class: "c-end", hidden: true }, [
    el("span", { text: "Every building and every house is a project." }),
    el("span", { text: touch ? "Tap one to read its story, or the paper to read the whole resume." : "Click one to read its story, or the paper to read the whole resume." })
  ]);
  layer.append(endLine);
  ui.cue.firstElementChild.textContent = touch ? "Swipe up to continue" : "Scroll to continue";
  // after the film the cue is first big, in the middle of the screen, like the start page, for
  // BIG_CUE seconds; then the small one stays until the visitor moves. Moving on ends the big one.
  const BIG_CUE = 3.5;
  const bigCue = el("p", { class: "c-cue-big", hidden: true, "aria-hidden": "true" }, [
    el("span", { class: touch ? "c-cue-icon c-cue-finger" : "c-cue-icon c-cue-mouse" }, el("i")),
    el("span", { class: "c-cue-big-text", text: touch ? "Swipe up to continue" : "Scroll to continue" })
  ]);
  bigCue.addEventListener("transitionend", () => { if (!bigCue.classList.contains("on")) bigCue.hidden = true; });
  layer.append(bigCue);
  let bigUntil = 0;                             // performance.now() when the big cue goes; 0 = not shown
  function endBigCue() { bigUntil = 0; bigCue.classList.remove("on"); }

  /* ----- the rail: the stops, for jumping ----- */
  const railBtns = [...B.map((b) => byId[b.id].name), "Everything"].map((label, i) =>
    el("button", { type: "button", "aria-label": label, onclick: () => go(i + 1) },
      [el("span", { class: "j-dot", "aria-hidden": "true" }), el("span", { class: "j-rail-label", text: label })]));
  ui.rail.replaceChildren(
    el("span", { class: "j-rail-track", "aria-hidden": "true" }, el("span", { class: "j-rail-fill" })),
    el("ol", {}, railBtns.map((b) => el("li", {}, b))));
  ui.rail.classList.add("c-rail");
  const railFill = ui.rail.querySelector(".j-rail-fill");

  /* ----- input ----- */
  let active = false, p = 0, v = 0, target = 0, dir = 1, moved = false, idleSnap = false, lastInput = 0;
  let walked = 0, heading = Math.PI / 2, lastX = start.x, arrived = -1;
  let housesUp = false, houseClock = 0;
  const backOut = (s) => { const c = 1.70158; return 1 + (c + 1) * (s - 1) ** 3 + c * (s - 1) ** 2; };
  const blocked = () => !active || document.documentElement.classList.contains("modal-open");
  function push(amount) {
    if (Math.abs(amount) < 1e-6) return;
    dir = Math.sign(amount);
    target = clamp(target + amount, 0, N);
    moved = true; idleSnap = true; lastInput = performance.now();
  }
  function go(i) { target = clamp(i, 0, N); dir = Math.sign(target - p) || dir; moved = true; idleSnap = false; }
  // a note that can still scroll in that direction keeps the wheel for itself
  function noteScrolls(e, dy) {
    const n = e.target.closest && e.target.closest(".j-card");
    if (!n || n.scrollHeight <= n.clientHeight + 2) return false;
    return dy < 0 ? n.scrollTop > 0 : n.scrollTop + n.clientHeight < n.scrollHeight - 1;
  }
  window.addEventListener("wheel", (e) => {
    if (blocked()) return;
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 16; else if (e.deltaMode === 2) dy *= window.innerHeight;
    if (noteScrolls(e, dy)) return;
    push(dy / 420);
  }, { passive: true });
  let touchY = null;
  window.addEventListener("touchstart", (e) => { if (!blocked() && e.touches.length === 1) touchY = e.touches[0].clientY; }, { passive: true });
  window.addEventListener("touchmove", (e) => {
    if (blocked() || touchY === null || e.touches.length !== 1) return;
    const y = e.touches[0].clientY;
    if (noteScrolls(e, touchY - y)) { touchY = y; return; }
    push((touchY - y) / 320);
    touchY = y;
  }, { passive: true });
  window.addEventListener("touchend", () => { touchY = null; }, { passive: true });
  window.addEventListener("keydown", (e) => {
    if (blocked() || e.altKey || e.ctrlKey || e.metaKey) return;
    const onButton = document.activeElement && /^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    const now = Math.round(target);
    if (e.key === "ArrowDown" || e.key === "ArrowRight" || e.key === "PageDown" || (e.key === " " && !onButton)) go(now + 1);
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft" || e.key === "PageUp") go(now - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(N);
    else return;
    e.preventDefault();
  });

  /* ----- every frame ----- */
  function update(dt, cam, nowMs) {
    if (!active) return;
    // when the scrolling stops, settle on the next stop in the direction it went
    if (idleSnap && nowMs - lastInput > 170) {
      idleSnap = false;
      target = clamp(dir > 0 ? Math.ceil(target - 0.12) : Math.floor(target + 0.12), 0, N);
    }
    if (reduced) { p = target; v = 0; }
    else {
      v += (30 * (target - p) - 11 * v) * dt;   // a spring, critically damped: starts and stops like a walk
      p += v * dt;
      if (Math.abs(target - p) < 1e-4 && Math.abs(v) < 1e-3) { p = target; v = 0; }
    }
    const i = Math.min(N - 1, Math.floor(p)), f = p - i;

    // the camera: from one stop's view to the next, pulling back a little on the way
    const a = keys[i], b = keys[i + 1], lift = Math.sin(Math.PI * f);
    const P = [0, 1, 2].map((k) => lerp(a.p[k], b.p[k], f));
    const L = [0, 1, 2].map((k) => lerp(a.look[k], b.look[k], f));
    const back = [P[0] - L[0], P[1] - L[1], P[2] - L[2]];
    const bn = Math.hypot(...back) || 1;
    cam.x = P[0] + (back[0] / bn) * 0.1 * lift;
    cam.y = P[1] + (back[1] / bn) * 0.1 * lift + 0.03 * lift;
    cam.z = P[2] + (back[2] / bn) * 0.1 * lift;
    cam.tx = L[0]; cam.ty = L[1]; cam.tz = L[2];
    cam.fov = lerp(a.fov, b.fov, f);
    cam.roll = 0;

    // the guide: walks, rocking from foot to foot, and turns to the visitor when he stops
    const x = lerp(guideX[i], guideX[i + 1], f);
    const speed = dt > 0 ? (x - lastX) / dt : 0;
    walked += Math.abs(x - lastX);
    lastX = x;
    const gait = clamp(Math.abs(speed) / 0.12, 0, 1);
    const want = gait > 0.05 ? Math.sign(speed) * Math.PI / 2 : p < 0.02 ? Math.PI / 2 : 0;
    heading += (want - heading) * (1 - Math.exp(-dt * 9));
    const phase = (walked / STRIDE) * Math.PI;
    card.guide.position.set(x, Math.abs(Math.sin(phase)) * 0.004 * gait, start.z);
    card.guide.rotation.set(0, heading, Math.sin(phase) * 0.08 * gait);

    // the notes: the one for this stop, sliding in as he arrives
    notes.forEach((n, k) => {
      const d = p - (k + 1), o = clamp(1 - Math.abs(d) / 0.35, 0, 1);
      n.style.opacity = o;
      n.style.setProperty("--dy", `${(-d * 60).toFixed(1)}px`);
      const on = o > 0.5;
      if (n.classList.contains("on") !== on) { n.classList.toggle("on", on); n.setAttribute("aria-hidden", String(!on)); }
    });
    const e = clamp((p - (N - 0.45)) / 0.45, 0, 1);
    endLine.hidden = e <= 0;
    endLine.style.opacity = e;
    contact.style.opacity = e;
    contact.style.setProperty("--dy", `${((1 - e) * 40).toFixed(1)}px`);
    if (contact.classList.contains("on") !== e > 0.5) {
      contact.classList.toggle("on", e > 0.5);
      contact.setAttribute("aria-hidden", String(e <= 0.5));
    }
    // at the end the houses of MORE WORK spring up one after another, left to right: they were cut
    // out of the page like the guide, and now they ask to be clicked. They stay up.
    if (!housesUp && p > N - 0.08) { housesUp = true; houseClock = 0; if (sound) sound.flutter(); }
    if (housesUp && houseClock < 3) {
      houseClock = reduced ? 3 : houseClock + dt;
      card.houses.forEach((h, k) => card.poseHouse(k, backOut(clamp((houseClock - 0.15 - k * 0.09) / 0.55, 0, 1))));
    }
    // the big cue goes after BIG_CUE seconds and the small one comes; if the visitor has already
    // moved on, both go
    const went = moved && p > 0.12;
    if (bigUntil && (went || nowMs >= bigUntil)) {
      endBigCue();
      if (!went) ui.cue.classList.remove("gone");
    }
    if (went) ui.cue.classList.add("gone");

    // the rail and the spoken line follow the nearest stop
    const near = Math.round(p);
    railFill.style.transform = `scaleY(${(p / N).toFixed(3)})`;
    railBtns.forEach((btn, k) => { btn.toggleAttribute("aria-current", k + 1 === near); btn.classList.toggle("past", k + 1 < near); });
    if (Math.abs(p - near) < 0.05 && near !== arrived) {
      arrived = near;
      if (near > 0 && near < N) { const pr = byId[B[near - 1].id]; ui.live.textContent = `${pr.name}. ${pr.summary}`; }
      else if (near === N) ui.live.textContent = "The whole card. Every building and every house is a project; open one for its story.";
    }
  }

  return {
    update,
    // begin where the film ended (`cam` is the camera at that moment)
    start(cam, aspect) {
      fit(aspect, { p: [cam.x, cam.y, cam.z], look: [cam.tx, cam.ty, cam.tz], fov: cam.fov });
      active = true; p = target = 0; v = 0; moved = false; arrived = 0;
      heading = Math.PI / 2; lastX = start.x; walked = 0;
      ui.cue.hidden = false;
      // the big cue first, the small one waits for it (reduced motion: only the small one)
      ui.cue.classList.toggle("gone", !reduced);
      if (!reduced) {
        bigUntil = performance.now() + BIG_CUE * 1000;
        bigCue.hidden = false;
        requestAnimationFrame(() => requestAnimationFrame(() => { if (bigUntil) bigCue.classList.add("on"); }));
      }
      ui.rail.hidden = false;
    },
    resize(aspect) { if (keys.length) fit(aspect); },
    // the reader (app.js) takes over the camera: everything of the walk goes out of the way, and
    // comes back as it was at the end of the walk
    suspend() {
      active = false;
      [...notes, contact].forEach((n) => { n.style.opacity = 0; n.classList.remove("on"); n.setAttribute("aria-hidden", "true"); });
      endLine.hidden = true;
      ui.rail.hidden = true;
      ui.cue.hidden = true;
      endBigCue(); bigCue.hidden = true;
      housesUp = false;
    },
    resume() {
      active = true;
      ui.rail.hidden = false;
      // the reader stood the houses up again on its way out
      housesUp = true; houseClock = 3;
    },
    // the camera at the last stop, for the reader to come back to
    endView(cam) {
      const k = keys[N];
      cam.x = k.p[0]; cam.y = k.p[1]; cam.z = k.p[2];
      cam.tx = k.look[0]; cam.ty = k.look[1]; cam.tz = k.look[2];
      cam.fov = k.fov; cam.roll = 0;
      return cam;
    },
    reset() {
      active = false; p = target = 0; v = 0;
      [...notes, contact].forEach((n) => { n.style.opacity = 0; n.classList.remove("on"); n.setAttribute("aria-hidden", "true"); });
      endLine.hidden = true;
      ui.cue.hidden = true; ui.rail.hidden = true;
      endBigCue(); bigCue.hidden = true;
      card.guide.position.set(start.x, 0, start.z);
      card.guide.rotation.set(0, 0, 0);
      housesUp = false;
      card.houses.forEach((h, k) => card.poseHouse(k, 0));
    },
    go,
    get active() { return active; },
    get atEnd() { return active && Math.abs(p - N) < 0.05; },
    get p() { return p; },
    get stops() { return N; }
  };
}
