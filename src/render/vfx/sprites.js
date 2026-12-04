// 圆形贴图粒子层：始终面向相机的平面实例，用逐实例的 rgba 控制颜色与淡出。
// 火光走加法混合（颜色变暗即消失），烟走普通混合（靠 alpha 淡出）。
import * as THREE from "three";

const VERT = `
attribute vec4 aColor;
varying vec2 vUv;
varying vec4 vColor;
void main() {
  vUv = uv;
  vColor = aColor;
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = `
uniform sampler2D uTex;
varying vec2 vUv;
varying vec4 vColor;
void main() {
  float a = texture2D(uTex, vUv).a * vColor.a;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor.rgb, a);
}`;

let softTex = null;

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

// 程序生成的圆形软边贴图（白色 RGB + 径向 alpha），不依赖任何图片文件
function softCircleTexture(size = 64) {
  if (softTex) return softTex;
  const data = new Uint8Array(size * size * 4);
  const c = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - c) / c;
      const dy = (y - c) / c;
      const d = Math.hypot(dx, dy);
      // 实心圆 + 只在外缘 45% 做柔化，保证远看是一颗颗圆片而不是一团雾
      const t = Math.min(1, Math.max(0, (d - 0.55) / 0.45));
      const a = 1 - t * t * (3 - 2 * t);
      const i = (y * size + x) * 4;
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = Math.round(255 * a);
    }
  }
  softTex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  softTex.minFilter = THREE.LinearFilter;
  softTex.magFilter = THREE.LinearFilter;
  softTex.generateMipmaps = false;
  softTex.needsUpdate = true;
  return softTex;
}

function makeItem() {
  return {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    age: 0, ttl: 1, s0: 1, s1: 1, alpha: 1, drag: 0,
    r: 1, g: 1, b: 1
  };
}

export class SpriteLayer {
  constructor(max, { additive = false } = {}) {
    this.max = max;
    this.n = 0;
    this.items = [];
    for (let i = 0; i < max; i++) this.items.push(makeItem());

    const geo = new THREE.PlaneGeometry(1, 1);
    this.colors = new Float32Array(max * 4);
    this.attr = new THREE.InstancedBufferAttribute(this.colors, 4);
    geo.setAttribute("aColor", this.attr);

    const mat = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: softCircleTexture() } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });

    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.quat = new THREE.Quaternion();
  }

  addTo(parent) {
    parent.add(this.mesh);
    return this;
  }

  spawn(hex, alpha = 1) {
    if (this.n >= this.max) return null;
    const p = this.items[this.n++];
    p.age = 0;
    p.ttl = 1;
    p.s0 = 1;
    p.s1 = 1;
    p.drag = 0;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.alpha = alpha;
    _c.setHex(hex);
    p.r = _c.r;
    p.g = _c.g;
    p.b = _c.b;
    return p;
  }

  update(dt, camera) {
    if (camera) this.quat.copy(camera.quaternion);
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
      if (p.drag) {
        const k = Math.exp(-p.drag * dt);
        p.vx *= k;
        p.vz *= k;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const size = p.s0 + (p.s1 - p.s0) * Math.sqrt(t);
      // 前 12% 淡入，后 45% 淡出
      const fadeIn = Math.min(1, t / 0.12);
      const fadeOut = Math.min(1, (1 - t) / 0.45);
      _p.set(p.x, p.y, p.z);
      _s.set(size, size, size);
      this.mesh.setMatrixAt(i, _m.compose(_p, this.quat, _s));
      const a = p.alpha * fadeIn * fadeOut;
      const o = i * 4;
      this.colors[o] = p.r;
      this.colors[o + 1] = p.g;
      this.colors[o + 2] = p.b;
      this.colors[o + 3] = a;
      i++;
    }
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.attr.needsUpdate = true;
  }

  clear() {
    this.n = 0;
    this.mesh.count = 0;
  }
}

