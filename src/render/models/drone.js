// 无人机：机身、四旋翼几何与旋翼盘影。
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CFG } from "../../config.js";
import { PALETTE, P, box, cyl, sph, buildColored } from "../toon.js";

const HP = Math.PI / 2;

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
