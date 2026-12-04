// 自爆车：红色炸弹桶车身，四轮。
import * as THREE from "three";
import { CFG } from "../../config.js";
import { PALETTE, P, box, cyl, sph, buildColored } from "../toon.js";
import { wheelGeometry } from "./track.js";
import { ENEMY_WHEEL } from "./shared.js";

const HP = Math.PI / 2;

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
