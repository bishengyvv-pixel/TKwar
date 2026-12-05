import test from "node:test";
import assert from "node:assert/strict";
import { buildHudModel, createHudModel, findBoss, reloadProgress } from "../src/ui/hud/model.js";

function fakeGame(over = {}) {
  const base = {
    wave: 3,
    lowHp: false,
    save: { highScore: 1200 },
    player: {
      hp: 73.2,
      pos: { x: 1, z: 2 },
      heading: 0.5,
      aim: { x: 1, z: 32 },
      turretYaw: 0,
      reload: 0,
      shieldProgress: 0,
      shieldReady: false,
      shieldTimer: 0,
      stats: { maxHp: 100, reload: 1.4, shieldLevel: 0 }
    },
    score: { value: 3456, combo: 2, comboTimer: 1.75, multiplier: 1.1 },
    enemies: { list: [] },
    pickups: { items: [] },
    camera: {
      yaw: 0.25,
      // 假投影：x 向右、z 向上拉，方便断言方向
      worldToScreen(x, y, z, out) {
        out.x = 50 + (x - 1) * 1.5;
        out.y = 50 - (z - 2) * 0.5;
        return true;
      }
    },
    director: { remaining: 9 }
  };
  return { ...base, ...over };
}

test("装甲：向上取整、低血与中血档位", () => {
  const g = fakeGame();
  const m = buildHudModel(g);
  assert.equal(m.hp.text, "74 / 100");
  assert.equal(m.hp.ratio, 0.732);
  assert.equal(m.hp.low, false);
  assert.equal(m.hp.mid, false);

  g.player.hp = 25;
  buildHudModel(g, m);
  assert.equal(m.hp.low, true);
  assert.equal(m.hp.mid, false);

  g.player.hp = 45;
  buildHudModel(g, m);
  assert.equal(m.hp.low, false);
  assert.equal(m.hp.mid, true);
});

test("连击倍率与进度、最高分取当前分与存档的较大者", () => {
  const g = fakeGame();
  const m = buildHudModel(g);
  assert.equal(m.score.comboText, "×1.10");
  assert.equal(m.score.comboRatio, 0.5);
  assert.equal(m.score.text, "3,456");
  assert.equal(m.score.hiText, "最高 3,456");

  g.score.value = 50;
  buildHudModel(g, m);
  assert.equal(m.score.hiText, "最高 1,200");
});

test("护盾：未获得时不显示，获得后显示充能/就绪文案", () => {
  const g = fakeGame();
  const m = buildHudModel(g);
  assert.equal(m.shield.visible, false);

  g.player.stats.shieldLevel = 1;
  g.player.shieldTimer = 3.2;
  buildHudModel(g, m);
  assert.equal(m.shield.visible, true);
  assert.equal(m.shield.text, "充能 4 秒");

  g.player.shieldReady = true;
  buildHudModel(g, m);
  assert.equal(m.shield.text, "就绪");
});

test("Boss：只认存活的那一只，名字带阶级", () => {
  const alive = { type: "boss", alive: true, hp: 550, maxHp: 1100, tier: 2 };
  const dead = { type: "boss", alive: false, hp: 0, maxHp: 1100, tier: 1 };
  assert.equal(findBoss([dead, { type: "drone", alive: true }]), null);
  assert.equal(findBoss([dead, alive]), alive);

  const m = buildHudModel(fakeGame({ enemies: { list: [dead, alive] } }));
  assert.equal(m.boss.visible, true);
  assert.equal(m.boss.ratio, 0.5);
  assert.equal(m.boss.name, "重装堡垒 · 2 阶");
});

test("装填进度：按剩余时间换算，0 表示满", () => {
  const p = { reload: 0.7, stats: { reload: 1.4 } };
  assert.equal(reloadProgress(p), 0.5);
  p.reload = 1.4;
  assert.equal(reloadProgress(p), 0);
  p.reload = 0;
  assert.equal(reloadProgress(p), 1);
  assert.equal(reloadProgress({ reload: 9, stats: { reload: 0 } }), 1);
});

test("复用同一个 model 对象，不产生新分配", () => {
  const out = createHudModel();
  const g = fakeGame();
  assert.equal(buildHudModel(g, out), out);
  assert.equal(buildHudModel(g, out), out);
});

test("炮口准星：沿炮塔朝向投影，对准时 aligned，偏转后跟随，相机背后隐藏", () => {
  const g = fakeGame();
  const m = buildHudModel(g);
  assert.equal(m.gun.on, true);
  // 瞄准点 (1,32)、车在 (1,2)：期望朝向 0，炮塔 0 → 正好对准
  assert.equal(m.gun.aligned, true);
  assert.equal(Math.round(m.gun.x), 50);
  const alignedX = m.gun.x;

  g.player.turretYaw = 0.9;
  buildHudModel(g, m);
  assert.equal(m.gun.aligned, false);
  assert.ok(m.gun.x > alignedX, "炮塔右转时炮口准星应右移");

  g.player.turretYaw = -0.9;
  buildHudModel(g, m);
  assert.ok(m.gun.x < alignedX, "炮塔左转时炮口准星应左移");

  g.camera.worldToScreen = (x, y, z, out) => {
    out.x = 50;
    out.y = 50;
    return false;
  };
  buildHudModel(g, m);
  assert.equal(m.gun.on, false);
});

test("玩家准星：外层环是瞄准点的投影，只随瞄准点走、不随炮塔转", () => {
  const g = fakeGame();
  const m = buildHudModel(g);
  assert.equal(m.aim.on, true);
  // 瞄准点 (1,32) 经假投影：x = 50 + (1-1)*1.5 = 50，y = 50 - (32-2)*0.5 = 35
  assert.equal(Math.round(m.aim.x), 50);
  assert.equal(Math.round(m.aim.y), 35);

  const ax = m.aim.x;
  const ay = m.aim.y;
  g.player.turretYaw = 0.9;
  buildHudModel(g, m);
  assert.equal(m.aim.x, ax, "炮塔转动不影响玩家准星");
  assert.equal(m.aim.y, ay);

  g.player.aim.x = 3;
  buildHudModel(g, m);
  assert.ok(m.aim.x > ax, "瞄准点右移时外层环右移");

  g.camera.worldToScreen = (x, y, z, out) => {
    out.x = 0;
    out.y = 0;
    return false;
  };
  buildHudModel(g, m);
  assert.equal(m.aim.on, false);
});

test("近机位：炮口参考距离下限 10，贴脸时外环不会放大", () => {
  const g = fakeGame();
  const seen = [];
  g.camera.worldToScreen = (x, y, z, out) => {
    seen.push({ x, y, z });
    out.x = 50;
    out.y = 50;
    return true;
  };
  g.player.aim = { x: 1, y: 1.2, z: 7 }; // 距车 5 单位
  buildHudModel(g);
  const gun = seen[seen.length - 1];
  // 车在 (1,2)，朝 +z：参考点应落在 z = 2 + 10
  assert.ok(Math.abs(gun.z - 12) < 1e-6, `炮口参考点 z=${gun.z}`);
});