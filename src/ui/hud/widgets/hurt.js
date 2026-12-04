// 受伤方向指示：4 个弧形槽位轮流显示伤害来源方向，随镜头朝向旋转。
const TAU = Math.PI * 2;

export function createHurtWidget(el, state) {
  const arcs = [];
  for (let i = 0; i < 4; i++) {
    const node = document.createElement("div");
    node.className = "hurt-arc";
    el.hurtLayer.appendChild(node);
    arcs.push({ node, t: 0, x: 0, z: 0, on: false });
  }

  return {
    add(sx, sz) {
      state.hurt = Math.min(1, state.hurt + 0.6);
      let slot = arcs[0];
      for (let i = 0; i < arcs.length; i++) if (arcs[i].t < slot.t) slot = arcs[i];
      slot.t = 1.1;
      slot.x = sx;
      slot.z = sz;
    },
    update(model, dt) {
      state.hurt = Math.max(0, state.hurt - dt * 2.2);
      const p = model.field;
      for (let i = 0; i < arcs.length; i++) {
        const a = arcs[i];
        if (a.t <= 0) {
          if (a.on) {
            a.on = false;
            a.node.style.opacity = "0";
          }
          continue;
        }
        a.t -= dt;
        const ang = Math.atan2(a.x - p.x, a.z - p.z) - p.yaw;
        a.node.style.transform = "rotate(" + (-ang).toFixed(3) + "rad)";
        a.node.style.opacity = String(Math.max(0, Math.min(1, a.t / 0.6)).toFixed(2));
        a.on = true;
      }
    }
  };
}

export { TAU };
