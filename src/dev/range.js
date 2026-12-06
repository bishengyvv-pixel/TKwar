// 靶场 + 受击测试台（开发用）：地址带 ?range 时进入。
// 场景：正常游戏世界，但不刷波次；正前方放三个静止靶标练枪；
// 右侧面板是"受击测试台"，用键盘把一次命中打到自车上，走真实的 hurtPlayer 链路。
// 面板不接鼠标（pointer-events: none），避免与指针锁定下的开炮冲突。
import { MODULES, MODULE_IDS, PEN, createModuleState, resolveHit } from "../sim/player/modules.js";
import { FACES, FACE_NAME, buildShot, toWorld, faceAtAngle } from "../sim/player/hitlab.js";

const KINDS = [
  { id: "mg", name: "机枪", pen: PEN.mg, dmg: 5 },
  { id: "ap", name: "穿甲弹", pen: PEN.ap, dmg: 8 },
  { id: "he", name: "高爆弹", pen: PEN.he, dmg: 30 },
  { id: "boss", name: "重炮", pen: PEN.boss, dmg: 14 }
];

const PART_ORDER = ["auto", "turret", "turretRing", "trackL", "trackR", "engine", "hullFront", "hullRear"];

const AUTO_BY_FACE = {
  front: "hullFront",
  rear: "hullRear",
  left: "trackL",
  right: "trackR",
  top: "turret"
};

const MOD_NAME = {
  auto: "自动（按方位）",
  turret: "炮塔",
  turretRing: "炮塔环",
  trackL: "左履带",
  trackR: "右履带",
  engine: "发动机",
  hullFront: "车体前部",
  hullRear: "车体后部"
};

const CSS = `
#range-panel {
  position: fixed; top: 132px; right: 18px; width: 300px; z-index: 40;
  padding: 12px 14px; border-radius: 12px; pointer-events: none;
  background: rgba(18, 14, 36, 0.88); color: #fff1d6;
  border: 2px solid #1a1430; box-shadow: 0 6px 0 rgba(0, 0, 0, 0.35);
  font: 13px/1.5 "Trebuchet MS", "Microsoft YaHei", sans-serif;
}
#range-panel.hidden { display: none; }
#range-panel h3 { margin: 0 0 8px; font-size: 15px; color: #ffd23f; letter-spacing: 1px; }
#range-panel h3 span { float: right; font-size: 11px; color: #9b8bbf; font-weight: normal; }
#range-panel .row { display: flex; justify-content: space-between; gap: 8px; }
#range-panel .row b { color: #9be8f5; font-weight: 600; }
#range-panel .sep { height: 1px; margin: 8px 0; background: rgba(255, 241, 214, 0.18); }
#range-panel .mod { display: flex; align-items: center; gap: 6px; margin: 3px 0; font-size: 12px; }
#range-panel .mod .bar { flex: 1; height: 6px; border-radius: 3px; background: rgba(255, 255, 255, 0.14); overflow: hidden; }
#range-panel .mod .fill { height: 100%; width: 100%; background: #7dff9a; }
#range-panel .mod.broken .fill { background: #e63946; }
#range-panel .mod .tag { width: 56px; white-space: nowrap; color: #cfc3e6; }
#range-panel .mod .num { width: 42px; text-align: right; color: #ffd23f; }
#range-panel #r-result { min-height: 34px; font-weight: 700; color: #ffd23f; }
#range-panel #r-result small { display: block; font-weight: 400; color: #cfc3e6; margin-top: 2px; }
#range-panel #r-log { margin-top: 6px; color: #b8a9d6; font-size: 11px; line-height: 1.45; }
#range-panel .keys { margin-top: 8px; color: #9b8bbf; font-size: 11px; line-height: 1.5; }
`;

function el(tag, cls, html) {
  const d = document.createElement(tag);
  if (cls) d.className = cls;
  if (html !== undefined) d.innerHTML = html;
  return d;
}

function createPanel() {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);

  const root = el("div");
  root.id = "range-panel";
  root.innerHTML = `
    <h3>靶场 · 命中测试 <span>F2 收起</span></h3>
    <div class="row"><span>结构</span><b id="r-hp">—</b></div>
    <div id="r-mods"></div>
    <div class="sep"></div>
    <div class="row"><span>弹种（1–4）</span><b id="r-kind">—</b></div>
    <div class="row"><span>方位（5 / 6）</span><b id="r-face">—</b></div>
    <div class="row"><span>角度（7 / 8）</span><b id="r-angle">—</b></div>
    <div class="row"><span>部位（9）</span><b id="r-mod">—</b></div>
    <div class="sep"></div>
    <div id="r-result">尚未开炮</div>
    <div id="r-log"></div>
    <div class="keys">0 / Enter 开炮 · Backspace 重置自车 · T 重置靶标</div>
  `;
  document.body.appendChild(root);

  const mods = root.querySelector("#r-mods");
  const bars = {};
  for (const id of MODULE_IDS) {
    const row = el("div", "mod");
    row.innerHTML = `<span class="tag">${MODULES[id].name}</span>
      <span class="bar"><i class="fill"></i></span>
      <span class="num">—</span>`;
    mods.appendChild(row);
    bars[id] = { row, fill: row.querySelector(".fill"), num: row.querySelector(".num") };
  }

  return {
    root,
    hp: root.querySelector("#r-hp"),
    bars,
    kind: root.querySelector("#r-kind"),
    face: root.querySelector("#r-face"),
    angle: root.querySelector("#r-angle"),
    mod: root.querySelector("#r-mod"),
    result: root.querySelector("#r-result"),
    log: root.querySelector("#r-log"),
    toggle() {
      root.classList.toggle("hidden");
    }
  };
}

function spawnDummies(game) {
  game.enemies.clear();
  const spots = [
    ["drone", 0, 24],
    ["buggy", 7, 38],
    ["drone", -8, 52]
  ];
  for (const [type, x, z] of spots) game.enemies.spawn(type, x, z, 1);
}

function reviveInRange(game) {
  const p = game.player;
  p.reset();
  game.state = "PLAYING";
  game.phase = "RANGE";
  game.timeScale = 1;
  game.phaseT = 0;
  game.menus.hideAll();
  game.hud.show(true);
  document.body.classList.add("playing");
  game.input.lock();
  game.hud.banner("靶场", "自车已重置，继续测试", "clear");
}

export function enterRange(game) {
  game.startGame();
  game.rangeMode = true;
  game.director.reset();
  game.projectiles.clear();
  game.pickups.clear();
  game.enemies.clear();
  game.phase = "RANGE";
  game.wave = 0;
  game.timeScale = 1;
  spawnDummies(game);

  const waveBox = document.querySelector(".wavebox");
  if (waveBox) waveBox.style.display = "none";
  const bossEl = document.getElementById("boss");
  if (bossEl) bossEl.style.display = "none";
  game.hud.banner("靶场模式", "正前方三个静止靶标 · 右侧为受击测试台", "wave");

  const panel = createPanel();
  const state = { kind: 1, face: 0, angle: 0, part: 0, hidden: false, log: [] };

  function moduleId() {
    const p = PART_ORDER[state.part];
    return p === "auto" ? AUTO_BY_FACE[FACES[state.face]] : p;
  }

  function snapshot() {
    const p = game.player;
    return {
      hp: Math.round(p.hp),
      maxHp: p.stats.maxHp,
      alive: p.alive,
      state: game.state,
      phase: game.phase,
      modules: MODULE_IDS.map((id) => ({
        id,
        name: MODULES[id].name,
        hp: p.modules.list[id].hp,
        max: p.modules.list[id].max,
        broken: p.modules.list[id].broken
      })),
      broken: p.broken.slice(),
      lastHit: p.lastHit,
      dummies: game.enemies.list.filter((e) => e.alive).length
    };
  }

  function fire() {
    const p = game.player;
    if (!p.alive || game.state !== "PLAYING") return null;
    const kind = KINDS[state.kind];
    const shot = buildShot({ moduleId: moduleId(), face: FACES[state.face], angle: (state.angle * Math.PI) / 180 });
    const w = toWorld(shot, p.pos, p.heading);
    const from = { x: w.x - w.dx * 26, y: w.y - w.dy * 26, z: w.z - w.dz * 26 };
    if (game.vfx) game.vfx.tracer(from, { x: w.x, y: w.y, z: w.z }, 0xffd27a);
    const dealt = game.hurtPlayer(kind.dmg, w.x, w.z, {
      x: w.x, y: w.y, z: w.z,
      dx: w.dx, dy: w.dy, dz: w.dz,
      kind: kind.id, pen: kind.pen, source: "range"
    });
    const last = p.lastHit || {};
    const line =
      kind.name + " " + FACE_NAME[FACES[state.face]] + state.angle + "° → " +
      (last.text || "—") + " · " + (MODULES[last.moduleId] ? MODULES[last.moduleId].name : "车外") +
      (last.thickness ? " " + last.thickness + "mm" : "") +
      (dealt > 0 ? " · 结构 -" + Math.round(dealt) : "");
    state.log.unshift(line);
    if (state.log.length > 5) state.log.pop();
    render(last, dealt);
    return { line, last, dealt, snapshot: snapshot() };
  }

  function render(last, dealt) {
    const s = snapshot();
    panel.hp.textContent = s.hp + " / " + s.maxHp + (s.alive ? "" : "（阵亡）");
    for (const m of s.modules) {
      const b = panel.bars[m.id];
      const pct = Math.max(0, Math.round((m.hp / m.max) * 100));
      b.fill.style.width = pct + "%";
      b.num.textContent = m.broken ? "失效" : m.hp;
      b.row.classList.toggle("broken", m.broken);
    }
    const k = KINDS[state.kind];
    panel.kind.textContent = k.name + " " + k.pen + "mm / " + k.dmg;
    panel.face.textContent = FACE_NAME[FACES[state.face]] + (faceAtAngle(FACES[state.face], (state.angle * Math.PI) / 180) === "side" ? "（斜）" : "");
    panel.angle.textContent = state.angle + "°";
    panel.mod.textContent = MOD_NAME[PART_ORDER[state.part]];
    if (last) {
      panel.result.innerHTML =
        (last.text || "—") + "　" + (MODULES[last.moduleId] ? MODULES[last.moduleId].name : "车外") +
        (last.thickness ? `<small>等效厚度 ${last.thickness}mm · 穿深 ${k.pen}mm · 结构 -${Math.round(dealt || 0)}</small>` : `<small>结构 -${Math.round(dealt || 0)}</small>`);
    }
    panel.log.textContent = state.log.join("\n");
  }

  function bindKeys() {
    window.addEventListener("keydown", (e) => {
      if (game.state !== "PLAYING" && e.code !== "F2") return;
      if (e.repeat) return;
      switch (e.code) {
        case "Digit1": state.kind = 0; render(); break;
        case "Digit2": state.kind = 1; render(); break;
        case "Digit3": state.kind = 2; render(); break;
        case "Digit4": state.kind = 3; render(); break;
        case "Digit5": state.face = (state.face + FACES.length - 1) % FACES.length; render(); break;
        case "Digit6": state.face = (state.face + 1) % FACES.length; render(); break;
        case "Digit7": state.angle = Math.max(0, state.angle - 10); render(); break;
        case "Digit8": state.angle = Math.min(40, state.angle + 10); render(); break;
        case "Digit9": state.part = (state.part + 1) % PART_ORDER.length; render(); break;
        case "Digit0":
        case "Enter":
        case "NumpadEnter": fire(); break;
        case "Backspace": reviveInRange(game); render(); break;
        case "KeyT": spawnDummies(game); game.hud.banner("靶标已重置", "三个静止靶标", "clear"); render(); break;
        case "F2": panel.toggle(); state.hidden = !state.hidden; break;
        default: break;
      }
    });
  }

  // 阵亡后在靶场里自动复活，避免每测一次就进结算
  game.bus.on("player:died", () => {
    if (!game.rangeMode) return;
    setTimeout(() => reviveInRange(game), 400);
  });

  bindKeys();
  render();
  setInterval(() => {
    if (!state.hidden && game.state === "PLAYING") render();
  }, 200);

  // 自动化入口：受击矩阵、单次命中、状态快照
  const api = {
    fire,
    snapshot,
    reset: () => { reviveInRange(game); render(); },
    dummies: () => { spawnDummies(game); render(); },
    set: (patch) => { Object.assign(state, patch); render(); },
    matrix() {
      const rows = [];
      const kinds = KINDS.map((k) => k.id);
      for (const id of MODULE_IDS.concat(["hullFront", "hullRear"])) {
        for (const face of ["front", "rear", "left", "right", "top"]) {
          for (const angle of [0, 30, 60]) {
            const shot = buildShot({ moduleId: id, face, angle: (angle * Math.PI) / 180 });
            const row = { module: id, face, angle };
            for (const kind of kinds) {
              const res = resolveHit({
                amount: 10, pen: PEN[kind], kind,
                x: shot.x, y: shot.y, z: shot.z, dx: shot.dx, dy: shot.dy, dz: shot.dz,
                pos: { x: 0, z: 0 }, heading: 0, turretYaw: 0
              }, createModuleState(), () => 0.5);
              row[kind] = res.text + (res.thickness ? "/" + res.thickness : "");
            }
            rows.push(row);
          }
        }
      }
      if (console.table) console.table(rows);
      return rows;
    }
  };
  window.__range = api;
  return api;
}
