// 玩家坦克：车体、炮塔、炮管、履带板与负重轮的实例化驱动。
import * as THREE from "three";
import { CFG } from "../../config.js";
import {
  PALETTE, P, box, cyl, sph, buildColored, toonMat, toonVertexMat, instancedWithOutline
} from "../toon.js";
import { stadiumPath, trackBandGeometry, wheelGeometry } from "./track.js";

const HP = Math.PI / 2;
const L = 1.45;
const R = 0.45;
const TW = 0.5;
const TX = 0.98;

function hullParts(T) {
  const band = trackBandGeometry(L, R, 0.09, TW);
  const h = [];
  for (const s of [-1, 1]) {
    h.push(P(band, T.track, s * TX, 0, 0));
    h.push(P(box(0.07, 0.34, 2.5), T.body, s * 1.262, 0.8, -0.1));
    h.push(P(box(0.075, 0.09, 2.5), T.mark, s * 1.266, 0.7, -0.1));
    h.push(P(box(0.6, 0.08, 0.55), T.bodyDark, s * TX, 0.96, -1.72));
    h.push(P(box(0.5, 0.3, 0.05), T.track, s * TX, 0.78, -1.93));
    h.push(P(box(0.26, 0.2, 0.2), T.track, s * 0.95, 1.12, 1.4));
    h.push(P(box(0.2, 0.13, 0.06), T.lamp, s * 0.95, 1.12, 1.52, 0, 0, 0, { glow: true }));
    h.push(P(box(0.26, 0.18, 0.06), T.track, s * 0.95, 1.08, -1.74));
    h.push(P(box(0.2, 0.12, 0.05), T.tail, s * 0.95, 1.08, -1.78, 0, 0, 0, { glow: true }));
    h.push(P(cyl(0.07, 0.07, 0.5, 8), T.metal, s * 0.45, 0.72, -1.9, HP));
    h.push(P(cyl(0.09, 0.09, 0.12, 8), T.track, s * 0.45, 0.72, -2.14, HP));
    h.push(P(cyl(0.2, 0.2, 0.7, 10), T.metal, s * 0.42, 1.4, -1.62, 0, 0, HP));
    h.push(P(cyl(0.205, 0.205, 0.1, 10), T.mark, s * 0.42, 1.4, -1.62, 0, 0, HP));
  }
  h.push(P(box(1.42, 0.62, 3.3), T.bodyDark, 0, 0.66, 0));
  h.push(P(box(2.46, 0.26, 3.1), T.body, 0, 1.07, -0.2));
  h.push(P(box(2.46, 0.12, 0.82), T.body, 0, 0.975, 1.675, 0.605));
  h.push(P(box(1.42, 0.12, 0.44), T.bodyDark, 0, 0.565, 1.9, -1.075));
  h.push(P(box(1.42, 0.7, 0.12), T.bodyDark, 0, 0.75, -1.72));
  h.push(P(box(1.5, 0.1, 0.1), T.metal, 0, 0.52, 2.03));
  h.push(P(box(0.5, 0.24, 0.9), T.bodyDark, -0.85, 1.32, -0.35));
  h.push(P(box(0.52, 0.05, 0.92), T.accent, -0.85, 1.46, -0.35));
  for (let i = 0; i < 3; i++) h.push(P(box(0.16, 0.07, 0.34), T.track, 0.82, 1.235, -0.75 + i * 0.4));
  return h;
}

function turretParts(T) {
  const t = [];
  t.push(P(cyl(0.95, 0.95, 0.08, 12), T.track, 0, 1.24, 0));
  t.push(P(cyl(0.72, 0.88, 0.52, 10), T.turret, 0, 1.52, 0));
  t.push(P(cyl(0.865, 0.885, 0.07, 10), T.accent, 0, 1.33, 0));
  t.push(P(box(1.1, 0.4, 0.7), T.turret, 0, 1.5, -0.88));
  t.push(P(box(0.62, 0.2, 0.04), T.mark, 0, 1.52, -1.24));
  t.push(P(box(0.7, 0.46, 0.34), T.bodyDark, 0, 1.47, 0.74));
  t.push(P(cyl(0.2, 0.2, 0.62, 10), T.metal, 0, 1.45, 0.9, 0, 0, HP));
  t.push(P(cyl(0.25, 0.27, 0.1, 10), T.accent, 0.28, 1.83, -0.1));
  t.push(P(box(0.16, 0.04, 0.05), T.metal, 0.28, 1.9, -0.1));
  t.push(P(cyl(0.2, 0.22, 0.14, 8), T.bodyDark, -0.3, 1.85, -0.2));
  for (let i = 0; i < 3; i++) {
    const a = (i - 1) * 0.6;
    t.push(P(box(0.1, 0.06, 0.03), T.glass, -0.3 + Math.sin(a) * 0.2, 1.86, -0.2 + Math.cos(a) * 0.2, 0, a, 0, { glow: true }));
  }
  t.push(P(cyl(0.05, 0.05, 0.1, 6), T.track, -0.5, 1.75, -1.1));
  t.push(P(cyl(0.018, 0.018, 1.5, 5), T.metal, -0.5, 2.5, -1.1));
  t.push(P(sph(0.05, 8, 6), T.mark, -0.5, 3.27, -1.1, 0, 0, 0, { glow: true }));
  t.push(P(box(0.14, 0.14, 0.2), T.track, 0.3, 1.5, 0.86));
  t.push(P(cyl(0.045, 0.045, 0.6, 6), T.metal, 0.3, 1.5, 1.15, HP));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      t.push(P(cyl(0.055, 0.055, 0.24, 6), T.track, s * 0.84, 1.5, 0.3 + i * 0.17, HP - 0.4, 0, -s * 0.7));
    }
  }
  return t;
}

function gunParts(T) {
  const g = [];
  g.push(P(cyl(0.16, 0.16, 0.5, 10), T.bodyDark, 0, 0, 0.2, HP));
  g.push(P(cyl(0.095, 0.11, 2.0, 10), T.metal, 0, 0, 1.3, HP));
  g.push(P(cyl(0.15, 0.15, 0.36, 10), T.bodyDark, 0, 0, 1.25, HP));
  g.push(P(cyl(0.16, 0.16, 0.36, 8), T.track, 0, 0, 2.42, HP));
  g.push(P(box(0.36, 0.1, 0.08), T.metal, 0, 0, 2.35));
  g.push(P(box(0.36, 0.1, 0.08), T.metal, 0, 0, 2.49));
  return g;
}

// 履带板沿跑道形路径循环移动；负重轮按累计距离自转。返回 setDrive(dist)。
function buildTracks(hull, T) {
  const path = stadiumPath(L, R + 0.02, R);
  const perTrack = Math.floor(path.total / 0.2);
  const spacing = path.total / perTrack;
  const links = new THREE.InstancedMesh(box(TW + 0.07, 0.07, 0.19), toonMat(T.wheel), perTrack * 2);
  links.frustumCulled = false;
  links.receiveShadow = true;
  hull.add(links);

  const slots = [];
  for (const s of [-1, 1]) {
    for (const z of [-0.96, -0.48, 0, 0.48, 0.96]) slots.push({ x: s * TX, y: 0.34, z, r: 0.25 });
    slots.push({ x: s * TX, y: R, z: -L, r: 0.28 });
    slots.push({ x: s * TX, y: R, z: L, r: 0.28 });
  }
  const wheels = instancedWithOutline(wheelGeometry(T.wheel, T.bodyDark, T.metal), toonVertexMat(), slots.length, 0.04);
  wheels.main.frustumCulled = false;
  wheels.outline.frustumCulled = false;
  hull.add(wheels.main, wheels.outline);

  const pt = { z: 0, y: 0, a: 0 };
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p3 = new THREE.Vector3();
  const s3 = new THREE.Vector3();
  function setDrive(dist) {
    let i = 0;
    for (const s of [-1, 1]) {
      for (let k = 0; k < perTrack; k++) {
        path.at(dist + k * spacing + (s > 0 ? 0 : spacing * 0.5), pt);
        e.set(pt.a, 0, 0);
        q.setFromEuler(e);
        p3.set(s * TX, pt.y, pt.z);
        s3.set(1, 1, 1);
        links.setMatrixAt(i++, m4.compose(p3, q, s3));
      }
    }
    links.instanceMatrix.needsUpdate = true;
    for (let k = 0; k < slots.length; k++) {
      const w = slots[k];
      e.set(dist / w.r, 0, 0);
      q.setFromEuler(e);
      p3.set(w.x, w.y, w.z);
      s3.set(TW + 0.06, w.r, w.r);
      wheels.main.setMatrixAt(k, m4.compose(p3, q, s3));
    }
    wheels.main.instanceMatrix.needsUpdate = true;
  }
  setDrive(0);
  return setDrive;
}

export function buildTank() {
  const T = PALETTE.tank;
  const root = new THREE.Group();
  const hull = new THREE.Group();
  const turret = new THREE.Group();
  const gun = new THREE.Group();
  root.add(hull);
  root.add(turret);
  turret.add(gun);
  turret.position.set(0, 0, 0.1);
  gun.position.set(0, CFG.player.muzzleY, 0.9);

  hull.add(buildColored(hullParts(T)));
  turret.add(buildColored(turretParts(T)));
  gun.add(buildColored(gunParts(T)));

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, 2.62);
  gun.add(muzzle);

  // 炮塔顶部右侧的防空机枪架：底座 + 立柱，枪身/枪管/弹链盒挂在 mgGun 上。
  // 每个部件只用一种颜色，合并成 2 个 draw call（整机 draw calls 只 +2）。
  const mgMount = new THREE.Group();
  mgMount.position.set(0.55, 2.02, 0.15);
  mgMount.add(buildColored([
    P(cyl(0.18, 0.2, 0.1, 8), T.track, 0, 0.05, 0),
    P(cyl(0.06, 0.06, 0.26, 6), T.track, 0, 0.22, 0),
    P(box(0.2, 0.04, 0.2), T.track, 0, 0.33, 0)
  ], 0));
  const mgGun = new THREE.Group();
  mgGun.position.set(0, 0.36, 0);
  mgGun.add(buildColored([
    P(box(0.09, 0.12, 0.7), T.bodyDark, 0, 0, 0.1),
    P(cyl(0.032, 0.032, 0.55, 6), T.bodyDark, 0, 0.02, 0.62, HP),
    P(box(0.16, 0.14, 0.24), T.bodyDark, -0.14, -0.02, -0.04)
  ], 0));
  const mgMuzzle = new THREE.Object3D();
  mgMuzzle.position.set(0, 0.02, 0.95);
  mgGun.add(mgMuzzle);
  mgMount.add(mgGun);
  turret.add(mgMount);

  const setDrive = buildTracks(hull, T);

  root.userData.radius = CFG.player.radius;
  root.userData.height = 2.2;
  return { root, hull, turret, gun, muzzle, mgMount, mgGun, mgMuzzle, setDrive };
}
