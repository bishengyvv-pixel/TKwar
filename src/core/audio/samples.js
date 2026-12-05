// 采样音效数据：构建期由 esbuild 的 dataurl loader 内联成 `data:audio/ogg;base64,…`，
// 运行时不会发出任何网络/文件请求，`file://` 双击仍可播放。
// 主炮 / 引擎 / 履带用的是虎式采样（docs/audio/tiger/），其余仍是通用素材。
import mg01 from "../../../assets/sfx/mg_01.ogg";
import mg02 from "../../../assets/sfx/mg_02.ogg";
import hitMetal from "../../../assets/sfx/hit_metal.ogg";
import casing from "../../../assets/sfx/casing.ogg";
import explosionSmall from "../../../assets/sfx/explosion_small.ogg";
import explosionBig from "../../../assets/sfx/explosion_big.ogg";
import tigerFire1 from "../../../assets/sfx/tiger/tiger_fire_1.ogg";
import tigerFire2 from "../../../assets/sfx/tiger/tiger_fire_2.ogg";
import tigerFire4 from "../../../assets/sfx/tiger/tiger_fire_4.ogg";
import tigerIdle from "../../../assets/sfx/tiger/tiger_idle.ogg";
import tigerRpm66 from "../../../assets/sfx/tiger/tiger_rpm66.ogg";
import tigerRpm99 from "../../../assets/sfx/tiger/tiger_rpm99.ogg";
import tigerTracks from "../../../assets/sfx/tiger/tiger_tracks.ogg";
import tigerTracksScrape from "../../../assets/sfx/tiger/tiger_tracks_scrape.ogg";
import tigerTrigger from "../../../assets/sfx/tiger/tiger_trigger.ogg";
import tigerCorebass from "../../../assets/sfx/tiger/tiger_corebass.ogg";
import tigerBodyInt from "../../../assets/sfx/tiger/tiger_body_int.ogg";

export const SAMPLE_DATA = {
  mg_01: mg01,
  mg_02: mg02,
  hit_metal: hitMetal,
  casing,
  explosion_small: explosionSmall,
  explosion_big: explosionBig,
  tiger_fire_1: tigerFire1,
  tiger_fire_2: tigerFire2,
  tiger_fire_4: tigerFire4,
  tiger_idle: tigerIdle,
  tiger_rpm66: tigerRpm66,
  tiger_rpm99: tigerRpm99,
  tiger_tracks: tigerTracks,
  tiger_tracks_scrape: tigerTracksScrape,
  tiger_trigger: tigerTrigger,
  tiger_corebass: tigerCorebass,
  tiger_body_int: tigerBodyInt
};

export const SAMPLE_IDS = Object.keys(SAMPLE_DATA);
