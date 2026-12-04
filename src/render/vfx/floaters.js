// 飘字：DOM 元素池，按世界坐标投影到屏幕。
import { _v } from "./layer.js";

const FLOAT_MAX = 24;
const rand = (a, b) => a + Math.random() * (b - a);

export class Floaters {
  constructor() {
    let box = document.getElementById("floaters");
    if (!box) {
      box = document.createElement("div");
      box.id = "floaters";
      document.body.appendChild(box);
    }
    this.box = box;
    this.list = [];
    for (let i = 0; i < FLOAT_MAX; i++) {
      const el = document.createElement("div");
      el.className = "floater";
      el.style.display = "none";
      box.appendChild(el);
      this.list.push({ el, on: false, x: 0, y: 0, z: 0, age: 0, ttl: 1, cls: "" });
    }
    this.next = 0;
  }

  // kind 决定样式（dmg / big / heal / score / info / hurt）
  float(pos, text, kind = "dmg") {
    const f = this.list[this.next];
    this.next = (this.next + 1) % FLOAT_MAX;
    f.on = true;
    f.x = pos.x + rand(-0.4, 0.4);
    f.y = (pos.y || 0) + 1.6;
    f.z = pos.z + rand(-0.4, 0.4);
    f.age = 0;
    f.ttl = kind === "score" ? 1.1 : 0.85;
    f.cls = kind;
    f.el.className = "floater " + kind;
    f.el.textContent = text;
    f.el.style.display = "block";
  }

  update(dt, camera) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let i = 0; i < FLOAT_MAX; i++) {
      const f = this.list[i];
      if (!f.on) continue;
      f.age += dt;
      if (f.age >= f.ttl) {
        f.on = false;
        f.el.style.display = "none";
        continue;
      }
      const t = f.age / f.ttl;
      _v.set(f.x, f.y + t * 2.2, f.z).project(camera);
      if (_v.z > 1 || _v.z < -1) {
        f.el.style.opacity = "0";
        continue;
      }
      const sx = (_v.x * 0.5 + 0.5) * w;
      const sy = (0.5 - _v.y * 0.5) * h;
      const pop = t < 0.15 ? 0.6 + (t / 0.15) * 0.6 : 1.2 - Math.min(1, (t - 0.15) / 0.2) * 0.2;
      f.el.style.transform = "translate(-50%, -50%) translate(" + sx.toFixed(1) + "px, " + sy.toFixed(1) + "px) scale(" + pop.toFixed(3) + ")";
      f.el.style.opacity = t > 0.6 ? ((1 - t) / 0.4).toFixed(3) : "1";
    }
  }

  clear() {
    for (const f of this.list) {
      f.on = false;
      f.el.style.display = "none";
    }
  }
}
