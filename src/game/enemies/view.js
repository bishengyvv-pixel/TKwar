// 敌人表现层：模型容器、旋翼/车轮实例池、Boss 冲撞预警线与每帧姿态同步。
import * as THREE from "three";
import { PALETTE, toonMat, toonVertexMat, setFlash } from "../../render/toon.js";
import { rotorGeometry, rotorDiscGeometry, wheelGeometry, SpinPool, DRONE_ROTORS } from "../../render/models/index.js";

const HP = Math.PI / 2;
const MAX_UNITS = 28;

const _m = new THREE.Matrix4();
const _l = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);

export class EnemyView {
  constructor(game, templates) {
    this.templates = templates;
    this.wrecks = game.wrecks;
    this.group = new THREE.Group();
    game.scene.add(this.group);

    const E = PALETTE.enemy;
    this.rotors = new SpinPool(rotorGeometry(), toonMat(0xcfc7dd), MAX_UNITS * 4).addTo(game.scene);
    this.rotorDiscs = new SpinPool(rotorDiscGeometry(), new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false
    }), MAX_UNITS * 4).addTo(game.scene);
    this.rotorDiscs.main.renderOrder = 3;
    this.wheels = new SpinPool(wheelGeometry(0x2b2540, E.accent, E.dark), toonVertexMat(), MAX_UNITS * 4, 0.05).addTo(game.scene);
    this.wheels.main.castShadow = true;

    // Boss 冲撞预警线
    const line = new THREE.PlaneGeometry(1, 1);
    line.rotateX(-HP);
    this.chargeLine = new THREE.Mesh(line, new THREE.MeshBasicMaterial({
      color: PALETTE.fx.warn, transparent: true, opacity: 0.4, depthWrite: false
    }));
    this.chargeLine.visible = false;
    this.chargeLine.renderOrder = 2;
    game.scene.add(this.chargeLine);
  }

  add(model) {
    this.group.add(model);
  }

  remove(model) {
    this.group.remove(model);
  }

  // 击杀后模型留在原地变成黑灰残骸，周围起火，稍后由 WreckView 移出
  wreck(e) {
    if (this.wrecks) this.wrecks.wreck(e.model, { radius: Math.max(0.9, e.r), hold: e.type === "boss" ? 2.6 : 1.4, burn: e.type === "boss" ? 2.4 : 1.3 });
  }

  _syncFlash(e) {
    const f = e.flash > 0;
    if (f !== e.flashing) {
      setFlash(e.model, f);
      e.flashing = f;
    }
  }

  _renderDrone(e, dt) {
    const m = e.model;
    e.y = e.def.height + Math.sin(e.age * 2.4) * 0.14;
    m.position.set(e.x, e.y, e.z);
    m.rotation.set(Math.sin(e.age * 1.7) * 0.06, e.aim, Math.sin(e.age * 2.3) * 0.08);
    m.updateMatrix();
    e.spin += dt * 38;
    for (let k = 0; k < DRONE_ROTORS.length; k++) {
      const o = DRONE_ROTORS[k];
      _e.set(0, e.spin * (o[0] * o[2] > 0 ? 1 : -1), 0);
      _l.compose(_p.set(o[0], o[1], o[2]), _q.setFromEuler(_e), _one);
      _m.multiplyMatrices(m.matrix, _l);
      this.rotors.push(_m);
      this.rotorDiscs.push(_m);
    }
  }

  _renderVehicle(e, dt) {
    const m = e.model;
    const w = this.templates[e.type].parts.wheels;
    m.position.set(e.x, 0, e.z);
    m.rotation.set(0, e.heading, 0);
    m.updateMatrix();
    e.spin += (Math.hypot(e.vx, e.vz) * dt) / w.r;
    _s.set(w.w, w.r, w.r);
    for (let k = 0; k < w.slots.length; k++) {
      const s = w.slots[k];
      _e.set(e.spin, 0, 0);
      _l.compose(_p.set(s[0], s[1], s[2]), _q.setFromEuler(_e), _s);
      this.wheels.push(_m.multiplyMatrices(m.matrix, _l));
    }
    if (e.gun) e.gun.rotation.y = e.aim - e.heading;
  }

  _renderMortar(e) {
    const m = e.model;
    m.position.set(e.x, 0, e.z);
    m.rotation.set(0, e.aim, 0);
    if (e.tube) e.tube.position.y = 0.85 - e.recoil * 0.16;
  }

  // 返回本帧是否需要显示冲撞预警线
  _renderBoss(e) {
    const m = e.model;
    const b = e.boss;
    const shake = b.phase === "warn" ? Math.sin(e.age * 70) * 0.07 : 0;
    m.position.set(e.x + shake, 0, e.z);
    m.rotation.set(0, e.heading, 0);
    if (e.turret) e.turret.rotation.y = e.aim - e.heading;
    if (b.phase !== "warn") return false;
    const len = e.def.charge.speed * e.def.charge.duration;
    this.chargeLine.position.set(e.x + b.dx * (len / 2), 0.1, e.z + b.dz * (len / 2));
    this.chargeLine.rotation.y = Math.atan2(b.dx, b.dz);
    this.chargeLine.scale.set(e.r * 2, 1, len);
    this.chargeLine.material.opacity = 0.3 + 0.2 * Math.sin(e.age * 22);
    return true;
  }

  render(dt, list) {
    this.rotors.begin();
    this.rotorDiscs.begin();
    this.wheels.begin();
    let lineOn = false;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive) continue;
      this._syncFlash(e);
      if (e.type === "drone") this._renderDrone(e, dt);
      else if (e.type === "buggy" || e.type === "kamikaze") this._renderVehicle(e, dt);
      else if (e.type === "mortar") this._renderMortar(e);
      else if (this._renderBoss(e)) lineOn = true;
    }
    this.rotors.end();
    this.rotorDiscs.end();
    this.wheels.end();
    this.chargeLine.visible = lineOn;
  }
}
