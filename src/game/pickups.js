// 掉落：维修包。
import { CFG } from "../config.js";
import { buildPickup } from "../render/models/index.js";

const MAX = 8;

export class Pickups {
  constructor(game) {
    this.game = game;
    this.player = game.player;
    this.items = [];
    for (let i = 0; i < MAX; i++) {
      const model = buildPickup();
      model.root.visible = false;
      game.scene.add(model.root);
      this.items.push({ on: false, model, x: 0, z: 0, age: 0 });
    }
  }

  // 敌人死亡时按概率掉落；Boss 必掉 2 个
  dropFrom(e) {
    const P = CFG.pickup;
    const p = this.player;
    let n = 0;
    if (e.type === "boss") {
      n = P.bossDrops;
    } else if (!e.selfDestruct) {
      const low = p.hp < p.stats.maxHp * P.lowHpThreshold;
      if (Math.random() < (low ? P.lowHpChance : P.dropChance)) n = 1;
    }
    for (let k = 0; k < n; k++) {
      this.spawn(e.x + (Math.random() - 0.5) * 2.4, e.z + (Math.random() - 0.5) * 2.4);
    }
  }

  spawn(x, z) {
    const it = this.items.find((i) => !i.on);
    if (!it) return null;
    it.on = true;
    it.x = x;
    it.z = z;
    it.age = 0;
    it.model.root.position.set(x, 0, z);
    it.model.root.visible = true;
    return it;
  }

  update(dt) {
    const P = CFG.pickup;
    const g = this.game;
    const p = g.player;
    const reach = P.radius * p.stats.pickupMul;
    for (const it of this.items) {
      if (!it.on) continue;
      it.age += dt;
      const body = it.model.parts.body;
      body.rotation.y += dt * 1.6;
      body.position.y = 0.95 + Math.sin(it.age * 3) * 0.12;
      if (p.alive && Math.hypot(it.x - p.pos.x, it.z - p.pos.z) < reach) {
        const healed = p.heal(P.heal * p.stats.repairMul);
        g.vfx.floatText({ x: p.pos.x, y: 1, z: p.pos.z }, "+" + Math.round(healed), "heal");
        g.vfx.burst({ x: it.x, y: 0.6, z: it.z }, 0.5);
        g.sfx("pickup");
        it.on = false;
        it.model.root.visible = false;
        continue;
      }
      if (it.age >= P.life) {
        it.on = false;
        it.model.root.visible = false;
        continue;
      }
      // 最后 4 秒闪烁
      it.model.root.visible = it.age < P.life - P.blink || Math.floor(it.age * 8) % 2 === 0;
    }
  }

  clear() {
    for (const it of this.items) {
      it.on = false;
      it.model.root.visible = false;
    }
  }
}
