// 特效总装：粒子层、贴花层、飘字池，效果方法见 effects.js。
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PALETTE, toonMat, glowMat, decalMat, flat } from "../toon.js";
import { Layer, Decals } from "./layer.js";
import { SpriteLayer } from "./sprites.js";
import { Floaters } from "./floaters.js";
import { effects } from "./effects.js";

export class Vfx {
  constructor(scene) {
    this.scene = scene;
    const F = PALETTE.fx;
    // 爆炸色块带描边；烟与尘土不带描边，读起来更轻
    const ico = flat(new THREE.IcosahedronGeometry(1, 1));
    this.fire = new Layer(ico, toonMat(0xffffff), 120, 0.05).addTo(scene);
    this.smoke = new Layer(ico, toonMat(0xffffff), 160).addTo(scene);
    this.flash = new Layer(new THREE.SphereGeometry(1, 10, 8), glowMat(0xffffff), 48).addTo(scene);
    this.sparks = new Layer(new THREE.BoxGeometry(1, 1, 1), glowMat(0xffffff), 260).addTo(scene);
    this.chunks = new Layer(new THREE.BoxGeometry(1, 1, 1), toonMat(0xffffff), 160, 0.035).addTo(scene);
    const ringGeo = new THREE.RingGeometry(0.8, 1, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this.rings = new Layer(ringGeo, glowMat(0xffffff), 40).addTo(scene);

    // 载具残骸的火光与烟：圆形软边贴图，持续上飘
    this.fireSprites = new SpriteLayer(96).addTo(scene);
    this.smokeSprites = new SpriteLayer(128, {}).addTo(scene);

    // 履带印：两条并排的短带
    const strip = new THREE.PlaneGeometry(0.5, 0.75);
    strip.rotateX(-Math.PI / 2);
    const marks = mergeGeometries([
      strip.clone().translate(0.98, 0, 0),
      strip.clone().translate(-0.98, 0, 0)
    ], false);
    this.tracks = new Decals(marks, decalMat(F.track), 120);
    const pit = new THREE.CircleGeometry(1, 9);
    pit.rotateX(-Math.PI / 2);
    this.scorch = new Decals(pit, decalMat(F.scorch), 120);
    scene.add(this.tracks.mesh, this.scorch.mesh);

    this.floaters = new Floaters();
  }

  update(dt, camera) {
    this.fire.update(dt);
    this.smoke.update(dt);
    this.flash.update(dt);
    this.sparks.update(dt);
    this.chunks.update(dt);
    this.rings.update(dt);
    this.fireSprites.update(dt, camera);
    this.smokeSprites.update(dt, camera);
    this.floaters.update(dt, camera);
  }

  clear() {
    this.fire.clear();
    this.smoke.clear();
    this.flash.clear();
    this.sparks.clear();
    this.chunks.clear();
    this.rings.clear();
    this.fireSprites.clear();
    this.smokeSprites.clear();
    this.tracks.clear();
    this.scorch.clear();
    this.floaters.clear();
  }
}

Object.assign(Vfx.prototype, effects);
