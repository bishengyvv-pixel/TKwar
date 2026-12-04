// 输入 → 车体控制量。纯函数：喂个假 input 就能测。
export function readControls(input, alive) {
  if (!alive) return { throttle: 0, steer: 0 };
  return {
    throttle: (input.down("KeyW") ? 1 : 0) - (input.down("KeyS") ? 1 : 0),
    steer: (input.down("KeyA") ? 1 : 0) - (input.down("KeyD") ? 1 : 0)
  };
}
