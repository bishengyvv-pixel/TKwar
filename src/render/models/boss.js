// Boss 重装堡垒：双履带车体 + 可转炮塔 + 两根主炮炮口。
import * as THREE from "three";
import { CFG } from "../../config.js";
import { PALETTE, P, box, cyl, sph, buildColored } from "../toon.js";
import { trackBandGeometry } from "./track.js";

const HP = Math.PI / 2;

function bodyParts(E, M, K) {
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
  return b;
}

function turretParts(E, M, K, turret) {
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
  return muzzles;
}

export function buildBoss() {
  const E = PALETTE.enemy;
  const M = PALETTE.tank.metal;
  const K = PALETTE.tank.track;
  const root = new THREE.Group();

  const body = buildColored(bodyParts(E, M, K), 0.09);
  root.add(body);

  const turret = new THREE.Group();
  turret.name = "turret";
  turret.position.set(0, 0, 0.5);
  const muzzles = turretParts(E, M, K, turret);
  root.add(turret);

  root.userData.radius = CFG.enemies.boss.radius;
  root.userData.height = 4.6;
  return { root, parts: { body, turret, muzzles } };
}
