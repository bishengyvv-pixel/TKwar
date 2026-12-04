// 粒子基座：对象数组 + 交换删除的实例层，以及环形覆盖的贴花层。
import * as THREE from "three";
import { instancedWithOutline } from "../toon.js";

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _v = new THREE.Vector3();
const _z = new THREE.Vector3(0, 0, 1);
const _d = new THREE.Vector3();

export { _m, _q, _e, _p, _s, _c, _v, _z, _d };

function makeItem() {
  return {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    age: 0, ttl: 1, s0: 1, s1: 1, squash: 1, gy: 0, drag: 0,
    ry: 0, spin: 0, stretch: 0, shrink: true, bounce: false,
    r: 1, g: 1, b: 1
  };
}

// 一类粒子：InstancedMesh（可带共享矩阵的描边实例），用对象数组存状态，交换删除
export class Layer {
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
export class Decals {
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
