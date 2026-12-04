// 程序化模型：玩家坦克、四种敌人、Boss 与维修包。
// 约定：模型朝 +z；地面单位原点在地面中心，无人机原点在机身中心。
// root.userData.radius / height 供碰撞与特效使用。
export { trackBandGeometry, wheelGeometry, stadiumPath } from "./track.js";
export { buildTank } from "./tank.js";
export { DRONE_ROTORS, rotorGeometry, rotorDiscGeometry, buildDrone } from "./drone.js";
export { buildBuggy } from "./buggy.js";
export { buildKamikaze } from "./kamikaze.js";
export { buildMortar } from "./mortar.js";
export { buildBoss } from "./boss.js";
export { buildPickup } from "./pickup.js";
export { SpinPool, attachPreview } from "./pool.js";
