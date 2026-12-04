// 程序化模型：玩家坦克、四种敌人、Boss 与维修包。
// 约定：模型朝 +z；地面单位原点在地面中心，无人机原点在机身中心。
// root.userData.radius / height 供碰撞与特效使用。
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CFG } from "../config.js";
import {
  PALETTE, toonMat, P, box, cyl, sph, buildColored, toonVertexMat, toonMeshOf,
  instancedWithOutline, addOutline
} from "./toon.js";

const HP = Math.PI / 2;

// ---------- 跑道形（履带）工具 ----------

// 履带环的路径：s 为弧长，底部从中间向后走，经后导轮绕到顶部，再经前导轮回到起点
function stadiumPath(L, R, cy) {
  const straight = 2 * L;
  const arc = Math.PI * R;
  const total = 2 * straight + 2 * arc;
  return {
    total,
    at(s, out) {
      s = ((s % total) + total) % total;
      if (s < L) {
        out.z = -s;
        out.y = cy - R;
        out.a = 0;
      } else if ((s -= L) < arc) {
        const t = s / R;
        out.z = -L - Math.sin(t) * R;
        out.y = cy - Math.cos(t) * R;
        out.a = t;
      } else if ((s -= arc) < straight) {
        out.z = -L + s;
        out.y = cy + R;
        out.a = Math.PI;
      } else {
        const t = (s - straight) / R;
        out.z = L + Math.sin(t) * R;
        out.y = cy + Math.cos(t) * R;
        out.a = Math.PI + t;
      }
      return out;
    }
  };
}

function stadiumShape(L, R) {
  const s = new THREE.Shape();
  s.moveTo(-L, -R);
  s.lineTo(L, -R);
  s.absarc(L, 0, R, -HP, HP, false);
  s.lineTo(-L, R);
  s.absarc(-L, 0, R, HP, Math.PI * 1.5, false);
  return s;
}

// 履带环：带孔的跑道形截面沿 x 方向拉伸；中心高度为 0
export function trackBandGeometry(L, R, thick, width) {
  const outer = stadiumShape(L, R);
  outer.holes.push(stadiumShape(L, R - thick));
  const g = new THREE.ExtrudeGeometry(outer, { depth: width, bevelEnabled: false, curveSegments: 8 });
  g.translate(0, 0, -width / 2);
  g.rotateY(HP);
  return g;
}

// 车轮：轴向 x，半径 1、宽 1；表面有一根横条，转动时看得出来
export function wheelGeometry(tireHex, hubHex, barHex) {
  const g = buildColored([
    P(cyl(1, 1, 1, 12), tireHex, 0, 0, 0, 0, 0, HP),
    P(cyl(0.52, 0.52, 1.1, 10), hubHex, 0, 0, 0, 0, 0, HP),
    P(box(1.16, 1.2, 0.3), barHex)
  ], 0);
  return toonMeshOf(g).geometry;
}

// ---------- 玩家坦克 ----------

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

  const L = 1.45;
  const R = 0.45;
  const TW = 0.5;
  const TX = 0.98;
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
  hull.add(buildColored(h));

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
  turret.add(buildColored(t));

  const g = [];
  g.push(P(cyl(0.16, 0.16, 0.5, 10), T.bodyDark, 0, 0, 0.2, HP));
  g.push(P(cyl(0.095, 0.11, 2.0, 10), T.metal, 0, 0, 1.3, HP));
  g.push(P(cyl(0.15, 0.15, 0.36, 10), T.bodyDark, 0, 0, 1.25, HP));
  g.push(P(cyl(0.16, 0.16, 0.36, 8), T.track, 0, 0, 2.42, HP));
  g.push(P(box(0.36, 0.1, 0.08), T.metal, 0, 0, 2.35));
  g.push(P(box(0.36, 0.1, 0.08), T.metal, 0, 0, 2.49));
  gun.add(buildColored(g));

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, 2.62);
  gun.add(muzzle);

  // 履带板：沿跑道形路径循环移动
  const path = stadiumPath(L, R + 0.02, R);
  const perTrack = Math.floor(path.total / 0.2);
  const spacing = path.total / perTrack;
  const links = new THREE.InstancedMesh(box(TW + 0.07, 0.07, 0.19), toonMat(T.wheel), perTrack * 2);
  links.frustumCulled = false;
  links.receiveShadow = true;
  hull.add(links);

  // 负重轮、主动轮、诱导轮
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
  // dist：累计行驶距离（前进为正）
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

  root.userData.radius = CFG.player.radius;
  root.userData.height = 2.2;
  return { root, hull, turret, gun, muzzle, setDrive };
}

// ---------- 无人机 ----------

export const DRONE_ROTORS = [[0.62, 0.2, 0.62], [-0.62, 0.2, 0.62], [0.62, 0.2, -0.62], [-0.62, 0.2, -0.62]];

export function rotorGeometry() {
  const a = box(1.05, 0.03, 0.14).toNonIndexed();
  const b = box(0.14, 0.03, 1.05).toNonIndexed();
  const hub = cyl(0.06, 0.06, 0.08, 6).toNonIndexed();
  return mergeGeometries([a, b, hub], false);
}

export function rotorDiscGeometry() {
  const g = new THREE.CircleGeometry(0.56, 20);
  g.rotateX(-HP);
  return g;
}

export function buildDrone() {
  const E = PALETTE.enemy;
  const root = new THREE.Group();
  const parts = [
    P(sph(0.5, 12, 8), E.body, 0, 0, 0, 0, 0, 0, { sx: 1, sy: 0.62, sz: 1.15 }),
    P(cyl(0.3, 0.3, 0.14, 10), E.dark, 0, -0.1, 0.44, HP),
    P(sph(0.2, 10, 8), E.eye, 0, -0.1, 0.52, 0, 0, 0, { glow: true }),
    P(box(0.06, 0.28, 0.5), E.dark, 0, 0.36, -0.25),
    P(box(1.9, 0.07, 0.14), E.dark, 0, 0.06, 0, 0, Math.PI / 4),
    P(box(1.9, 0.07, 0.14), E.dark, 0, 0.06, 0, 0, -Math.PI / 4),
    P(box(0.12, 0.1, 0.2), E.dark, 0, -0.3, 0.15),
    P(cyl(0.045, 0.045, 0.45, 6), E.dark, 0, -0.3, 0.4, HP)
  ];
  for (const [x, , z] of DRONE_ROTORS) parts.push(P(cyl(0.1, 0.12, 0.2, 8), E.accent, x, 0.14, z));
  const body = buildColored(parts);
  root.add(body);
  root.userData.radius = CFG.enemies.drone.radius;
  root.userData.height = 0.9;
  return { root, parts: { body, rotors: DRONE_ROTORS } };
}

// ---------- 突袭车 ----------

const ENEMY_WHEEL = { tire: 0x2b2540, hub: PALETTE.enemy.accent, bar: PALETTE.enemy.dark };

export function buildBuggy() {
  const E = PALETTE.enemy;
  const root = new THREE.Group();
  const parts = [
    P(box(1.5, 0.36, 3.0), E.buggy, 0, 0.78, 0),
    P(box(1.3, 0.3, 1.0), E.buggy, 0, 1.02, 0.95, 0.14),
    P(box(1.2, 0.5, 0.8), E.buggyDark, 0, 1.1, -1.1),
    P(box(1.7, 0.12, 0.14), E.dark, 0, 0.62, 1.56),
    P(box(0.5, 0.12, 0.5), E.dark, 0, 1.02, 0.1),
    P(box(0.08, 0.8, 0.08), E.dark, 0.62, 1.5, 0.3, -0.25),
    P(box(0.08, 0.8, 0.08), E.dark, -0.62, 1.5, 0.3, -0.25),
    P(box(0.08, 0.8, 0.08), E.dark, 0.62, 1.5, -0.55, 0.25),
    P(box(0.08, 0.8, 0.08), E.dark, -0.62, 1.5, -0.55, 0.25),
    P(box(1.32, 0.08, 0.08), E.dark, 0, 1.88, 0.2),
    P(box(1.32, 0.08, 0.08), E.dark, 0, 1.88, -0.45),
    P(box(0.08, 0.08, 0.65), E.dark, 0.62, 1.88, -0.125),
    P(box(0.08, 0.08, 0.65), E.dark, -0.62, 1.88, -0.125),
    P(cyl(0.07, 0.07, 0.9, 6), E.accent, 0.4, 1.5, -1.45, -0.5),
    P(cyl(0.07, 0.07, 0.9, 6), E.accent, -0.4, 1.5, -1.45, -0.5),
    P(sph(0.1, 8, 6), E.eye, 0.62, 0.82, 1.52, 0, 0, 0, { glow: true }),
    P(sph(0.1, 8, 6), E.eye, -0.62, 0.82, 1.52, 0, 0, 0, { glow: true })
  ];
  const body = buildColored(parts);
  root.add(body);
  // 机枪塔单独成组，朝向玩家
  const gun = new THREE.Group();
  gun.name = "gun";
  gun.position.set(0, 1.3, 0.9);
  gun.add(buildColored([
    P(cyl(0.26, 0.3, 0.26, 8), E.dark, 0, 0, 0),
    P(cyl(0.06, 0.06, 0.9, 6), E.dark, 0, 0.08, 0.5, HP)
  ]));
  root.add(gun);
  root.userData.radius = CFG.enemies.buggy.radius;
  root.userData.height = 1.9;
  return {
    root,
    parts: {
      body,
      gun,
      wheels: {
        geo: wheelGeometry(ENEMY_WHEEL.tire, ENEMY_WHEEL.hub, ENEMY_WHEEL.bar),
        slots: [[1.0, 0.52, 1.05], [-1.0, 0.52, 1.05], [1.0, 0.52, -1.05], [-1.0, 0.52, -1.05]],
        r: 0.52,
        w: 0.42
      }
    }
  };
}

// ---------- 自爆车 ----------

export function buildKamikaze() {
  const E = PALETTE.enemy;
  const root = new THREE.Group();
  const cx = 0;
  const cy = 1.18;
  const cz = -0.05;
  const parts = [
    P(box(1.15, 0.3, 2.1), E.buggyDark, 0, 0.58, 0),
    P(box(1.5, 0.14, 0.16), E.dark, 0, 0.5, 1.12),
    P(sph(0.72, 14, 10), 0xd7263d, cx, cy, cz, 0, 0, 0, { sx: 1, sy: 0.95, sz: 1.1 }),
    P(cyl(0.74, 0.74, 0.14, 14), E.accent, cx, cy, cz, 0, 0, 0, { sx: 1, sz: 1.1, glow: true }),
    P(cyl(0.2, 0.26, 0.3, 8), E.dark, cx, 1.92, cz),
    P(sph(0.13, 8, 6), E.accent, cx, 2.12, cz, 0, 0, 0, { glow: true }),
    P(box(0.3, 0.18, 0.1), E.eye, 0, 0.72, 1.07, 0, 0, 0, { glow: true })
  ];
  for (let k = 0; k < 4; k++) {
    const psi = Math.PI / 4 + (k * Math.PI) / 2;
    const phi = 1.15;
    const dx = Math.sin(phi) * Math.cos(psi);
    const dy = Math.cos(phi);
    const dz = -Math.sin(phi) * Math.sin(psi);
    parts.push(P(cyl(0, 0.13, 0.42, 6), E.dark, cx + dx * 0.76, cy + dy * 0.76, cz + dz * 0.76, 0, psi, -phi));
  }
  const body = buildColored(parts);
  root.add(body);
  root.userData.radius = CFG.enemies.kamikaze.radius;
  root.userData.height = 2.2;
  return {
    root,
    parts: {
      body,
      wheels: {
        geo: wheelGeometry(ENEMY_WHEEL.tire, 0xd7263d, ENEMY_WHEEL.bar),
        slots: [[0.78, 0.4, 0.8], [-0.78, 0.4, 0.8], [0.78, 0.4, -0.8], [-0.78, 0.4, -0.8]],
        r: 0.4,
        w: 0.34
      }
    }
  };
}

// ---------- 迫击炮塔 ----------

export function buildMortar() {
  const E = PALETTE.enemy;
  const root = new THREE.Group();
  const parts = [
    P(cyl(1.55, 1.75, 0.3, 8), E.mortar, 0, 0.15, 0),
    P(cyl(1.2, 1.3, 0.22, 8), E.dark, 0, 0.41, 0),
    P(box(0.5, 0.3, 0.3), E.dark, 0, 0.67, 0.95),
    P(box(0.3, 0.12, 0.05), E.eye, 0, 0.7, 1.11, 0, 0, 0, { glow: true })
  ];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.39;
    parts.push(P(box(0.62, 0.3, 0.34), 0xc9a25e, Math.cos(a) * 1.42, 0.44, Math.sin(a) * 1.42, 0, -a - HP, 0));
  }
  const base = buildColored(parts);
  root.add(base);

  const tube = new THREE.Group();
  tube.name = "tube";
  tube.position.set(0, 0.85, 0);
  tube.add(buildColored([
    P(cyl(0.3, 0.3, 0.9, 8), E.dark, 0, 0, 0, 0, 0, HP),
    P(cyl(0.3, 0.36, 2.0, 10), E.mortar, 0, 0.825, 0.565, 0.6),
    P(cyl(0.37, 0.37, 0.22, 10), E.dark, 0, 1.65, 1.13, 0.6),
    P(cyl(0.34, 0.34, 0.1, 10), E.accent, 0, 0.55, 0.38, 0.6)
  ]));
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 1.78, 1.22);
  tube.add(muzzle);
  root.add(tube);

  root.userData.radius = CFG.enemies.mortar.radius;
  root.userData.height = 2.7;
  return { root, parts: { base, tube, muzzle } };
}

// ---------- Boss 重装堡垒 ----------

export function buildBoss() {
  const E = PALETTE.enemy;
  const M = PALETTE.tank.metal;
  const K = PALETTE.tank.track;
  const root = new THREE.Group();
  const L = 2.5;
  const R = 0.85;
  const TW = 1.3;
  const TX = 2.75;
  const band = trackBandGeometry(L, R, 0.16, TW);

  const b = [];
  for (const s of [-1, 1]) {
    b.push(P(band, K, s * TX, 0, 0));
    for (let i = 0; i < 5; i++) b.push(P(cyl(0.56, 0.56, 1.36, 12), E.bossDark, s * TX, 0.72, -1.9 + i * 0.95, 0, 0, HP));
    b.push(P(cyl(0.6, 0.6, 1.4, 12), E.bossDark, s * TX, R, -L, 0, 0, HP));
    b.push(P(cyl(0.6, 0.6, 1.4, 12), E.bossDark, s * TX, R, L, 0, 0, HP));
    b.push(P(box(0.1, 0.7, 5.6), E.boss, s * 3.45, 1.45, 0));
    b.push(P(box(0.12, 0.14, 5.6), E.bossAccent, s * 3.46, 1.2, 0));
    b.push(P(box(0.9, 0.8, 2.2), E.bossDark, s * 2.75, 2.3, 0.4));
    b.push(P(cyl(0.1, 0.12, 1.3, 8), M, s * 2.95, 2.3, 2.0, HP));
    b.push(P(box(0.5, 0.14, 0.06), E.bossAccent, s * 2.75, 2.55, 1.53, 0, 0, 0, { glow: true }));
    b.push(P(cyl(0.22, 0.26, 1.5, 8), M, s * 2.0, 3.5, -3.0));
    b.push(P(cyl(0.28, 0.28, 0.2, 8), K, s * 2.0, 4.2, -3.0));
    b.push(P(box(1.5, 0.9, 0.16), E.bossAccent, s * 1.75, 0.62, 3.72, -0.5));
    b.push(P(cyl(0, 0.14, 0.5, 6), M, s * 1.75, 0.32, 4.08, HP));
  }
  b.push(P(box(4.2, 1.1, 6.0), E.bossDark, 0, 1.0, 0));
  b.push(P(box(5.1, 1.0, 5.6), E.boss, 0, 2.05, -0.3));
  b.push(P(box(5.1, 0.2, 1.7), E.boss, 0, 2.1, 3.1, 0.6));
  b.push(P(box(4.2, 1.3, 0.2), E.bossDark, 0, 1.05, 3.55, 0.3));
  b.push(P(box(1.5, 0.9, 0.16), E.bossAccent, 0, 0.62, 3.85, -0.5));
  b.push(P(cyl(0, 0.14, 0.5, 6), M, 0, 0.32, 4.2, HP));
  b.push(P(box(1.9, 0.55, 0.6), E.bossDark, 0, 2.75, 2.2));
  b.push(P(box(0.42, 0.2, 0.06), E.bossAccent, 0.45, 2.8, 2.52, 0, 0, 0, { glow: true }));
  b.push(P(box(0.42, 0.2, 0.06), E.bossAccent, -0.45, 2.8, 2.52, 0, 0, 0, { glow: true }));
  b.push(P(box(4.4, 0.6, 1.7), E.bossDark, 0, 2.8, -2.6));
  for (const x of [-1.3, -0.45, 0.45, 1.3]) {
    b.push(P(cyl(0.26, 0.3, 1.2, 8), E.bossDark, x, 3.55, -2.5, -0.25));
    b.push(P(cyl(0.2, 0.2, 0.05, 8), E.bossAccent, x, 4.15, -2.65, -0.25, 0, 0, { glow: true }));
  }
  const body = buildColored(b, 0.09);
  root.add(body);

  const turret = new THREE.Group();
  turret.name = "turret";
  turret.position.set(0, 0, 0.5);
  const tp = [
    P(cyl(2.05, 2.05, 0.14, 8), E.bossAccent, 0, 2.62, 0),
    P(cyl(1.65, 1.95, 1.1, 8), E.boss, 0, 3.2, 0),
    P(box(2.0, 0.9, 0.7), E.bossDark, 0, 3.15, 1.75),
    P(cyl(0.6, 0.66, 0.4, 8), E.bossDark, 0.6, 3.95, -0.4),
    P(box(0.5, 0.12, 0.06), E.bossAccent, 0.6, 3.98, 0.22, 0, 0, 0, { glow: true }),
    P(cyl(0.03, 0.03, 2.2, 5), M, -1.0, 4.9, -1.0),
    P(sph(0.08, 8, 6), E.bossAccent, -1.0, 6.0, -1.0, 0, 0, 0, { glow: true })
  ];
  const muzzles = [];
  for (const s of [-1, 1]) {
    tp.push(P(cyl(0.2, 0.24, 3.6, 10), M, s * 0.55, 3.15, 3.7, HP));
    tp.push(P(cyl(0.3, 0.3, 0.7, 10), E.bossDark, s * 0.55, 3.15, 3.2, HP));
    tp.push(P(cyl(0.3, 0.3, 0.5, 8), K, s * 0.55, 3.15, 5.3, HP));
    tp.push(P(cyl(0, 0.24, 1.1, 6), E.bossAccent, s * 1.9, 3.7, -0.3, 0, 0, -s * 0.7));
    const m = new THREE.Object3D();
    m.name = s < 0 ? "muzzle0" : "muzzle1";
    m.position.set(s * 0.55, 3.15, 5.6);
    turret.add(m);
    muzzles.push(m);
  }
  turret.add(buildColored(tp, 0.09));
  root.add(turret);

  root.userData.radius = CFG.enemies.boss.radius;
  root.userData.height = 4.6;
  return { root, parts: { body, turret, muzzles } };
}

// ---------- 维修包 ----------

export function buildPickup() {
  const C = PALETTE.pickup;
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.95;
  const trim = 0x1e8a3d;
  const parts = [
    P(box(0.95, 0.7, 0.95), C.body, 0, 0, 0),
    P(box(1.0, 0.12, 1.0), trim, 0, 0.3, 0),
    P(box(1.0, 0.12, 1.0), trim, 0, -0.3, 0),
    P(box(0.5, 0.08, 0.14), trim, 0, 0.42, 0),
    P(box(0.56, 0.02, 0.18), C.cross, 0, 0.37, 0, 0, 0, 0, { glow: true }),
    P(box(0.18, 0.02, 0.56), C.cross, 0, 0.37, 0, 0, 0, 0, { glow: true })
  ];
  for (const s of [-1, 1]) {
    parts.push(P(box(0.44, 0.14, 0.02), C.cross, 0, 0, s * 0.485, 0, 0, 0, { glow: true }));
    parts.push(P(box(0.14, 0.44, 0.02), C.cross, 0, 0, s * 0.485, 0, 0, 0, { glow: true }));
    parts.push(P(box(0.02, 0.14, 0.44), C.cross, s * 0.485, 0, 0, 0, 0, 0, { glow: true }));
    parts.push(P(box(0.02, 0.44, 0.14), C.cross, s * 0.485, 0, 0, 0, 0, 0, { glow: true }));
  }
  body.add(buildColored(parts));
  root.add(body);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.78, 1.0, 28), toonMat(0xb8ff7a));
  ring.rotation.x = -HP;
  ring.position.y = 0.07;
  root.add(ring);
  root.userData.radius = 0.7;
  root.userData.height = 1.5;
  return { root, parts: { body, ring } };
}

// ---------- 全局实例池：同类旋转零件（车轮、旋翼）全场各一次绘制 ----------

export class SpinPool {
  constructor(geo, material, count, outlineT = 0) {
    this.max = count;
    this.n = 0;
    if (outlineT > 0) {
      const pair = instancedWithOutline(geo, material, count, outlineT);
      this.main = pair.main;
      this.outline = pair.outline;
    } else {
      this.main = new THREE.InstancedMesh(geo, material, count);
      this.outline = null;
    }
    this.main.frustumCulled = false;
    this.main.count = 0;
    if (this.outline) {
      this.outline.frustumCulled = false;
      this.outline.count = 0;
    }
  }
  addTo(parent) {
    parent.add(this.main);
    if (this.outline) parent.add(this.outline);
    return this;
  }
  begin() {
    this.n = 0;
  }
  push(matrix) {
    if (this.n >= this.max) return;
    this.main.setMatrixAt(this.n++, matrix);
  }
  end() {
    this.main.count = this.n;
    this.main.instanceMatrix.needsUpdate = true;
    if (this.outline) this.outline.count = this.n;
  }
}

// 仅供陈列/调试：把池化的旋转零件直接挂到模型上（不参与战斗渲染）
export function attachPreview(model) {
  const p = model.parts;
  const spinners = [];
  if (p.rotors) {
    for (const [x, y, z] of p.rotors) {
      const m = new THREE.Mesh(rotorGeometry(), toonMat(0xcfc7dd));
      m.position.set(x, y, z);
      model.root.add(m);
      spinners.push(m);
    }
  }
  if (p.wheels) {
    for (const [x, y, z] of p.wheels.slots) {
      const m = new THREE.Mesh(p.wheels.geo, toonVertexMat());
      m.position.set(x, y, z);
      m.scale.set(p.wheels.w, p.wheels.r, p.wheels.r);
      m.castShadow = true;
      addOutline(m, CFG.render.outline);
      model.root.add(m);
    }
  }
  return spinners;
}
