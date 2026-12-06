// 武器计时与开火闸门：主炮装填、机枪射速与弹链。
// 纯逻辑：不碰 Three.js，开火动作由调用方以回调注入。
import { CFG } from "../../config.js";

const MG = CFG.mg;

export class Weapons {
  constructor() {
    this.reset();
  }

  reset() {
    this.reload = 0;
    this.mgTimer = 0;
    // 弹链：打空后进入换弹，换弹期间机枪不能开火
    this.mgAmmo = MG.ammo;
    this.mgAmmoMax = MG.ammo;
    this.mgReload = 0;
  }

  get mgReloading() {
    return this.mgReload > 0;
  }

  // 换弹进度：0 刚开始，1 完成
  get mgReloadProgress() {
    return this.mgReload > 0 ? 1 - this.mgReload / MG.reload : 1;
  }

  tick(dt) {
    if (this.reload > 0) this.reload -= dt;
    if (this.mgTimer > 0) this.mgTimer -= dt;
    if (this.mgReload > 0) {
      this.mgReload -= dt;
      if (this.mgReload <= 0) {
        this.mgReload = 0;
        this.mgAmmo = this.mgAmmoMax;
      }
    }
  }

  // 按下事件即使在同一帧内已抬起也算一次开火，快速点击不会漏
  fire(stats, input, actions) {
    let fired = false;
    if ((input.mouse.left || input.clicked.left) && this.reload <= 0) {
      this.reload = stats.reload;
      actions.cannon();
      fired = true;
    }
    const wantMg = input.mouse.right || input.clicked.right || input.down("Space");
    if (wantMg && this.mgTimer <= 0 && this.mgReload <= 0 && this.mgAmmo >= 2) {
      this.mgTimer = 1 / stats.mgRate;
      // 一次扣扳机两挺齐射：同轴 + 防空，各打一发
      this.mgAmmo -= 2;
      if (this.mgAmmo <= 0) this.mgReload = MG.reload;
      actions.mg();
      fired = true;
    }
    return fired;
  }
}
