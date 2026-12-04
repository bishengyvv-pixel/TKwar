// 数学与碰撞工具。纯函数，不依赖 Three.js。
export const TAU = Math.PI * 2;

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));

export function wrapAngle(a) {
  if (a > Math.PI) return a - TAU;
  if (a < -Math.PI) return a + TAU;
  return a;
}

// 最短有符号弧差，范围 (−π, π]
export function angleDelta(from, to) {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  else if (d < -Math.PI) d += TAU;
  return d;
}

export function rotateToward(current, target, maxStep) {
  const d = angleDelta(current, target);
  if (Math.abs(d) <= maxStep) return wrapAngle(target);
  return wrapAngle(current + Math.sign(d) * maxStep);
}

export function dampAngle(a, b, lambda, dt) {
  return wrapAngle(a + angleDelta(a, b) * (1 - Math.exp(-lambda * dt)));
}

// 线段与圆是否相交（扫掠判定）
export function segmentCircleHit(ax, az, bx, bz, cx, cz, r) {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  let t = len2 > 0 ? ((cx - ax) * dx + (cz - az) * dz) / len2 : 0;
  t = clamp(t, 0, 1);
  const px = ax + dx * t - cx;
  const pz = az + dz * t - cz;
  return px * px + pz * pz <= r * r;
}

// 线段上离圆心最近的点的参数 t（0..1）
export function segmentCircleT(ax, az, bx, bz, cx, cz, r) {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  let t = len2 > 0 ? ((cx - ax) * dx + (cz - az) * dz) / len2 : 0;
  t = clamp(t, 0, 1);
  const px = ax + dx * t - cx;
  const pz = az + dz * t - cz;
  return px * px + pz * pz <= r * r ? t : -1;
}

// 把 pos 推出所有圆（两遍迭代），原地修改
export function resolveCircles(pos, r, circles) {
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < circles.length; i++) {
      const c = circles[i];
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const min = r + c.r;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2);
      if (d < 1e-6) {
        pos.x = c.x + min;
        continue;
      }
      const k = min / d;
      pos.x = c.x + dx * k;
      pos.z = c.z + dz * k;
    }
  }
  return pos;
}

export function clampToArena(pos, r, arenaR) {
  const max = arenaR - r;
  const d2 = pos.x * pos.x + pos.z * pos.z;
  if (d2 <= max * max) return pos;
  const d = Math.sqrt(d2);
  pos.x *= max / d;
  pos.z *= max / d;
  return pos;
}
