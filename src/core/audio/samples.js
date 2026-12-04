// 采样音效数据：构建期由 esbuild 的 dataurl loader 内联成 `data:audio/ogg;base64,…`，
// 运行时不会发出任何网络/文件请求，`file://` 双击仍可播放。
import cannon01 from "../../../assets/sfx/cannon_01.ogg";
import cannon02 from "../../../assets/sfx/cannon_02.ogg";
import mg01 from "../../../assets/sfx/mg_01.ogg";
import mg02 from "../../../assets/sfx/mg_02.ogg";
import hitMetal from "../../../assets/sfx/hit_metal.ogg";
import casing from "../../../assets/sfx/casing.ogg";
import explosionSmall from "../../../assets/sfx/explosion_small.ogg";
import explosionBig from "../../../assets/sfx/explosion_big.ogg";
import engineLoop from "../../../assets/sfx/engine_loop.ogg";
import trackLoop from "../../../assets/sfx/track_loop.ogg";

export const SAMPLE_DATA = {
  cannon_01: cannon01,
  cannon_02: cannon02,
  mg_01: mg01,
  mg_02: mg02,
  hit_metal: hitMetal,
  casing,
  explosion_small: explosionSmall,
  explosion_big: explosionBig,
  engine_loop: engineLoop,
  track_loop: trackLoop
};

export const SAMPLE_IDS = Object.keys(SAMPLE_DATA);
