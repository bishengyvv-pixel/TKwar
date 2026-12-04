// 顶点色材质与受击闪白。
import * as THREE from "three";
import { getGradientMap } from "./materials.js";

let toonVC = null;
export function toonVertexMat() {
  if (!toonVC) {
    toonVC = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: getGradientMap(), vertexColors: true });
  }
  return toonVC;
}

let glowVC = null;
export function glowVertexMat() {
  if (!glowVC) glowVC = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
  return glowVC;
}

let flashM = null;
// 受击闪白：整只模型临时换成这个材质
export function flashMat() {
  if (!flashM) {
    flashM = new THREE.MeshToonMaterial({
      color: 0xffffff,
      gradientMap: getGradientMap(),
      emissive: 0xffffff,
      emissiveIntensity: 0.55
    });
  }
  return flashM;
}

// 模型里名为 toon 的主网格
export function toonMeshOf(group) {
  return group.getObjectByName("toon");
}

// 受击闪白：整只模型临时换成纯白材质
export function setFlash(root, on) {
  root.traverse((o) => {
    if (o.isMesh && o.name === "toon") o.material = on ? flashMat() : toonVertexMat();
  });
}
