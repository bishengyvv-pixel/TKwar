// 天空球、太阳与三层云。
import * as THREE from "three";
import { TAU } from "../../core/math.js";
import { PALETTE, toonMat, outlineMat, ensureOutlineNormals, setInstance } from "../toon.js";

export const SUN_DIR = new THREE.Vector3(0.62, 0.4, -0.5).normalize();

const SKY_VERT = [
  "varying vec3 vDir;",
  "void main() {",
  "  vDir = position;",
  "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
  "}"
].join("\n");

const SKY_FRAG = [
  "uniform vec3 uTop;",
  "uniform vec3 uMid;",
  "uniform vec3 uLow;",
  "uniform vec3 uHorizon;",
  "varying vec3 vDir;",
  "void main() {",
  "  float h = normalize(vDir).y;",
  "  float b = h * 11.0;",
  "  float hb = (floor(b) + smoothstep(0.3, 0.7, fract(b))) / 11.0;",
  "  vec3 c = mix(uHorizon, uLow, smoothstep(-0.02, 0.09, hb));",
  "  c = mix(c, uMid, smoothstep(0.07, 0.3, hb));",
  "  c = mix(c, uTop, smoothstep(0.28, 0.8, hb));",
  "  gl_FragColor = vec4(c, 1.0);",
  "  #include <colorspace_fragment>",
  "}"
].join("\n");

function createDome(root) {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(520, 24, 14),
    new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color(PALETTE.sky.top) },
        uMid: { value: new THREE.Color(PALETTE.sky.mid) },
        uLow: { value: new THREE.Color(PALETTE.sky.low) },
        uHorizon: { value: new THREE.Color(PALETTE.sky.horizon) }
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    })
  );
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  root.add(sky);
  return sky;
}

function createSun(root) {
  const sunDisc = new THREE.Group();
  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(46, 36),
    new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.35, fog: false, depthWrite: false })
  );
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(27, 36),
    new THREE.MeshBasicMaterial({ color: 0xfff8d0, fog: false, depthWrite: false })
  );
  halo.position.z = -1;
  sunDisc.add(halo, disc);
  sunDisc.renderOrder = -9;
  root.add(sunDisc);
  return sunDisc;
}

const CLOUD_LAYERS = [
  { n: 7, r0: 170, r1: 215, y0: 30, y1: 52, s0: 9, s1: 13, color: 0xffffff, speed: 0.006, outline: 0.9 },
  { n: 7, r0: 255, r1: 300, y0: 55, y1: 80, s0: 13, s1: 17, color: 0xfff1dc, speed: 0.004, outline: 1.3 },
  { n: 6, r0: 340, r1: 390, y0: 85, y1: 120, s0: 17, s1: 23, color: 0xffe3cc, speed: 0.0025, outline: 1.8 }
];

function cloudPuffs(L, rng) {
  const puffs = [];
  for (let i = 0; i < L.n; i++) {
    const a = ((i + rng.range(-0.3, 0.3)) / L.n) * TAU;
    const r = rng.range(L.r0, L.r1);
    const y = rng.range(L.y0, L.y1);
    const s = rng.range(L.s0, L.s1);
    const k = rng.int(4, 6);
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r;
    const tx = -Math.sin(a);
    const tz = Math.cos(a);
    for (let j = 0; j < k; j++) {
      const off = (j - (k - 1) / 2) * s * 0.85;
      const edge = 1 - Math.abs(j - (k - 1) / 2) / k;
      const ps = s * rng.range(0.7, 1.05) * (0.55 + edge * 0.6);
      puffs.push({
        x: cx + tx * off + rng.range(-0.15, 0.15) * s,
        y: y + rng.range(-0.1, 0.25) * s,
        z: cz + tz * off + rng.range(-0.15, 0.15) * s,
        ry: rng.range(0, TAU),
        s: ps
      });
    }
  }
  return puffs;
}

function createClouds(root, rng) {
  const group = new THREE.Group();
  root.add(group);
  const puffGeo = new THREE.IcosahedronGeometry(1, 1);
  ensureOutlineNormals(puffGeo);
  const meshes = [];
  CLOUD_LAYERS.forEach((L) => {
    const puffs = cloudPuffs(L, rng);
    const main = new THREE.InstancedMesh(puffGeo, toonMat(L.color), puffs.length);
    const outline = new THREE.InstancedMesh(puffGeo, outlineMat(L.outline, 0x9a8fc0), puffs.length);
    outline.instanceMatrix = main.instanceMatrix;
    puffs.forEach((p, i) => setInstance(main, i, p.x, p.y, p.z, 0, p.ry, 0, p.s, p.s * 0.58, p.s));
    main.instanceMatrix.needsUpdate = true;
    main.frustumCulled = false;
    outline.frustumCulled = false;
    group.add(main, outline);
    meshes.push({ main, outline, speed: L.speed });
  });
  return meshes;
}

export function createSky(root, rng) {
  const sky = createDome(root);
  const sunDisc = createSun(root);
  const cloudMeshes = createClouds(root, rng);
  return { sky, sunDisc, cloudMeshes };
}
