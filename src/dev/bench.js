// 受击测试台（16-hitlab.md）：载具居中、右键环绕、左键点哪儿打哪儿。
// 只负责"相机 / 输入 / 面板 / 表现"；命中与结算仍走 sim（hitlab → hurtPlayer → modules）。
import * as THREE from "three";
import { AMMO, AMMO_ORDER, DEFAULT_AMMO, getAmmo } from "../sim/ammo.js";
import { getVehicle, DEFAULT_VEHICLE } from "../sim/vehicles/index.js";
import { rayModule, shotFromRay } from "../sim/player/hitlab.js";

const FACE_NAME = { front: "正面", rear: "后面", left: "左侧", right: "右侧", top: "顶部", bottom: "底部" };
const COLOR = { ok: "#7dff9a", mid: "#ffd23f", low: "#ff7a59", dead: "#e63946" };

const CSS = `
body.bench #hud > * { display: none !important; }
body.bench #hud > #banner, body.bench #hud > #toast { display: block !important; }
body.bench #hud { pointer-events: none; }
#bench-ui { position: fixed; inset: 0; pointer-events: none; font-family: "Trebuchet MS", "Microsoft YaHei", sans-serif; color: #fff1d6; z-index: 40; }
#bench-panel { position: absolute; top: 16px; right: 16px; width: 300px; padding: 12px 14px; border-radius: 12px;
  background: rgba(26, 20, 48, 0.86); border: 2px solid #1a1430; box-shadow: 6px 6px 0 rgba(0, 0, 0, 0.35);
  pointer-events: auto; font-size: 12px; line-height: 1.5; }
#bench-panel.hidden { display: none; }
#bench-panel h3 { margin: 0 0 8px; font-size: 14px; color: #ffd23f; letter-spacing: 1px; }
#bench-panel h3 span { float: right; font-size: 11px; color: #9b8bbf; font-weight: normal; }
#bench-panel .sep { height: 1px; margin: 8px 0; background: rgba(255, 241, 214, 0.18); }
#bench-panel .row { display: flex; align-items: center; gap: 6px; margin: 3px 0; }
#bench-panel .row .tag { width: 56px; color: #cfc3e6; white-space: nowrap; }
#bench-panel .row .bar { flex: 1; height: 6px; border-radius: 3px; background: rgba(255, 255, 255, 0.14); overflow: hidden; }
#bench-panel .row .fill { display: block; height: 100%; width: 100%; background: #7dff9a; transition: width 0.15s; }
#bench-panel .row .num { width: 54px; text-align: right; color: #ffd23f; }
#bench-panel .row.broken .fill { background: #6b6472; }
#bench-panel .row.broken .num { color: #e63946; }
#bench-panel .ammo { cursor: pointer; padding: 1px 4px; border-radius: 4px; }
#bench-panel .ammo.sel { background: rgba(255, 210, 63, 0.18); color: #ffd23f; }
#bench-panel .ammo .pen { float: right; color: #9be8f5; }
#bench-panel #bench-last { min-height: 32px; color: #ffd23f; font-weight: 700; }
#bench-panel #bench-last small { display: block; font-weight: 400; color: #cfc3e6; margin-top: 2px; }
#bench-panel #bench-log { margin-top: 4px; color: #b8a9d6; font-size: 11px; line-height: 1.45; white-space: pre-line; }
#bench-panel .keys { margin-top: 8px; color: #9b8bbf; font-size: 11px; line-height: 1.5; }
#bench-hover { position: absolute; left: 24px; bottom: 26px; font-size: 12px; color: #ffd23f; text-shadow: 0 2px 0 rgba(0,0,0,0.5); }
#bench-hover.dim { color: #9b8bbf; }
#bench-card { position: absolute; left: 50%; bottom: 96px; transform: translateX(-50%); padding: 10px 18px; border-radius: 10px;
  background: rgba(26, 20, 48, 0.9); border: 2px solid #1a1430; font-size: 15px; font-weight: 700; opacity: 0; transition: opacity 0.18s; }
#bench-card.show { opacity: 1; }
#bench-card.hit { color: #ffd23f; }
#bench-card.no { color: #ff7a59; }
#bench-card small { display: block; font-size: 12px; font-weight: 400; color: #cfc3e6; margin-top: 3px; }
#bench-dot { position: absolute; left: 50%; top: 50%; width: 10px; height: 10px; margin: -5px 0 0 -5px; border: 2px solid rgba(255, 241, 214, 0.75); border-radius: 50%; }
#bench-dot::after { content: ""; position: absolute; left: 50%; top: 50%; width: 2px; height: 2px; margin: -1px 0 0 -1px; background: #fff1d6; border-radius: 50%; }
#bench-ring { position: absolute; width: 14px; height: 14px; margin: -7px 0 0 -7px; border: 2px solid #9be8f5; border-radius: 50%;
  opacity: 0.75; pointer-events: none; }
#bench-ring.on-car { border-color: #ffd23f; opacity: 1; }
`;

function css() {
  if (document.getElementById("bench-style")) return;
  const tag = document.createElement("style");
  tag.id = "bench-style";
  tag.textContent = CSS;
  document.head.appendChild(tag);
}

function el(tag, cls, html) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (html !== undefined) node.innerHTML = html;
  return node;
}

export function enterBench(game) {
  if (game.benchMode && game.bench) return game.bench;
  const q = new URLSearchParams(location.search);
  const vehicleId = q.get("vehicle") || DEFAULT_VEHICLE;
  const profile = getVehicle(vehicleId);

  game.benchMode = true;
  game.rangeMode = true;
  game.state = "PLAYING";
  game.phase = "RANGE";
  game.timeScale = 1;
  document.body.classList.add("bench", "playing");
  css();
  if (game.menus && game.menus.hideAll) game.menus.hideAll();

  const cam = game.camera.camera;
  const camState = { fov: cam.fov, near: cam.near, far: cam.far };
  cam.fov = 50;
  cam.near = 0.1;
  cam.far = 620; // 天空球半径 520，远裁剪面必须放得下（16-hitlab.md §2.2 的 400 会切掉天空）
  cam.updateProjectionMatrix();

  const player = game.player;
  player.reset();
  player.model.root.position.set(0, 0, 0);
  player.model.root.rotation.y = 0;
  player.pos.x = 0;
  player.pos.z = 0;
  player.heading = 0;
  player.turretYaw = 0;
  game.wrecks.clear();

  // ---------- 生命周期 ----------
  let closed = false;
  const cleanups = [];
  const on = (target, type, fn, opts) => {
    target.addEventListener(type, fn, opts);
    cleanups.push(() => target.removeEventListener(type, fn, opts));
  };

  // ---------- 相机状态 ----------
  const view = { yaw: Math.PI, pitch: 0.34, dist: 12 };
  const want = { yaw: view.yaw, pitch: view.pitch, dist: view.dist };
  const center = new THREE.Vector3(0, profile.centerY, 0);
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  const ndc = new THREE.Vector2();

  // ---------- 弹药 ----------
  let ammo = getAmmo(DEFAULT_AMMO);
  let stats = { fired: 0, hits: 0 };

  // ---------- UI ----------
  const ui = el("div");
  ui.id = "bench-ui";
  document.body.appendChild(ui);
  const panel = el("div");
  panel.id = "bench-panel";
  panel.innerHTML = `<h3>${profile.name} · 受击测试台 <span>F2 收起</span></h3>
    <div id="bench-hp"></div>
    <div class="sep"></div>
    <div id="bench-mods"></div>
    <div class="sep"></div>
    <div class="row" style="color:#cfc3e6"><span class="tag">弹药</span><span style="flex:1">点击 / 1–9</span><span class="num">穿深</span></div>
    <div id="bench-ammo"></div>
    <div class="sep"></div>
    <div id="bench-last">上次：—</div>
    <div id="bench-log"></div>
    <div class="keys">右键拖动环绕 · 滚轮 6–26 · 左键开火 · B 装甲盒 · R 重置</div>`;
  ui.appendChild(panel);
  const hpEl = panel.querySelector("#bench-hp");
  const modsEl = panel.querySelector("#bench-mods");
  const ammoEl = panel.querySelector("#bench-ammo");
  const lastEl = panel.querySelector("#bench-last");
  const logEl = panel.querySelector("#bench-log");
  const hover = el("div");
  hover.id = "bench-hover";
  hover.className = "dim";
  hover.textContent = "把鼠标移到车上";
  ui.appendChild(hover);
  const card = el("div");
  card.id = "bench-card";
  ui.appendChild(card);
  const dot = el("div");
  dot.id = "bench-dot";
  ui.appendChild(dot);
  const ring = el("div");
  ring.id = "bench-ring";
  ui.appendChild(ring);

  const modRows = {};
  for (const id of profile.order) {
    const mod = profile.modules[id];
    if (!mod || !(mod.hp > 0)) continue;
    const row = el("div", "row");
    row.innerHTML = `<span class="tag">${mod.name}</span><span class="bar"><span class="fill"></span></span><span class="num"></span>`;
    modsEl.appendChild(row);
    modRows[id] = { row, fill: row.querySelector(".fill"), num: row.querySelector(".num") };
  }

  function renderAmmo() {
    ammoEl.innerHTML = "";
    AMMO_ORDER.forEach((id, i) => {
      const a = AMMO[id];
      const line = el("div", "row ammo" + (a.id === ammo.id ? " sel" : ""));
      line.innerHTML = `<span class="tag" style="width:14px">${a.id === ammo.id ? "●" : "○"}</span>
        <span style="flex:1">${a.name}</span><span class="pen">${a.pen}mm · ${a.damage}</span>`;
      line.addEventListener("click", () => selectAmmo(id));
      line.dataset.key = String(i + 1);
      ammoEl.appendChild(line);
    });
  }

  function selectAmmo(id) {
    ammo = getAmmo(id);
    renderAmmo();
  }

  function selectVehicle(id) {
    location.search = "?range&vehicle=" + encodeURIComponent(id);
  }

  // ---------- 装甲盒线框 ----------
  const boxGroup = new THREE.Group();
  boxGroup.visible = false;
  game.scene.add(boxGroup);
  const turretGroup = new THREE.Group();
  boxGroup.add(turretGroup);
  const boxMeshes = {};
  for (const id of profile.order) {
    const mod = profile.modules[id];
    if (!mod) continue;
    const [x0, y0, z0, x1, y1, z1] = mod.box;
    const geo = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    const edges = new THREE.EdgesGeometry(geo);
    const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: mod.structural ? 0x9be8f5 : 0xffd23f }));
    line.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    (profile.turretIds.indexOf(id) >= 0 ? turretGroup : boxGroup).add(line);
    boxMeshes[id] = line;
  }

  // ---------- 射线 ----------
  function rayAt(clientX, clientY) {
    const rect = game.canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    tmpA.set(ndc.x, ndc.y, 0.5).unproject(cam);
    const origin = cam.position.clone();
    const dir = tmpA.sub(origin).normalize();
    return { origin, dir };
  }

  function pose() {
    return { pos: { x: player.pos.x, z: player.pos.z }, heading: player.heading, turretYaw: player.turretYaw, vehicle: profile.id };
  }

  function hitAt(clientX, clientY) {
    const { origin, dir } = rayAt(clientX, clientY);
    return rayModule({ x: origin.x, y: origin.y, z: origin.z }, { x: dir.x, y: dir.y, z: dir.z }, pose(), profile);
  }

  // ---------- 开火 ----------
  const log = [];
  let cardTimer = 0;

  function showCard(main, sub, ok) {
    card.className = "show " + (ok ? "hit" : "no");
    card.innerHTML = main + (sub ? `<small>${sub}</small>` : "");
    cardTimer = 2.4;
  }

  function fire(clientX, clientY) {
    const { origin, dir } = rayAt(clientX, clientY);
    const shot = shotFromRay({ x: origin.x, y: origin.y, z: origin.z }, { x: dir.x, y: dir.y, z: dir.z }, pose(), profile);
    game.sfx(ammo.sound);
    const mz = player.muzzleWorld(tmpB);
    game.vfx.muzzleFlash({ x: mz.x, y: mz.y, z: mz.z }, { x: dir.x, y: dir.y, z: dir.z }, 0.45);
    stats.fired += 1;
    if (!shot) {
      showCard("未命中", "射线未与车体相交", false);
      addLog(`—  ${ammo.name} → 未命中`);
      return;
    }
    stats.hits += 1;
    game.hurtPlayer(ammo.damage, shot.x, shot.z, {
      x: shot.x,
      y: shot.y,
      z: shot.z,
      dx: shot.dx,
      dy: shot.dy,
      dz: shot.dz,
      kind: ammo.kind,
      pen: ammo.pen,
      source: "bench"
    });
    game.vfx.tracer(
      { x: origin.x + dir.x * 3, y: origin.y + dir.y * 3, z: origin.z + dir.z * 3 },
      { x: shot.x, y: shot.y, z: shot.z },
      ammo.tracer,
      0.07
    );
    const res = player.lastHit || {};
    const face = FACE_NAME[res.face] || "";
    const mod = profile.modules[res.moduleId];
    const label = (mod ? mod.name : res.moduleId || "") + (face ? face : "");
    if (res.penetrated) {
      showCard(`击穿 · ${label} · 等效 ${res.thickness}mm`, `${ammo.name} ${ammo.pen}mm · 结构 −${Math.round(res.structureLoss)}`, true);
      addLog(`AP  ${label} ${res.thickness} → 击穿 −${Math.round(res.structureLoss)}`);
    } else {
      showCard(`未击穿 · ${label} ${res.thickness}mm`, `${ammo.name} ${ammo.pen}mm · 结构 −${Math.round(res.structureLoss)}`, false);
      addLog(`${ammo.kind.toUpperCase()}  ${label} ${res.thickness} → 未击穿 −${Math.round(res.structureLoss)}`);
    }
    if (res.broke) {
      game.hud.banner((profile.modules[res.broke] || {}).name + "被击毁", "机动/火力受损", "warn");
    }
  }

  function addLog(line) {
    log.unshift(line);
    log.length = Math.min(log.length, 8);
    logEl.textContent = log.join("\n");
  }

  // ---------- 输入 ----------
  let drag = null;
  on(game.canvas, "contextmenu", (e) => e.preventDefault());
  on(game.canvas, "pointerdown", (e) => {
    if (e.button === 2) {
      drag = { x: e.clientX, y: e.clientY, moved: 0 };
      game.canvas.setPointerCapture(e.pointerId);
    }
  });
  on(game.canvas, "pointermove", (e) => {
    if (drag) {
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag.x = e.clientX;
      drag.y = e.clientY;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      want.yaw -= dx * 0.006;
      want.pitch = Math.max(-0.07, Math.min(1.08, want.pitch + dy * 0.006));
    }
    ring.style.left = e.clientX + "px";
    ring.style.top = e.clientY + "px";
    const hit = hitAt(e.clientX, e.clientY);
    ring.classList.toggle("on-car", !!hit);
    if (hit) {
      const mod = hit.mod;
      const ok = ammo.pen >= hit.thickness;
      hover.className = "";
      hover.textContent = `${mod.name}${FACE_NAME[hit.face]} · ${Math.round(hit.thickness)}mm · ${ammo.name} ${ammo.pen}mm → 预计${ok ? "击穿" : "未击穿"}`;
    } else {
      hover.className = "dim";
      hover.textContent = "未指向车体";
    }
  });
  on(game.canvas, "pointerup", (e) => {
    if (e.button === 2) {
      drag = null;
      return;
    }
    if (e.button === 0) fire(e.clientX, e.clientY);
  });
  on(game.canvas, "wheel", (e) => {
    e.preventDefault();
    want.dist = Math.max(6, Math.min(26, want.dist * (e.deltaY > 0 ? 1.12 : 1 / 1.12)));
  }, { passive: false });

  function resetAll() {
    game.wrecks.clear();
    player.reset();
    player.model.root.visible = true;
    player.model.root.position.set(0, 0, 0);
    player.model.root.rotation.y = 0;
    player.pos.x = 0;
    player.pos.z = 0;
    player.heading = 0;
    player.turretYaw = 0;
    game.timeScale = 1;
    game.phase = "RANGE";
    card.className = "";
    lastEl.textContent = "上次：—";
    log.length = 0;
    logEl.textContent = "";
    stats = { fired: 0, hits: 0 };
  }

  on(window, "keydown", (e) => {
    if (e.code === "Escape") {
      e.preventDefault();
      exit();
      return;
    }
    if (e.code === "KeyB") {
      boxGroup.visible = !boxGroup.visible;
      return;
    }
    if (e.code === "KeyR") {
      resetAll();
      return;
    }
    if (e.code === "F2") {
      panel.classList.toggle("hidden");
      return;
    }
    const m = /^Digit([1-9])$/.exec(e.code);
    if (m) {
      const idx = Number(m[1]) - 1;
      if (idx < AMMO_ORDER.length) selectAmmo(AMMO_ORDER[idx]);
    }
  });

  const onDied = () => {
    setTimeout(() => { if (!closed) resetAll(); }, 400);
  };
  game.bus.on("player:died", onDied);
  cleanups.push(() => game.bus.off("player:died", onDied));

  // ---------- 面板刷新 ----------
  let acc = 0;
  function updatePanel(dt) {
    acc += dt;
    if (acc < 0.1) return;
    acc = 0;
    const hp = player.hp;
    const max = player.stats.maxHp;
    const ratio = max > 0 ? hp / max : 0;
    hpEl.innerHTML = `<div class="row"><span class="tag">结构</span><span class="bar"><span class="fill" style="width:${Math.round(ratio * 100)}%;background:${ratio > 0.5 ? COLOR.ok : ratio > 0.2 ? COLOR.mid : COLOR.low}"></span></span><span class="num">${Math.round(hp)} / ${max}</span></div>`;
    for (const id of Object.keys(modRows)) {
      const st = player.modules.list[id];
      const row = modRows[id];
      if (!st) continue;
      const r = st.max > 0 ? st.hp / st.max : 0;
      row.row.classList.toggle("broken", st.broken);
      row.fill.style.width = Math.round(r * 100) + "%";
      row.num.textContent = st.broken ? "失效" : `${Math.round(st.hp)} / ${st.max}`;
    }
    if (player.lastHit) {
      const res = player.lastHit;
      const mod = profile.modules[res.moduleId];
      const face = FACE_NAME[res.face] || "";
      lastEl.innerHTML = `${res.penetrated ? "击穿" : "未击穿"} · ${mod ? mod.name : ""}${face} ${res.thickness}mm<small>${ammo.name} ${ammo.pen}mm · 结构 −${Math.round(res.structureLoss)}</small>`;
    }
  }

  // ---------- 相机与主循环 ----------
  function updateCamera(dt) {
    const k = 1 - Math.exp(-14 * dt);
    const ka = 1 - Math.exp(-18 * dt);
    view.yaw += (want.yaw - view.yaw) * ka;
    view.pitch += (want.pitch - view.pitch) * ka;
    view.dist += (want.dist - view.dist) * k;
    const cp = Math.cos(view.pitch);
    cam.position.set(
      center.x + Math.sin(view.yaw) * cp * view.dist,
      center.y + Math.sin(view.pitch) * view.dist,
      center.z + Math.cos(view.yaw) * cp * view.dist
    );
    cam.lookAt(center.x, center.y, center.z);
    turretGroup.rotation.y = player.turretYaw;
  }

  // ---------- 退出 ----------
  function exit() {
    if (closed) return;
    closed = true;
    for (const fn of cleanups) fn();
    ui.remove();
    const style = document.getElementById("bench-style");
    if (style) style.remove();
    game.benchMode = false;
    game.rangeMode = false;
    game.bench = null;
    window.__range = null;
    document.body.classList.remove("bench");
    cam.fov = camState.fov;
    cam.near = camState.near;
    cam.far = camState.far;
    cam.updateProjectionMatrix();
    game.vfx.nearScale = 1;
    game.audio.nearAmount = 0;
    game.toTitle();
    game.sfx("ui");
  }

  function update(dt) {
    if (closed) return;
    updateCamera(dt);
    updatePanel(dt);
    if (cardTimer > 0) {
      cardTimer -= dt;
      if (cardTimer <= 0) card.className = "";
    }
  }

  function onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  }
  on(window, "resize", onResize);
  onResize();
  renderAmmo();

  const api = {
    vehicle: profile.id,
    ammo: ammo.id,
    selectVehicle,
    selectAmmo,
    aim(yawDeg, pitchDeg, dist) {
      want.yaw = (yawDeg * Math.PI) / 180;
      want.pitch = (pitchDeg * Math.PI) / 180;
      if (dist) want.dist = Math.max(6, Math.min(26, dist));
      view.yaw = want.yaw;
      view.pitch = want.pitch;
      view.dist = want.dist;
      updateCamera(0.016);
    },
    fireAt(x, y, z) {
      const origin = cam.position.clone();
      tmpB.set(x, y, z);
      const dir = tmpB.sub(origin).normalize();
      // 直接按世界坐标开火，不经过屏幕（给脚本用）
      const shot = shotFromRay({ x: origin.x, y: origin.y, z: origin.z }, { x: dir.x, y: dir.y, z: dir.z }, pose(), profile);
      if (!shot) return { hit: false };
      game.hurtPlayer(ammo.damage, shot.x, shot.z, {
        x: shot.x, y: shot.y, z: shot.z, dx: shot.dx, dy: shot.dy, dz: shot.dz,
        kind: ammo.kind, pen: ammo.pen, source: "bench"
      });
      return { hit: true, ...shot, result: player.lastHit };
    },
    hitModule(moduleId, face = "front", angleDeg = 0) {
      const mod = profile.modules[moduleId];
      if (!mod) return null;
      const box = mod.box;
      const cx = (box[0] + box[3]) / 2;
      const cy = (box[1] + box[4]) / 2;
      const cz = (box[2] + box[5]) / 2;
      const n = { front: [0, 0, 1], rear: [0, 0, -1], left: [-1, 0, 0], right: [1, 0, 0], top: [0, 1, 0] }[face] || [0, 0, 1];
      const point = {
        x: cx + n[0] * ((box[3] - box[0]) / 2),
        y: cy + n[1] * ((box[4] - box[1]) / 2),
        z: cz + n[2] * ((box[5] - box[2]) / 2)
      };
      const a = (angleDeg * Math.PI) / 180;
      const dir = { x: -n[0], y: -n[1], z: -n[2] };
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const rot = { x: dir.x * ca + dir.z * sa, y: dir.y, z: -dir.x * sa + dir.z * ca };
      const turn = profile.turretIds.indexOf(moduleId) >= 0;
      let wx = point.x;
      let wz = point.z;
      let dx = rot.x;
      let dz = rot.z;
      if (turn) {
        const ty = player.turretYaw;
        const c = Math.cos(ty);
        const s = Math.sin(ty);
        wx = point.x * c + point.z * s;
        wz = -point.x * s + point.z * c;
        dx = rot.x * c + rot.z * s;
        dz = -rot.x * s + rot.z * c;
      }
      const world = { x: wx + player.pos.x, y: point.y, z: wz + player.pos.z };
      game.hurtPlayer(ammo.damage, world.x, world.z, {
        x: world.x, y: world.y, z: world.z, dx, dy: rot.y, dz,
        kind: ammo.kind, pen: ammo.pen, source: "bench"
      });
      return { ...world, dx, dy: rot.y, dz, result: player.lastHit };
    },
    snapshot() {
      return {
        vehicle: profile.id,
        ammo: ammo.id,
        hp: player.hp,
        maxHp: player.stats.maxHp,
        alive: player.alive,
        modules: Object.keys(player.modules.list).map((id) => ({ id, hp: player.modules.list[id].hp, broken: player.modules.list[id].broken })),
        camera: { yaw: +(view.yaw * 180 / Math.PI).toFixed(1), pitch: +(view.pitch * 180 / Math.PI).toFixed(1), dist: +view.dist.toFixed(2) },
        stats
      };
    },
    matrix() {
      const rows = [];
      const prev = ammo.id;
      for (const aid of AMMO_ORDER) {
        const a = AMMO[aid];
        for (const id of profile.order) {
          const mod = profile.modules[id];
          if (!mod) continue;
          for (const face of ["front", "side", "rear", "top"]) {
            const armor = mod.armor;
            const t = face === "top" ? armor.top : face === "side" ? armor.side : armor[face];
            rows.push({ ammo: aid, module: id, face, thickness: t, pen: a.pen, penetrate: a.pen >= t });
          }
        }
      }
      api.selectAmmo(prev);
      return rows;
    },
    reset: resetAll,
    exit,
    showBoxes(on) {
      boxGroup.visible = !!on;
    }
  };
  window.__range = api;

  game.bench = { update, reset: resetAll, exit };
  return api;
}
