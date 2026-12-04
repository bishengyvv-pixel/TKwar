// 场地道具：岩石、仙人掌、木箱、油桶的摆放、实例化与销毁/复原。
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CFG } from "../../config.js";
import { TAU } from "../../core/math.js";
import { PALETTE, toonMat, instancedWithOutline, setInstance, hideInstance, box, cyl } from "../toon.js";
import { rockClusterGeometry, cactusGeometry, crateGeometry, barrelGeometry } from "./geometry.js";

export function createProps(root, rng) {
  const placed = [];
  function onRoad(x, z, r) {
    const d = Math.hypot(x, z);
    if (Math.abs(d - 53) < 4 + r) return true;
    if (Math.abs(x) < 3.5 + r && d < 96) return true;
    if (Math.abs(z) < 3.5 + r && d < 96) return true;
    return false;
  }
  function tryPlace(r, gap) {
    for (let k = 0; k < 60; k++) {
      const a = rng.range(0, TAU);
      const d = Math.sqrt(rng.next()) * 88;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (d < CFG.arena.clearRadius + r) continue;
      if (onRoad(x, z, r)) continue;
      let ok = true;
      for (const p of placed) {
        if (Math.hypot(p.x - x, p.z - z) < p.r + r + gap) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      placed.push({ x, z, r });
      return { x, z };
    }
    return null;
  }

  const obstacles = [];
  const A = CFG.arena;

  // 岩石：三种合并好的石簇造型，每组一个实例
  const rockVariants = [rockClusterGeometry(11), rockClusterGeometry(23), rockClusterGeometry(37)];
  const rockDefs = [[], [], []];
  for (let i = 0; i < A.rocks; i++) {
    const r = rng.range(A.rockMin, A.rockMax);
    const pos = tryPlace(r, 5);
    if (!pos) continue;
    const v = i % 3;
    obstacles.push({ kind: "rock", index: -1, x: pos.x, z: pos.z, r, alive: true, indestructible: true });
    rockDefs[v].push({ x: pos.x, z: pos.z, ry: rng.range(0, TAU), s: r * 0.9, light: rng.range(-0.04, 0.04) });
  }
  const rockColor = new THREE.Color();
  rockVariants.forEach((geo, v) => {
    const defs = rockDefs[v];
    const inst = instancedWithOutline(geo, toonMat(0xffffff), defs.length, CFG.render.outline * 2);
    defs.forEach((d, i) => {
      setInstance(inst.main, i, d.x, 0, d.z, 0, d.ry, 0, d.s, d.s, d.s);
      rockColor.setHex(PALETTE.rock).offsetHSL(0, 0, d.light);
      inst.main.setColorAt(i, rockColor);
    });
    inst.main.instanceMatrix.needsUpdate = true;
    if (inst.main.instanceColor) inst.main.instanceColor.needsUpdate = true;
    root.add(inst.main, inst.outline);
  });

  // 可摧毁道具：仙人掌、木箱、油桶
  function makeProps(kind, count, radius, geo, material, outlineT, scaleFn) {
    const defs = [];
    for (let i = 0; i < count; i++) {
      const pos = tryPlace(radius, 1.4);
      if (!pos) continue;
      defs.push({ x: pos.x, z: pos.z, ry: rng.range(0, TAU), s: scaleFn() });
    }
    const inst = instancedWithOutline(geo, material, defs.length, outlineT);
    defs.forEach((d, i) => setInstance(inst.main, i, d.x, 0, d.z, 0, d.ry, 0, d.s, d.s, d.s));
    inst.main.instanceMatrix.needsUpdate = true;
    root.add(inst.main, inst.outline);
    defs.forEach((d, i) => obstacles.push({ kind, index: i, x: d.x, z: d.z, r: radius, alive: true, indestructible: false }));
    return { inst, defs };
  }
  const cacti = makeProps("cactus", A.cacti, A.cactusRadius, cactusGeometry(), toonMat(PALETTE.cactus), CFG.render.outline, () => rng.range(0.8, 1.25));
  const crates = makeProps("crate", A.crates, A.crateRadius, crateGeometry(), toonMat(PALETTE.crate), CFG.render.outline, () => 1);
  const barrels = makeProps("barrel", A.barrels, A.barrelRadius, barrelGeometry(), toonMat(PALETTE.barrel), CFG.render.outline, () => 1);
  const propSets = { cactus: cacti, crate: crates, barrel: barrels };

  // 油桶的浅色腰带与木箱的深色边框用第二个实例层表现
  const barrelBands = instancedWithOutline(mergeGeometries([
    cyl(0.64, 0.64, 0.16, 12).toNonIndexed().translate(0, 0.4, 0),
    cyl(0.64, 0.64, 0.16, 12).toNonIndexed().translate(0, -0.4, 0)
  ], false), toonMat(PALETTE.barrelBand), barrels.defs.length, 0);
  barrelBands.outline.visible = false;
  barrels.defs.forEach((d, i) => setInstance(barrelBands.main, i, d.x, 0.75, d.z, 0, d.ry, 0, 1, 1, 1));
  barrelBands.main.instanceMatrix.needsUpdate = true;
  root.add(barrelBands.main);
  const crateBands = instancedWithOutline(mergeGeometries([
    box(1.62, 0.22, 1.62).toNonIndexed().translate(0, 0.45, 0),
    box(1.62, 0.22, 1.62).toNonIndexed().translate(0, -0.45, 0)
  ], false), toonMat(PALETTE.crateDark), crates.defs.length, 0);
  crateBands.outline.visible = false;
  crates.defs.forEach((d, i) => setInstance(crateBands.main, i, d.x, 0.75, d.z, 0, d.ry, 0, 1, 1, 1));
  crateBands.main.instanceMatrix.needsUpdate = true;
  root.add(crateBands.main);

  function destroyProp(o) {
    if (!o || !o.alive || o.indestructible) return false;
    o.alive = false;
    const set = propSets[o.kind];
    hideInstance(set.inst.main, o.index);
    if (o.kind === "barrel") hideInstance(barrelBands.main, o.index);
    if (o.kind === "crate") hideInstance(crateBands.main, o.index);
    return true;
  }

  function resetProps() {
    for (const o of obstacles) {
      if (o.kind !== "crate" && o.kind !== "barrel") continue;
      o.alive = true;
      const set = propSets[o.kind];
      const d = set.defs[o.index];
      setInstance(set.inst.main, o.index, d.x, 0, d.z, 0, d.ry, 0, d.s, d.s, d.s);
      if (o.kind === "barrel") setInstance(barrelBands.main, o.index, d.x, 0.75, d.z, 0, d.ry, 0, 1, 1, 1);
      if (o.kind === "crate") setInstance(crateBands.main, o.index, d.x, 0.75, d.z, 0, d.ry, 0, 1, 1, 1);
    }
    for (const k of ["crate", "barrel"]) {
      propSets[k].inst.main.instanceMatrix.needsUpdate = true;
    }
    crateBands.main.instanceMatrix.needsUpdate = true;
    barrelBands.main.instanceMatrix.needsUpdate = true;
  }

  return { obstacles, destroyProp, resetProps };
}
