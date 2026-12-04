// 载具报废：形状保持原样，材质换成通体黑灰，周围一圈黄白火焰。
// 只做表现，不参与玩法结算——敌人被击杀后由这里托管模型，播完再移出场景。
import * as THREE from "three";

const BODY_DARK = 0x2f3038;
const OUTLINE_DARK = 0x12121a;

// 同一份材质只派生一次黑灰版本，所有报废载具共用
function darkMaterial(src, cache) {
  const hit = cache.get(src.uuid);
  if (hit) return hit;
  const m = src.clone();
  if (m.isShaderMaterial) {
    if (m.uniforms && m.uniforms.uColor) m.uniforms.uColor.value = new THREE.Color(OUTLINE_DARK);
  } else {
    m.color = new THREE.Color(BODY_DARK);
    if (m.vertexColors) m.vertexColors = false;
    if (m.emissive) m.emissive = new THREE.Color(0x000000);
  }
  m.needsUpdate = true;
  cache.set(src.uuid, m);
  return m;
}

export class WreckView {
  constructor(scene, vfx) {
    this.scene = scene;
    this.vfx = vfx;
    this.items = [];
    this.cache = new Map();
  }

  // opts.hold：多久后开始下沉（Infinity = 永不下沉，玩家用）；opts.burn：火焰持续多久
  wreck(model, opts = {}) {
    if (!model || model.userData.__wreck) return;
    const radius = opts.radius || 1.6;
    const swapped = [];
    model.traverse((o) => {
      if (!o.isMesh && !o.isInstancedMesh) return;
      if (!o.material || Array.isArray(o.material)) return;
      swapped.push([o, o.material]);
      o.material = darkMaterial(o.material, this.cache);
    });
    model.userData.__wreck = true;
    this.items.push({
      model,
      swapped,
      radius,
      hold: opts.hold === undefined ? 1.5 : opts.hold,
      burn: opts.burn === undefined ? 1.3 : opts.burn,
      // 玩家车体常驻场景，只换材质、不摘除；敌人残骸烧完摘掉
      detach: opts.detach !== false,
      t: 0,
      emit: 0,
      emitSmoke: 0.12,
      y0: model.position.y
    });
    this.vfx.deathFlame(
      { x: model.position.x, y: model.position.y + 0.4, z: model.position.z },
      radius
    );
  }

  isWrecked(model) {
    return !!(model && model.userData.__wreck);
  }

  update(dt) {
    if (!dt) return;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      it.emit -= dt;
      it.emitSmoke -= dt;
      const at = { x: it.model.position.x, y: it.model.position.y + 0.4, z: it.model.position.z };
      if (it.t <= it.burn && it.emit <= 0) {
        it.emit = 0.12;
        this.vfx.deathFlame(at, it.radius);
      }
      if (it.t <= it.burn + 0.3 && it.emitSmoke <= 0) {
        it.emitSmoke = 0.22;
        this.vfx.deathSmoke(at, it.radius);
      }
      if (it.t > it.hold) {
        // 烧完慢慢陷进地里，形状始终不变
        it.model.position.y -= dt * 1.7;
        if (it.t > it.hold + 0.9) this._drop(i);
      }
    }
  }

  _drop(i) {
    const it = this.items[i];
    if (it.detach && it.model.parent) it.model.parent.remove(it.model);
    this._restore(it);
    this.items.splice(i, 1);
  }

  _restore(it) {
    for (const [mesh, mat] of it.swapped) mesh.material = mat;
    it.model.userData.__wreck = false;
    it.model.position.y = it.y0;
  }

  // 重开/清场：所有报废模型恢复原材质并移出
  clear() {
    while (this.items.length > 0) this._drop(this.items.length - 1);
  }
}
