/*
  Letters that leave the CV. One instanced quad per letter, textured from the glyph atlas.
  The quad has a centre column of vertices, so a letter can flap its two halves like wings.

  A letter goes through these modes:
    HIDDEN   still printed in the paper texture
    SLIDE    riding the folding paper towards a crease (birds)
    FLY      flying to its flock, turning from ink into paper as it goes
    ORBIT    circling the world
    TO_SLOT  flying to a target that may itself be moving (windows, roads)
    SLOT     resting on its target
*/
import {
  InstancedMesh, PlaneGeometry, ShaderMaterial, InstancedBufferAttribute, Matrix4, Vector3,
  Quaternion, Color, DynamicDrawUsage
} from "three";
import { paperFrame, SHEET_W } from "./paper.js";

const HIDDEN = 0, SLIDE = 1, FLY = 2, ORBIT = 3, TO_SLOT = 4, SLOT = 5;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (x) => Math.min(1, Math.max(0, x));

function seeded(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const VERT = /* glsl */`
attribute vec4 aUv;
attribute float aFlap;
attribute float aPhase;
attribute vec3 aTint;
attribute float aGlow;
uniform float uTime;
varying vec2 vUv;
varying vec3 vTint;
varying float vGlow;
void main() {
  vec3 p = position;
  float ang = aFlap * (0.45 + 0.95 * sin(uTime * 12.0 + aPhase));
  float side = sign(p.x);
  float ax = abs(p.x);
  p.z += ax * sin(ang);
  p.x = side * ax * cos(ang);
  vUv = vec2(mix(aUv.x, aUv.z, uv.x), mix(aUv.y, aUv.w, uv.y));
  vTint = aTint;
  vGlow = aGlow;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0);
}`;

const FRAG = /* glsl */`
uniform sampler2D uAtlas;
uniform float uLight;
varying vec2 vUv;
varying vec3 vTint;
varying float vGlow;
void main() {
  float a = texture2D(uAtlas, vUv).a;
  if (a < 0.03) discard;
  vec3 c = vTint * mix(uLight, 1.0, vGlow) + vTint * vGlow * 1.4;
  gl_FragColor = vec4(c, a);
}`;

export class Glyphs {
  constructor(cv, atlasTexture) {
    this.cv = cv;
    const list = cv.glyphs;
    this.n = list.length;
    this.size = (cv.cellPx / cv.W) * SHEET_W; // world size of one atlas cell on the sheet
    const geo = new PlaneGeometry(1, 1, 2, 1);
    const uv = new Float32Array(this.n * 4);
    const flap = new Float32Array(this.n);
    const phase = new Float32Array(this.n);
    const tint = new Float32Array(this.n * 3);
    const glow = new Float32Array(this.n);
    const rand = seeded(5);
    list.forEach((g, i) => {
      uv.set(g.uv, i * 4);
      phase[i] = rand() * 6.283;
      tint.set([0.08, 0.086, 0.11], i * 3);
    });
    const attr = (a, s) => { const b = new InstancedBufferAttribute(a, s); b.setUsage(DynamicDrawUsage); return b; };
    geo.setAttribute("aUv", new InstancedBufferAttribute(uv, 4));
    geo.setAttribute("aFlap", attr(flap, 1));
    geo.setAttribute("aPhase", new InstancedBufferAttribute(phase, 1));
    geo.setAttribute("aTint", attr(tint, 3));
    geo.setAttribute("aGlow", attr(glow, 1));
    this.flap = flap; this.tint = tint; this.glow = glow;
    this.material = new ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uAtlas: { value: atlasTexture }, uTime: { value: 0 }, uLight: { value: 1 } }
    });
    this.mesh = new InstancedMesh(geo, this.material, this.n);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;

    this.state = list.map((g, i) => ({
      g, i, mode: HIDDEN, t0: 0, dur: 1, from: new Matrix4(), rand: rand(),
      pos: new Vector3(), prev: new Vector3(), vel: new Vector3(0, 0, -1),
      orbit: { r: 0.45 + rand() * 0.7, h: 0.78 + rand() * 0.32, a: 1.2 + rand() * 1.3, w: 0.3 + rand() * 0.06, bob: rand() * 6.283 },
      target: null, slideTo: 0
    }));
    this.zero = new Matrix4().makeScale(0, 0, 0);
    this.m = new Matrix4();
    this.q1 = new Quaternion(); this.q2 = new Quaternion();
    this.v1 = new Vector3(); this.v2 = new Vector3(); this.s1 = new Vector3(); this.s2 = new Vector3();
    this.reset();
  }

  reset() {
    this.state.forEach((s, i) => {
      s.mode = HIDDEN;
      this.mesh.setMatrixAt(i, this.zero);
      this.flap[i] = 0; this.glow[i] = 0;
      this.tint.set([0.08, 0.086, 0.11], i * 3);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.geometry.attributes.aFlap.needsUpdate = true;
    this.mesh.geometry.attributes.aTint.needsUpdate = true;
    this.mesh.geometry.attributes.aGlow.needsUpdate = true;
  }

  group(name) { return this.state.filter((s) => s.g.group === name); }

  // Skills: slide along the paper to a crease line (v = creaseV), lift off, join the flock.
  birds(list, now, creaseV) {
    list.forEach((s) => {
      s.mode = SLIDE;
      s.t0 = now + s.rand * 0.35;
      s.dur = 0.45 + Math.abs(s.g.v - creaseV) * 0.9;
      s.slideTo = creaseV + (s.rand - 0.5) * 0.02;
    });
  }

  // Letters fly to targets. targetFn(state) returns a Matrix4 (world), read every frame.
  toSlots(list, now, targetFn, { stagger = 0.02, dur = 1.5, arc = 0.45, finalTint, finalGlow = 0 }) {
    list.forEach((s, k) => {
      s.mode = TO_SLOT;
      s.t0 = now + k * stagger;
      s.dur = dur;
      s.arc = arc;
      s.targetFn = targetFn;
      s.finalTint = finalTint;
      s.finalGlow = finalGlow;
      s.started = false;
    });
  }

  // world position of a bird on its orbit at time t: one flock, circling high above the far hills
  orbitPos(s, t, out) {
    const o = s.orbit;
    const a = o.a + t * o.w;
    out.set(Math.cos(a) * o.r * 1.5, o.h + Math.sin(t * 0.9 + o.bob) * 0.05, Math.sin(a) * o.r * 0.55 - 0.95);
    return out;
  }

  // set the night glow of letters that already sit in their slots
  setGlow(list, glow) {
    list.forEach((s) => { s.finalGlow = glow; if (s.mode === SLOT) this.glow[s.i] = glow; });
    this.mesh.geometry.attributes.aGlow.needsUpdate = true;
  }

  update(now, folds, light) {
    this.material.uniforms.uTime.value = now;
    this.material.uniforms.uLight.value = light;
    const m = this.m;
    let attrs = false;
    for (const s of this.state) {
      const i = s.i;
      if (s.mode === HIDDEN) continue;
      if (now < s.t0 && s.mode !== ORBIT) {
        // waiting to start: sit exactly on the printed letter
        if (s.mode === SLIDE) { paperFrame(folds, s.g.u, s.g.v, this.size, 0.0012, m); this.mesh.setMatrixAt(i, m); }
        continue;
      }
      if (s.mode === SLIDE) {
        const t = clamp01((now - s.t0) / s.dur);
        const v = s.g.v + (s.slideTo - s.g.v) * easeInOut(t);
        paperFrame(folds, s.g.u, v, this.size, 0.0012, m);
        this.mesh.setMatrixAt(i, m);
        if (t >= 1) {
          s.mode = FLY; s.t0 = now; s.dur = 1.6 + s.rand * 0.8;
          s.from.copy(m);
          s.pos.setFromMatrixPosition(m);
          s.prev.copy(s.pos);
          s.start = s.pos.clone();
          s.lift = s.pos.clone().add(new Vector3((s.rand - 0.5) * 0.4, 0.45 + s.rand * 0.35, -0.35 - s.rand * 0.3));
        }
        continue;
      }
      if (s.mode === FLY || s.mode === ORBIT) {
        const target = this.orbitPos(s, now, this.v1);
        if (s.mode === FLY) {
          const t = clamp01((now - s.t0) / s.dur);
          const e = easeInOut(t);
          // quadratic bezier from the crease, up through a lift point, into the moving orbit
          const a = 1 - e;
          s.pos.set(
            a * a * s.start.x + 2 * a * e * s.lift.x + e * e * target.x,
            a * a * s.start.y + 2 * a * e * s.lift.y + e * e * target.y,
            a * a * s.start.z + 2 * a * e * s.lift.z + e * e * target.z
          );
          const k = clamp01(t * 2.5);
          this.flap[i] = k;
          const ink = [0.08, 0.086, 0.11], paper = [0.96, 0.93, 0.88];
          this.tint.set([ink[0] + (paper[0] - ink[0]) * k, ink[1] + (paper[1] - ink[1]) * k, ink[2] + (paper[2] - ink[2]) * k], i * 3);
          attrs = true;
          if (t >= 1) s.mode = ORBIT;
        } else s.pos.copy(target);
        // face the direction of travel, wings level
        this.v2.subVectors(s.pos, s.prev);
        if (this.v2.lengthSq() > 1e-10) s.vel.lerp(this.v2.normalize(), 0.2).normalize();
        s.prev.copy(s.pos);
        const fwd = s.vel;
        const right = this.s1.crossVectors(fwd, new Vector3(0, 1, 0)).normalize();
        const up = this.s2.crossVectors(right, fwd).normalize();
        const sc = this.size * (s.mode === ORBIT ? 1.15 : 1 + 0.15 * clamp01((now - s.t0) / 0.8));
        m.makeBasis(right.clone().multiplyScalar(sc), fwd.clone().multiplyScalar(sc), up.clone().multiplyScalar(sc));
        if (s.mode === FLY) {
          // start exactly in the paper's frame, blend into flight over the first moments
          const k = clamp01((now - s.t0) / 0.5);
          s.from.decompose(this.v1, this.q1, this.s1);
          m.decompose(this.v2, this.q2, this.s2);
          this.q1.slerp(this.q2, easeOut(k));
          this.s1.lerp(this.s2, k);
          m.compose(s.pos, this.q1, this.s1);
        } else m.setPosition(s.pos);
        this.mesh.setMatrixAt(i, m);
        continue;
      }
      if (s.mode === TO_SLOT) {
        if (!s.started) {
          s.started = true;
          paperFrame(folds, s.g.u, s.g.v, this.size, 0.0012, s.from);
        }
        const t = clamp01((now - s.t0) / s.dur);
        const e = easeInOut(t);
        const to = s.targetFn(s);
        s.from.decompose(this.v1, this.q1, this.s1);
        to.decompose(this.v2, this.q2, this.s2);
        const p = this.v1.clone().lerp(this.v2, e);
        p.y += Math.sin(Math.PI * e) * s.arc;
        this.q1.slerp(this.q2, e);
        this.s1.lerp(this.s2, e);
        m.compose(p, this.q1, this.s1);
        this.mesh.setMatrixAt(i, m);
        const ft = s.finalTint, k = clamp01((t - 0.5) * 2);
        this.tint.set([0.08 + (ft[0] - 0.08) * k, 0.086 + (ft[1] - 0.086) * k, 0.11 + (ft[2] - 0.11) * k], i * 3);
        this.glow[i] = s.finalGlow * k;
        attrs = true;
        if (t >= 1) s.mode = SLOT;
        continue;
      }
      if (s.mode === SLOT) {
        this.mesh.setMatrixAt(i, s.targetFn(s));
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (attrs) {
      this.mesh.geometry.attributes.aFlap.needsUpdate = true;
      this.mesh.geometry.attributes.aTint.needsUpdate = true;
      this.mesh.geometry.attributes.aGlow.needsUpdate = true;
    }
  }
}

export const MODES = { HIDDEN, SLIDE, FLY, ORBIT, TO_SLOT, SLOT };
