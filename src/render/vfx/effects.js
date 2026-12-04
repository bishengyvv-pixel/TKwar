// 特效配方：基础发射与组合效果。全部方法以 Vfx 实例为 this（mix 进原型）。
import { PALETTE } from "../toon.js";
import { _d } from "./layer.js";

const rand = (a, b) => a + Math.random() * (b - a);

export const effects = {
  // ---- 基础发射 ----

  _puff(hex, x, y, z, vx, vy, vz, s0, s1, ttl, drag = 0, squash = 1, soft = false) {
    const p = (soft ? this.smoke : this.fire).spawn(hex);
    if (!p) return;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.s0 = s0; p.s1 = s1; p.ttl = ttl; p.drag = drag; p.squash = squash;
    p.ry = rand(0, 6.28);
  },

  _spark(hex, x, y, z, vx, vy, vz, size, ttl, g = 0, stretch = 0.03) {
    const p = this.sparks.spawn(hex);
    if (!p) return;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.s0 = size; p.s1 = size * 0.4; p.ttl = ttl; p.gy = g; p.stretch = stretch;
  },

  _chunk(hex, x, y, z, vx, vy, vz, size, ttl) {
    const p = this.chunks.spawn(hex);
    if (!p) return;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.s0 = size; p.s1 = size; p.ttl = ttl; p.gy = 28; p.bounce = true;
    p.spin = rand(-12, 12);
    p.ry = rand(0, 6.28);
  },

  _ring(hex, x, y, z, s0, s1, ttl) {
    const p = this.rings.spawn(hex);
    if (!p) return;
    p.x = x; p.y = y; p.z = z;
    p.s0 = s0; p.s1 = s1; p.ttl = ttl; p.shrink = false;
  },

  _flash(hex, x, y, z, s0, s1, ttl) {
    const p = this.flash.spawn(hex);
    if (!p) return;
    p.x = x; p.y = y; p.z = z;
    p.s0 = s0; p.s1 = s1; p.ttl = ttl;
  },

  // ---- 组合效果 ----

  // 分层爆炸：亮核、色块、烟、冲击波环、火花、碎片，外加弹坑
  burst(pos, size = 1) {
    const F = PALETTE.fx;
    const x = pos.x;
    const z = pos.z;
    const y = (pos.y || 0) + 0.7 * size;
    this._flash(F.fire, x, y, z, 1.5 * size, 0.4 * size, 0.14);
    this._flash(0xffffff, x, y, z, 1.0 * size, 0.2 * size, 0.09);
    const fires = [F.fire, F.fire2, F.fire2, F.fire3];
    const nFire = Math.round(6 + size * 2);
    for (let i = 0; i < nFire; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(1.5, 6) * size;
      this._puff(
        fires[i % fires.length],
        x + Math.cos(a) * 0.3 * size, y + rand(-0.2, 0.5) * size, z + Math.sin(a) * 0.3 * size,
        Math.cos(a) * sp, rand(0.5, 4) * size, Math.sin(a) * sp,
        rand(0.45, 0.8) * size, rand(1.0, 1.5) * size, rand(0.3, 0.5), 3
      );
    }
    const smokes = [F.smoke, F.smoke, F.smokeLight];
    const nSmoke = Math.round(4 + size * 2);
    for (let i = 0; i < nSmoke; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(0.8, 3) * size;
      this._puff(
        smokes[i % smokes.length],
        x + Math.cos(a) * 0.5 * size, y + rand(0, 0.6) * size, z + Math.sin(a) * 0.5 * size,
        Math.cos(a) * sp, rand(1.5, 3.6), Math.sin(a) * sp,
        rand(0.4, 0.6) * size, rand(0.9, 1.4) * size, rand(0.6, 1.0), 1.8, 1, true
      );
    }
    const nSpark = Math.round(9 + size * 3);
    for (let i = 0; i < nSpark; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(8, 20);
      this._spark(F.spark, x, y, z, Math.cos(a) * sp, rand(3, 14), Math.sin(a) * sp, 0.12 * size, rand(0.25, 0.5), 22);
    }
    const chunks = [0x4a4468, 0x2b2540, 0x8f5a2c];
    const nChunk = Math.round(5 + size * 2);
    for (let i = 0; i < nChunk; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(4, 11);
      this._chunk(chunks[i % chunks.length], x, y, z, Math.cos(a) * sp, rand(6, 13), Math.sin(a) * sp, rand(0.16, 0.34) * Math.min(1.6, size), rand(0.9, 1.4));
    }
    this._ring(F.ring, x, 0.12, z, 0.6 * size, 4.6 * size, 0.3);
    this.scorch.put(x, 0.07, z, rand(0, 6.28), 1.5 * size, 1.5 * size * rand(0.8, 1.15));
  },

  // 载具报废：沿车身轮廓一圈黄白火苗（车体形状不动，只染色与燃烧）
  deathFlame(pos, radius = 1.6) {
    const base = (pos.y || 0) + 0.1;
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.1, 0.1);
      const d = radius * rand(0.95, 1.15);
      const x = pos.x + Math.cos(a) * d;
      const z = pos.z + Math.sin(a) * d;
      const hex = i % 3 === 0 ? 0xfff0b8 : i % 2 ? 0xffc63a : 0xff9f1c;
      this._puff(
        hex, x, base + rand(0, 0.9) * radius * 0.55, z,
        Math.cos(a) * rand(0.1, 0.35), rand(1.6, 2.6), Math.sin(a) * rand(0.1, 0.35),
        radius * rand(0.09, 0.14), radius * rand(0.18, 0.26), rand(0.26, 0.36), 1.2, 2.0, true
      );
    }
  },

  // 履带扬尘：从车尾向后的两团尘土
  dust(pos, heading, speed = 0) {
    const F = PALETTE.fx;
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const back = -Math.sign(speed || 1);
    for (const s of [-1, 1]) {
      const ox = pos.x - fx * 1.7 + fz * 0.98 * s;
      const oz = pos.z - fz * 1.7 - fx * 0.98 * s;
      this._puff(
        F.dust, ox, 0.25, oz,
        fx * back * rand(0.5, 1.8) + rand(-0.4, 0.4), rand(0.6, 1.4), fz * back * rand(0.5, 1.8) + rand(-0.4, 0.4),
        0.16, rand(0.34, 0.55), rand(0.35, 0.55), 2, 1, true
      );
    }
  },

  // 曳光：从 from 飞向 to 的一道亮线
  tracer(from, to, hex = PALETTE.fx.tracer) {
    _d.set(to.x - from.x, to.y - from.y, to.z - from.z);
    const dist = _d.length();
    if (dist < 0.5) return;
    const speed = 150;
    const p = this.sparks.spawn(hex);
    if (!p) return;
    p.x = from.x; p.y = from.y; p.z = from.z;
    p.vx = (_d.x / dist) * speed;
    p.vy = (_d.y / dist) * speed;
    p.vz = (_d.z / dist) * speed;
    p.s0 = 0.09;
    p.s1 = 0.09;
    p.ttl = Math.min(0.3, dist / speed);
    p.stretch = 0.028;
    p.shrink = false;
  },

  // 炮口焰：亮球 + 前喷火花 + 一小团烟
  muzzleFlash(pos, dir, size = 1) {
    const F = PALETTE.fx;
    this._flash(F.fire, pos.x, pos.y, pos.z, 0.75 * size, 0.2 * size, 0.09);
    for (let i = 0; i < 5; i++) {
      const sp = rand(10, 24) * size;
      this._spark(F.fire2, pos.x, pos.y, pos.z,
        dir.x * sp + rand(-4, 4), dir.y * sp + rand(-3, 4), dir.z * sp + rand(-4, 4), 0.1 * size, rand(0.1, 0.2), 0, 0.035);
    }
    this._puff(F.smokeLight, pos.x + dir.x * 0.4, pos.y, pos.z + dir.z * 0.4, dir.x * 3, rand(0.5, 1.5), dir.z * 3, 0.25 * size, 0.6 * size, 0.4, 2.5, 1, true);
  },

  // 抛壳
  casing(pos) {
    this._chunk(0xd9a441, pos.x, pos.y, pos.z, rand(1.5, 3), rand(3, 5), rand(-1, 1), 0.11, 0.7);
  },

  // 炮弹尾迹：原地熄灭的亮斑
  trail(x, y, z, hex, size = 0.2, ttl = 0.1) {
    const p = this.sparks.spawn(hex);
    if (!p) return;
    p.x = x; p.y = y; p.z = z;
    p.s0 = size; p.s1 = size * 0.3; p.ttl = ttl;
  },

  // 子弹命中火花
  hitSpark(pos, hex = PALETTE.fx.spark) {
    this._flash(hex, pos.x, pos.y, pos.z, 0.3, 0.08, 0.07);
    for (let i = 0; i < 4; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(4, 10);
      this._spark(hex, pos.x, pos.y, pos.z, Math.cos(a) * sp, rand(1, 6), Math.sin(a) * sp, 0.07, rand(0.12, 0.25), 18);
    }
  },

  // 护盾抵挡：一圈青色冲击波
  shieldPop(pos) {
    this._ring(0x9be8f5, pos.x, 0.15, pos.z, 1.2, 5.5, 0.35);
    this._flash(0x9be8f5, pos.x, 1.3, pos.z, 2.2, 0.6, 0.16);
  },

  // 履带印：留在车尾位置
  trackMark(pos, heading) {
    this.tracks.put(pos.x - Math.sin(heading) * 1.3, 0.055, pos.z - Math.cos(heading) * 1.3, heading, 1, 1);
  },

  // 飘字：kind 决定样式
  floatText(pos, text, kind = "dmg") {
    this.floaters.float(pos, text, kind);
  }
};
