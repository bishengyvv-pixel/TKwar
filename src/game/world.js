// 场地：障碍物查询、圆形碰撞分离、射线检测与可摧毁道具。
import { CFG } from "../config.js";
import { resolveCircles, clampToArena, segmentCircleT } from "../core/math.js";

export class World {
  constructor(env) {
    this.env = env;
    this.obstacles = env.obstacles;
    this.alive = [];
    this.rebuild();
  }

  rebuild() {
    this.alive = this.obstacles.filter((o) => o.alive);
  }

  // 把半径 r 的圆推出所有存活障碍，并夹在场地内
  resolve(pos, r) {
    resolveCircles(pos, r, this.alive);
    clampToArena(pos, r, CFG.arena.radius);
    return pos;
  }

  // 线段上最近的障碍；rocksOnly 只看岩石；yAt(t) 给出炮弹在该处的高度，
  // 高于障碍顶面（o.top）时直接越过。
  raycast(ax, az, bx, bz, radius = 0, rocksOnly = false, yAt = null) {
    let best = null;
    let bt = 2;
    for (let i = 0; i < this.alive.length; i++) {
      const o = this.alive[i];
      if (rocksOnly && o.kind !== "rock") continue;
      const t = segmentCircleT(ax, az, bx, bz, o.x, o.z, o.r + radius);
      if (t < 0 || t >= bt) continue;
      if (yAt && o.top !== undefined && yAt(t) > o.top) continue;
      bt = t;
      best = o;
    }
    return best ? { obstacle: best, t: bt } : null;
  }

  segmentBlocked(ax, az, bx, bz) {
    return this.raycast(ax, az, bx, bz, 0, true) !== null;
  }

  // 摧毁可破坏道具；岩石返回 false
  damageProp(o) {
    if (!this.env.destroyProp(o)) return false;
    this.alive = this.alive.filter((x) => x !== o);
    return true;
  }

  resetProps() {
    this.env.resetProps();
    this.rebuild();
  }
}
