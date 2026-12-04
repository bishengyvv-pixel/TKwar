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
    this._tp = new THREE.Vector3();
    this._tl = new THREE.Vector3();
    this._ray = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
  }

  // 以平滑后的车体位置为圆心，按当前朝向与俯仰算出机位与注视点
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
    this._tp.set(this.center.x - fx * back, py, this.center.z - fz * back);
    this._tl.set(this.center.x + fx * C.lookAhead, C.lookY + lift, this.center.z + fz * C.lookAhead);
  }

  snap(player) {
    this.yaw = player.heading;
    this.pitch = Math.atan2(CFG.camera.up, CFG.camera.back);
    this.center.x = player.pos.x;
    this.center.z = player.pos.z;
    this._targets();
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
    this.yaw = wrapAngle(this.yaw - dx * C.mouseSens);
    this.pitch = clamp(this.pitch + dy * C.mouseSens * 0.6, C.pitchMin, C.pitchMax);
  }

  update(dt, player) {
    const C = CFG.camera;
    if (!this.mouseLook) this.yaw = dampAngle(this.yaw, player.heading, C.yawLambda, dt);
    const k = 1 - Math.exp(-C.posLambda * dt);
    this.center.x += (player.pos.x - this.center.x) * k;
    this.center.z += (player.pos.z - this.center.z) * k;
    this._targets();
    this.pos.copy(this._tp);
    this.look.copy(this._tl);
    if (this.trauma > 0) this.trauma = Math.max(0, this.trauma - C.traumaDecay * dt);
    this._apply();
  }

  // 标题界面：镜头绕坦克缓慢环绕
  orbit(dt, player) {
    this.orbitAngle = (this.orbitAngle || 0.7) + dt * 0.2;
    const a = this.orbitAngle;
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
      const s = this.trauma * this.trauma * CFG.camera.shakeMax;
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
