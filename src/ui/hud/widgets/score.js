// 得分、连击倍率与连击进度条；连击数上涨时触发一次弹跳动画。
import { setClass, setText, setWidth } from "../dom.js";

export function createScoreWidget(el) {
  let lastCombo = 0;
  return {
    update(model) {
      const s = model.score;
      setText(el.score, s.text);
      setText(el.comboText, s.comboText);
      setClass(el.combo, "on", s.combo > 0);
      setWidth(el.comboFill, s.comboRatio);
      if (s.combo > lastCombo) {
        el.combo.classList.remove("pop");
        void el.combo.offsetWidth;
        el.combo.classList.add("pop");
      }
      lastCombo = s.combo;
      setText(el.hi, s.hiText);
    }
  };
}
