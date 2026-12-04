// 纯格式化工具，不碰 DOM，方便在 node 里单测。
export function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function formatInt(n) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
