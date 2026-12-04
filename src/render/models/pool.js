// 全局实例池：同类旋转零件（车轮、旋翼）全场各一次绘制。
import * as THREE from "three";
import { CFG } from "../../config.js";
import { toonMat, toonVertexMat, instancedWithOutline, addOutline } from "../toon.js";
import { rotorGeometry } from "./drone.js";

export class SpinPool {
  constructor(geo, material, count, outlineT = 0) {
    this.max = count;
    this.n = 0;
    if (outlineT > 0) {
      const pair = instancedWithOutline(geo, material, count, outlineT);
      this.main = pair.main;
      this.outline = pair.outline;
    } else {
      this.main = new THREE.InstancedMesh(geo, material, count);
      this.outline = null;
    }
    this.main.frustumCulled = false;
    this.main.count = 0;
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
  begin() {
    this.n = 0;
  }
  push(matrix) {
    if (this.n >= this.max) return;
    this.main.setMatrixAt(this.n++, matrix);
  }
  end() {
    this.main.count = this.n;
    this.main.instanceMatrix.needsUpdate = true;
    if (this.outline) this.outline.count = this.n;
  }
}

// 仅供陈列/调试：把池化的旋转零件直接挂到模型上（不参与战斗渲染）
export function attachPreview(model) {
  const p = model.parts;
  const spinners = [];
  if (p.rotors) {
    for (const [x, y, z] of p.rotors) {
      const m = new THREE.Mesh(rotorGeometry(), toonMat(0xcfc7dd));
      m.position.set(x, y, z);
      model.root.add(m);
      spinners.push(m);
    }
  }
  if (p.wheels) {
    for (const [x, y, z] of p.wheels.slots) {
      const m = new THREE.Mesh(p.wheels.geo, toonVertexMat());
      m.position.set(x, y, z);
      m.scale.set(p.wheels.w, p.wheels.r, p.wheels.r);
      m.castShadow = true;
      addOutline(m, CFG.render.outline);
      model.root.add(m);
    }
  }
  return spinners;
}
