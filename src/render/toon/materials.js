// 赛璐璐材质与描边材质（带缓存）。
import * as THREE from "three";
import { PALETTE } from "./palette.js";

let gradient = null;
export function getGradientMap() {
  if (!gradient) {
    gradient = new THREE.DataTexture(new Uint8Array([40, 150, 255]), 3, 1, THREE.RedFormat);
    gradient.minFilter = THREE.NearestFilter;
    gradient.magFilter = THREE.NearestFilter;
    gradient.generateMipmaps = false;
    gradient.needsUpdate = true;
  }
  return gradient;
}

const toonCache = new Map();
export function toonMat(hex) {
  let m = toonCache.get(hex);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color: hex, gradientMap: getGradientMap() });
    toonCache.set(hex, m);
  }
  return m;
}

const glowCache = new Map();
export function glowMat(hex) {
  let m = glowCache.get(hex);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: hex });
    glowCache.set(hex, m);
  }
  return m;
}

// 贴地色块用：带多边形偏移，避免与地面深度冲突
const decalCache = new Map();
export function decalMat(hex) {
  let m = decalCache.get(hex);
  if (!m) {
    m = new THREE.MeshToonMaterial({
      color: hex,
      gradientMap: getGradientMap(),
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    decalCache.set(hex, m);
  }
  return m;
}

const OUTLINE_VERT = [
  "attribute vec3 outlineNormal;",
  "uniform float uThickness;",
  "#include <fog_pars_vertex>",
  "void main() {",
  "  vec3 p = position;",
  "  vec4 mvPosition = vec4(p, 1.0);",
  "  #ifdef USE_INSTANCING",
  "    // 抵消实例缩放，让线宽保持世界单位",
  "    vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));",
  "    mvPosition.xyz = p + outlineNormal * uThickness / sc;",
  "    mvPosition = instanceMatrix * mvPosition;",
  "  #else",
  "    mvPosition.xyz = p + outlineNormal * uThickness;",
  "  #endif",
  "  mvPosition = modelViewMatrix * mvPosition;",
  "  gl_Position = projectionMatrix * mvPosition;",
  "  #include <fog_vertex>",
  "}"
].join("\n");

const OUTLINE_FRAG = [
  "uniform vec3 uColor;",
  "#include <fog_pars_fragment>",
  "void main() {",
  "  gl_FragColor = vec4(uColor, 1.0);",
  "  #include <colorspace_fragment>",
  "  #include <fog_fragment>",
  "}"
].join("\n");

const outlineCache = new Map();
export function outlineMat(thickness, color = PALETTE.ink) {
  const key = thickness + ":" + color;
  let m = outlineCache.get(key);
  if (!m) {
    m = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        { uThickness: { value: thickness }, uColor: { value: new THREE.Color(color) } }
      ]),
      vertexShader: OUTLINE_VERT,
      fragmentShader: OUTLINE_FRAG,
      side: THREE.BackSide,
      fog: true
    });
    outlineCache.set(key, m);
  }
  return m;
}
