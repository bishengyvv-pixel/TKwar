// Boss 招式阶段：主炮齐射 → 停顿 → 冲撞预警 → 冲撞 → 停顿 → 迫击炮雨 → 停顿 → 循环。
import { CFG } from "../../../config.js";
import { moveToward } from "../movement.js";

// 切换阶段：清计时；进入齐射时重置射击计时；进入炮雨立刻撒一轮。
export function enterPhase(e, name, ctx) {
  const b = e.boss;
  b.phase = name;
  b.t = 0;
  if (name === "volley") b.volley = 0;
  if (name === "rain") bossRain(e, ctx);
}

// 推进当前阶段；返回本帧 Boss 是否在移动（决定车头朝速度还是朝玩家）。
export function updatePhase(e, dt, ctx, dx, dz, dist) {
  const def = e.def;
  const b = e.boss;
  let moving = false;
  if (b.phase === "volley") {
    if (dist > 15) {
      moveToward(e, ctx.player.pos.x, ctx.player.pos.z, def.speed, dt, 3, ctx);
      moving = true;
    } else {
      moveToward(e, e.x, e.z, 0, dt, 6, ctx);
    }
    b.volley -= dt;
    if (b.volley <= 0) {
      b.volley += def.volley.interval;
      bossVolley(e, ctx);
    }
    if (b.t >= def.volley.duration) enterPhase(e, "pause1", ctx);
  } else if (b.phase === "pause1" || b.phase === "pause2" || b.phase === "pause3") {
    moveToward(e, e.x, e.z, 0, dt, 6, ctx);
    if (b.t >= def.pause) {
      if (b.phase === "pause1") enterPhase(e, "warn", ctx);
      else if (b.phase === "pause2") enterPhase(e, "rain", ctx);
      else enterPhase(e, "volley", ctx);
    }
  } else if (b.phase === "warn") {
    moveToward(e, e.x, e.z, 0, dt, 6, ctx);
    b.dx = dx / dist;
    b.dz = dz / dist;
    if (b.t >= def.charge.warn) {
      b.hit = false;
      enterPhase(e, "charge", ctx);
      ctx.sfx("bossCharge");
    }
  } else if (b.phase === "charge") {
    e.x += b.dx * def.charge.speed * dt;
    e.z += b.dz * def.charge.speed * dt;
    // 撞毁沿途的可破坏道具
    const world = ctx.world;
    const alive = world.alive;
    for (let i = alive.length - 1; i >= 0; i--) {
      const o = alive[i];
      if (o.indestructible || Math.hypot(o.x - e.x, o.z - e.z) >= e.r + o.r) continue;
      if (o.kind === "barrel") {
        world.damageProp(o);
        ctx.barrelBlast(o.x, o.z);
      } else if (world.damageProp(o)) {
        ctx.vfx.burst({ x: o.x, y: 0.4, z: o.z }, 0.6);
      }
    }
    if (b.t >= def.charge.duration) enterPhase(e, "pause2", ctx);
  } else if (b.phase === "rain") {
    moveToward(e, e.x, e.z, 0, dt, 6, ctx);
    if (b.t >= def.rain.duration) enterPhase(e, "pause3", ctx);
  }
  return moving;
}

function bossVolley(e, ctx) {
  const def = e.def.volley;
  const p = ctx.player.pos;
  const base = Math.atan2(p.x - e.x, p.z - e.z);
  const d = Math.hypot(p.x - e.x, p.z - e.z);
  for (let k = 0; k < def.count; k++) {
    const a = base + (k - (def.count - 1) / 2) * def.spread;
    const from = ctx.muzzle(e, k);
    const dir = { x: Math.sin(a), y: 0, z: Math.cos(a) };
    ctx.fireBullet(
      from,
      { x: e.x + dir.x * d, y: 1.2, z: e.z + dir.z * d },
      def.shellSpeed, def.damage * e.dmgMul, def.blastRadius, "ap", 140, "boss"
    );
    ctx.muzzleFlash(from, dir, 1.3);
  }
  ctx.sfx("bossShot");
}

function bossRain(e, ctx) {
  const def = e.def.rain;
  const p = ctx.player.pos;
  const lim = CFG.arena.radius - 2;
  for (let k = 0; k < def.count; k++) {
    const a = Math.random() * Math.PI * 2;
    const rr = k === 0 ? 0 : Math.sqrt(Math.random()) * def.scatter;
    let tx = p.x + Math.cos(a) * rr;
    let tz = p.z + Math.sin(a) * rr;
    const r = Math.hypot(tx, tz);
    if (r > lim) {
      tx *= lim / r;
      tz *= lim / r;
    }
    ctx.fireMortar({ x: e.x, y: 4.2, z: e.z }, tx, tz, def.flight, def.blastRadius, def.damage * e.dmgMul);
  }
  ctx.sfx("mortar");
}
