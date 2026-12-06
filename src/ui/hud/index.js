// HUD 编排层：持有 DOM 引用，把 view-model 分发给各个 widget。
// 每个 widget 只关心自己那几块元素，互不依赖。
import { $ } from "./dom.js";
import { buildHudModel, createHudModel } from "./model.js";
import { createArmorWidget } from "./widgets/armor.js";
import { createBannerWidget } from "./widgets/banner.js";
import { createBossWidget } from "./widgets/boss.js";
import { createCrosshairWidget } from "./widgets/crosshair.js";
import { createDangerWidget } from "./widgets/danger.js";
import { createHurtWidget } from "./widgets/hurt.js";
import { createMgWidget } from "./widgets/mg.js";
import { createModulesWidget } from "./widgets/modules.js";
import { createRadarWidget } from "./widgets/radar.js";
import { createReloadWidget } from "./widgets/reload.js";
import { createScoreWidget } from "./widgets/score.js";
import { createShieldWidget } from "./widgets/shield.js";
import { createWaveWidget } from "./widgets/wave.js";

function elements() {
  return {
    armor: $("armor"),
    hpFill: $("hp-fill"),
    hpGhost: $("hp-ghost"),
    hpNum: $("hp-num"),
    shield: $("shield"),
    shieldFill: $("shield-fill"),
    shieldText: $("shield-text"),
    wave: $("wave-text"),
    remain: $("remain-text"),
    boss: $("boss"),
    bossName: $("boss-name"),
    bossFill: $("boss-fill"),
    score: $("score-text"),
    combo: $("combo"),
    comboText: $("combo-text"),
    comboFill: $("combo-fill"),
    hi: $("hi-text"),
    reload: $("reload"),
    reloadArc: $("reload-arc"),
    reloadLabel: $("reload-label"),
    mg: $("mg"),
    mgFill: $("mg-fill"),
    mgNum: $("mg-num"),
    mgTag: $("mg-tag"),
    modules: $("modules"),
    radar: $("radar"),
    banner: $("banner"),
    bannerMain: $("banner-main"),
    bannerSub: $("banner-sub"),
    cross: $("crosshair"),
    crossGun: $("crosshair-gun"),
    danger: $("danger"),
    toast: $("toast"),
    hurtLayer: $("hurt-dir")
  };
}

export class Hud {
  constructor(game) {
    this.game = game;
    this.visible = false;
    this.root = $("hud");
    this.el = elements();
    this.model = createHudModel();
    this.state = { hurt: 0 };

    this.bannerWidget = createBannerWidget(this.el);
    this.hurtWidget = createHurtWidget(this.el, this.state);

    this.widgets = [
      createArmorWidget(this.el),
      createShieldWidget(this.el),
      createWaveWidget(this.el),
      createBossWidget(this.el),
      createScoreWidget(this.el),
      createReloadWidget(this.el),
      createMgWidget(this.el),
      createModulesWidget(this.el.modules),
      createCrosshairWidget(this.el),
      this.hurtWidget,
      createDangerWidget(this.el, this.state),
      this.bannerWidget,
      createRadarWidget(this.el)
    ];

    this.show(false);
  }

  show(on) {
    this.visible = !!on;
    this.root.classList.toggle("hidden", !on);
  }

  banner(main, sub = "", kind = "wave") {
    this.bannerWidget.banner(main, sub, kind);
  }

  toast(text) {
    this.bannerWidget.toast(text);
  }

  hurtFrom(sx, sz) {
    this.hurtWidget.add(sx, sz);
  }

  update(dt) {
    if (!this.visible) return;
    buildHudModel(this.game, this.model);
    for (let i = 0; i < this.widgets.length; i++) this.widgets[i].update(this.model, dt, this.state);
  }
}

export { formatInt } from "./format.js";
