/*
  The opening as a film edit: a list of shots, each one camera move, cut from one to the next on
  the music (score.js). Times are music seconds. Nothing in the scene moves because of a cut; only
  the camera changes.

  World units: 1 = 100 mm. The floor is z 0 .. 1.485 (the crease at z 0); the wall stands on the
  crease up to y 1.485; the building fronts stand on z 0.30; the guide stands at x -0.875, z 0.434
  and is 0.126 tall. A key is { p: camera position, look: point looked at, fov (vertical, degrees),
  roll (radians, + tilts the picture anticlockwise) }.
*/
import { CUE, onBeat } from "./score.js";

const EASE = {
  none: (s) => s,
  inOut: (s) => 0.5 - 0.5 * Math.cos(Math.PI * s),
  out: (s) => 1 - (1 - s) * (1 - s),
  in: (s) => s * s
};
const mix = (a, b, s) => a + (b - a) * s;

// camera shake on the hits: a fast tremor that dies away. A function of time, so seeking works.
const KICKS = [
  { t: CUE.impact, amp: 0.006, roll: 0.012, decay: 0.16 },
  { t: CUE.hit2, amp: 0.0025, roll: 0.006, decay: 0.12 },
  { t: CUE.hit3, amp: 0.012, roll: 0.01, decay: 0.2 }
];

export function buildShots(card, aspect) {
  const portrait = aspect < 0.8;
  // a phone held upright sees much less from side to side: open the lens
  const lens = (f) => (portrait ? Math.min(80, f * 1.5) : f);
  const g = card.guide.position;
  const find = (id, i) => card.buildings.find((b) => b.id === id) || card.buildings[Math.min(i, card.buildings.length - 1)];
  const hero = find("thoth", 0), globe = find("radar", 2), help = find("helpdesk", 4);
  const front = hero.Dm;
  const key = (p, look, fov, roll = 0) => ({ p, look, fov: lens(fov), roll });

  const list = [
    // 1. first sound: high over the card in the dark room. The camera comes down as the low tone falls,
    //    turning a little, while light runs along the knife cuts of the six buildings.
    { at: CUE.first, ease: "none",
      from: key([0.15, 2.6, 0.78], [-0.1, 0, 0.08], 40, 0.36),
      to: key([0.02, 1.45, 0.5], [-0.22, 0, 0.12], 40, 0.16) },
    // 2. bar 2: the guide, still printed flat on the page; behind him the flagship starts to rise
    { at: onBeat(2), ease: "none",
      from: key([g.x + 0.08, 0.21, g.z + 0.3], [g.x, 0.01, g.z - 0.06], 34, -0.05),
      to: key([g.x + 0.04, 0.16, g.z + 0.2], [g.x, 0.01, g.z - 0.06], 34, -0.02) },
    // 3. beat 3: low in front of the IT Helpdesk as its front rises into the frame
    { at: onBeat(2, 3), ease: "none",
      from: key([help.x + 0.055, 0.05, front + 0.3], [help.x, 0.14, front - 0.12], 40, 0.03),
      to: key([help.x + 0.04, 0.06, front + 0.25], [help.x, 0.16, front - 0.1], 40, 0.05) },
    // 4. beat 4, the riser: a fast push at the crease as the wall rushes up
    { at: onBeat(2, 4), ease: "in",
      from: key([0.3, 0.09, 1.1], [0, 0.42, 0], 52, 0),
      to: key([0.16, 0.12, 0.86], [0, 0.45, 0], 48, 0) },
    // 5. the pre-hit: street level, looking up at the skyline as the wall slams upright behind it
    { at: CUE.preHit, ease: "out",
      from: key([-0.36, 0.022, front + 0.36], [-0.5, 0.25, 0], 62, 0.0),
      to: key([-0.38, 0.04, front + 0.33], [-0.5, 0.29, 0], 62, 0.0) },
    // 6. bar 3, beat 2: the flagship's sign, close, as the lamp's light slides up and off it
    //    (an upright phone stands back far enough to see the whole sign)
    { at: onBeat(3, 2), ease: "none",
      from: key([hero.x + 0.11, 0.24, front + 0.32], [hero.x, 0.255, front], 30, 0),
      to: key([hero.x + 0.075, 0.245, front + 0.23], [hero.x, 0.255, front], 30, 0),
      upright: {
        from: key([hero.x + 0.2, 0.31, front + 0.72], [hero.x, 0.26, front], 30, 0),
        to: key([hero.x + 0.17, 0.3, front + 0.61], [hero.x, 0.26, front], 30, 0) } },
    // 7. beat 4: the radar's globe, from below, as the light passes over the wall
    { at: onBeat(3, 4), ease: "none",
      from: key([globe.x + 0.04, 0.03, front + 0.32], [globe.x, 0.32, front - 0.05], 48, 0.02),
      to: key([globe.x + 0.03, 0.04, front + 0.28], [globe.x, 0.33, front - 0.05], 48, 0.03) },
    // 8. bar 4: the flight along the rooftops while the lamp goes down behind the wall
    { at: onBeat(4), ease: "inOut",
      from: key([1.0, 0.58, 0.92], [0.45, 0.24, 0.12], 46, -0.1),
      to: key([-0.42, 0.46, 0.8], [-0.78, 0.22, 0.18], 46, -0.03) },
    // 9. beat 4: down at the guide's feet. He rises into the frame and is upright on the second hit,
    //    dark in front of his flagship's sign.
    { at: onBeat(4, 4), ease: "out",
      from: key([g.x + 0.035, 0.02, g.z + 0.45], [g.x + 0.015, 0.12, front], 52, 0.0),
      to: key([g.x + 0.03, 0.025, g.z + 0.4], [g.x + 0.015, 0.125, front], 52, 0.0) },
    // 10. bar 5, beat 3: the lights come up; the guide on the left, his street beyond him
    //     (an upright phone keeps him in the middle, his flagship behind him)
    { at: onBeat(5, 3), ease: "inOut",
      from: key([g.x - 0.145, 0.12, g.z + 0.55], [g.x + 0.275, 0.14, front], 42, 0.0),
      to: key([g.x - 0.125, 0.15, g.z + 0.59], [g.x + 0.275, 0.14, front], 42, 0.0),
      upright: {
        from: key([g.x - 0.05, 0.12, g.z + 0.55], [g.x + 0.1, 0.14, front], 42, 0.0),
        to: key([g.x - 0.04, 0.15, g.z + 0.6], [g.x + 0.1, 0.14, front], 42, 0.0) } },
    // 11. bar 6: from down the street, the guide turns away from the camera to face along it
    { at: onBeat(6), ease: "none",
      from: key([g.x + 0.36, 0.065, g.z + 0.21], [g.x, 0.07, g.z], 30, 0),
      to: key([g.x + 0.31, 0.068, g.z + 0.18], [g.x, 0.07, g.z], 30, 0) },
    // 12. beat 3, the riser: over his shoulder, down the street he is about to walk, pushing in
    { at: onBeat(6, 3), ease: "in",
      from: key([g.x - 0.22, 0.118, g.z + 0.08], [g.x + 0.9, 0.1, front + 0.02], 40, 0),
      to: key([g.x - 0.16, 0.113, g.z + 0.07], [g.x + 0.9, 0.1, front + 0.02], 40, 0) },
    // 13. the heaviest hit: high and wide, the whole city glowing, the guide small at its start.
    //     The title comes up over it (app.js).
    { at: CUE.hit3, ease: "out",
      from: key([0.3, 0.95, 3.3], [0, 0.5, 0.3], 38, 0),
      to: key([0.26, 1.15, 3.15], [0, 0.48, 0.32], 38, 0) }
  ];
  if (portrait) list.forEach((s) => { if (s.upright) Object.assign(s, s.upright); });
  const end = onBeat(8);
  list.forEach((s, i) => (s.end = i + 1 < list.length ? list[i + 1].at : end));
  return { list, end };
}

// the camera for time t: the shot that covers t, moved along its ease, plus the shake.
// Returns the index of the shot (-1 before the first one).
export function shotCamera(shots, t, out) {
  const list = shots.list;
  let i = list.length - 1;
  while (i >= 0 && t < list[i].at) i--;
  const s = list[Math.max(0, i)];
  const u = EASE[s.ease](Math.min(1, Math.max(0, (t - s.at) / (s.end - s.at))));
  const a = s.from, b = s.to;
  out.x = mix(a.p[0], b.p[0], u); out.y = mix(a.p[1], b.p[1], u); out.z = mix(a.p[2], b.p[2], u);
  out.tx = mix(a.look[0], b.look[0], u); out.ty = mix(a.look[1], b.look[1], u); out.tz = mix(a.look[2], b.look[2], u);
  out.fov = mix(a.fov, b.fov, u);
  out.roll = mix(a.roll, b.roll, u);
  for (const k of KICKS) {
    const d = t - k.t;
    if (d < 0 || d > 1.2) continue;
    const fall = Math.exp(-d / k.decay);
    out.x += k.amp * fall * Math.sin(d * 97 + 1.3);
    out.y += k.amp * fall * Math.sin(d * 131 + 0.4);
    out.roll += k.roll * fall * Math.sin(d * 83 + 2.1);
  }
  return i;
}

// how much brighter the picture is for a moment after the impact and the heaviest hit
export function flash(t) {
  let f = 0;
  for (const [at, peak] of [[CUE.impact, 0.28], [CUE.hit3, 0.34]]) {
    const d = t - at;
    if (d >= 0 && d < 1) f += peak * Math.exp(-d / 0.11);
  }
  return f;
}
