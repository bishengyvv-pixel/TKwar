// 突袭车：车身 + 可转动的机枪塔 + 四个轮子的几何与槽位。
import * as THREE from "three";
import { CFG } from "../../config.js";
import { PALETTE, P, box, cyl, sph, buildColored } from "../toon.js";
import { wheelGeometry } from "./track.js";
import { ENEMY_WHEEL } from "./shared.js";

const HP = Math.PI / 2;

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
