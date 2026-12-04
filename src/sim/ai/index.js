// 兵种 AI 注册表：EnemyManager 每帧按 e.type 查表调用。
import { droneBrain } from "./drone.js";
import { buggyBrain } from "./buggy.js";
import { kamikazeBrain } from "./kamikaze.js";
import { mortarBrain } from "./mortar.js";

export const BRAINS = {
  drone: droneBrain,
  buggy: buggyBrain,
  kamikaze: kamikazeBrain,
  mortar: mortarBrain
};
