// 波次与剩余敌人数。
import { setText } from "../dom.js";

export function createWaveWidget(el) {
  return {
    update(model) {
      setText(el.wave, "第 " + model.wave + " 波");
      setText(el.remain, "剩余敌人 " + model.remaining);
    }
  };
}
