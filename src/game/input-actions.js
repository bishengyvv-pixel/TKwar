// 键盘动作：静音 / 全屏 / 暂停恢复 / 升级快捷键 / 开始与重开。
// 只读 input 与状态，改状态一律走 state-machine 或 Game 上的方法。
export function handleKeys(game) {
  const inp = game.input;
  if (inp.pressed("KeyM")) toggleMute(game);
  if (inp.pressed("KeyF")) toggleFullscreen();
  if (inp.pressed("Escape") || inp.pressed("KeyP")) {
    if (game.state === "PLAYING") game.pause();
    // 刚因退出指针锁定而暂停时，同一下 Esc 不再立刻恢复
    else if (game.state === "PAUSED" && performance.now() - game.pauseAt > 250) game.resume();
  }
  if (game.state === "PLAYING") {
    // 2 切同轴机枪、3 切防空机枪（共用一条弹链，各自开火）
    if (inp.pressed("Digit2") || inp.pressed("Numpad2")) {
      game.player.setMgMode("coax");
      game.hud.toast("同轴机枪");
    }
    if (inp.pressed("Digit3") || inp.pressed("Numpad3")) {
      game.player.setMgMode("aa");
      game.hud.toast("防空机枪");
    }
  }
  if (game.state === "UPGRADE") {
    for (let i = 0; i < 3; i++) {
      if (inp.pressed("Digit" + (i + 1)) || inp.pressed("Numpad" + (i + 1))) {
        const id = game.choices[i];
        if (id) game.chooseUpgrade(id);
      }
    }
  } else if (game.state === "TITLE" || game.state === "GAMEOVER") {
    if (inp.pressed("Enter")) game.startGame();
  }
}

export function toggleMute(game) {
  game.save.muted = !game.save.muted;
  game.audio.setMuted(game.save.muted);
  game.writeSave();
  game.hud.toast(game.save.muted ? "已静音" : "声音开启");
}

export function toggleFullscreen() {
  try {
    if (document.fullscreenElement) {
      const r = document.exitFullscreen();
      if (r && r.catch) r.catch(() => {});
    } else {
      const r = document.documentElement.requestFullscreen();
      if (r && r.catch) r.catch(() => {});
    }
  } catch (e) {
    // 浏览器不支持全屏时忽略
  }
}
