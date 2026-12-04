import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { WreckView } from "../src/game/wreck.js";

function makeModel(mat) {
  const model = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  model.add(mesh);
  const parent = new THREE.Group();
  parent.add(model);
  return { model, mesh, parent, mat };
}

function makeVfx() {
  const calls = [];
  return {
    calls,
    deathFlame: (pos, r) => calls.push({ pos, r }),
    deathSmoke: (pos, r) => calls.push({ pos, r, smoke: true })
  };
}

test("WreckView：换黑灰材质，形状与层级不变", () => {
  const { model, mesh, mat } = makeModel(new THREE.MeshToonMaterial({ color: 0x3388ff }));
  const view = new WreckView(new THREE.Scene(), makeVfx());
  const before = mesh.geometry;
  view.wreck(model, { radius: 1.5 });
  assert.notEqual(mesh.material, mat, "材质应被换成派生材质");
  assert.equal(mesh.material.vertexColors, false);
  assert.notEqual(mesh.material.color.getHex(), 0x3388ff);
  assert.equal(mesh.geometry, before, "几何体不动");
  assert.equal(model.children.length, 1, "子节点不改");
  assert.equal(model.userData.__wreck, true);
});

test("WreckView：同源材质共用一份黑灰派生材质", () => {
  const shared = new THREE.MeshToonMaterial({ color: 0xff0000 });
  const a = makeModel(shared);
  const b = makeModel(shared);
  const view = new WreckView(new THREE.Scene(), makeVfx());
  view.wreck(a.model, {});
  view.wreck(b.model, {});
  assert.equal(a.mesh.material, b.mesh.material, "避免每次报废都新建材质");
  assert.equal(view.cache.size, 1);
});

test("WreckView：燃烧期持续喷火，到期摘除并恢复材质", () => {
  const { model, mesh, mat, parent } = makeModel(new THREE.MeshToonMaterial({ color: 0x3388ff }));
  const vfx = makeVfx();
  const view = new WreckView(new THREE.Scene(), vfx);
  view.wreck(model, { radius: 2, hold: 0.5, burn: 0.4 });
  assert.ok(vfx.calls.length >= 1, "报废瞬间先喷一圈火");

  for (let i = 0; i < 30; i++) view.update(1 / 60);
  assert.ok(vfx.calls.length > 3, "燃烧期间应持续喷火");
  assert.equal(parent.children.includes(model), true, "未到期前留在场上");

  for (let i = 0; i < 90; i++) view.update(1 / 60);
  assert.equal(model.parent, null, "到期后从父节点摘除");
  assert.equal(mesh.material, mat, "摘除时恢复原材质");
  assert.equal(model.userData.__wreck, false);
  assert.equal(view.items.length, 0);
});

test("WreckView：玩家车体不摘除，clear 后材质恢复且仍在场景里", () => {
  const { model, mesh, mat, parent } = makeModel(new THREE.MeshToonMaterial({ color: 0x3388ff }));
  const view = new WreckView(new THREE.Scene(), makeVfx());
  view.wreck(model, { hold: Infinity, burn: 0.5, detach: false });
  for (let i = 0; i < 240; i++) view.update(1 / 60);
  assert.equal(parent.children.includes(model), true, "玩家车体常驻");
  view.clear();
  assert.equal(parent.children.includes(model), true, "clear 也不摘除");
  assert.equal(mesh.material, mat, "材质恢复");
  assert.equal(view.items.length, 0);
});

test("WreckView：报废期间同时喷火与冒烟", () => {
  const { model } = makeModel(new THREE.MeshToonMaterial());
  const vfx = makeVfx();
  const view = new WreckView(new THREE.Scene(), vfx);
  view.wreck(model, { radius: 2, hold: 2, burn: 0.6 });
  for (let i = 0; i < 30; i++) view.update(1 / 60);
  const fire = vfx.calls.filter((c) => !c.smoke).length;
  const smoke = vfx.calls.filter((c) => c.smoke).length;
  assert.ok(fire > 0, "应有火光");
  assert.ok(smoke > 0, "应有烟团");
});

test("WreckView：同一个模型重复 wreck 只登记一次", () => {
  const { model } = makeModel(new THREE.MeshToonMaterial());
  const view = new WreckView(new THREE.Scene(), makeVfx());
  view.wreck(model, {});
  view.wreck(model, {});
  assert.equal(view.items.length, 1);
});
