import "./style.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Flip } from "gsap/Flip";

gsap.registerPlugin(ScrollTrigger, Flip);

/*
  Motion on this page. The owner lifted the earlier calm-motion rules ("everything is freestyle"), so:
  - src/graph.js draws a full-screen 3D stage behind the page: a once-per-visit intro (particles spell the
    name, then explode into the skill graph), then the graph follows the sections as you scroll
  - the hero load-in below plays when the intro hands over (or at once when there is no intro)
  - each highlight screenshot settles flat as it arrives; the pipeline runs once when it comes into view
  - prefers-reduced-motion still gets a still page: no intro, no spin, no load-in
  History: an earlier 3D version made people feel sick, which is why the intro is skippable and short.
*/

const D = window.PORTFOLIO;
const P = D.person;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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
function frameBar(p) {
  return el("div", { class: "frame-bar" }, [el("i"), el("i"), el("i"), el("span", { class: "frame-url", text: p.url || p.name })]);
}

/* ---------- person ---------- */
const values = { ...P, mailto: "mailto:" + P.email, tel: "tel:" + P.phone.replace(/[^\d+]/g, "") };
$$("[data-bind]").forEach((n) => { n.textContent = values[n.dataset.bind] || ""; });
$$("[data-bind-href]").forEach((n) => n.setAttribute("href", values[n.dataset.bindHref] || "#"));

/* ---------- data ---------- */
const projects = D.projects.slice().sort((a, b) => (a.highlight || 99) - (b.highlight || 99) || b.start.localeCompare(a.start));
const byId = Object.fromEntries(projects.map((p) => [p.id, p]));
const highlights = projects.filter((p) => p.highlight);

/* ---------- hero name: letters, for the one load-in moment ---------- */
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

/* ---------- terminal: the proof numbers as a shell session ---------- */
// Commands are decoration; the numbers and labels come from data.js (proof).
const COMMANDS = [
  "deploy helpdesk --to azure",
  "transform legacy-app --to react",
  "ls ~/shipped | wc -l",
  "git shortlog -sn --author=me"
];
const term = $("#term");
const termLines = D.proof.map(([num, unit, label], i) => {
  const cmd = COMMANDS[i] || "echo";
  const li = el("li", { class: "term-line" }, [
    el("p", { class: "term-cmd" }, [el("span", { class: "term-ps", text: "$", "aria-hidden": "true" }), el("span", { class: "cmd", text: cmd })]),
    el("p", { class: "term-out" }, [
      el("span", { class: "term-ok", text: "\u2713", "aria-hidden": "true" }),
      el("span", { class: "term-num", text: num }),
      unit ? el("span", { class: "term-unit", text: unit }) : null,
      el("span", { class: "term-label", text: label })
    ])
  ]);
  term.append(li);
  return li;
});
term.append(el("li", { class: "term-line term-idle", "aria-hidden": "true" }, el("p", { class: "term-cmd" }, [el("span", { class: "term-ps", text: "$" }), el("span", { class: "caret" })])));

/* ---------- highlights: large showcases ---------- */
$("#work-h").nextElementSibling.textContent = `${highlights.length} systems I designed, built and deployed. Click a screenshot for the full story.`;
const shows = $("#shows");
highlights.forEach((p) => {
  let idx = 0;
  const body = el("div", { class: "frame-body" }, media(p, 0));
  const stage = el("button", { type: "button", class: "frame show-frame", "aria-haspopup": "dialog", "aria-label": `Open ${p.name}`, onclick: () => openDetail(p.id, false, idx) }, [frameBar(p), body]);
  const caption = el("p", { class: "show-caption", text: (p.images[0] && p.images[0].caption) || "" });
  const thumbs = pictures(p) > 1 ? el("div", { class: "show-thumbs", role: "group", "aria-label": "Screenshots" },
    p.images.map((img, i) => el("button", { type: "button", class: "thumb", "aria-label": img.caption, "aria-current": String(i === 0), onclick: () => show(i) }, media(p, i)))) : null;
  function show(i) {
    idx = i;
    const next = media(p, i, true);
    body.replaceChildren(next);
    if (!reduced) gsap.fromTo(next, { opacity: 0 }, { opacity: 1, duration: .35, ease: "power1.out" });
    caption.textContent = p.images[i].caption || "";
    $$(".thumb", thumbs).forEach((b, j) => b.setAttribute("aria-current", String(j === i)));
  }

  shows.append(el("article", { class: "show", "data-id": p.id }, [
    el("header", { class: "show-head" }, [
      el("p", { class: "show-cat", text: D.CATEGORIES[p.category] }),
      el("h3", { class: "show-name", text: p.name }),
      el("div", { class: "show-sub" }, [
        el("p", { class: "show-sum", text: p.summary }),
        el("p", { class: "show-role" }, [el("b", { text: p.role }), el("span", { text: p.period })])
      ])
    ]),
    el("div", { class: "show-stage" }, stage),
    el("div", { class: "show-foot" }, [
      el("div", { class: "show-pics" }, [caption, thumbs]),
      p.facts && p.facts.length ? el("dl", { class: "show-facts" }, p.facts.map(([v, l]) => el("div", {}, [el("dt", { text: l }), el("dd", { text: v })]))) : null
    ]),
    el("div", { class: "show-tail" }, [
      el("ul", { class: "chips" }, p.stack.map((s) => el("li", { text: s }))),
      el("button", { type: "button", class: "btn btn-line", "aria-haspopup": "dialog", onclick: () => openDetail(p.id), text: "Read the full story" })
    ])
  ]));
});

/* ---------- all projects (cards are built once; filtering only shows/hides them) ---------- */
const state = { cat: "all", q: "", tech: null };
let visible = projects;
const tabs = $("#tabs");
[["all", "All"], ...Object.entries(D.CATEGORIES)].forEach(([key, label]) => {
  const n = key === "all" ? projects.length : projects.filter((p) => p.category === key).length;
  if (!n) return;
  tabs.append(el("button", { type: "button", class: "tab", "data-cat": key, "aria-pressed": String(key === "all"), onclick: () => { state.cat = key; render(); } },
    [label, el("span", { class: "n", text: String(n) })]));
});
$("#search").addEventListener("input", (e) => { state.q = e.target.value.trim().toLowerCase(); render(); });

const cards = projects.map((p) => {
  const c = el("button", { type: "button", class: "card", "aria-haspopup": "dialog", "data-id": p.id, onclick: () => openDetail(p.id) }, [
    el("span", { class: "card-media" }, media(p, 0)),
    el("span", { class: "card-body" }, [
      el("span", { class: "card-cat", text: D.CATEGORIES[p.category] }),
      el("h3", { text: p.name }),
      el("p", { text: p.summary }),
      el("span", { class: "card-foot" }, [
        el("ul", { class: "chips" }, p.stack.slice(0, 3).map((s) => el("li", { text: s }))),
        el("span", { class: "card-role", text: p.role })
      ])
    ])
  ]);
  $("#grid").append(c);
  return c;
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
  if (state.tech) af.append("Projects that use ", el("strong", { text: state.tech }), el("button", { type: "button", onclick: () => { state.tech = null; render(); } }, "Clear"));
  visible = projects.filter(matches);
  const flip = reduced ? null : Flip.getState(cards);
  cards.forEach((c) => { c.style.display = visible.includes(byId[c.dataset.id]) ? "" : "none"; });
  $("#empty").hidden = visible.length > 0;
  if (flip) Flip.from(flip, {
    duration: .45, ease: "power2.inOut", absolute: true, scale: true, nested: true,
    onEnter: (els) => gsap.fromTo(els, { opacity: 0 }, { opacity: 1, duration: .3 }),
    onLeave: (els) => gsap.to(els, { opacity: 0, duration: .25 }),
    onComplete: () => ScrollTrigger.refresh()
  });
}

/* ---------- process: a CI pipeline ---------- */
const stages = D.process.map(([h, t]) => el("li", { class: "stage", "data-state": "passed" }, [
  el("span", { class: "stage-icon", "aria-hidden": "true" }),
  el("h3", { text: h }),
  el("p", { text: t })
]));
$("#pipe-stages").append(...stages);

/* ---------- skills ---------- */
function filterBySkill(s) {
  state.tech = s; state.cat = "all"; state.q = ""; $("#search").value = "";
  render();
  $("#projects").scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
}
for (const [group, items] of Object.entries(D.skills)) {
  $("#skills-list").append(el("div", { class: "skill-group" }, [
    el("h3", { text: group }),
    el("div", { class: "skill-row" }, items.map((s) => {
      const n = projects.filter((p) => p.stack.includes(s)).length;
      return el("button", { type: "button", class: "skill-btn", onclick: () => filterBySkill(s) }, [s, n ? el("span", { class: "n", text: String(n) }) : null]);
    }))
  ]));
}

/* ---------- timeline ---------- */
const months = {};
projects.forEach((p) => (months[p.start] = months[p.start] || []).push(p));
const fmt = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" });
$("#timeline-list").append(...Object.keys(months).sort().reverse().map((m) => {
  const [y, mo] = m.split("-").map(Number);
  return el("li", {}, [
    el("span", { class: "tl-month", text: fmt.format(new Date(y, mo - 1, 1)) }),
    el("span", { class: "tl-items" }, months[m].map((p) => el("button", { type: "button", class: "tl-item", "aria-haspopup": "dialog", onclick: () => openDetail(p.id), text: p.name })))
  ]);
}));

/* ---------- detail dialog ---------- */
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
    if (!reduced) gsap.fromTo(".detail", { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: .35, ease: "power2.out" });
  }
  dlg.scrollTop = 0;
}
$("#d-close").addEventListener("click", () => dlg.close());
dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
dlg.addEventListener("close", () => {
  document.documentElement.classList.remove("modal-open");
  if (location.hash.startsWith("#p=")) history.replaceState(null, "", location.pathname + location.search);
  const c = current && document.querySelector('.card[data-id="' + current + '"]');
  if (c && c.offsetParent) c.focus({ preventScroll: true });
});
dlg.addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight" && !$("#d-next").disabled) $("#d-next").click();
  if (e.key === "ArrowLeft" && !$("#d-prev").disabled) $("#d-prev").click();
});

/* ---------- top bar ---------- */
const topbar = $("#topbar");
const onScroll = () => topbar.classList.toggle("scrolled", window.scrollY > 40);
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

/* ---------- motion ---------- */
function typeTerminal(tl) {
  termLines.forEach((li) => {
    const cmd = $(".cmd", li), out = $(".term-out", li);
    const n = cmd.textContent.length;
    tl.set(li, { visibility: "visible" })
      .fromTo(cmd, { width: 0 }, { width: n + "ch", duration: n * .028, ease: `steps(${n})` })
      .fromTo(out, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: .3, ease: "power2.out" }, "+=.12")
      .fromTo($(".term-num", li), { scale: .6 }, { scale: 1, duration: .45, ease: "back.out(2)", transformOrigin: "0% 80%" }, "<")
      .add(() => cmd.style.removeProperty("width"), "+=.05");
  });
  tl.set(".term-idle", { visibility: "visible" });
}

function runPipeline() {
  const badge = $("#pipe-badge");
  stages.forEach((s) => (s.dataset.state = "pending"));
  badge.dataset.state = "running"; badge.textContent = "running";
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
  // 1. Load-in: plays when the intro hands over (see "3D stage" at the end of this file).
  gsap.set([...termLines, ".term-idle"], { visibility: "hidden" });
  heroTl = gsap.timeline({ paused: true });
  const tl = heroTl;
  tl.from(heroChars, { yPercent: 110, opacity: 0, duration: .9, stagger: .025, ease: "power4.out" })
    .from([".hero-company", ".hero-title", ".hero-intro", ".hero-actions"], { y: 20, opacity: 0, duration: .6, stagger: .07, ease: "power2.out" }, "-=.55")
    .from(".term", { y: 30, opacity: 0, duration: .7, ease: "power3.out" }, "-=.5")
    .from("#topbar", { opacity: 0, duration: .5 }, "<");
  typeTerminal(tl);

  // 2. Highlights: each screenshot arrives tilted back and settles flat. Tied to the scrollbar, no easing lag.
  $$(".show").forEach((s) => {
    gsap.fromTo($(".show-frame", s),
      { rotateX: 22, scale: .9, y: 40, transformPerspective: 1800, transformOrigin: "50% 100%" },
      { rotateX: 0, scale: 1, y: 0, ease: "none", scrollTrigger: { trigger: $(".show-stage", s), start: "top 98%", end: "top 40%", scrub: true } });
  });

  // 3. Pipeline runs once when it comes into view. Until then the stages wait as "pending".
  stages.forEach((s) => (s.dataset.state = "pending"));
  $("#pipe-badge").dataset.state = "pending";
  $("#pipe-badge").textContent = "pending";
  ScrollTrigger.create({ trigger: "#pipe", start: "top 75%", once: true, onEnter: runPipeline });
}

const h = location.hash.match(/^#p=([\w-]+)/);
if (h) openDetail(h[1], true);

/* ---------- 3D stage: Three.js loads after the page is up ---------- */
const graphBox = $("#graph");
const noGraph = () => { graphBox.remove(); $("#hero").classList.add("no-graph"); };
let heroPlayed = false;
const playHero = () => { if (heroPlayed) return; heroPlayed = true; if (heroTl) heroTl.play(); };
let introSeen = false;
try { introSeen = sessionStorage.getItem("intro-seen") === "1"; } catch { /* storage blocked */ }
let intro = !reduced && !introSeen && !location.hash; // links to a section or project skip the intro
// If the 3D code is slow to arrive, show the page without the intro.
const introTimeout = setTimeout(() => { intro = false; playHero(); }, intro ? 3000 : 0);
import("./graph.js")
  .then((m) => {
    clearTimeout(introTimeout);
    const stage = m.initStage($("#scene3d"), { projects, skills: D.skills }, {
      reduced, intro, name: P.name, subtitle: P.title,
      spacer: graphBox,
      sections: { hero: $("#hero"), skills: $("#skills"), timeline: $("#timeline") },
      shows: $$(".show"),
      onSkill: filterBySkill,
      onProject: (id) => openDetail(id),
      onReveal: playHero
    });
    if (!stage) { noGraph(); playHero(); return; }
    if (intro) { try { sessionStorage.setItem("intro-seen", "1"); } catch { /* storage blocked */ } }
    else playHero();
  })
  .catch(() => { clearTimeout(introTimeout); noGraph(); playHero(); });
