// 维修包：绿色补给箱 + 地面光环。
import * as THREE from "three";
import { PALETTE, P, box, buildColored, toonMat } from "../toon.js";

const HP = Math.PI / 2;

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
