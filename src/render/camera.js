// 第三人称相机：机位平滑跟随车体，朝向与俯仰由鼠标控制，trauma 震屏，屏幕射线与平面求交。
import * as THREE from "three";
import { CFG } from "../config.js";
import { clamp, dampAngle, wrapAngle } from "../core/math.js";

export class ChaseCamera {
  constructor(aspect) {
    this.camera = new THREE.PerspectiveCamera(CFG.camera.fov, aspect, 0.5, 900);
    this.yaw = 0;
    this.pitch = Math.atan2(CFG.camera.up, CFG.camera.back);
    this.mouseLook = true;
    this.trauma = 0;
    this.center = { x: 0, z: 0 };
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.near = 0; // 近机位混合 0..1（切换模式下向目标平滑过渡）
    this.nearHold = 0; // 目标状态：0 远机位 / 1 近机位
    this.nearMode = CFG.camera.nearAlways; // 按 Z 切换的开关状态（true = 近机位）
    this._tp = new THREE.Vector3();
    this._tl = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._ray = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
  }

  // 由 game 每帧写入目标状态（0 远机位 / 1 近机位），中间由 nearLambda 平滑；
  // nearAlways=true 时语义反转（默认近机位，切换后拉远）。
  setNear(v) {
    this.nearHold = v ? 1 : 0;
  }

  // 按 Z 切换开关，返回切换后的状态（true = 近机位）
  toggleNear() {
    this.nearMode = !this.nearMode;
    return this.nearMode;
  }

  // 由 blend 插值 FOV 与近裁剪面，避免近距离切进炮塔
  _lens() {
    const C = CFG.camera;
    const fov = C.fov + (C.nearFov - C.fov) * this.near;
    const plane = 0.5 + (C.nearPlane - 0.5) * this.near;
    const cam = this.camera;
    if (Math.abs(cam.fov - fov) > 1e-4 || Math.abs(cam.near - plane) > 1e-4) {
      cam.fov = fov;
      cam.near = plane;
      cam.updateProjectionMatrix();
    }
  }

  // 以平滑后的车体位置为圆心，按当前朝向与俯仰算出机位与注视点。
  // 视线方向由远机位决定，近机位只沿反方向推轨 — 位置与朝向解耦，前移时画面不点头。
  _targets() {
    const C = CFG.camera;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const dist = Math.hypot(C.back, C.up);
    const el = clamp(this.pitch, C.pitchMin, C.pitchMax);
    const back = dist * Math.cos(el);
    // 负俯仰（抬头看天）时相机不能钻进地面：压到最低高度，改抬高注视点
    const py = Math.max(C.camMinY, dist * Math.sin(el));
    const lift = el < 0 ? -el * C.lookUpLift : 0;

    const farX = this.center.x - fx * back;
    const farZ = this.center.z - fz * back;
    const lookX = this.center.x + fx * C.lookAhead;
    const lookY = C.lookY + lift;
    const lookZ = this.center.z + fz * C.lookAhead;

    this._dir.set(lookX - farX, lookY - py, lookZ - farZ).normalize();

    const n = this.near;
    const nearX = this.center.x - fx * C.nearBack - fz * C.nearSide;
    const nearZ = this.center.z - fz * C.nearBack + fx * C.nearSide;
    this._tp.set(farX + (nearX - farX) * n, py + (C.nearUp - py) * n, farZ + (nearZ - farZ) * n);
    this._tl.copy(this._tp).addScaledVector(this._dir, 20);
  }

  snap(player) {
    this.yaw = player.heading;
    this.pitch = Math.atan2(CFG.camera.up, CFG.camera.back);
    this.center.x = player.pos.x;
    this.center.z = player.pos.z;
    this.near = 0;
    this.nearHold = 0;
    this.nearMode = CFG.camera.nearAlways;
    this._targets();
    this._lens();
    this.pos.copy(this._tp);
    this.look.copy(this._tl);
    this.trauma = 0;
    this._apply();
  }

  // 鼠标控制视角：dx 向右为正、dy 向下为正（像素）
  // （方法名不能叫 look：实例上已有同名的注视点向量）
  applyLook(dx, dy) {
    if (dx === 0 && dy === 0) return;
    const C = CFG.camera;
    const sens = C.mouseSens * (1 + (C.nearSens - 1) * this.near);
    this.yaw = wrapAngle(this.yaw - dx * sens);
    this.pitch = clamp(this.pitch + dy * sens * 0.6, C.pitchMin, C.pitchMax);
  }

  update(dt, player) {
    const C = CFG.camera;
    const target = C.nearAlways ? 1 - this.nearHold : this.nearHold;
    const nb = 1 - Math.exp(-C.nearLambda * dt);
    this.near += (target - this.near) * nb;
    if (Math.abs(this.near - target) < 1e-4) this.near = target;
    if (!this.mouseLook) this.yaw = dampAngle(this.yaw, player.heading, C.yawLambda, dt);
    const lambda = C.posLambda + (C.nearCenterLambda - C.posLambda) * this.near;
    const k = 1 - Math.exp(-lambda * dt);
    this.center.x += (player.pos.x - this.center.x) * k;
    this.center.z += (player.pos.z - this.center.z) * k;
    this._targets();
    this._lens();
    this.pos.copy(this._tp);
    this.look.copy(this._tl);
    if (this.trauma > 0) this.trauma = Math.max(0, this.trauma - C.traumaDecay * dt);
    this._apply();
  }

  // 标题界面：镜头绕坦克缓慢环绕
  orbit(dt, player) {
    this.orbitAngle = (this.orbitAngle || 0.7) + dt * 0.2;
    const a = this.orbitAngle;
    this.near = 0;
    this._lens();
    this.center.x = player.pos.x;
    this.center.z = player.pos.z;
    this.pos.set(player.pos.x + Math.sin(a) * 16, 7, player.pos.z + Math.cos(a) * 16);
    this.look.set(player.pos.x, 1.6, player.pos.z);
    this.trauma = 0;
    this._apply();
  }

  _apply() {
    const cam = this.camera;
    cam.position.copy(this.pos);
    cam.lookAt(this.look);
    if (this.trauma > 0) {
      const amp = 1 + (CFG.camera.nearShake - 1) * this.near;
      const s = this.trauma * this.trauma * CFG.camera.shakeMax * amp;
      cam.position.x += (Math.random() * 2 - 1) * s;
      cam.position.y += (Math.random() * 2 - 1) * s * 0.6;
      cam.position.z += (Math.random() * 2 - 1) * s;
      cam.rotateZ((Math.random() * 2 - 1) * s * 0.03);
    }
    cam.updateMatrixWorld();
  }

  addTrauma(n) {
    this.trauma = Math.min(1, this.trauma + n);
  }

  // 屏幕 NDC 射线与水平面 y=planeY 的交点，写入 out.x / out.z；无交点返回 null
  screenToPlane(ndcX, ndcY, planeY, out) {
    this._ndc.set(ndcX, ndcY);
    this._ray.setFromCamera(this._ndc, this.camera);
    const o = this._ray.ray.origin;
    const d = this._ray.ray.direction;
    const t = (planeY - o.y) / d.y;
    if (!(t > 0) || t > 120) {
      // 光标在地平线以上或交点太远：沿水平方向取远处一点，炮塔仍然跟手
      const h = Math.hypot(d.x, d.z);
      if (h < 1e-5) return null;
      out.x = o.x + (d.x / h) * 70;
      out.z = o.z + (d.z / h) * 70;
      return out;
    }
    out.x = o.x + d.x * t;
    out.z = o.z + d.z * t;
    return out;
  }

  // 屏幕中心射线的 3D 瞄准点：优先取与 y=aimPlaneY 的交点（近处/地面），
  // 射线朝上或交点太远时沿视线取 aimFar 处的点（天空目标）。
  screenAim(ndcX, ndcY, out) {
    const P = CFG.player;
    this._ndc.set(ndcX, ndcY);
    this._ray.setFromCamera(this._ndc, this.camera);
    const o = this._ray.ray.origin;
    const d = this._ray.ray.direction;
    const t = d.y < -1e-4 ? (P.aimPlaneY - o.y) / d.y : -1;
    if (t >= 2 && t <= 120) {
      out.x = o.x + d.x * t;
      out.y = o.y + d.y * t;
      out.z = o.z + d.z * t;
      return out;
    }
    out.x = o.x + d.x * P.aimFar;
    out.y = o.y + d.y * P.aimFar;
    out.z = o.z + d.z * P.aimFar;
    return out;
  }

  // 世界点 → HUD 百分比坐标（0–100，左上为原点），写入 out.x / out.y；点在相机背后返回 false
  worldToScreen(x, y, z, out) {
    const v = this._wp || (this._wp = new THREE.Vector3());
    v.set(x, y, z).project(this.camera);
    out.x = (v.x * 0.5 + 0.5) * 100;
    out.y = (0.5 - v.y * 0.5) * 100;
    return v.z < 1;
  }

  resize(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
}
