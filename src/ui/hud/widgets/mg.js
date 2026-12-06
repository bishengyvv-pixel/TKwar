// 机枪弹链：剩余比例 + 发数 / 换弹倒计时。A 案下机枪是主武器，必须一眼看到余弹。
import { setClass, setText, setWidth } from "../dom.js";

export function createMgWidget(el) {
  let low = null;
  let reloading = null;
  return {
    update(model) {
      const mg = model.mg;
      setWidth(el.mgFill, mg.ratio);
      setText(el.mgNum, mg.text);
      if (low !== mg.low) {
        low = mg.low;
        setClass(el.mg, "low", mg.low);
      }
      if (reloading !== mg.reloading) {
        reloading = mg.reloading;
        setClass(el.mg, "reloading", mg.reloading);
      }
    }
  };
}
