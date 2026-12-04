// 描边几何工具：平滑描边法线、外壳网格、实例化描边对。
import * as THREE from "three";
import { CFG } from "../../config.js";
import { PALETTE } from "./palette.js";
import { outlineMat } from "./materials.js";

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

export function instancedWithOutline(geo, material, count, thickness, color = PALETTE.ink) {
  ensureOutlineNormals(geo);
  const main = new THREE.InstancedMesh(geo, material, count);
  const outline = new THREE.InstancedMesh(geo, outlineMat(thickness, color), count);
  outline.instanceMatrix = main.instanceMatrix;
  main.castShadow = true;
  main.receiveShadow = true;
  return { main, outline };
}
