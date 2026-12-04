// 弹道表现层：弹体 / 子弹 / 迫击炮 / 预警圈的实例池与每帧提交。
import * as THREE from "three";
import { PALETTE, buildColored, toonMeshOf, toonVertexMat, glowMat, P, cyl, sph } from "../../render/toon.js";
import { SpinPool } from "../../render/models/index.js";

const HP = Math.PI / 2;
const MAX_SHELL = 16;
const MAX_BULLET = 96;
const MAX_BOSS_SHELL = 24;
const MAX_MORTAR = 24;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _z = new THREE.Vector3(0, 0, 1);
const _d = new THREE.Vector3();

export class ProjectileView {
  constructor(game) {
    const scene = game.scene;

    // 玩家炮弹：黄色弹体 + 红色弹头
    const shellGeo = toonMeshOf(buildColored([
      P(cyl(0.16, 0.16, 0.7, 8), 0xffd23f, 0, 0, 0, HP),
      P(cyl(0, 0.16, 0.34, 8), 0xff4d3d, 0, 0, 0.52, HP)
    ], 0)).geometry;
    this.shellPool = new SpinPool(shellGeo, toonVertexMat(), MAX_SHELL, 0.04).addTo(scene);
    this.shellPool.main.castShadow = true;

    // 敌方子弹与 Boss 炮弹：沿飞行方向拉长的亮条
    const streak = new THREE.BoxGeometry(1, 1, 1);
    this.bulletPool = new SpinPool(streak, glowMat(PALETTE.fx.enemyTracer), MAX_BULLET).addTo(scene);
    this.bossPool = new SpinPool(streak, glowMat(0xff9f1c), MAX_BOSS_SHELL).addTo(scene);

    const mortarGeo = toonMeshOf(buildColored([
      P(sph(0.34, 8, 6), 0x33194f),
      P(cyl(0.13, 0.13, 0.3, 6), 0xff5a3c, 0, 0.3, 0)
    ], 0)).geometry;
    this.mortarPool = new SpinPool(mortarGeo, toonVertexMat(), MAX_MORTAR, 0.04).addTo(scene);
    this.mortarPool.main.castShadow = true;

    // 迫击炮预警圈：外圈固定，内盘随落地时间铺满
    const ring = new THREE.RingGeometry(0.88, 1, 36);
    ring.rotateX(-HP);
    this.warnRing = new SpinPool(ring, glowMat(PALETTE.fx.warn), MAX_MORTAR).addTo(scene);
    const disc = new THREE.CircleGeometry(1, 36);
    disc.rotateX(-HP);
    this.warnFill = new SpinPool(disc, new THREE.MeshBasicMaterial({
      color: PALETTE.fx.warn, transparent: true, opacity: 0.3, depthWrite: false
    }), MAX_MORTAR).addTo(scene);
    this.warnFill.main.renderOrder = 2;
  }

  renderShells(shells) {
    this.shellPool.begin();
    for (let i = 0; i < shells.length; i++) {
      const s = shells[i];
      // 3D 朝向：直接由方向向量构造，抬头/压炮都能看出来
      _d.set(s.dx, s.dy, s.dz).normalize();
      _q.setFromUnitVectors(_z, _d);
      _p.set(s.x, s.y, s.z);
      _s.set(1, 1, 1);
      this.shellPool.push(_m.compose(_p, _q, _s));
    }
    this.shellPool.end();
  }

  renderBullets(bullets) {
    this.bulletPool.begin();
    this.bossPool.begin();
    for (let i = 0; i < bullets.length; i++) {
      const b = bullets[i];
      _d.set(b.vx, b.vy, b.vz).normalize();
      _q.setFromUnitVectors(_z, _d);
      _p.set(b.x, b.y, b.z);
      _s.set(b.size, b.size, b.len);
      (b.blast > 0 ? this.bossPool : this.bulletPool).push(_m.compose(_p, _q, _s));
    }
    this.bulletPool.end();
    this.bossPool.end();
  }

  renderMortars(mortars) {
    this.mortarPool.begin();
    this.warnRing.begin();
    this.warnFill.begin();
    for (let i = 0; i < mortars.length; i++) {
      const m = mortars[i];
      const u = m.t / m.flight;
      // 抛物线：起点高度 y0 起跳，顶点 +10，落点 0
      const y = m.y0 * (1 - u) + 4 * 10 * u * (1 - u);
      _q.identity();
      _p.set(m.x0 + (m.tx - m.x0) * u, y, m.z0 + (m.tz - m.z0) * u);
      _s.set(1, 1, 1);
      this.mortarPool.push(_m.compose(_p, _q, _s));
      _p.set(m.tx, 0.09, m.tz);
      _s.set(m.r, 1, m.r);
      this.warnRing.push(_m.compose(_p, _q, _s));
      const f = Math.max(0.02, u);
      _s.set(m.r * f, 1, m.r * f);
      this.warnFill.push(_m.compose(_p, _q, _s));
    }
    this.mortarPool.end();
    this.warnRing.end();
    this.warnFill.end();
  }
}
