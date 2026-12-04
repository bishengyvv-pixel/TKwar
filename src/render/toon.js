// 卡通渲染基础：赛璐璐材质、墨线描边、几何合并与实例化工具。
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CFG } from "../config.js";

export const PALETTE = {
  ink: 0x1a1430,
  sky: { top: 0x0d74b8, mid: 0x2fb7d6, low: 0xffe38f, horizon: 0xffb04a },
  fog: 0xffc878,
  ground: 0xf6bd45,
  groundDark: 0xe6a436,
  groundLight: 0xfad46b,
  road: 0xc97a34,
  roadLine: 0xfff1d6,
  outer: 0xd98a4a,
  mesa: [0xe8743b, 0xd2603a],
  mesaRings: [0xdd6f4e, 0xc97a7a, 0xb58aa8],
  rock: 0x9a5b7a,
  rockDark: 0x7d4a6a,
  cactus: 0x22b573,
  cactusDark: 0x1a945e,
  crate: 0xc98b4a,
  crateDark: 0x8f5a2c,
  barrel: 0xe63946,
  barrelBand: 0xfff1d6,
  tank: {
    body: 0x1f8fd6,
    bodyDark: 0x1668a8,
    turret: 0x3aa6ea,
    accent: 0xfff1d6,
    mark: 0xffd23f,
    track: 0x2b2540,
    wheel: 0x4a4468,
    metal: 0x8fa3b8,
    glass: 0x9be8f5,
    lamp: 0xfff7b0,
    tail: 0xff4d3d
  },
  enemy: {
    body: 0x7a3fb0,
    dark: 0x3b2a5c,
    eye: 0xff3b3b,
    accent: 0xffd23f,
    buggy: 0xa8432f,
    buggyDark: 0x6b2a22,
    mortar: 0x5a4a7a,
    boss: 0x5b2a86,
    bossDark: 0x33194f,
    bossAccent: 0xff5a3c
  },
  pickup: { body: 0x34c759, cross: 0xffffff },
  fx: {
    fire: 0xfff275,
    fire2: 0xff9f1c,
    fire3: 0xff4d3d,
    smoke: 0x5b5470,
    smokeLight: 0xcfc7dd,
    dust: 0xffe6a3,
    spark: 0xfff7b0,
    ring: 0xffffff,
    scorch: 0x4a3328,
    track: 0xc48a34,
    tracer: 0xfff275,
    enemyTracer: 0xff5a7a,
    warn: 0xff3b3b
  }
};

// ---------- 材质 ----------

let gradient = null;
export function getGradientMap() {
  if (!gradient) {
    gradient = new THREE.DataTexture(new Uint8Array([40, 150, 255]), 3, 1, THREE.RedFormat);
    gradient.minFilter = THREE.NearestFilter;
    gradient.magFilter = THREE.NearestFilter;
    gradient.generateMipmaps = false;
    gradient.needsUpdate = true;
  }
  return gradient;
}

const toonCache = new Map();
export function toonMat(hex) {
  let m = toonCache.get(hex);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color: hex, gradientMap: getGradientMap() });
    toonCache.set(hex, m);
  }
  return m;
}

const glowCache = new Map();
export function glowMat(hex) {
  let m = glowCache.get(hex);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: hex });
    glowCache.set(hex, m);
  }
  return m;
}

// 贴地色块用：带多边形偏移，避免与地面深度冲突
const decalCache = new Map();
export function decalMat(hex) {
  let m = decalCache.get(hex);
  if (!m) {
    m = new THREE.MeshToonMaterial({
      color: hex,
      gradientMap: getGradientMap(),
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    decalCache.set(hex, m);
  }
  return m;
}

// ---------- 描边 ----------

const OUTLINE_VERT = [
  "attribute vec3 outlineNormal;",
  "uniform float uThickness;",
  "#include <fog_pars_vertex>",
  "void main() {",
  "  vec3 p = position;",
  "  vec4 mvPosition = vec4(p, 1.0);",
  "  #ifdef USE_INSTANCING",
  "    // 抵消实例缩放，让线宽保持世界单位",
  "    vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));",
  "    mvPosition.xyz = p + outlineNormal * uThickness / sc;",
  "    mvPosition = instanceMatrix * mvPosition;",
  "  #else",
  "    mvPosition.xyz = p + outlineNormal * uThickness;",
  "  #endif",
  "  mvPosition = modelViewMatrix * mvPosition;",
  "  gl_Position = projectionMatrix * mvPosition;",
  "  #include <fog_vertex>",
  "}"
].join("\n");

const OUTLINE_FRAG = [
  "uniform vec3 uColor;",
  "#include <fog_pars_fragment>",
  "void main() {",
  "  gl_FragColor = vec4(uColor, 1.0);",
  "  #include <colorspace_fragment>",
  "  #include <fog_fragment>",
  "}"
].join("\n");

const outlineCache = new Map();
export function outlineMat(thickness, color = PALETTE.ink) {
  const key = thickness + ":" + color;
  let m = outlineCache.get(key);
  if (!m) {
    m = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        { uThickness: { value: thickness }, uColor: { value: new THREE.Color(color) } }
      ]),
      vertexShader: OUTLINE_VERT,
      fragmentShader: OUTLINE_FRAG,
      side: THREE.BackSide,
      fog: true
    });
    outlineCache.set(key, m);
  }
  return m;
}

// 为几何体计算“平滑法线”：同一位置的顶点取平均法线，描边沿它外扩，硬边模型不会在棱角处裂开
export function ensureOutlineNormals(geo) {
  if (geo.getAttribute("outlineNormal")) return geo;
  const pos = geo.getAttribute("position");
  const nor = geo.getAttribute("normal");
  const sums = new Map();
  const keys = new Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const k = Math.round(pos.getX(i) * 500) + "_" + Math.round(pos.getY(i) * 500) + "_" + Math.round(pos.getZ(i) * 500);
    keys[i] = k;
    let s = sums.get(k);
    if (!s) {
      s = [0, 0, 0];
      sums.set(k, s);
    }
    s[0] += nor.getX(i);
    s[1] += nor.getY(i);
    s[2] += nor.getZ(i);
  }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const s = sums.get(keys[i]);
    const l = Math.hypot(s[0], s[1], s[2]) || 1;
    out[i * 3] = s[0] / l;
    out[i * 3 + 1] = s[1] / l;
    out[i * 3 + 2] = s[2] / l;
  }
  geo.setAttribute("outlineNormal", new THREE.BufferAttribute(out, 3));
  return geo;
}

export function addOutline(mesh, thickness = CFG.render.outline, color = PALETTE.ink) {
  if (!thickness || mesh.userData.noOutline) return null;
  ensureOutlineNormals(mesh.geometry);
  const o = new THREE.Mesh(mesh.geometry, outlineMat(thickness, color));
  o.userData.isOutline = true;
  o.castShadow = false;
  o.receiveShadow = false;
  mesh.add(o);
  return o;
}

// ---------- 几何工具 ----------

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt, rb, h, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg);
export const sph = (r, ws = 12, hs = 8) => new THREE.SphereGeometry(r, ws, hs);

export function flat(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  return g;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

// 描述一个零件：几何体 + 颜色 + 位置/旋转/缩放
export function P(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, opts = {}) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  _s.set(opts.sx || 1, opts.sy || 1, opts.sz || 1);
  return { geo, color, glow: !!opts.glow, matrix: new THREE.Matrix4().compose(_p, _q, _s) };
}

// 把一组零件按颜色合并成少量网格（每种颜色一次绘制），并加描边
export function buildMerged(parts, outline = CFG.render.outline) {
  const buckets = new Map();
  for (const part of parts) {
    const key = (part.glow ? "g" : "t") + part.color;
    let b = buckets.get(key);
    if (!b) {
      b = { color: part.color, glow: part.glow, geos: [] };
      buckets.set(key, b);
    }
    let g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    g.applyMatrix4(part.matrix);
    b.geos.push(g);
  }
  const group = new THREE.Group();
  for (const b of buckets.values()) {
    const geo = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
    const mesh = new THREE.Mesh(geo, b.glow ? glowMat(b.color) : toonMat(b.color));
    mesh.castShadow = !b.glow;
    mesh.receiveShadow = !b.glow;
    group.add(mesh);
    if (outline) addOutline(mesh, outline);
  }
  return group;
}

// 实例化网格 + 共享实例矩阵的描边实例
export function instancedWithOutline(geo, material, count, thickness, color = PALETTE.ink) {
  ensureOutlineNormals(geo);
  const main = new THREE.InstancedMesh(geo, material, count);
  const outline = new THREE.InstancedMesh(geo, outlineMat(thickness, color), count);
  outline.instanceMatrix = main.instanceMatrix;
  main.castShadow = true;
  main.receiveShadow = true;
  return { main, outline };
}

export function setInstance(mesh, index, x, y, z, rx, ry, rz, sx, sy, sz) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  _s.set(sx, sy, sz);
  _m.compose(_p, _q, _s);
  mesh.setMatrixAt(index, _m);
}


// ---------- 顶点色模型：一个模型合并成一次绘制 ----------

const _c = new THREE.Color();
let toonVC = null;
export function toonVertexMat() {
  if (!toonVC) {
    toonVC = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: getGradientMap(), vertexColors: true });
  }
  return toonVC;
}

let glowVC = null;
export function glowVertexMat() {
  if (!glowVC) glowVC = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
  return glowVC;
}

let flashM = null;
// 受击闪白：整只模型临时换成这个材质
export function flashMat() {
  if (!flashM) {
    flashM = new THREE.MeshToonMaterial({
      color: 0xffffff,
      gradientMap: getGradientMap(),
      emissive: 0xffffff,
      emissiveIntensity: 0.55
    });
  }
  return flashM;
}

function paint(part) {
  const g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
  g.applyMatrix4(part.matrix);
  g.deleteAttribute("uv");
  const n = g.getAttribute("position").count;
  const arr = new Float32Array(n * 3);
  _c.setHex(part.color);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = _c.r;
    arr[i * 3 + 1] = _c.g;
    arr[i * 3 + 2] = _c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return g;
}

// 全部着色零件合并成一个网格（带顶点色），发光零件合并成另一个；只在主网格上加描边
export function buildColored(parts, outline = CFG.render.outline) {
  const toon = [];
  const glow = [];
  for (const p of parts) (p.glow ? glow : toon).push(paint(p));
  const group = new THREE.Group();
  if (toon.length) {
    const geo = toon.length === 1 ? toon[0] : mergeGeometries(toon, false);
    const mesh = new THREE.Mesh(geo, toonVertexMat());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = "toon";
    group.add(mesh);
    if (outline) addOutline(mesh, outline);
  }
  if (glow.length) {
    const geo = glow.length === 1 ? glow[0] : mergeGeometries(glow, false);
    const mesh = new THREE.Mesh(geo, glowVertexMat());
    mesh.name = "glow";
    group.add(mesh);
  }
  return group;
}

// 模型里名为 toon 的主网格
export function toonMeshOf(group) {
  return group.getObjectByName("toon");
}

// 受击闪白：整只模型临时换成纯白材质
export function setFlash(root, on) {
  root.traverse((o) => {
    if (o.isMesh && o.name === "toon") o.material = on ? flashMat() : toonVertexMat();
  });
}

export function hideInstance(mesh, index) {
  _m.makeScale(0, 0, 0);
  mesh.setMatrixAt(index, _m);
  mesh.instanceMatrix.needsUpdate = true;
}
