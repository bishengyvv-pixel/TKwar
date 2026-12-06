// 车体运动状态：位置、朝向、速度、炮塔角、击退与履带里程。
// 纯数值逻辑（只依赖 config / core），不引用 Three.js，也不碰 DOM。
import { CFG } from "../../config.js";
import { clamp, damp, rotateToward, wrapAngle, angleDelta } from "../../core/math.js";

const P = CFG.player;
const A = CFG.aa;

export class Drive {
  constructor() {
    this.pos = { x: 0, z: 0 };
    this.aim = { x: 0, y: P.aimPlaneY, z: 12 };
    this.reset();
  }

  reset() {
    this.pos.x = 0;
    this.pos.z = 0;
    this.heading = 0;
    this.turretYaw = 0;
    this.gunPitch = 0;
    // 防空枪架：世界偏航（独立跟随鼠标）+ 相对炮塔的偏航 + 俯仰
    this.mgWorldYaw = 0;
    this.mgYaw = 0;
    this.mgPitch = 0;
    this.speed = 0;
    this.dist = 0;
    this.kx = 0;
    this.kz = 0;
    this.aim.x = 0;
    this.aim.y = P.aimPlaneY;
    this.aim.z = 12;
  }

  get radius() {
    return P.radius;
  }

  // 被击退：沿 (dx, dz) 方向获得速度 v
  knock(dx, dz, v) {
    this.kx += dx * v;
    this.kz += dz * v;
  }

  // 前进一帧车体。返回 maxF（给车身姿态计算用）。
  step(dt, controls, stats, world) {
    const thr = controls.throttle;
    const steer = controls.steer;
    const maxF = P.maxSpeed * stats.speedMul;
    const target = thr > 0 ? maxF : thr < 0 ? -P.maxReverse * stats.speedMul : 0;

    // 松油门按加速率滑行，只有反向踩才用制动力
    const sameDir = this.speed === 0 || Math.sign(target) === Math.sign(this.speed);
    const accel = P.accel * (stats.accelMul || 1);
    const rate = thr !== 0 && sameDir ? accel : thr === 0 ? accel : P.brake;
    if (this.speed < target) this.speed = Math.min(target, this.speed + rate * dt);
    else if (this.speed > target) this.speed = Math.max(target, this.speed - rate * dt);

    const high = Math.abs(this.speed) > maxF * 0.6;
    const turn = P.turnRate * stats.turnMul * (high ? P.turnHighSpeed : 1);
    const prevHeading = this.heading;
    this.heading = wrapAngle(this.heading + steer * turn * dt * (this.speed < -0.1 ? -1 : 1));
    // 炮塔坐在车体上：车体转向会带着炮塔一起偏（比例见 CFG.player.turretDrag），
    // 随后 aimTurret() 再按 turretRate 把它修回瞄准方向 —— 转向时炮塔先被车身带走、再追回来。
    // 偏差到 turretLagMax 就不再继续拖，避免长按转向键把炮塔甩到车后。
    const drag = angleDelta(prevHeading, this.heading);
    if (drag !== 0) {
      const next = wrapAngle(this.turretYaw + drag * P.turretDrag);
      const dx = this.aim.x - this.pos.x;
      const dz = this.aim.z - this.pos.z;
      let capped = false;
      if (Math.hypot(dx, dz) > 2) {
        const want = Math.atan2(dx, dz);
        const errNow = Math.abs(wrapAngle(want - this.turretYaw));
        const errNext = Math.abs(wrapAngle(want - next));
        capped = errNext > P.turretLagMax && errNext > errNow;
      }
      if (!capped) this.turretYaw = next;
    }

    const px = this.pos.x;
    const pz = this.pos.z;
    const stepLen = this.speed * dt;
    this.pos.x += Math.sin(this.heading) * stepLen + this.kx * dt;
    this.pos.z += Math.cos(this.heading) * stepLen + this.kz * dt;
    const kd = Math.exp(-6 * dt);
    this.kx *= kd;
    this.kz *= kd;

    world.resolve(this.pos, P.radius);
    const moved = Math.hypot(this.pos.x - px, this.pos.z - pz);
    // 撞墙：实际位移远小于预期时快速泄掉速度
    if (Math.abs(stepLen) > 1e-5 && moved < Math.abs(stepLen) * 0.35) this.speed *= Math.exp(-10 * dt);
    this.dist += Math.sign(this.speed) * moved;
    return maxF;
  }

  // 屏幕中心准星 → 3D 瞄准点 → 炮塔偏航 + 炮管俯仰
  aimTurret(dt, camera, ndcX, ndcY, stats) {
    if (!camera.screenAim(ndcX, ndcY, this.aim)) return;
    const dx = this.aim.x - this.pos.x;
    const dz = this.aim.z - this.pos.z;
    const horiz = Math.hypot(dx, dz);
    if (horiz > 1) {
      this.turretYaw = rotateToward(this.turretYaw, Math.atan2(dx, dz), P.turretRate * stats.traverseMul * dt);
    }
    // 贴脸时 atan2 剧烈跳变，把俯仰拉回 0
    let want = 0;
    if (horiz >= 3) want = clamp(Math.atan2(this.aim.y - P.muzzleY, horiz), P.elevMin, P.elevMax);
    const step = P.elevRate * dt;
    const diff = want - this.gunPitch;
    this.gunPitch += Math.abs(diff) <= step ? diff : Math.sign(diff) * step;
  }

  // 防空枪架：独立跟踪鼠标（100°/s 偏航、80°/s 俯仰），相对炮塔的偏航每帧由世界角反算。
  // 枪架挂在炮塔上，所以炮塔被车体拖动、或炮塔环损坏卡住，枪架都能自己跟满一圈。
  aimMount(dt, camera, ndcX, ndcY) {
    if (!camera.screenAim(ndcX, ndcY, this.aim)) return;
    const dx = this.aim.x - this.pos.x;
    const dz = this.aim.z - this.pos.z;
    const horiz = Math.hypot(dx, dz);
    if (horiz > 1) {
      this.mgWorldYaw = rotateToward(this.mgWorldYaw, Math.atan2(dx, dz), A.yawRate * dt);
    }
    let want = 0;
    if (horiz >= 3) want = clamp(Math.atan2(this.aim.y - A.mountY, horiz), A.pitchMin, A.pitchMax);
    const step = A.pitchRate * dt;
    const diff = want - this.mgPitch;
    this.mgPitch += Math.abs(diff) <= step ? diff : Math.sign(diff) * step;
    this.mgYaw = wrapAngle(this.mgWorldYaw - this.turretYaw);
  }

  // 标题界面：不接受输入，只缓慢巡视
  coast(dt) {
    this.speed = damp(this.speed, 0, 6, dt);
    this.turretYaw = wrapAngle(this.turretYaw + dt * 0.35);
  }
}
