// 致命错误面板：WebGL 不可用 / 启动失败 / 上下文丢失时显示。
export const NO_WEBGL =
  "当前浏览器不支持 WebGL，无法运行《沙海炮火》。请换用较新的 Chrome、Edge 或 Firefox，并确认已开启硬件加速。";
export const LOST = "图形上下文丢失，正在等待浏览器恢复…";

export function showFatal(msg) {
  const box = document.getElementById("fatal");
  const text = document.getElementById("fatal-msg");
  if (text) text.textContent = msg;
  if (box) box.classList.remove("hidden");
}

export function hideFatal() {
  const box = document.getElementById("fatal");
  if (box) box.classList.add("hidden");
}
