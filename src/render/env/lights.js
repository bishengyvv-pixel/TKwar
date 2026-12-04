// 环境灯光：紫色环境光 + 单平行光阴影，阴影中心按纹素对齐跟随玩家。
import * as THREE from "three";
import { CFG } from "../../config.js";
import { PALETTE } from "../toon.js";

export const LIGHT_DIR = new THREE.Vector3(0.5, 0.8, -0.42).normalize();

export function createLights(scene) {
  scene.add(new THREE.AmbientLight(0xcdb8ff, 1.57));
  const sun = new THREE.DirectionalLight(0xfff2d8, 1.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(CFG.render.shadowSize, CFG.render.shadowSize);
  const half = CFG.render.shadowHalf;
  const sc = sun.shadow.camera;
  sc.left = -half;
  sc.right = half;
  sc.top = half;
  sc.bottom = -half;
  sc.near = 1;
  sc.far = 220;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  scene.add(sun.target);
  scene.fog = new THREE.Fog(PALETTE.fog, 120, 620);

  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), LIGHT_DIR).normalize();
  const up = new THREE.Vector3().crossVectors(LIGHT_DIR, right).normalize();
  const texel = (2 * half) / CFG.render.shadowSize;
  const center = new THREE.Vector3();
  function setShadowCenter(pos) {
    const px = Math.round(pos.dot(right) / texel) * texel;
    const py = Math.round(pos.dot(up) / texel) * texel;
    const pz = pos.dot(LIGHT_DIR);
    center.set(0, 0, 0).addScaledVector(right, px).addScaledVector(up, py).addScaledVector(LIGHT_DIR, pz);
    sun.target.position.copy(center);
    sun.position.copy(center).addScaledVector(LIGHT_DIR, 90);
    sun.target.updateMatrixWorld();
  }
  setShadowCenter(new THREE.Vector3(0, 0, 0));

  return { sun, setShadowCenter };
}
