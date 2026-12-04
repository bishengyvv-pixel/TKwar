// 采样库：把内联的 base64 解码成 AudioBuffer。
// 单条失败只影响这一条，整体失败等价于纯合成版本。
import { SAMPLE_DATA } from "./samples.js";
import { SAMPLE_ORDER } from "./sample-map.js";
import { dataUrlToBuffer } from "./base64.js";

export { dataUrlToBuffer };

// 解码一条：兼容 Promise 与回调两种 decodeAudioData 实现。
function decode(ctx, buffer) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const ok = (b) => {
      if (!settled) {
        settled = true;
        resolve(b);
      }
    };
    const fail = (e) => {
      if (!settled) {
        settled = true;
        reject(e);
      }
    };
    const p = ctx.decodeAudioData(buffer, ok, fail);
    if (p && typeof p.then === "function") p.then(ok, fail);
  });
}

const yieldTick = () => new Promise((r) => setTimeout(r, 0));

// 逐条解码，每条之间让出一帧，避免 INTRO 卡顿。
export function preload(sys) {
  if (sys._preloading || sys.bankReady || sys.failed || !sys.ctx) return Promise.resolve(false);
  sys._preloading = true;
  const run = async () => {
    for (const id of SAMPLE_ORDER) {
      const url = SAMPLE_DATA[id];
      if (!url) continue;
      try {
        const buf = await decode(sys.ctx, dataUrlToBuffer(url));
        if (buf) sys.bank.set(id, buf);
      } catch (e) {
        // 单条失败：该 id 永不使用，play() 会退回合成
        sys.sampleFailed.push(id);
      }
      await yieldTick();
    }
    sys.bankReady = sys.bank.size > 0;
    sys._preloading = false;
    return sys.bankReady;
  };
  const task = run();
  if (task && typeof task.catch === "function") {
    task.catch(() => {
      sys._preloading = false;
    });
  }
  return task;
}
