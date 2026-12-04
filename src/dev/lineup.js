// 调试用陈列场景：地址带 ?lineup 时把全部模型排开，用于检查造型、配色与描边。
import * as THREE from "three";
import { CFG } from "../config.js";
import { buildEnvironment } from "../render/env/index.js";
import {
  buildTank, buildDrone, buildBuggy, buildKamikaze, buildMortar, buildBoss, buildPickup, attachPreview
} from "../render/models/index.js";

function createStage(canvas) {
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
  return { renderer, scene, camera };
}

function buildModels() {
  return {
    tank: buildTank(),
    drone: buildDrone(),
    buggy: buildBuggy(),
    kami: buildKamikaze(),
    mortar: buildMortar(),
    boss: buildBoss(),
    pickup: buildPickup()
  };
}

function placeModels(scene, models, mode, camera) {
  const yaw = Math.PI + 0.55;
  const place = (m, x, y, z, ry = yaw) => {
    m.root.position.set(x, y, z);
    m.root.rotation.y = ry;
    scene.add(m.root);
  };
  if (mode === "tank") {
    // 追尾视角：只放坦克
    place(models.tank, 0, 0, 0, 0);
    camera.position.set(0, 6, -12.5);
    camera.lookAt(0, 1.6, 9);
  } else {
    place(models.drone, -7, 1.6, 0);
    place(models.buggy, -2.6, 0, 0);
    place(models.tank, 2.6, 0, 0);
    place(models.kami, 7, 0, 0);
    place(models.mortar, -7.5, 0, 11, Math.PI + 0.4);
    place(models.boss, 0.5, 0, 13, Math.PI + 0.35);
    place(models.pickup, 8, 0, 10);
  }
  const spinners = attachPreview(models.drone);
  attachPreview(models.buggy);
  attachPreview(models.kami);
  models.mortar.parts.tube.rotation.y = 0.5;
  return spinners;
}

function bindResize(renderer, camera) {
  window.addEventListener("resize", () => {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  });
}

function startLoop({ renderer, scene, camera, env, models, spinners, mode }) {
  let last = performance.now();
  let t = 0;
  function frame(now) {
    const dt = Math.min((now - last) / 1000, CFG.time.maxDt);
    last = now;
    t += dt;
    models.tank.setDrive(t * 2.5);
    for (const s of spinners) s.rotation.y += dt * 30;
    if (mode !== "tank") models.drone.root.position.y = 1.6 + Math.sin(t * 2) * 0.12;
    models.pickup.parts.body.rotation.y += dt * 1.5;
    models.pickup.parts.body.position.y = 0.95 + Math.sin(t * 3) * 0.1;
    env.setShadowCenter(models.tank.root.position);
    env.update(dt, camera);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

export function runLineup() {
  const canvas = document.getElementById("game");
  const { renderer, scene, camera } = createStage(canvas);
  const env = buildEnvironment(scene);
  const models = buildModels();
  const mode = new URLSearchParams(location.search).get("lineup");
  const spinners = placeModels(scene, models, mode, camera);
  bindResize(renderer, camera);
  startLoop({ renderer, scene, camera, env, models, spinners, mode });
  window.__lineup = { renderer, scene, camera };
}
