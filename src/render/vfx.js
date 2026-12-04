// 特效：粒子（烟尘球、火花、冲击波环、碎片）、贴花（履带印、弹坑）与飘字。
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PALETTE, toonMat, glowMat, decalMat, instancedWithOutline, flat } from "./toon.js";

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _v = new THREE.Vector3();
const _z = new THREE.Vector3(0, 0, 1);
const _d = new THREE.Vector3();
const rand = (a, b) => a + Math.random() * (b - a);

function makeItem() {
  return {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    age: 0, ttl: 1, s0: 1, s1: 1, squash: 1, gy: 0, drag: 0,
    ry: 0, spin: 0, stretch: 0, shrink: true, bounce: false,
    r: 1, g: 1, b: 1
  };
}

// 一类粒子：InstancedMesh（可带共享矩阵的描边实例），用对象数组存状态，交换删除
class Layer {
  constructor(geo, material, max, outlineT = 0) {
    this.max = max;
    this.n = 0;
    this.items = [];
    for (let i = 0; i < max; i++) this.items.push(makeItem());
    if (outlineT > 0) {
      const pair = instancedWithOutline(geo, material, max, outlineT);
      this.main = pair.main;
      this.outline = pair.outline;
    } else {
      this.main = new THREE.InstancedMesh(geo, material, max);
      this.outline = null;
    }
    this.main.frustumCulled = false;
    this.main.castShadow = false;
    this.main.receiveShadow = false;
    this.main.count = 0;
    this.main.setColorAt(0, _c.setRGB(1, 1, 1));
    if (this.outline) {
      this.outline.frustumCulled = false;
      this.outline.count = 0;
    }
  }

  addTo(parent) {
    parent.add(this.main);
    if (this.outline) parent.add(this.outline);
    return this;
  }

  spawn(hex) {
    if (this.n >= this.max) return null;
    const p = this.items[this.n++];
    p.age = 0;
    p.shrink = true;
    p.bounce = false;
    p.stretch = 0;
    p.squash = 1;
    p.gy = 0;
    p.drag = 0;
    p.spin = 0;
    p.ry = 0;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    _c.setHex(hex);
    p.r = _c.r;
    p.g = _c.g;
    p.b = _c.b;
    return p;
  }

  update(dt) {
    let i = 0;
    while (i < this.n) {
      const p = this.items[i];
      p.age += dt;
      if (p.age >= p.ttl) {
        const last = this.items[this.n - 1];
        this.items[this.n - 1] = p;
        this.items[i] = last;
        this.n--;
        continue;
      }
      const t = p.age / p.ttl;
      if (p.gy) p.vy -= p.gy * dt;
      if (p.drag) {
        const k = Math.exp(-p.drag * dt);
        p.vx *= k;
        p.vy *= k;
        p.vz *= k;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.bounce && p.y < 0.08) {
        p.y = 0.08;
        p.vy = -p.vy * 0.35;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
      let s = p.s0 + (p.s1 - p.s0) * Math.min(1, t / 0.6);
      if (p.shrink && t > 0.7) s *= (1 - t) / 0.3;
      if (p.stretch > 0) {
        _d.set(p.vx, p.vy, p.vz);
        const sp = _d.length();
        if (sp > 1e-4) {
          _d.multiplyScalar(1 / sp);
          _q.setFromUnitVectors(_z, _d);
        } else {
          _q.identity();
        }
        _s.set(s, s, Math.max(s, sp * p.stretch));
      } else {
        p.ry += p.spin * dt;
        _e.set(0, p.ry, 0);
        _q.setFromEuler(_e);
        _s.set(s, s * p.squash, s);
      }
      _p.set(p.x, p.y, p.z);
      this.main.setMatrixAt(i, _m.compose(_p, _q, _s));
      this.main.setColorAt(i, _c.setRGB(p.r, p.g, p.b));
      i++;
    }
    this.main.count = this.n;
    this.main.instanceMatrix.needsUpdate = true;
    if (this.main.instanceColor) this.main.instanceColor.needsUpdate = true;
    if (this.outline) this.outline.count = this.n;
  }

  clear() {
    this.n = 0;
    this.main.count = 0;
    if (this.outline) this.outline.count = 0;
  }
}

// 贴花：环形覆盖最旧的实例
class Decals {
  constructor(geo, material, max) {
    this.max = max;
    this.next = 0;
    this.used = 0;
    this.mesh = new THREE.InstancedMesh(geo, material, max);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.count = 0;
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < max; i++) this.mesh.setMatrixAt(i, _m);
  }

  put(x, y, z, ry, sx, sz) {
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    if (this.used < this.max) this.used++;
    _e.set(0, ry, 0);
    _q.setFromEuler(_e);
    _p.set(x, y, z);
    _s.set(sx, 1, sz);
    this.mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
    this.mesh.count = this.used;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    this.next = 0;
    this.used = 0;
    this.mesh.count = 0;
  }
}

const FLOAT_MAX = 24;

export class Vfx {
  constructor(scene) {
    this.scene = scene;
    const F = PALETTE.fx;
    // 爆炸色块带描边；烟与尘土不带描边，读起来更轻
    const ico = flat(new THREE.IcosahedronGeometry(1, 1));
    this.fire = new Layer(ico, toonMat(0xffffff), 120, 0.05).addTo(scene);
    this.smoke = new Layer(ico, toonMat(0xffffff), 160).addTo(scene);
    this.flash = new Layer(new THREE.SphereGeometry(1, 10, 8), glowMat(0xffffff), 48).addTo(scene);
    this.sparks = new Layer(new THREE.BoxGeometry(1, 1, 1), glowMat(0xffffff), 260).addTo(scene);
    this.chunks = new Layer(new THREE.BoxGeometry(1, 1, 1), toonMat(0xffffff), 160, 0.035).addTo(scene);
    const ringGeo = new THREE.RingGeometry(0.8, 1, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this.rings = new Layer(ringGeo, glowMat(0xffffff), 40).addTo(scene);

    // 履带印：两条并排的短带
    const strip = new THREE.PlaneGeometry(0.5, 0.75);
    strip.rotateX(-Math.PI / 2);
    const marks = mergeGeometries([
      strip.clone().translate(0.98, 0, 0),
      strip.clone().translate(-0.98, 0, 0)
    ], false);
    this.tracks = new Decals(marks, decalMat(F.track), 120);
    const pit = new THREE.CircleGeometry(1, 9);
    pit.rotateX(-Math.PI / 2);
    this.scorch = new Decals(pit, decalMat(F.scorch), 120);
    scene.add(this.tracks.mesh, this.scorch.mesh);

    // 飘字：DOM 元素池
    let box = document.getElementById("floaters");
    if (!box) {
      box = document.createElement("div");
      box.id = "floaters";
      document.body.appendChild(box);
    }
    this.floatBox = box;
    this.floaters = [];
    for (let i = 0; i < FLOAT_MAX; i++) {
      const el = document.createElement("div");
      el.className = "floater";
      el.style.display = "none";
      box.appendChild(el);
      this.floaters.push({ el, on: false, x: 0, y: 0, z: 0, age: 0, ttl: 1, cls: "" });
    }
    this.floatNext = 0;
  }

  // ---- 基础发射 ----

  _puff(hex, x, y, z, vx, vy, vz, s0, s1, ttl, drag = 0, squash = 1, soft = false) {
    const p = (soft ? this.smoke : this.fire).spawn(hex);
    if (!p) return;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.s0 = s0; p.s1 = s1; p.ttl = ttl; p.drag = drag; p.squash = squash;
    p.ry = rand(0, 6.28);
  }

  _spark(hex, x, y, z, vx, vy, vz, size, ttl, g = 0, stretch = 0.03) {
    const p = this.sparks.spawn(hex);
    if (!p) return;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.s0 = size; p.s1 = size * 0.4; p.ttl = ttl; p.gy = g; p.stretch = stretch;
  }

  _chunk(hex, x, y, z, vx, vy, vz, size, ttl) {
    const p = this.chunks.spawn(hex);
    if (!p) return;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.s0 = size; p.s1 = size; p.ttl = ttl; p.gy = 28; p.bounce = true;
    p.spin = rand(-12, 12);
    p.ry = rand(0, 6.28);
  }

  _ring(hex, x, y, z, s0, s1, ttl) {
    const p = this.rings.spawn(hex);
    if (!p) return;
    p.x = x; p.y = y; p.z = z;
    p.s0 = s0; p.s1 = s1; p.ttl = ttl; p.shrink = false;
  }

  _flash(hex, x, y, z, s0, s1, ttl) {
    const p = this.flash.spawn(hex);
    if (!p) return;
    p.x = x; p.y = y; p.z = z;
    p.s0 = s0; p.s1 = s1; p.ttl = ttl;
  }

  // ---- 组合效果 ----

  // 分层爆炸：亮核、色块、烟、冲击波环、火花、碎片，外加弹坑
  burst(pos, size = 1) {
    const F = PALETTE.fx;
    const x = pos.x;
    const z = pos.z;
    const y = (pos.y || 0) + 0.7 * size;
    this._flash(F.fire, x, y, z, 1.5 * size, 0.4 * size, 0.14);
    this._flash(0xffffff, x, y, z, 1.0 * size, 0.2 * size, 0.09);
    const fires = [F.fire, F.fire2, F.fire2, F.fire3];
    const nFire = Math.round(6 + size * 2);
    for (let i = 0; i < nFire; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(1.5, 6) * size;
      this._puff(
        fires[i % fires.length],
        x + Math.cos(a) * 0.3 * size, y + rand(-0.2, 0.5) * size, z + Math.sin(a) * 0.3 * size,
        Math.cos(a) * sp, rand(0.5, 4) * size, Math.sin(a) * sp,
        rand(0.45, 0.8) * size, rand(1.0, 1.5) * size, rand(0.3, 0.5), 3
      );
    }
    const smokes = [F.smoke, F.smoke, F.smokeLight];
    const nSmoke = Math.round(4 + size * 2);
    for (let i = 0; i < nSmoke; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(0.8, 3) * size;
      this._puff(
        smokes[i % smokes.length],
        x + Math.cos(a) * 0.5 * size, y + rand(0, 0.6) * size, z + Math.sin(a) * 0.5 * size,
        Math.cos(a) * sp, rand(1.5, 3.6), Math.sin(a) * sp,
        rand(0.4, 0.6) * size, rand(0.9, 1.4) * size, rand(0.6, 1.0), 1.8, 1, true
      );
    }
    const nSpark = Math.round(9 + size * 3);
    for (let i = 0; i < nSpark; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(8, 20);
      this._spark(F.spark, x, y, z, Math.cos(a) * sp, rand(3, 14), Math.sin(a) * sp, 0.12 * size, rand(0.25, 0.5), 22);
    }
    const chunks = [0x4a4468, 0x2b2540, 0x8f5a2c];
    const nChunk = Math.round(5 + size * 2);
    for (let i = 0; i < nChunk; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(4, 11);
      this._chunk(chunks[i % chunks.length], x, y, z, Math.cos(a) * sp, rand(6, 13), Math.sin(a) * sp, rand(0.16, 0.34) * Math.min(1.6, size), rand(0.9, 1.4));
    }
    this._ring(F.ring, x, 0.12, z, 0.6 * size, 4.6 * size, 0.3);
    this.scorch.put(x, 0.07, z, rand(0, 6.28), 1.5 * size, 1.5 * size * rand(0.8, 1.15));
  }

  // 履带扬尘：从车尾向后的两团尘土
  dust(pos, heading, speed = 0) {
    const F = PALETTE.fx;
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const back = -Math.sign(speed || 1);
    for (const s of [-1, 1]) {
      const ox = pos.x - fx * 1.7 + fz * 0.98 * s;
      const oz = pos.z - fz * 1.7 - fx * 0.98 * s;
      this._puff(
        F.dust, ox, 0.25, oz,
        fx * back * rand(0.5, 1.8) + rand(-0.4, 0.4), rand(0.6, 1.4), fz * back * rand(0.5, 1.8) + rand(-0.4, 0.4),
        0.16, rand(0.34, 0.55), rand(0.35, 0.55), 2, 1, true
      );
    }
  }

  // 曳光：从 from 飞向 to 的一道亮线
  tracer(from, to, hex = PALETTE.fx.tracer) {
    _d.set(to.x - from.x, to.y - from.y, to.z - from.z);
    const dist = _d.length();
    if (dist < 0.5) return;
    const speed = 150;
    const p = this.sparks.spawn(hex);
    if (!p) return;
    p.x = from.x; p.y = from.y; p.z = from.z;
    p.vx = (_d.x / dist) * speed;
    p.vy = (_d.y / dist) * speed;
    p.vz = (_d.z / dist) * speed;
    p.s0 = 0.09;
    p.s1 = 0.09;
    p.ttl = Math.min(0.3, dist / speed);
    p.stretch = 0.028;
    p.shrink = false;
  }

  // 炮口焰：亮球 + 前喷火花 + 一小团烟
  muzzleFlash(pos, dir, size = 1) {
    const F = PALETTE.fx;
    this._flash(F.fire, pos.x, pos.y, pos.z, 0.75 * size, 0.2 * size, 0.09);
    for (let i = 0; i < 5; i++) {
      const sp = rand(10, 24) * size;
      this._spark(F.fire2, pos.x, pos.y, pos.z,
        dir.x * sp + rand(-4, 4), dir.y * sp + rand(-3, 4), dir.z * sp + rand(-4, 4), 0.1 * size, rand(0.1, 0.2), 0, 0.035);
    }
    this._puff(F.smokeLight, pos.x + dir.x * 0.4, pos.y, pos.z + dir.z * 0.4, dir.x * 3, rand(0.5, 1.5), dir.z * 3, 0.25 * size, 0.6 * size, 0.4, 2.5, 1, true);
  }

  // 抛壳
  casing(pos) {
    this._chunk(0xd9a441, pos.x, pos.y, pos.z, rand(1.5, 3), rand(3, 5), rand(-1, 1), 0.11, 0.7);
  }

  // 炮弹尾迹：原地熄灭的亮斑
  trail(x, y, z, hex, size = 0.2, ttl = 0.1) {
    const p = this.sparks.spawn(hex);
    if (!p) return;
    p.x = x; p.y = y; p.z = z;
    p.s0 = size; p.s1 = size * 0.3; p.ttl = ttl;
  }

  // 子弹命中火花
  hitSpark(pos, hex = PALETTE.fx.spark) {
    this._flash(hex, pos.x, pos.y, pos.z, 0.3, 0.08, 0.07);
    for (let i = 0; i < 4; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(4, 10);
      this._spark(hex, pos.x, pos.y, pos.z, Math.cos(a) * sp, rand(1, 6), Math.sin(a) * sp, 0.07, rand(0.12, 0.25), 18);
    }
  }

  // 护盾抵挡：一圈青色冲击波
  shieldPop(pos) {
    this._ring(0x9be8f5, pos.x, 0.15, pos.z, 1.2, 5.5, 0.35);
    this._flash(0x9be8f5, pos.x, 1.3, pos.z, 2.2, 0.6, 0.16);
  }

  // 地面弹坑贴花
  scorch(pos, r = 1.5) {
    this.scorch.put(pos.x, 0.07, pos.z, rand(0, 6.28), r, r * rand(0.8, 1.15));
  }

  // 履带印：留在车尾位置
  trackMark(pos, heading) {
    this.tracks.put(pos.x - Math.sin(heading) * 1.3, 0.055, pos.z - Math.cos(heading) * 1.3, heading, 1, 1);
  }

  // 飘字：kind 决定样式（dmg / big / heal / score / info / hurt）
  floatText(pos, text, kind = "dmg") {
    const f = this.floaters[this.floatNext];
    this.floatNext = (this.floatNext + 1) % FLOAT_MAX;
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
    this.fire.update(dt);
    this.smoke.update(dt);
    this.flash.update(dt);
    this.sparks.update(dt);
    this.chunks.update(dt);
    this.rings.update(dt);

    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let i = 0; i < FLOAT_MAX; i++) {
      const f = this.floaters[i];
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
    this.fire.clear();
    this.smoke.clear();
    this.flash.clear();
    this.sparks.clear();
    this.chunks.clear();
    this.rings.clear();
    this.tracks.clear();
    this.scorch.clear();
    for (const f of this.floaters) {
      f.on = false;
      f.el.style.display = "none";
    }
  }
}
