/*
  The sheet: an A4 grid folded with rigid-origami rules.

  Each fold is a straight crease on the table plane (x, z). Every vertex on the moving side of the
  crease wraps around a cylinder of radius r and continues straight past it, at angle theta.
  - theta 0 = flat, theta PI = folded flat on top
  - r is large while the paper is still curling over and shrinks to a sharp crease at the end
  - layers already folded keep their height, so a folded stack bends as one thick sheet
  Folds are applied in order to the result of the previous ones, like folding a real sheet.
*/
import {
  BufferGeometry, BufferAttribute, Mesh, MeshStandardMaterial, DoubleSide, Color, Vector3, Matrix4
} from "three";

export const SHEET_W = 2.1;   // A4, 210 x 297 mm, at 1 unit = 100 mm
export const SHEET_H = 2.97;
const GAP = 0.0018;           // air between paper layers in a folded stack

export function makeFold(px, pz, dx, dz, curl) {
  const l = Math.hypot(dx, dz);
  dx /= l; dz /= l;
  // moving side: to the right of the crease direction
  return { px, pz, dx, dz, mx: -dz, mz: dx, p: 0, res: 0, curl, rFinal: GAP, theta: 0, r: curl };
}

// The four folds of the opening, in order. Heights of the stack grow with each fold.
export function openingFolds() {
  const hw = SHEET_W / 2, hh = SHEET_H / 2, c = 0.62;
  const folds = [
    // 1. dog-ear: the bottom-right corner, the one that breathes
    makeFold(hw - c, hh, 1, -1, 0.5),
    // 2. bottom half over the top
    makeFold(0, 0, -1, 0, 0.42),
    // 3. right half over the left
    makeFold(0, 0, 0, 1, 0.36),
    // 4. near half of what is left over the far half
    makeFold(0, -hh / 2, -1, 0, 0.3)
  ];
  let h = 0;
  folds.forEach((f) => { f.rFinal = GAP + h; h = 2 * GAP + 2 * h; });
  // check the moving sides point where the story needs them
  // fold 1 moves +x +z (the corner), fold 2 moves +z, fold 3 moves +x, fold 4 moves +z
  folds[0].mx = Math.SQRT1_2; folds[0].mz = Math.SQRT1_2; folds[0].dx = Math.SQRT1_2; folds[0].dz = -Math.SQRT1_2;
  folds[1].mx = 0; folds[1].mz = 1;
  folds[2].mx = 1; folds[2].mz = 0;
  folds[3].mx = 0; folds[3].mz = 1;
  return folds;
}

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Turn each fold's progress (p), residual (res) and breathing into theta and r.
export function resolveFolds(folds, breath) {
  folds.forEach((f, i) => {
    const e = easeInOut(Math.min(1, Math.max(0, f.p)));
    let theta = Math.PI * e;
    let r = f.rFinal + f.curl * Math.pow(1 - e, 1.5);
    if (i === 0) theta += breath;              // the corner lifts and settles while waiting
    if (f.res > 0) {                            // unfolded paper keeps a memory of the crease
      theta = theta * (1 - f.res) + 0.07 * f.res;
      r = r * (1 - f.res) + 0.015 * f.res;
    }
    f.theta = theta;
    f.r = Math.max(1e-4, r);
  });
}

// Fold one point. Writes into out (array of 3). y is height above the table before folding.
export function foldPoint(folds, x, y, z, out) {
  for (let k = 0; k < folds.length; k++) {
    const f = folds[k];
    if (f.theta < 1e-5) continue;
    const rx = x - f.px, rz = z - f.pz;
    const s = rx * f.mx + rz * f.mz;
    if (s <= 0) continue;
    const t = rx * f.dx + rz * f.dz;
    const r = f.r, th = f.theta, a = r * th;
    let ss, yy, phi;
    if (s <= a) {
      phi = s / r;
      ss = r * Math.sin(phi);
      yy = r * (1 - Math.cos(phi));
    } else {
      phi = th;
      ss = r * Math.sin(th) + (s - a) * Math.cos(th);
      yy = r * (1 - Math.cos(th)) + (s - a) * Math.sin(th);
    }
    // keep the layer's height, measured along the bent surface's normal
    ss += -Math.sin(phi) * y;
    yy += Math.cos(phi) * y;
    x = f.px + f.dx * t + f.mx * ss;
    z = f.pz + f.dz * t + f.mz * ss;
    y = yy;
  }
  out[0] = x; out[1] = y; out[2] = z;
  return out;
}

// Paper coordinates (u right, v down, 0..1) to the flat table position.
export const flatX = (u) => (u - 0.5) * SHEET_W;
export const flatZ = (v) => (v - 0.5) * SHEET_H;

/*
  Shared paper look for every paper surface (the sheet and the pop-ups):
  - the back of a sheet is blank paper with a faint show-through of the print
  - light coming from behind the surface passes through it with a warm tint
*/
export function paperShader(material, uniforms) {
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNrm = normalize(mat3(modelMatrix) * objectNormal);");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;\nuniform vec3 uLampPos;\nuniform vec3 uGlowColor;\nuniform float uGlow;\nuniform vec3 uPaper;")
      .replace("#include <map_fragment>", `
#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  if (!gl_FrontFacing) sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, uPaper, 0.93);
  diffuseColor *= sampledDiffuseColor;
#endif`)
      .replace("#include <opaque_fragment>", `
  {
    vec3 Lw = normalize(uLampPos - vWPos);
    vec3 Nw = normalize(vWNrm) * (gl_FrontFacing ? 1.0 : -1.0);
    float through = clamp(dot(Lw, -Nw), 0.0, 1.0);
    outgoingLight += uGlowColor * uGlow * through * diffuseColor.rgb;
  }
  #include <opaque_fragment>`);
  };
}

export class Sheet {
  constructor({ segX, segZ, texture, fibre, uniforms }) {
    this.segX = segX; this.segZ = segZ;
    const nx = segX + 1, nz = segZ + 1;
    const count = nx * nz;
    this.flat = new Float32Array(count * 2);
    const pos = new Float32Array(count * 3);
    const uv = new Float32Array(count * 2);
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        const u = i / segX, v = j / segZ;
        this.flat[k * 2] = flatX(u);
        this.flat[k * 2 + 1] = flatZ(v);
        pos[k * 3] = flatX(u); pos[k * 3 + 1] = 0; pos[k * 3 + 2] = flatZ(v);
        uv[k * 2] = u; uv[k * 2 + 1] = 1 - v;
      }
    }
    const idx = [];
    for (let j = 0; j < segZ; j++) {
      for (let i = 0; i < segX; i++) {
        const a = j * nx + i, b = (j + 1) * nx + i, c = a + 1, d = b + 1;
        idx.push(a, b, c, c, b, d);
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(pos, 3));
    geo.setAttribute("uv", new BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    this.geo = geo;

    const mat = new MeshStandardMaterial({
      map: texture, roughness: 0.9, metalness: 0, side: DoubleSide,
      bumpMap: fibre, bumpScale: 0.6
    });
    mat.shadowSide = DoubleSide;
    paperShader(mat, uniforms);
    this.mesh = new Mesh(geo, mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.tmp = [0, 0, 0];
    this.cockle = 0.014;
  }

  // lift: optional { x, z, amp, radius } bump under the cursor, applied before folding
  update(folds, lift) {
    const pos = this.geo.attributes.position.array;
    const f = this.flat, o = this.tmp;
    const n = f.length / 2;
    const L = lift && lift.amp > 1e-4 ? lift : null;
    const inv = L ? 1 / (L.radius * L.radius) : 0;
    for (let k = 0; k < n; k++) {
      const x = f[k * 2], z = f[k * 2 + 1];
      // real paper never lies dead flat: the edges rise a little (cockle)
      const ex = Math.abs(x) / 1.05, ez = Math.abs(z) / 1.485;
      const e = Math.max(ex, ez);
      let y = this.cockle * e * e * e * e;
      if (L) {
        const dx = x - L.x, dz = z - L.z;
        y += L.amp * Math.exp(-(dx * dx + dz * dz) * inv);
      }
      foldPoint(folds, x, y, z, o);
      pos[k * 3] = o[0]; pos[k * 3 + 1] = o[1]; pos[k * 3 + 2] = o[2];
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}

// A glyph's frame on the folded paper: position plus right / text-up / normal axes, as a matrix.
const _a = [0, 0, 0], _b = [0, 0, 0], _c = [0, 0, 0];
const vx = new Vector3(), vy = new Vector3(), vz = new Vector3(), vp = new Vector3();
export function paperFrame(folds, u, v, size, lift, out = new Matrix4()) {
  const x = flatX(u), z = flatZ(v), e = 0.004;
  foldPoint(folds, x, lift, z, _a);
  foldPoint(folds, x + e, lift, z, _b);
  foldPoint(folds, x, lift, z - e, _c);
  vp.set(_a[0], _a[1], _a[2]);
  vx.set(_b[0] - _a[0], _b[1] - _a[1], _b[2] - _a[2]).normalize();
  vy.set(_c[0] - _a[0], _c[1] - _a[1], _c[2] - _a[2]).normalize();
  vz.crossVectors(vx, vy).normalize();
  vy.crossVectors(vz, vx).normalize();
  out.makeBasis(vx.multiplyScalar(size), vy.multiplyScalar(size), vz.multiplyScalar(size));
  out.setPosition(vp);
  return out;
}

export const PAPER = new Color("#f4efe6");
