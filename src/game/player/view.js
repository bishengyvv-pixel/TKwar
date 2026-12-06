// 车体表现层：把运动状态映射到模型姿态，并做车身晃动/后坐的阻尼。
// 只操作传入的 model / drive / pose，不持有游戏状态。
import { clamp, damp } from "../../core/math.js";

const GUN_Z = 0.9;

export function createPose() {
  return { recoil: 0, kick: 0, pitch: 0, roll: 0 };
}

export function resetPose(pose) {
  pose.recoil = 0;
  pose.kick = 0;
  pose.pitch = 0;
  pose.roll = 0;
}

// 标题界面：所有姿态回落到静止
export function settlePose(pose, dt) {
  pose.recoil = damp(pose.recoil, 0, 9, dt);
  pose.kick = damp(pose.kick, 0, 7, dt);
  pose.pitch = damp(pose.pitch, 0, 8, dt);
  pose.roll = damp(pose.roll, 0, 6, dt);
}

// 行驶中：加速抬头、转向侧倾、开火后坐
export function updatePose(pose, dt, accel, steer, speed, maxF) {
  pose.recoil = damp(pose.recoil, 0, 9, dt);
  pose.kick = damp(pose.kick, 0, 7, dt);
  pose.pitch = damp(pose.pitch, clamp(-accel * 0.004, -0.06, 0.06) - pose.kick * 0.05, 8, dt);
  pose.roll = damp(pose.roll, steer * (speed / maxF) * 0.05, 6, dt);
}

export function syncModel(model, drive, pose) {
  model.root.position.set(drive.pos.x, 0, drive.pos.z);
  model.root.rotation.y = drive.heading;
  model.turret.rotation.y = drive.turretYaw - drive.heading;
  model.gun.position.z = GUN_Z - pose.recoil * 0.4;
  // 炮管俯仰：局部 +z 是炮口方向，抬头是对 X 轴的负旋转
  model.gun.rotation.x = -drive.gunPitch;
  // 防空枪架：偏航相对炮塔，俯仰同样绕 X 负转
  if (model.mgMount) model.mgMount.rotation.y = drive.mgYaw;
  if (model.mgGun) model.mgGun.rotation.x = -drive.mgPitch;
  model.hull.rotation.x = pose.pitch;
  model.hull.rotation.z = pose.roll;
  model.hull.position.y = Math.sin(drive.dist * 3.2) * 0.012 * Math.min(1, Math.abs(drive.speed) / 3);
  model.setDrive(drive.dist);
}
