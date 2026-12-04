// 武器计时与开火闸门：主炮装填、机枪射速。
// 纯逻辑：不碰 Three.js，开火动作由调用方以回调注入。
export class Weapons {
  constructor() {
    this.reset();
  }

  reset() {
    this.reload = 0;
    this.mgTimer = 0;
  }

  tick(dt) {
    if (this.reload > 0) this.reload -= dt;
    if (this.mgTimer > 0) this.mgTimer -= dt;
  }

  // 按下事件即使在同一帧内已抬起也算一次开火，快速点击不会漏
  fire(stats, input, actions) {
    let fired = false;
    if ((input.mouse.left || input.clicked.left) && this.reload <= 0) {
      this.reload = stats.reload;
      actions.cannon();
      fired = true;
    }
    if ((input.mouse.right || input.clicked.right || input.down("Space")) && this.mgTimer <= 0) {
      this.mgTimer = 1 / stats.mgRate;
      actions.mg();
      fired = true;
    }
    return fired;
  }
}
