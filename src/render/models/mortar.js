// 迫击炮塔：固定底盘 + 可俯仰的炮管。
import * as THREE from "three";
import { CFG } from "../../config.js";
import { PALETTE, P, box, cyl, buildColored } from "../toon.js";

const HP = Math.PI / 2;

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
