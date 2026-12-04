// 调试用陈列场景：地址带 ?lineup 时把全部模型排开，用于检查造型、配色与描边。
import * as THREE from "three";
import { CFG } from "../config.js";
import { buildEnvironment } from "../render/env/index.js";
import {
  buildTank, buildDrone, buildBuggy, buildKamikaze, buildMortar, buildBoss, buildPickup, attachPreview
} from "../render/models/index.js";

export function runLineup() {
  const canvas = document.getElementById("game");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const aspect = window.innerWidth / window.innerHeight;
  const fov = Math.max(36, Math.min(62, (2 * Math.atan(9.6 / 19 / aspect) * 180) / Math.PI));
  const camera = new THREE.PerspectiveCamera(fov, aspect, 0.5, 900);
  camera.position.set(0, 8.5, -19);
  camera.lookAt(0, 1.8, 3);

  const env = buildEnvironment(scene);

  const tank = buildTank();
  const drone = buildDrone();
  const buggy = buildBuggy();
  const kami = buildKamikaze();
  const mortar = buildMortar();
  const boss = buildBoss();
  const pickup = buildPickup();

  const yaw = Math.PI + 0.55;
  const place = (m, x, y, z, ry = yaw) => {
    m.root.position.set(x, y, z);
    m.root.rotation.y = ry;
    scene.add(m.root);
  };
  const mode = new URLSearchParams(location.search).get("lineup");
  if (mode === "tank") {
    // 追尾视角：只放坦克
    place(tank, 0, 0, 0, 0);
    camera.position.set(0, 6, -12.5);
    camera.lookAt(0, 1.6, 9);
  } else {
    place(drone, -7, 1.6, 0);
    place(buggy, -2.6, 0, 0);
    place(tank, 2.6, 0, 0);
    place(kami, 7, 0, 0);
    place(mortar, -7.5, 0, 11, Math.PI + 0.4);
    place(boss, 0.5, 0, 13, Math.PI + 0.35);
    place(pickup, 8, 0, 10);
  }
  const spinners = attachPreview(drone);
  attachPreview(buggy);
  attachPreview(kami);
  mortar.parts.tube.rotation.y = 0.5;

  window.addEventListener("resize", () => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  });

  let last = performance.now();
  let t = 0;
  function frame(now) {
    const dt = Math.min((now - last) / 1000, CFG.time.maxDt);
    last = now;
    t += dt;
    tank.setDrive(t * 2.5);
    for (const s of spinners) s.rotation.y += dt * 30;
    if (mode !== "tank") drone.root.position.y = 1.6 + Math.sin(t * 2) * 0.12;
    pickup.parts.body.rotation.y += dt * 1.5;
    pickup.parts.body.position.y = 0.95 + Math.sin(t * 3) * 0.1;
    env.setShadowCenter(tank.root.position);
    env.update(dt, camera);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__lineup = { renderer, scene, camera };
}
