import "./style.css";
import "./unfold/unfold.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Flip } from "gsap/Flip";
import { buildingCanvas, BUILDINGS } from "./unfold/cutouts.js";

gsap.registerPlugin(ScrollTrigger, Flip);

/*
  The folio: the Quick view of the portfolio, set as a printed book in the same paper world as UNFOLD.
  Title page, I Plates (the six highlights), II Index (every project), III Method, IV Skills,
  Chronology, V Letter. All content comes from public/data.js.

  Motion: the title page sets itself once (the name rises, the six paper buildings pop up);
  each plate's photograph settles onto the page as it scrolls in; the method stamps itself once.
  prefers-reduced-motion gets a still page.
  History: an earlier 3D version made people feel sick, which is why every 3D scene can be skipped.
*/

const D = window.PORTFOLIO;
const P = D.person;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

/* Element builder. Text goes through textContent. Only covers.js SVG uses innerHTML. */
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
function media(p, i, eager) {
  const img = (p.images || [])[i || 0];
  if (img) return el("img", { src: img.src, alt: img.caption || p.name, loading: eager ? "eager" : "lazy", decoding: "async", class: img.fit === "contain" ? "fit-contain" : null });
  const box = document.createElement("div");
  box.innerHTML = window.COVERS(p.cover);
  return box.firstElementChild;
}
const pictures = (p) => (p.images && p.images.length ? p.images.length : 1);
const madeWith = (stack) => el("ul", { class: "made" }, stack.map((s) => el("li", { text: s })));

/* ---------- person ---------- */
const values = { ...P, mailto: "mailto:" + P.email, tel: "tel:" + P.phone.replace(/[^\d+]/g, "") };
$$("[data-bind]").forEach((n) => { n.textContent = values[n.dataset.bind] || ""; });
$$("[data-bind-href]").forEach((n) => n.setAttribute("href", values[n.dataset.bindHref] || "#"));

/* ---------- data ---------- */
const projects = D.projects.slice().sort((a, b) => (a.highlight || 99) - (b.highlight || 99) || b.start.localeCompare(a.start));
const byId = Object.fromEntries(projects.map((p) => [p.id, p]));
const highlights = projects.filter((p) => p.highlight);

/* ---------- title page ---------- */
function splitChars(node) {
  const words = node.textContent.trim().split(/\s+/);
  node.textContent = "";
  node.setAttribute("aria-label", words.join(" "));
  words.forEach((w) => {
    const word = el("span", { class: "word", "aria-hidden": "true" });
    [...w].forEach((c) => word.append(el("span", { class: "ch", text: c })));
    node.append(word, " ");
  });
  return $$(".ch", node);
}
const heroChars = splitChars($("#hero-name"));

// the six buildings of the paper world, standing on the title page
const skyline = $("#skyline");
const skyPieces = [];
function drawSkyline() {
  skyline.replaceChildren();
  skyPieces.length = 0;
  highlights.forEach((p, i) => {
    if (!BUILDINGS[p.id]) return;
    const c = buildingCanvas(p.id, 560, 40 + i);
    c.className = "sky-piece";
    c.style.setProperty("--w", BUILDINGS[p.id].w);
    c.style.setProperty("--h", BUILDINGS[p.id].h);
    const a = el("a", { class: "sky-link", href: "#plate-" + p.id, "aria-label": p.name, tabindex: "-1" }, c);
    skyline.append(a);
    skyPieces.push(c);
  });
}
drawSkyline();
// the buildings use Fraunces for the "3" on the helpdesk roof: redraw once the font is in
if (document.fonts) document.fonts.load('600 40px "Fraunces"').then(() => { if (!heroPlayed) drawSkyline(); });

// the record: proof numbers set as a ledger
$("#ledger").append(...D.proof.map(([num, unit, label]) => el("div", { class: "ledger-row" }, [
  el("dt", { text: label }),
  el("dd", {}, [el("span", { class: "ledger-num", text: num }), unit ? el("span", { class: "ledger-unit", text: unit }) : null])
])));

/* ---------- I. plates ---------- */
const shows = $("#shows");
highlights.forEach((p, n) => {
  let idx = 0;
  const body = el("div", { class: "mount-body" }, media(p, 0));
  const photo = el("button", { type: "button", class: "mount plate-photo", "aria-haspopup": "dialog", "aria-label": `Open ${p.name}`, onclick: () => openDetail(p.id, false, idx) }, body);
  const caption = el("p", { class: "plate-caption", text: (p.images[0] && p.images[0].caption) || "" });
  const thumbs = pictures(p) > 1 ? el("div", { class: "plate-thumbs", role: "group", "aria-label": "Photographs" },
    p.images.map((img, i) => el("button", { type: "button", class: "thumb", "aria-label": img.caption, "aria-current": String(i === 0), onclick: () => show(i) }, media(p, i)))) : null;
  function show(i) {
    idx = i;
    const next = media(p, i, true);
    body.replaceChildren(next);
    if (!reduced) gsap.fromTo(next, { opacity: 0 }, { opacity: 1, duration: .35, ease: "power1.out" });
    caption.textContent = p.images[i].caption || "";
    $$(".thumb", thumbs).forEach((b, j) => b.setAttribute("aria-current", String(j === i)));
  }
  const vignette = BUILDINGS[p.id] ? buildingCanvas(p.id, 300, 40 + n) : null;
  if (vignette) { vignette.className = "plate-building"; vignette.setAttribute("aria-hidden", "true"); }

  shows.append(el("article", { class: "plate" + (n % 2 ? " plate-flip" : ""), id: "plate-" + p.id, "data-id": p.id }, [
    el("div", { class: "plate-text" }, [
      el("p", { class: "label" }, [el("span", { class: "plate-no", text: "Plate " + ROMAN[n] }), " \u00b7 ", D.CATEGORIES[p.category]]),
      vignette,
      el("h3", { class: "plate-name", text: p.name }),
      el("p", { class: "plate-sum", text: p.summary }),
      el("p", { class: "plate-role" }, [el("b", { text: p.role }), el("span", { text: p.period })]),
      p.facts && p.facts.length ? el("dl", { class: "plate-facts" }, p.facts.map(([v, l]) => el("div", {}, [el("dt", { text: l }), el("dd", { text: v })]))) : null,
      el("p", { class: "plate-why" }, [el("span", { class: "label", text: "Why it was needed" }), " ", p.problem]),
      madeWith(p.stack),
      el("button", { type: "button", class: "pencil-link", "aria-haspopup": "dialog", onclick: () => openDetail(p.id), text: "Read the full story \u2192" })
    ]),
    el("figure", { class: "plate-figure" }, [photo, caption, thumbs])
  ]));
});

/* ---------- II. index ---------- */
const state = { cat: "all", q: "", tech: null };
let visible = projects;
const tabs = $("#tabs");
[["all", "All"], ...Object.entries(D.CATEGORIES)].forEach(([key, label]) => {
  const n = key === "all" ? projects.length : projects.filter((p) => p.category === key).length;
  if (!n) return;
  tabs.append(el("button", { type: "button", class: "tab", "data-cat": key, "aria-pressed": String(key === "all"), onclick: () => { state.cat = key; render(); } },
    [label, el("sup", { class: "n", text: String(n) })]));
});
$("#search").addEventListener("input", (e) => { state.q = e.target.value.trim().toLowerCase(); render(); });

const fmtMonth = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" });
const monthOf = (s) => { const [y, m] = s.split("-").map(Number); return fmtMonth.format(new Date(y, m - 1, 1)); };
const cards = projects.map((p, i) => {
  const row = el("li", { class: "card", "data-id": p.id }, el("button", { type: "button", class: "row", "aria-haspopup": "dialog", onclick: () => openDetail(p.id) }, [
    el("span", { class: "row-no", text: String(i + 1).padStart(2, "0") }),
    el("span", { class: "row-work" }, [el("span", { class: "row-name", text: p.name }), el("span", { class: "row-sum", text: p.summary })]),
    el("span", { class: "row-area", text: D.CATEGORIES[p.category] }),
    el("span", { class: "row-role", text: p.role }),
    el("span", { class: "row-date", text: monthOf(p.start) }),
    el("span", { class: "row-peek", "aria-hidden": "true" }, media(p, 0))
  ]));
  $("#grid").append(row);
  return row;
});

function matches(p) {
  if (state.cat !== "all" && p.category !== state.cat) return false;
  if (state.tech && !p.stack.includes(state.tech)) return false;
  if (state.q) {
    const hay = [p.name, p.summary, p.problem, p.role, ...p.built, ...p.stack].join(" ").toLowerCase();
    if (!hay.includes(state.q)) return false;
  }
  return true;
}
function render() {
  tabs.querySelectorAll(".tab").forEach((t) => t.setAttribute("aria-pressed", String(t.dataset.cat === state.cat)));
  const af = $("#active-filter");
  af.hidden = !state.tech;
  af.replaceChildren();
  if (state.tech) af.append("Works made with ", el("strong", { text: state.tech }), el("button", { type: "button", class: "pencil-link", onclick: () => { state.tech = null; render(); } }, "clear"));
  visible = projects.filter(matches);
  const flip = reduced ? null : Flip.getState(cards);
  cards.forEach((c) => { c.style.display = visible.includes(byId[c.dataset.id]) ? "" : "none"; });
  $("#empty").hidden = visible.length > 0;
  if (flip) Flip.from(flip, {
    duration: .45, ease: "power2.inOut", absolute: true, nested: true,
    onEnter: (els) => gsap.fromTo(els, { opacity: 0 }, { opacity: 1, duration: .3 }),
    onLeave: (els) => gsap.to(els, { opacity: 0, duration: .25 }),
    onComplete: () => ScrollTrigger.refresh()
  });
}

/* ---------- III. method ---------- */
const stages = D.process.map(([h, t], i) => el("li", { class: "stage", "data-state": "passed" }, [
  el("span", { class: "stage-no", text: String(i + 1) }),
  el("h3", { text: h }),
  el("p", { text: t }),
  el("span", { class: "stage-tick", "aria-hidden": "true", text: "\u2713" })
]));
$("#pipe-stages").append(...stages);

/* ---------- IV. skills ---------- */
function filterBySkill(s) {
  state.tech = s; state.cat = "all"; state.q = ""; $("#search").value = "";
  render();
  $("#projects").scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
}
for (const [group, items] of Object.entries(D.skills)) {
  $("#skills-list").append(el("div", { class: "skill-group" }, [
    el("h3", { class: "label", text: group }),
    el("p", { class: "skill-row" }, items.flatMap((s, i) => {
      const n = projects.filter((p) => p.stack.includes(s)).length;
      const b = el("button", { type: "button", class: "skill-btn", onclick: () => filterBySkill(s) }, [s, n ? el("sup", { class: "n", text: String(n) }) : null]);
      return i < items.length - 1 ? [b, el("span", { class: "sep", "aria-hidden": "true", text: " \u00b7 " })] : [b];
    }))
  ]));
}

/* ---------- chronology ---------- */
const months = {};
projects.forEach((p) => (months[p.start] = months[p.start] || []).push(p));
$("#timeline-list").append(...Object.keys(months).sort().reverse().map((m) => el("li", {}, [
  el("span", { class: "chrono-month", text: monthOf(m) }),
  el("span", { class: "chrono-leader", "aria-hidden": "true" }),
  el("span", { class: "chrono-items" }, months[m].map((p) => el("button", { type: "button", class: "chrono-item", "aria-haspopup": "dialog", onclick: () => openDetail(p.id), text: p.name })))
])));

/* ---------- a plate, opened ---------- */
const dlg = $("#detail");
let current = null;
function openDetail(id, fromHash, startImage) {
  const p = byId[id];
  if (!p) return;
  current = id;
  $("#d-url").textContent = p.url || p.name;
  const main = $("#d-main"), thumbs = $("#d-thumbs"), cap = $("#d-caption");
  const n = pictures(p);
  function pick(i) {
    const m = media(p, i, true);
    main.replaceChildren(m);
    if (!reduced) gsap.fromTo(m, { opacity: 0 }, { opacity: 1, duration: .3, ease: "power1.out" });
    cap.textContent = (p.images && p.images[i] && p.images[i].caption) || "";
    $$(".thumb", thumbs).forEach((t, j) => t.setAttribute("aria-current", String(j === i)));
  }
  thumbs.replaceChildren(...(n > 1 ? p.images.map((img, i) => el("button", { type: "button", class: "thumb", "aria-label": img.caption, onclick: () => pick(i) }, media(p, i))) : []));
  pick(Math.min(startImage || 0, n - 1));
  $("#d-cat").textContent = D.CATEGORIES[p.category];
  $("#d-name").textContent = p.name;
  $("#d-role").textContent = p.role;
  $("#d-period").textContent = p.period;
  $("#d-problem").textContent = p.problem;
  $("#d-facts").replaceChildren(...(p.facts || []).map(([v, l]) => el("div", {}, [el("dt", { text: l }), el("dd", { text: v })])));
  $("#d-built").replaceChildren(...p.built.map((b) => el("li", { text: b })));
  $("#d-stack").replaceChildren(...p.stack.map((s) => el("li", { text: s })));
  const list = visible.some((v) => v.id === id) ? visible : projects;
  const i = list.findIndex((v) => v.id === id);
  $("#d-count").textContent = (i + 1) + " of " + list.length;
  $("#d-prev").disabled = i <= 0;
  $("#d-next").disabled = i >= list.length - 1;
  $("#d-prev").onclick = () => openDetail(list[i - 1].id);
  $("#d-next").onclick = () => openDetail(list[i + 1].id);
  if (!fromHash) history.replaceState(null, "", "#p=" + id);
  if (!dlg.open) {
    dlg.showModal();
    document.documentElement.classList.add("modal-open");
    if (!reduced) gsap.fromTo(".detail", { y: 30, rotate: -0.6, opacity: 0 }, { y: 0, rotate: 0, opacity: 1, duration: .45, ease: "power3.out" });
  }
  dlg.scrollTop = 0;
}
$("#d-close").addEventListener("click", () => dlg.close());
dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
dlg.addEventListener("close", () => {
  document.documentElement.classList.remove("modal-open");
  if (location.hash.startsWith("#p=")) history.replaceState(null, "", location.pathname + location.search);
  const c = current && document.querySelector('.card[data-id="' + current + '"] .row');
  if (c && c.offsetParent) c.focus({ preventScroll: true });
});
dlg.addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight" && !$("#d-next").disabled) $("#d-next").click();
  if (e.key === "ArrowLeft" && !$("#d-prev").disabled) $("#d-prev").click();
});

/* ---------- masthead ---------- */
const topbar = $("#topbar");
const onScroll = () => topbar.classList.toggle("scrolled", window.scrollY > 40);
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

/* ---------- motion ---------- */
function runPipeline() {
  const badge = $("#pipe-badge");
  stages.forEach((s) => (s.dataset.state = "pending"));
  badge.dataset.state = "running"; badge.textContent = "in press";
  let t = 300;
  stages.forEach((s, i) => {
    setTimeout(() => (s.dataset.state = "running"), t);
    t += 650;
    setTimeout(() => {
      s.dataset.state = "passed";
      if (i === stages.length - 1) { badge.dataset.state = "passed"; badge.textContent = "passed"; }
    }, t);
  });
}

let heroTl = null;
if (reduced) {
  document.documentElement.classList.add("static");
} else {
  // 1. The title page sets itself: the name rises, the buildings pop up, the ledger is inked in.
  heroTl = gsap.timeline({ paused: true });
  heroTl.from(heroChars, { yPercent: 105, opacity: 0, duration: .9, stagger: .028, ease: "power4.out" })
    .from([".folio-line", ".title-role"], { y: 14, opacity: 0, duration: .6, stagger: .08, ease: "power2.out" }, "-=.6")
    .from(".sky-piece", { scaleY: 0, transformOrigin: "50% 100%", duration: .75, stagger: .08, ease: "back.out(1.6)" }, "-=.35")
    .from([".title-intro", ".ledger-wrap", ".title-actions"], { y: 16, opacity: 0, duration: .6, stagger: .08, ease: "power2.out" }, "-=.5")
    .from(".ledger-row", { opacity: 0, x: -10, duration: .4, stagger: .07 }, "-=.4")
    .from("#topbar", { opacity: 0, duration: .5 }, "<");

  // 2. Plates: each photograph is laid onto the page as it scrolls in, and settles at a slight tilt.
  $$(".plate").forEach((s, i) => {
    const tilt = i % 2 ? 0.7 : -0.6;
    gsap.fromTo($(".plate-photo", s),
      { rotate: tilt * 5, y: 60, scale: .96 },
      { rotate: tilt, y: 0, scale: 1, ease: "none", scrollTrigger: { trigger: s, start: "top 92%", end: "top 35%", scrub: true } });
  });

  // 3. Method: the steps are stamped once when they come into view.
  stages.forEach((s) => (s.dataset.state = "pending"));
  $("#pipe-badge").dataset.state = "pending";
  $("#pipe-badge").textContent = "not yet";
  ScrollTrigger.create({ trigger: "#pipe", start: "top 75%", once: true, onEnter: runPipeline });
}

const h = location.hash.match(/^#p=([\w-]+)/);
if (h) openDetail(h[1], true);

/* ---------- UNFOLD (src/unfold): the paper world in front of the folio ----------
   html.exp shows the paper world on top; "Open the folio" / Quick view removes the class. */
let heroPlayed = false;
const playHero = () => { if (heroPlayed) return; heroPlayed = true; if (heroTl) heroTl.play(); };
const html = document.documentElement;
let unfold = null;
function openQuick() {
  html.classList.remove("exp");
  if (unfold) unfold.pause();
  window.scrollTo(0, 0);
  playHero();
  ScrollTrigger.refresh();
  $("#top").focus({ preventScroll: true });
}
function openPaper() {
  if (!unfold) return;
  html.classList.add("exp");
  unfold.resume();
  $("#exp-canvas").focus({ preventScroll: true });
}
if (!html.classList.contains("exp")) playHero();
$("#exp-text").addEventListener("click", (e) => { e.preventDefault(); openQuick(); });
$("#exp-return").addEventListener("click", openPaper);
import("./card/app.js")
  .then((m) => m.startUnfold({
    data: D,
    reduced,
    openDetail: (id) => openDetail(id),
    canvas: $("#exp-canvas"),
    ui: {
      sound: $("#exp-sound"), live: $("#exp-live"),
      cards: $("#j-cards"), rail: $("#j-rail"), cue: $("#j-cue"), tip: $("#j-tip"), space: $("#j-space")
    }
  }))
  .then((u) => {
    if (!u) { openQuick(); return; }
    unfold = u;
    $("#exp-return").hidden = false;
    if (!html.classList.contains("exp")) unfold.pause();
  })
  .catch((err) => { console.error(err); openQuick(); });
