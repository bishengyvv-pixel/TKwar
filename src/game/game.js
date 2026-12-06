// Game：组合根与主循环。装配看 composition.js，状态切换看 state-machine.js，
// 波次阶段看 wave-phase.js，键位动作看 input-actions.js，受伤表现看 player-damage.js。
import { CFG } from "../config.js";
import { createParts, bindWindowEvents } from "./composition.js";
import { toTitle, startGame, openUpgrade, chooseUpgrade, pause, resume, gameOver } from "./state-machine.js";
import { beginWave, updatePhase, waveCleared } from "./wave-phase.js";
import { captureState, debugSpawn, debugSetWave, debugSetHp } from "./debug.js";
import { handleKeys, toggleMute, toggleFullscreen } from "./input-actions.js";
import { hurtPlayer, onPlayerDeath, lowHpTick } from "./player-damage.js";
import { writeSave } from "./storage.js";

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    // 靶场模式（?range）：不刷波次、敌人冻结，见 dev/range.js
    this.rangeMode = false;
    createParts(this, canvas);
    bindWindowEvents(this, canvas);
    // 玩家阵亡是一次性事件：受伤处只广播，表现与状态在这里接
    this.bus.on("player:died", () => this.onPlayerDeath());
    this.toTitle();
    this._frame = (now) => this.frame(now);
    requestAnimationFrame(this._frame);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.resize(w / h);
  }

  sfx(name) {
    if (this.audio) this.audio.play(name);
  }

  writeSave() {
    writeSave(this.storage, this.save);
  }

  // ---------- 状态切换（实现见 state-machine.js） ----------

  toTitle() { toTitle(this); }

  startGame() { startGame(this); }

  beginWave(n) { beginWave(this, n); }

  _updatePhase(real, dt) { updatePhase(this, real, dt); }

  _waveCleared() { waveCleared(this); }

  _openUpgrade() { openUpgrade(this); }

  chooseUpgrade(id) { return chooseUpgrade(this, id); }

  pause() { pause(this); }

  resume() { resume(this); }

  gameOver() { gameOver(this); }

  _gameOver() { gameOver(this); }

  // ---------- 键位与受伤（实现见 input-actions.js / player-damage.js） ----------

  _keys() { handleKeys(this); }

  toggleMute() { toggleMute(this); }

  toggleFullscreen() { toggleFullscreen(); }

  hurtPlayer(amount, sx, sz, opts) { return hurtPlayer(this, amount, sx, sz, opts); }

  onPlayerDeath() { onPlayerDeath(this); }

  _lowHp(real) { lowHpTick(this, real); }

  // ---------- 主循环 ----------

  frame(now) {
    requestAnimationFrame(this._frame);
    if (this.contextLost) return;
    const real = Math.min((now - this.last) / 1000, CFG.time.maxDt);
    this.last = now;
    // 测试台自己管键盘（Esc 退出、B/R/F2/1–9），不进正式玩法按键
    if (!this.benchMode) this._keys();

    if (this.state === "PLAYING" && !this.benchMode) {
      this._updatePhase(real, real * this.timeScale);
    }
    const playing = this.state === "PLAYING";
    if (playing) {
      const dt = real * this.timeScale;
      if (this.benchMode) {
        // 受击测试台：车固定、相机由测试台驱动（16-hitlab.md §9）
        this.bench.update(real);
      } else {
        this.camera.applyLook(this.input.lookDX, this.input.lookDY);
        this.player.update(dt, this.input, this.world);
      }
      if (!this.rangeMode) this.enemies.update(dt);
      this.projectiles.update(dt);
      this.pickups.update(dt);
      this.score.update(dt);
      this._lowHp(real);
    } else if (this.state === "TITLE") {
      this.player.idle(real);
    }

    // 暂停、升级、结算时模拟冻结
    const anim = playing || this.state === "TITLE" ? real : 0;
    const engineOn = playing && this.player.alive;
    const steer = this.player.controls ? this.player.controls.steer : 0;
    this.audio.setEngine(engineOn ? Math.abs(this.player.speed) / CFG.player.maxSpeed : 0, engineOn, engineOn ? steer : 0);
    this.vfx.update(anim, this.camera.camera);
    this.wrecks.update(anim);
    if (this.state === "TITLE") this.camera.orbit(real, this.player);
    else if (playing && !this.benchMode) {
      // Z 切换近机位：按一次切过去，再按一次回来
      if (this.input.pressed("KeyZ")) this.camera.toggleNear();
      this.camera.setNear(this.camera.nearMode ? 1 : 0);
      this.camera.update(real, this.player);
      this.vfx.nearScale = 1 + (CFG.camera.nearFlash - 1) * this.camera.near;
      this.audio.nearAmount = this.camera.near;
    }
    this.env.setShadowCenter(this.player.model.root.position);
    this.env.update(anim, this.camera.camera);
    this.hud.update(anim);
    this.renderer.render(this.scene, this.camera.camera);
    this.input.endFrame();
  }

  // ---------- 调试 ----------

  state_() { return captureState(this); }

  debugSpawn(type, dist, side) { return debugSpawn(this, type, dist, side); }

  debugSetWave(n) { debugSetWave(this, n); }

  debugSetHp(n) { debugSetHp(this, n); }
}
