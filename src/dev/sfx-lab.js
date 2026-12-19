// 音效试听台（?sfxp）：在游戏内直接听炮声/机枪/爆炸，并在"现状 / 冲击力方案"
// 两套总线参数之间 A/B。只用于开发调音，不参与正式玩法。
// 说明：面板是 DOM 覆盖层，pointer-events 为 auto；因为不锁指针，点击不会误开炮。
import { SAMPLE_ORDER } from "../core/audio/sample-map.js";

const SECTIONS = [
  {
    title: "主炮",
    items: [
      { key: "cannon", name: "单发炮声", hint: "1" },
      { key: "cannonSeq", name: "三连发（1.5s）", hint: "2" }
    ]
  },
  {
    title: "机枪",
    items: [
      { key: "mg", name: "单发", hint: "3" },
      { key: "mgBurst", name: "连射 2 秒（15/秒）", hint: "4" }
    ]
  },
  {
    title: "爆炸与命中",
    items: [
      { key: "explode", name: "小爆炸", hint: "5" },
      { key: "explodeBig", name: "大爆炸", hint: "6" },
      { key: "hit", name: "命中金属", hint: "7" },
      { key: "casing", name: "抛壳", hint: "8" }
    ]
  },
  {
    title: "其它",
    items: [
      { key: "pickup", name: "拾取", hint: "9" },
      { key: "ui", name: "界面", hint: "0" },
      { key: "horn", name: "号角", hint: "H" },
      { key: "lowHp", name: "低血提示", hint: "L" }
    ]
  }
];

const KEYS = {
  Digit1: "cannon",
  Digit2: "cannonSeq",
  Digit3: "mg",
  Digit4: "mgBurst",
  Digit5: "explode",
  Digit6: "explodeBig",
  Digit7: "hit",
  Digit8: "casing",
  Digit9: "pickup",
  Digit0: "ui",
  KeyH: "horn",
  KeyL: "lowHp",
  KeyB: "toggleBus"
};

const CSS = `
#sfx-lab {
  position: fixed; top: 18px; right: 18px; width: 286px; z-index: 60;
  background: rgba(26,20,48,.94); border: 2px solid #3b2f5e; border-radius: 12px;
  color: #fff1d6; font: 13px/1.5 "Trebuchet MS", "Microsoft YaHei", sans-serif;
  box-shadow: 0 10px 30px rgba(0,0,0,.45); overflow: hidden;
}
#sfx-lab .hd {
  display: flex; align-items: center; justify-content: space-between;
  padding: 9px 12px; background: #241c40; border-bottom: 1px solid #3b2f5e;
}
#sfx-lab .hd b { font-size: 14px; letter-spacing: .5px; }
#sfx-lab .hd small { color: #9d8fc0; font-size: 11px; }
#sfx-lab .body { padding: 10px 12px 12px; }
#sfx-lab h4 {
  margin: 10px 0 6px; font-size: 11px; letter-spacing: 1px; color: #9d8fc0;
  text-transform: uppercase;
}
#sfx-lab h4:first-child { margin-top: 0; }
#sfx-lab .row { display: flex; flex-wrap: wrap; gap: 6px; }
#sfx-lab button {
  flex: 1 1 auto; min-width: 84px; padding: 7px 9px; border-radius: 7px; cursor: pointer;
  border: 1px solid #4b3d73; background: #2c2348; color: #fff1d6;
  font: inherit; font-size: 12.5px; text-align: left;
}
#sfx-lab button:hover { background: #3a2e5e; border-color: #6c58a0; }
#sfx-lab button:active { transform: translateY(1px); }
#sfx-lab button .k {
  display: inline-block; min-width: 14px; margin-right: 5px; padding: 0 4px;
  border-radius: 4px; background: #4b3d73; color: #cfc3e6; font-size: 10.5px; text-align: center;
}
#sfx-lab .ab { display: flex; gap: 6px; margin-top: 10px; }
#sfx-lab .ab button.on { background: #ffd23f; color: #3a2c00; border-color: #ffd23f; font-weight: 700; }
#sfx-lab .meta {
  margin-top: 10px; padding-top: 8px; border-top: 1px solid #3b2f5e;
  color: #9d8fc0; font-size: 11.5px; display: grid; grid-template-columns: 1fr 1fr; gap: 2px 8px;
}
#sfx-lab .meta b { color: #fff1d6; font-weight: 600; }
#sfx-lab .tip { margin-top: 8px; color: #7d6d9c; font-size: 11px; }
`;

export function enterSfxLab(game) {
  const sys = game.audio;
  const last = { name: "-" };
  const style = document.createElement("style");
  style.id = "sfx-lab-style";
  style.textContent = CSS;
  document.head.appendChild(style);

  const el = document.createElement("div");
  el.id = "sfx-lab";
  const rows = SECTIONS.map(
    (sec) =>
      `<h4>${sec.title}</h4><div class="row">` +
      sec.items
        .map((it) => `<button data-key="${it.key}"><span class="k">${it.hint}</span>${it.name}</button>`)
        .join("") +
      "</div>"
  ).join("");

  el.innerHTML = `
    <div class="hd"><b>音效试听台</b><small>?sfxp · F2 收起</small></div>
    <div class="body">
      ${rows}
      <div class="ab">
        <button data-profile="now" class="on">A · 现状</button>
        <button data-profile="plan">B · 冲击力方案</button>
      </div>
      <div class="meta">
        <span>采样 <b id="lab-bank">-</b></span>
        <span>声部 <b id="lab-voices">-</b></span>
        <span>总线 <b id="lab-profile">现状</b></span>
        <span>最近 <b id="lab-last">-</b></span>
      </div>
      <div class="tip">A/B 切换的是总线：B 档抬高总线 + 换 4:1 压缩 + 炮声 +4dB。低音在小喇叭上会损失，建议戴耳机。</div>
    </div>`;
  document.body.appendChild(el);

  const q = (sel) => el.querySelector(sel);
  const stats = {
    bank: q("#lab-bank"),
    voices: q("#lab-voices"),
    profile: q("#lab-profile"),
    last: q("#lab-last")
  };

  function refresh() {
    const st = sys.stats ? sys.stats() : null;
    stats.bank.textContent = st ? `${st.bank}/${SAMPLE_ORDER.length}` : "-";
    stats.voices.textContent = st ? String(st.voiceTotal) : "-";
    stats.profile.textContent = sys.busProfile === "plan" ? "方案" : "现状";
    stats.last.textContent = last.name;
    el.querySelectorAll("[data-profile]").forEach((b) => {
      b.classList.toggle("on", b.dataset.profile === (sys.busProfile || "now"));
    });
  }

  function fire(key) {
    if (key === "toggleBus") {
      setProfile(sys.busProfile === "plan" ? "now" : "plan");
      return;
    }
    last.name = key;
    if (key === "cannonSeq") {
      seq("cannon", 3, 1500);
    } else if (key === "mgBurst") {
      seq("mg", 30, 1000 / 15, 2000);
    } else {
      play(key);
    }
    refresh();
  }

  function play(name) {
    try {
      sys.play(name);
    } catch (e) {
      // 忽略
    }
  }

  const timers = [];
  function seq(name, count, everyMs, totalMs) {
    const step = Math.max(16, everyMs);
    const n = totalMs ? Math.floor(totalMs / step) : count;
    for (let i = 0; i < n; i++) {
      timers.push(setTimeout(() => play(name), i * step));
    }
  }

  function setProfile(mode) {
    sys.setBusProfile(mode);
    refresh();
  }

  el.addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.profile) setProfile(b.dataset.profile);
    else if (b.dataset.key) fire(b.dataset.key);
  });

  let collapsed = false;
  function onKey(ev) {
    if (ev.code === "F2") {
      collapsed = !collapsed;
      el.querySelector(".body").style.display = collapsed ? "none" : "";
      ev.preventDefault();
      return;
    }
    const key = KEYS[ev.code];
    if (!key) return;
    ev.preventDefault();
    fire(key);
  }
  window.addEventListener("keydown", onKey);

  // 第一次点面板时浏览器才允许出声；AudioSys 自己也会在首次播放时建上下文
  refresh();
  const timer = setInterval(refresh, 200);
  window.__sfxLab = {
    play: fire,
    setProfile,
    stats: () => (sys.stats ? sys.stats() : null),
    dispose() {
      clearInterval(timer);
      timers.forEach(clearTimeout);
      window.removeEventListener("keydown", onKey);
      el.remove();
      style.remove();
      delete window.__sfxLab;
    }
  };
  return { dispose: () => window.__sfxLab && window.__sfxLab.dispose() };
}
