/*
  The resume as a 3D pop-up card (see docs/card-storyboard.md).

  World units: 1 = 100 mm. The sheet is centred on x = 0. The main crease lies on z = 0.
  The floor (bottom half of the resume) lies on the desk from z = 0 towards the viewer (+z).
  The wall (top half) is hinged on the crease. Its angle `a` runs from 0 (flat on the desk)
  to PI/2 (standing).

  Every piece is cut from the same sheet, so in the flat card the pieces fit together exactly:
    floor, wall     big canvases, with holes where the building strips and the guide were cut out
    front faces     one per building (box plus roofs), vertical when the card stands
    top faces       one per building, horizontal when the card stands
    guide           the small paper figure, printed on the floor at the start of the route
  Pop-up rule: a standing point at height y and depth z comes from the flat sheet at s = z - y,
  and for wall angle a it sits at (y sin a, z - y cos a). Each face moves rigidly with that.
*/
import {
  Group, Mesh, PlaneGeometry, BufferGeometry, BufferAttribute, MeshStandardMaterial, MeshDepthMaterial,
  RGBADepthPacking, CanvasTexture, SRGBColorSpace, DoubleSide, Color, ShaderMaterial, AdditiveBlending,
  LinearFilter, LinearMipmapLinearFilter, RepeatWrapping
} from "three";
import {
  drawPaper, pen, regionCanvas, SHEET_W_MM, SHEET_H_MM, CREASE_MM, PAPER_HEX
} from "./print.js";
import { buildBuildings, buildPrint, buildingOutline, GROUND_MM, GUIDE, guideOutline, houseOutline, SUN } from "./layout.js";
import { fibreBump } from "../unfold/cv.js";

const MM = 0.01;                       // world units per mm
const HALF_H = CREASE_MM * MM;         // depth of the floor and height of the wall
const wx = (X) => (X - SHEET_W_MM / 2) * MM;

/* ---------- the paper material: lit from the front, glows when the lamp is behind it ---------- */
function paperMaterial(map, alphaMap, uniforms, { bump, bumpRepeat = [1, 1], watermark = null } = {}) {
  const mat = new MeshStandardMaterial({
    map, alphaMap, alphaTest: alphaMap ? 0.5 : 0, roughness: 0.9, metalness: 0, side: DoubleSide,
    bumpMap: bump || null, bumpScale: 0.5
  });
  mat.shadowSide = DoubleSide;
  // three.js reuses a compiled program when the cache keys match, and the default key is the
  // source of onBeforeCompile, which is the same text for every paper. Without this the wall
  // would run the floor's program, which has no watermark.
  mat.customProgramCacheKey = () => (watermark ? "card-paper-watermark" : "card-paper");
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    if (watermark) sh.uniforms.uWatermark = { value: watermark };
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
uniform vec3 uGlowColor;
uniform float uGlow;
uniform vec3 uPaper;
uniform float uSun;
${watermark ? "uniform sampler2D uWatermark;" : ""}`)
      .replace("#include <map_fragment>", `
#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  // the back of the sheet is blank paper with a faint show-through of the print
  if (!gl_FrontFacing) sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, uPaper, 0.93);
  diffuseColor *= sampledDiffuseColor;
#endif
  float thin = 0.0;
  ${watermark ? "thin = texture2D(uWatermark, vMapUv).r;" : ""}
  // a watermark is thinner paper: a touch darker in reflected light on a dark desk
  diffuseColor.rgb *= 1.0 - thin * 0.035;`)
      .replace("#include <opaque_fragment>", `
  #if NUM_SPOT_LIGHTS > 0
  {
    // The lamp behind a sheet shines through it. Paper passes about a quarter of the light
    // (uGlow), the thinner watermark more, ink almost none (diffuseColor holds the ink).
    // Only where the lamp really reaches the sheet: its shadow map decides, so a piece hidden
    // behind the wall stays dark, and a building front glows only where the hole lets light in.
    IncidentLight backLight;
    getSpotLightInfo( spotLights[ 0 ], geometryPosition, backLight );
    float seen = 1.0;
    #if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
      if ( receiveShadow ) seen = getShadow( spotShadowMap[ 0 ], spotLightShadows[ 0 ].shadowMapSize, spotLightShadows[ 0 ].shadowIntensity, spotLightShadows[ 0 ].shadowBias, spotLightShadows[ 0 ].shadowRadius, vSpotLightCoord[ 0 ] );
    #endif
    float through = saturate( dot( backLight.direction, - geometryNormal ) );
    float trans = uGlow * ( 1.0 + thin * uSun * 1.8 );
    outgoingLight += backLight.color * seen * through * trans * uGlowColor * diffuseColor.rgb * RECIPROCAL_PI;
  }
  #endif
  #include <opaque_fragment>`);
  };
  return mat;
}

function depthMaterial(alphaMap) {
  return new MeshDepthMaterial({ depthPacking: RGBADepthPacking, alphaMap, alphaTest: 0.5, side: DoubleSide });
}

function texture(canvas, renderer, srgb = true) {
  const t = new CanvasTexture(canvas);
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  return t;
}

// a mask canvas for a region: white where the piece is, black where it is not
function maskCanvas(region, k, paint) {
  const c = regionCanvas(region, k);
  const g = c.getContext("2d");
  g.fillStyle = "#000";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#fff";
  g.strokeStyle = "#000";
  paint(g, (X) => (X - region.x0) * k, (Y) => (Y - region.y0) * k);
  return c;
}
const polyPath = (g, pts, X, Y) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.closePath(); };

/* ---------- a flat grid that can bend (the wall) ---------- */
function gridGeometry(w, h, nx, ny) {
  const geo = new PlaneGeometry(w, h, nx, ny);
  geo.translate(0, h / 2, 0); // local y = distance from the crease
  return geo;
}

export function buildCard(D, { renderer, uniforms, small, photo = null }) {
  const root = new Group();
  const buildings = buildBuildings(D);
  const print = buildPrint(D, buildings, { photo });
  const kMain = small ? 8 : 12;        // px per mm, floor and wall
  const kHi = small ? 14 : 22;         // px per mm, building faces and the guide
  const kMask = small ? 6 : 8;

  const bump = new CanvasTexture(fibreBump(512));
  bump.wrapS = bump.wrapT = RepeatWrapping;

  /* ----- canvases: every canvas gets the paper first, the ink is printed later ----- */
  const canvases = [];
  function sheetCanvas(region, k) {
    const c = regionCanvas(region, k);
    const g = c.getContext("2d");
    const entry = { c, g, region, k, p: pen(g, region, k), tex: null };
    canvases.push(entry);
    return entry;
  }
  const floorR = { x0: 0, y0: CREASE_MM, x1: SHEET_W_MM, y1: SHEET_H_MM };
  const wallR = { x0: 0, y0: 0, x1: SHEET_W_MM, y1: CREASE_MM };
  const floorC = sheetCanvas(floorR, kMain);
  const wallC = sheetCanvas(wallR, kMain);

  /* ----- floor ----- */
  const floorMask = maskCanvas(floorR, kMask, (g, X, Y) => {
    g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    g.fillStyle = "#000";
    buildings.forEach((b) => g.fillRect(X(b.strip.x0), Y(CREASE_MM), (b.strip.x1 - b.strip.x0) * kMask, (GROUND_MM - CREASE_MM) * kMask));
    polyPath(g, guideOutline().map(([x, h]) => [GUIDE.x + x, GUIDE.feet - h]), X, Y);
    g.fill();
    // the houses of MORE WORK are cut out too, so they can stand up at the end
    print.houses.forEach((hs) => { polyPath(g, houseOutline().map(([x, h]) => [hs.x + x, hs.base - h]), X, Y); g.fill(); });
  });
  floorC.tex = texture(floorC.c, renderer);
  const floorMaskTex = texture(floorMask, renderer, false);
  const floorGeo = new PlaneGeometry(SHEET_W_MM * MM, HALF_H, 1, 1);
  floorGeo.rotateX(-Math.PI / 2);
  floorGeo.translate(0, 0, HALF_H / 2);
  const floorBump = bump.clone(); floorBump.repeat.set(3, 2.1); floorBump.needsUpdate = true;
  const floor = new Mesh(floorGeo, paperMaterial(floorC.tex, floorMaskTex, uniforms, { bump: floorBump }));
  floor.customDepthMaterial = depthMaterial(floorMaskTex);
  floor.receiveShadow = true;
  floor.castShadow = true;
  root.add(floor);

  /* ----- wall (bends a little while it moves) ----- */
  const wallMask = maskCanvas(wallR, kMask, (g, X, Y) => {
    g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    g.fillStyle = "#000";
    buildings.forEach((b) => g.fillRect(X(b.strip.x0), Y(CREASE_MM - b.Hb), (b.strip.x1 - b.strip.x0) * kMask, b.Hb * kMask));
  });
  // the watermark: a sun in the paper, upper right, only seen when the lamp is behind the wall.
  // Thinner paper with a soft edge (the pulp thins out over a millimetre or two); no halo.
  // Its place is shared with the portrait printed inside it (layout.js).
  const wm = maskCanvas(wallR, 4, (g, X, Y) => {
    const gr = g.createRadialGradient(X(SUN.x), Y(SUN.y), 0, X(SUN.x), Y(SUN.y), SUN.r * 4);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.86, "rgba(255,255,255,1)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.beginPath(); g.arc(X(SUN.x), Y(SUN.y), SUN.r * 4, 0, Math.PI * 2); g.fill();
  });
  wallC.tex = texture(wallC.c, renderer);
  const wallMaskTex = texture(wallMask, renderer, false);
  const wmTex = texture(wm, renderer, false);
  const WALL_ROWS = 28;
  const wallGeo = gridGeometry(SHEET_W_MM * MM, HALF_H, 1, WALL_ROWS);
  const wallBump = bump.clone(); wallBump.repeat.set(3, 2.1); wallBump.needsUpdate = true;
  const wall = new Mesh(wallGeo, paperMaterial(wallC.tex, wallMaskTex, uniforms, { bump: wallBump, watermark: wmTex }));
  wall.customDepthMaterial = depthMaterial(wallMaskTex);
  wall.castShadow = true;
  wall.receiveShadow = true;
  wall.frustumCulled = false;
  root.add(wall);
  const wallRest = Float32Array.from(wallGeo.attributes.position.array); // x and distance from the crease

  /* ----- the six buildings: a front face and a top face each ----- */
  const pieces = [];
  const B = buildings.map((b) => {
    const C = sheetCanvas(b.strip, kHi);
    C.tex = texture(C.c, renderer);
    const roofsSheet = b.roofs.map((r) => r.map(([x, h]) => [b.cx + x, GROUND_MM - h]));
    const frontMask = maskCanvas(b.strip, kHi / 2, (g, X, Y) => {
      g.fillRect(X(b.strip.x0), Y(GROUND_MM - b.Hb), b.W * kHi / 2, b.Hb * kHi / 2);
      roofsSheet.forEach((r) => { polyPath(g, r, X, Y); g.fill(); });
    });
    const topMask = maskCanvas(b.strip, kHi / 2, (g, X, Y) => {
      g.fillRect(X(b.strip.x0), Y(b.strip.y0), b.W * kHi / 2, b.D * kHi / 2);
      g.fillStyle = "#000";
      roofsSheet.forEach((r) => { polyPath(g, r, X, Y); g.fill(); });
    });
    const fmTex = texture(frontMask, renderer, false), tmTex = texture(topMask, renderer, false);
    const W = b.W * MM, Hb = b.Hb * MM, Dd = b.D * MM, e = b.e * MM, span = b.Hb + b.D;
    const fb = bump.clone(); fb.repeat.set(b.W / 70, span / 70); fb.needsUpdate = true;

    // front face: local x across, local y up from the floor fold (0 .. Hb + e)
    const fg = new PlaneGeometry(W, Hb + e);
    fg.translate(0, (Hb + e) / 2, 0);
    setUV(fg, (x, y) => [x / W + 0.5, (span - y / MM) / span]);
    const front = new Mesh(fg, paperMaterial(C.tex, fmTex, uniforms, { bump: fb }));
    front.customDepthMaterial = depthMaterial(fmTex);
    // top face: local x across, local z = depth from the wall (0 .. D), lying flat
    const tg = new PlaneGeometry(W, Dd);
    tg.rotateX(-Math.PI / 2);
    tg.translate(0, 0, Dd / 2);
    setUV(tg, (x, _y, z) => [x / W + 0.5, (z / MM) / span]);
    const top = new Mesh(tg, paperMaterial(C.tex, tmTex, uniforms, { bump: fb }));
    top.customDepthMaterial = depthMaterial(tmTex);
    [front, top].forEach((m, i) => {
      m.castShadow = m.receiveShadow = true;
      m.material.polygonOffset = true;
      m.material.polygonOffsetFactor = -1 - i;
      m.material.polygonOffsetUnits = -1 - i;
      root.add(m);
    });
    const item = { ...b, front, top, x: wx(b.cx), Wm: W, Hbm: Hb, Dm: Dd, em: e, outline: buildingOutline(b) };
    front.userData.building = item;
    top.userData.building = item;
    pieces.push(front, top);
    return item;
  });

  /* ----- the guide ----- */
  const gR = { x0: GUIDE.x - 4, y0: GUIDE.feet - GUIDE.h - 0.6, x1: GUIDE.x + 4, y1: GUIDE.feet + 0.4 };
  const gC = sheetCanvas(gR, kHi * 1.5);
  gC.tex = texture(gC.c, renderer);
  const gMask = maskCanvas(gR, kHi * 1.5, (g, X, Y) => { polyPath(g, guideOutline().map(([x, h]) => [GUIDE.x + x, GUIDE.feet - h]), X, Y); g.fill(); });
  const gmTex = texture(gMask, renderer, false);
  const gw = (gR.x1 - gR.x0) * MM, gh = (gR.y1 - gR.y0) * MM;
  const gGeo = new PlaneGeometry(gw, gh);
  // local y up from the feet line, which sits 0.4 mm above the bottom of the region
  gGeo.translate(0, gh / 2 - 0.4 * MM, 0);
  const guideMesh = new Mesh(gGeo, paperMaterial(gC.tex, gmTex, uniforms, {}));
  guideMesh.customDepthMaterial = depthMaterial(gmTex);
  guideMesh.castShadow = guideMesh.receiveShadow = true;
  guideMesh.material.polygonOffset = true;
  guideMesh.material.polygonOffsetFactor = -3;
  guideMesh.material.polygonOffsetUnits = -3;
  const guide = new Group();
  guide.add(guideMesh);
  guide.position.set(wx(GUIDE.x), 0, (GUIDE.feet - CREASE_MM) * MM);
  root.add(guide);

  /* ----- the houses of MORE WORK: cut out like the guide, hinged on their base line ----- */
  const houses = print.houses.map((hs) => {
    const R = { x0: hs.x - 5, y0: hs.base - 9.8, x1: hs.x + 5, y1: hs.base + 0.4 };
    const hC = sheetCanvas(R, kHi);
    hC.tex = texture(hC.c, renderer);
    const outline = houseOutline();
    const hMask = maskCanvas(R, kHi, (g, X, Y) => { polyPath(g, outline.map(([x, h]) => [hs.x + x, hs.base - h]), X, Y); g.fill(); });
    const hmTex = texture(hMask, renderer, false);
    const w = (R.x1 - R.x0) * MM, h = (R.y1 - R.y0) * MM;
    const geo = new PlaneGeometry(w, h);
    geo.translate(0, h / 2 - 0.4 * MM, 0);   // local y up from the base line, 0.4 mm above the region's bottom
    const mesh = new Mesh(geo, paperMaterial(hC.tex, hmTex, uniforms, {}));
    mesh.customDepthMaterial = depthMaterial(hmTex);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.material.polygonOffset = true;
    mesh.material.polygonOffsetFactor = -3;
    mesh.material.polygonOffsetUnits = -3;
    mesh.rotation.x = -Math.PI / 2;
    const group = new Group();
    group.add(mesh);
    group.position.set(wx(hs.x), 0, (hs.base - CREASE_MM) * MM);
    root.add(group);
    const item = { ...hs, mesh, group, R, outline, up: 0 };
    mesh.userData.house = item;
    return item;
  });

  /* ----- the knife cuts, for the glint before the fold ----- */
  const cuts = cutGlint(buildings, print.houses);
  root.add(cuts.mesh);

  /* ----- printing ----- */
  let printed = 0;
  function paperAll() { canvases.forEach((e) => { drawPaper(e.g, e.region, e.k); e.tex.needsUpdate = true; }); }
  function printNext(n = 1) {
    let drew = false;
    while (n-- > 0 && printed < print.ops.length) {
      const op = print.ops[printed++];
      canvases.forEach((e) => { if (e.p.sees(0, op.y0, SHEET_W_MM, op.y1)) { op.draw(e.p); e.tex.needsUpdate = true; } });
      drew = true;
    }
    return drew;
  }
  paperAll();

  /* ----- pose: the wall angle drives every piece ----- */
  const state = { a: 0, bend: 0, guide: 0 };
  function pose(a, bend = 0) {
    state.a = a; state.bend = bend;
    const sa = Math.sin(a), ca = Math.cos(a);
    // wall: integrate up from the crease, each row tilted a little more or less (the paper bows).
    // PlaneGeometry rows run from the top edge (row 0) down to the crease (last row).
    const pos = wallGeo.attributes.position.array;
    const cols = 2;
    let y = 0, z = 0, prevH = 0;
    for (let j = WALL_ROWS; j >= 0; j--) {
      const h = wallRest[j * cols * 3 + 1];
      const t = h / HALF_H;
      const beta = a + bend * t * t;
      const dh = h - prevH;
      y += dh * Math.sin(beta); z -= dh * Math.cos(beta);
      prevH = h;
      for (let i = 0; i < cols; i++) {
        const o = (j * cols + i) * 3;
        pos[o] = wallRest[o]; pos[o + 1] = y; pos[o + 2] = z;
      }
    }
    wallGeo.attributes.position.needsUpdate = true;
    wallGeo.computeVertexNormals();
    wallGeo.computeBoundingSphere();
    // buildings
    B.forEach((b) => {
      b.front.position.set(b.x, 0, b.Dm);
      b.front.rotation.set(a - Math.PI / 2, 0, 0);
      b.top.position.set(b.x, b.Hbm * sa, -b.Hbm * ca);
    });
    cuts.material.uniforms.uFlat.value = Math.max(0, 1 - a / 0.05);
  }
  // the guide: 0 lying printed on the floor, 1 standing
  function poseGuide(t) {
    state.guide = t;
    guideMesh.rotation.set(t * Math.PI / 2 - Math.PI / 2, 0, 0);
  }
  // a house: 0 lying printed on the floor, 1 standing (it may go a little past 1 as it springs up)
  function poseHouse(i, t) {
    const hs = houses[i];
    hs.up = t;
    hs.mesh.rotation.set(t * Math.PI / 2 - Math.PI / 2, 0, 0);
  }
  pose(0); poseGuide(0);

  return {
    root, buildings: B, houses, print, floor, wall, guide, guideMesh, cuts, pieces, state,
    SUN: { x: wx(SUN.x), h: (CREASE_MM - SUN.y) * MM, r: SUN.r * MM },
    get printedAll() { return printed >= print.ops.length; },
    printNext,
    printAll() { while (printNext(8)); },
    reset() { printed = 0; paperAll(); },
    pose, poseGuide, poseHouse,
    // world position of a point on the standing card: x (world), height y and depth z (mm from the crease)
    at(xw, yMm, zMm) { return [xw, yMm * MM * Math.sin(state.a), zMm * MM - yMm * MM * Math.cos(state.a)]; }
  };
}

// UVs from a function of the local vertex position. fn returns [u, v] with v measured in the
// canvas, 0 at its top row; canvas textures are flipped, so the attribute gets 1 - v.
function setUV(geo, fn) {
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const [u, v] = fn(p.getX(i), p.getY(i), p.getZ(i));
    uv.setXY(i, u, 1 - v);
  }
  uv.needsUpdate = true;
}

/* ---------- the knife cuts: thin bright lines that a glint runs along, only while flat ---------- */
const CUT_VERT = /* glsl */`
attribute float aU;
varying float vU;
varying float vAcross;
void main() { vU = aU; vAcross = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const CUT_FRAG = /* glsl */`
uniform float uHead;
uniform float uFlat;
uniform float uBase;
varying float vU;
varying float vAcross;
void main() {
  float d = vU - uHead;
  float glint = exp(-d * d * 900.0) + 0.35 * exp(-d * d * 60.0) * step(d, 0.0);
  float across = 1.0 - abs(vAcross - 0.5) * 2.0;
  float a = (uBase + glint) * across * uFlat;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(1.0, 0.93, 0.8) * a, a);
}`;
function cutGlint(buildings, houses) {
  const paths = [];
  buildings.forEach((b) => {
    // the two long cuts of the strip, then each roof outline without its base
    paths.push([[b.strip.x0, b.strip.y0], [b.strip.x0, GROUND_MM]]);
    paths.push([[b.strip.x1, b.strip.y0], [b.strip.x1, GROUND_MM]]);
    b.roofs.forEach((r) => paths.push(r.map(([x, h]) => [b.cx + x, GROUND_MM - h])));
  });
  paths.push([...guideOutline().map(([x, h]) => [GUIDE.x + x, GUIDE.feet - h]), [GUIDE.x - 1.9, GUIDE.feet]]);
  houses.forEach((hs) => paths.push(houseOutline().map(([x, h]) => [hs.x + x, hs.base - h])));
  const pos = [], uv = [], au = [], idx = [];
  let total = 0;
  const lens = paths.map((pts) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0));
  const all = lens.reduce((s, l) => s + l, 0);
  const w = 0.16; // mm
  paths.forEach((pts) => {
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const l = Math.hypot(x1 - x0, y1 - y0);
      if (l < 1e-6) continue;
      const nx = -(y1 - y0) / l * w, ny = (x1 - x0) / l * w;
      const base = pos.length / 3;
      const Y = 0.0006;
      const P = (x, y) => [wx(x), Y, (y - CREASE_MM) * MM];
      pos.push(...P(x0 + nx, y0 + ny), ...P(x0 - nx, y0 - ny), ...P(x1 + nx, y1 + ny), ...P(x1 - nx, y1 - ny));
      uv.push(0, 0, 0, 1, 1, 0, 1, 1);
      const u0 = total / all, u1 = (total + l) / all;
      au.push(u0, u0, u1, u1);
      idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      total += l;
    }
  });
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  geo.setAttribute("aU", new BufferAttribute(new Float32Array(au), 1));
  geo.setIndex(idx);
  const material = new ShaderMaterial({
    vertexShader: CUT_VERT, fragmentShader: CUT_FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uHead: { value: -1 }, uFlat: { value: 1 }, uBase: { value: 0 } }
  });
  const mesh = new Mesh(geo, material);
  mesh.renderOrder = 4;
  mesh.frustumCulled = false;
  return { mesh, material };
}

export { MM, HALF_H, wx };
export const PAPER_COLOR = new Color(PAPER_HEX);
