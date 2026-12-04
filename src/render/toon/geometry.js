// 几何工具：基础体、零件描述、按颜色合并、顶点色合并、实例矩阵。
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CFG } from "../../config.js";
import { toonMat, glowMat } from "./materials.js";
import { addOutline } from "./outline.js";
import { toonVertexMat, glowVertexMat } from "./vertex.js";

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


export function setInstance(mesh, index, x, y, z, rx, ry, rz, sx, sy, sz) {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  _s.set(sx, sy, sz);
  _m.compose(_p, _q, _s);
  mesh.setMatrixAt(index, _m);
}

const _c = new THREE.Color();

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

export function hideInstance(mesh, index) {
  _m.makeScale(0, 0, 0);
  mesh.setMatrixAt(index, _m);
  mesh.instanceMatrix.needsUpdate = true;
}
