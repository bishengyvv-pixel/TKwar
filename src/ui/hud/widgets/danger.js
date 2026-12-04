// 受伤红闪与低装甲红边：取"受伤衰减值"和"低血脉冲"中的较大者。
export function createDangerWidget(el, state) {
  let last = -1;
  return {
    update(model) {
      let danger = state.hurt;
      if (model.lowHp) danger = Math.max(danger, 0.42 + 0.2 * Math.sin(performance.now() * 0.008));
      const v = Math.round(danger * 100) / 100;
      if (v !== last) {
        last = v;
        el.danger.style.opacity = String(v);
      }
    }
  };
}
