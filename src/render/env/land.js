// 远景台地、地面色块、环岛与十字道路。
import * as THREE from "three";
import { CFG } from "../../config.js";
import { TAU } from "../../core/math.js";
import { PALETTE, toonMat, decalMat, outlineMat, ensureOutlineNormals, cyl, setInstance } from "../toon.js";
import { mesaGeometry } from "./geometry.js";

export function createLand(root, rng) {
  const mesaGeo = mesaGeometry();
  ensureOutlineNormals(mesaGeo);
  function mesaRing(count, r0, r1, s0, s1, h0, h1, colors, outlineT) {
    const main = new THREE.InstancedMesh(mesaGeo, toonMat(0xffffff), count);
    const outline = new THREE.InstancedMesh(mesaGeo, outlineMat(outlineT), count);
    outline.instanceMatrix = main.instanceMatrix;
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const a = ((i + rng.range(-0.35, 0.35)) / count) * TAU;
      const r = rng.range(r0, r1);
      const s = rng.range(s0, s1);
      const h = rng.range(h0, h1);
      setInstance(main, i, Math.cos(a) * r, -0.5, Math.sin(a) * r, 0, rng.range(0, TAU), 0, s, h, s);
      color.setHex(colors[i % colors.length]).offsetHSL(0, 0, rng.range(-0.03, 0.03));
      main.setColorAt(i, color);
    }
    main.instanceMatrix.needsUpdate = true;
    main.instanceColor.needsUpdate = true;
    main.castShadow = false;
    main.receiveShadow = false;
    main.frustumCulled = false;
    outline.frustumCulled = false;
    root.add(main, outline);
  }
  mesaRing(46, 110, 122, 7, 11, 3, 6.5, PALETTE.mesa, 0.2);
  mesaRing(18, 152, 178, 12, 22, 6, 13, [PALETTE.mesaRings[0]], 0.4);
  mesaRing(16, 218, 248, 18, 30, 11, 22, [PALETTE.mesaRings[1]], 0.7);
  mesaRing(14, 292, 332, 25, 40, 16, 34, [PALETTE.mesaRings[2]], 1.0);

  const A0 = CFG.arena.radius;

  const ground = new THREE.Mesh(new THREE.CircleGeometry(CFG.arena.groundRadius, 72), toonMat(PALETTE.ground));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  root.add(ground);
  const outer = new THREE.Mesh(new THREE.CircleGeometry(700, 48), toonMat(PALETTE.outer));
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.6;
  root.add(outer);

  // 色块
  const patchGeo = cyl(1, 1, 1, 18);
  const patchCount = 46;
  const patches = new THREE.InstancedMesh(patchGeo, decalMat(0xffffff), patchCount);
  const patchColor = new THREE.Color();
  for (let i = 0; i < patchCount; i++) {
    const a = rng.range(0, TAU);
    const d = Math.sqrt(rng.next()) * 104;
    const s = rng.range(2.2, 6.5);
    setInstance(patches, i, Math.cos(a) * d, 0.015, Math.sin(a) * d, 0, rng.range(0, TAU), 0, s, 0.03, s * rng.range(0.55, 1));
    patchColor.setHex(i % 3 === 0 ? PALETTE.groundDark : PALETTE.groundLight);
    patches.setColorAt(i, patchColor);
  }
  patches.receiveShadow = true;
  patches.instanceMatrix.needsUpdate = true;
  patches.instanceColor.needsUpdate = true;
  root.add(patches);

  // 道路：环形 + 十字
  const roadMat = decalMat(PALETTE.road);
  const ring = new THREE.Mesh(new THREE.RingGeometry(49, 57, 80), roadMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  ring.receiveShadow = true;
  root.add(ring);
  for (let i = 0; i < 2; i++) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(7, 190), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.rotation.z = (i * Math.PI) / 2;
    road.position.y = 0.035;
    road.receiveShadow = true;
    root.add(road);
  }
  const dashGeo = new THREE.PlaneGeometry(0.4, 2.2);
  dashGeo.rotateX(-Math.PI / 2);
  const dashList = [];
  for (let d = -92; d <= 92; d += 6) {
    if (Math.abs(Math.abs(d) - 53) < 5) continue;
    dashList.push([0, d, 0]);
    dashList.push([d, 0, Math.PI / 2]);
  }
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    dashList.push([Math.cos(a) * 53, Math.sin(a) * 53, -a]);
  }
  const dashes = new THREE.InstancedMesh(dashGeo, decalMat(PALETTE.roadLine), dashList.length);
  dashList.forEach(([x, z, ry], i) => setInstance(dashes, i, x, 0.05, z, 0, ry, 0, 1, 1, 1));
  dashes.receiveShadow = true;
  dashes.instanceMatrix.needsUpdate = true;
  root.add(dashes);

  // 场地边界线
  const edge = new THREE.Mesh(new THREE.RingGeometry(A0 - 0.7, A0 + 0.7, 96), decalMat(PALETTE.roadLine));
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.04;
  edge.receiveShadow = true;
  root.add(edge);
}
