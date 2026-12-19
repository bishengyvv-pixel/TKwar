// 采样音效数据：构建期由 esbuild 的 dataurl loader 内联成 `data:audio/ogg;base64,…`，
// 运行时不发出任何网络/文件请求，`file://` 双击仍可播放。
// 主炮 / 爆炸 / 引擎 / 履带用从 RCSM 包里筛出的素材（docs/audio/tiger、docs/audio/candidates）。
import mg01 from "../../../assets/sfx/mg_01.ogg";
import mg02 from "../../../assets/sfx/mg_02.ogg";
import hitMetal from "../../../assets/sfx/hit_metal.ogg";
import casing from "../../../assets/sfx/casing.ogg";
import cannonBlast from "../../../assets/sfx/cannon_blast.ogg";
import cannonBlast2 from "../../../assets/sfx/cannon_blast_2.ogg";
import cannonExpl from "../../../assets/sfx/cannon_expl.ogg";
import corebassThump from "../../../assets/sfx/corebass_thump.ogg";
import corebassDeep from "../../../assets/sfx/corebass_deep.ogg";
import explSmoke3 from "../../../assets/sfx/expl_smoke_3.ogg";
import expBig from "../../../assets/sfx/exp_big.ogg";
import tigerIdle from "../../../assets/sfx/tiger/tiger_idle.ogg";
import tigerCruise from "../../../assets/sfx/tiger/tiger_cruise.ogg";
import tigerMax from "../../../assets/sfx/tiger/tiger_max.ogg";
import tigerStart from "../../../assets/sfx/tiger/tiger_start.ogg";
import tigerTracks from "../../../assets/sfx/tiger/tiger_tracks.ogg";
import tigerTracksScrape from "../../../assets/sfx/tiger/tiger_tracks_scrape.ogg";
import tigerBodyInt from "../../../assets/sfx/tiger/tiger_body_int.ogg";

export const SAMPLE_DATA = {
  mg_01: mg01,
  mg_02: mg02,
  hit_metal: hitMetal,
  casing,
  cannon_blast: cannonBlast,
  cannon_blast_2: cannonBlast2,
  cannon_expl: cannonExpl,
  corebass_thump: corebassThump,
  corebass_deep: corebassDeep,
  expl_smoke_3: explSmoke3,
  exp_big: expBig,
  tiger_idle: tigerIdle,
  tiger_cruise: tigerCruise,
  tiger_max: tigerMax,
  tiger_start: tigerStart,
  tiger_tracks: tigerTracks,
  tiger_tracks_scrape: tigerTracksScrape,
  tiger_body_int: tigerBodyInt
};

export const SAMPLE_IDS = Object.keys(SAMPLE_DATA);
