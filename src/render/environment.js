// 环境：天空、太阳、云、远景台地、地面与道路、场地道具、灯光与阴影。
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CFG } from "../config.js";
import { makeRng } from "../core/rng.js";
import { TAU } from "../core/math.js";
import {
  PALETTE, toonMat, glowMat, decalMat, outlineMat, ensureOutlineNormals,
  box, cyl, sph, flat, P, buildMerged, instancedWithOutline, setInstance, hideInstance
} from "./toon.js";

export const LIGHT_DIR = new THREE.Vector3(0.5, 0.8, -0.42).normalize();
const SUN_DIR = new THREE.Vector3(0.62, 0.4, -0.5).normalize();

const SKY_VERT = [
  "varying vec3 vDir;",
  "void main() {",
  "  vDir = position;",
  "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
  "}"
].join("\n");

const SKY_FRAG = [
  "uniform vec3 uTop;",
  "uniform vec3 uMid;",
  "uniform vec3 uLow;",
  "uniform vec3 uHorizon;",
  "varying vec3 vDir;",
  "void main() {",
  "  float h = normalize(vDir).y;",
  "  float b = h * 11.0;",
  "  float hb = (floor(b) + smoothstep(0.3, 0.7, fract(b))) / 11.0;",
  "  vec3 c = mix(uHorizon, uLow, smoothstep(-0.02, 0.09, hb));",
  "  c = mix(c, uMid, smoothstep(0.07, 0.3, hb));",
  "  c = mix(c, uTop, smoothstep(0.28, 0.8, hb));",
  "  gl_FragColor = vec4(c, 1.0);",
  "  #include <colorspace_fragment>",
  "}"
].join("\n");

function mesaGeometry() {
  const a = cyl(0.72, 1.0, 1.0, 7).toNonIndexed();
  a.translate(0, 0.5, 0);
  const b = cyl(0.42, 0.6, 0.28, 6).toNonIndexed();
  b.translate(0, 1.14, 0);
  const g = mergeGeometries([a, b], false);
  g.computeVertexNormals();
  return g;
}

function rockClusterGeometry(seed) {
  const r = makeRng(seed);
  const geos = [];
  const add = (s, x, y, z) => {
    const g = flat(new THREE.DodecahedronGeometry(1, 0));
    g.scale(s * 1.05, s * 0.85, s);
    g.rotateY(r.range(0, TAU));
    g.translate(x, y, z);
    geos.push(g);
  };
  add(0.88, 0, 0.42, 0);
  add(r.range(0.34, 0.46), 0.72, 0.2, r.range(-0.2, 0.2));
  if (r.next() > 0.4) add(r.range(0.26, 0.36), -0.6, 0.16, r.range(0.3, 0.5));
  return mergeGeometries(geos, false);
}

function cactusGeometry() {
  const parts = [
    P(cyl(0.34, 0.4, 2.6, 10), 0, 0, 1.3, 0),
    P(sph(0.34, 10, 8), 0, 0, 2.6, 0),
    P(cyl(0.2, 0.2, 0.9, 8), 0, 0.62, 1.55, 0, 0, 0, Math.PI / 2),
    P(cyl(0.2, 0.22, 1.0, 8), 0, 0.95, 2.0, 0),
    P(sph(0.2, 8, 6), 0, 0.95, 2.5, 0),
    P(cyl(0.18, 0.18, 0.7, 8), 0, -0.55, 1.1, 0, 0, 0, Math.PI / 2),
    P(cyl(0.18, 0.2, 0.8, 8), 0, -0.82, 1.5, 0),
    P(sph(0.18, 8, 6), 0, -0.82, 1.9, 0)
  ];
  const geos = parts.map((p) => {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    g.applyMatrix4(p.matrix);
    return g;
  });
  return mergeGeometries(geos, false);
}

function crateGeometry() {
  const geos = [
    box(1.5, 1.5, 1.5).toNonIndexed(),
    box(1.62, 0.22, 1.62).toNonIndexed().translate(0, 0.45, 0),
    box(1.62, 0.22, 1.62).toNonIndexed().translate(0, -0.45, 0)
  ];
  return mergeGeometries(geos, false);
}

function barrelGeometry() {
  const geos = [
    cyl(0.58, 0.58, 1.5, 12).toNonIndexed(),
    cyl(0.64, 0.64, 0.16, 12).toNonIndexed().translate(0, 0.4, 0),
    cyl(0.64, 0.64, 0.16, 12).toNonIndexed().translate(0, -0.4, 0),
    cyl(0.2, 0.2, 0.12, 8).toNonIndexed().translate(0.25, 0.78, 0)
  ];
  return mergeGeometries(geos, false);
}

export function buildEnvironment(scene) {
  const rng = makeRng(20241204);
  const root = new THREE.Group();
  scene.add(root);

  // ---------- 灯光与雾 ----------
  scene.add(new THREE.AmbientLight(0xcdb8ff, 1.57));
  const sun = new THREE.DirectionalLight(0xfff2d8, 1.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(CFG.render.shadowSize, CFG.render.shadowSize);
  const half = CFG.render.shadowHalf;
  const sc = sun.shadow.camera;
  sc.left = -half;
  sc.right = half;
  sc.top = half;
  sc.bottom = -half;
  sc.near = 1;
  sc.far = 220;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  scene.add(sun.target);
  scene.fog = new THREE.Fog(PALETTE.fog, 120, 620);

  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), LIGHT_DIR).normalize();
  const up = new THREE.Vector3().crossVectors(LIGHT_DIR, right).normalize();
  const texel = (2 * half) / CFG.render.shadowSize;
  const center = new THREE.Vector3();
  function setShadowCenter(pos) {
    const px = Math.round(pos.dot(right) / texel) * texel;
    const py = Math.round(pos.dot(up) / texel) * texel;
    const pz = pos.dot(LIGHT_DIR);
    center.set(0, 0, 0).addScaledVector(right, px).addScaledVector(up, py).addScaledVector(LIGHT_DIR, pz);
    sun.target.position.copy(center);
    sun.position.copy(center).addScaledVector(LIGHT_DIR, 90);
    sun.target.updateMatrixWorld();
  }
  setShadowCenter(new THREE.Vector3(0, 0, 0));

  // ---------- 天空 ----------
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(520, 24, 14),
    new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color(PALETTE.sky.top) },
        uMid: { value: new THREE.Color(PALETTE.sky.mid) },
        uLow: { value: new THREE.Color(PALETTE.sky.low) },
        uHorizon: { value: new THREE.Color(PALETTE.sky.horizon) }
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    })
  );
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  root.add(sky);

  const sunDisc = new THREE.Group();
  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(46, 36),
    new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.35, fog: false, depthWrite: false })
  );
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(27, 36),
    new THREE.MeshBasicMaterial({ color: 0xfff8d0, fog: false, depthWrite: false })
  );
  halo.position.z = -1;
  sunDisc.add(halo, disc);
  sunDisc.renderOrder = -9;
  root.add(sunDisc);

  // ---------- 云 ----------
  const cloudGroup = new THREE.Group();
  root.add(cloudGroup);
  const puffGeo = new THREE.IcosahedronGeometry(1, 1);
  ensureOutlineNormals(puffGeo);
  const cloudLayers = [
    { n: 7, r0: 170, r1: 215, y0: 30, y1: 52, s0: 9, s1: 13, color: 0xffffff, speed: 0.006, outline: 0.9 },
    { n: 7, r0: 255, r1: 300, y0: 55, y1: 80, s0: 13, s1: 17, color: 0xfff1dc, speed: 0.004, outline: 1.3 },
    { n: 6, r0: 340, r1: 390, y0: 85, y1: 120, s0: 17, s1: 23, color: 0xffe3cc, speed: 0.0025, outline: 1.8 }
  ];
  const cloudMeshes = [];
  cloudLayers.forEach((L) => {
    const puffs = [];
    for (let i = 0; i < L.n; i++) {
      const a = ((i + rng.range(-0.3, 0.3)) / L.n) * TAU;
      const r = rng.range(L.r0, L.r1);
      const y = rng.range(L.y0, L.y1);
      const s = rng.range(L.s0, L.s1);
      const k = rng.int(4, 6);
      const cx = Math.cos(a) * r;
      const cz = Math.sin(a) * r;
      const tx = -Math.sin(a);
      const tz = Math.cos(a);
      for (let j = 0; j < k; j++) {
        const off = (j - (k - 1) / 2) * s * 0.85;
        const edge = 1 - Math.abs(j - (k - 1) / 2) / k;
        const ps = s * rng.range(0.7, 1.05) * (0.55 + edge * 0.6);
        puffs.push({
          x: cx + tx * off + rng.range(-0.15, 0.15) * s,
          y: y + rng.range(-0.1, 0.25) * s,
          z: cz + tz * off + rng.range(-0.15, 0.15) * s,
          ry: rng.range(0, TAU),
          s: ps
        });
      }
    }
    const main = new THREE.InstancedMesh(puffGeo, toonMat(L.color), puffs.length);
    const outline = new THREE.InstancedMesh(puffGeo, outlineMat(L.outline, 0x9a8fc0), puffs.length);
    outline.instanceMatrix = main.instanceMatrix;
    puffs.forEach((p, i) => setInstance(main, i, p.x, p.y, p.z, 0, p.ry, 0, p.s, p.s * 0.58, p.s));
    main.instanceMatrix.needsUpdate = true;
    main.frustumCulled = false;
    outline.frustumCulled = false;
    cloudGroup.add(main, outline);
    cloudMeshes.push({ main, outline, speed: L.speed });
  });

  // ---------- 远景台地与场地岩壁 ----------
  const mesaGeo = mesaGeometry();
  ensureOutlineNormals(mesaGeo);
  function mesaRing(count, r0, r1, s0, s1, h0, h1, colors, outlineT) {
    const main = new THREE.InstancedMesh(mesaGeo, toonMat(0xffffff), count);
    const outline = new THREE.InstancedMesh(mesaGeo, outlineMat(outlineT), count);
    outline.instanceMatrix = main.instanceMatrix;
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const a = ((i + rng.range(-0.35, 0.35)) / count) * TAU;
      const r = rng.range(r0, r1);
      const s = rng.range(s0, s1);
      const h = rng.range(h0, h1);
      setInstance(main, i, Math.cos(a) * r, -0.5, Math.sin(a) * r, 0, rng.range(0, TAU), 0, s, h, s);
      color.setHex(colors[i % colors.length]).offsetHSL(0, 0, rng.range(-0.03, 0.03));
      main.setColorAt(i, color);
    }
    main.instanceMatrix.needsUpdate = true;
    main.instanceColor.needsUpdate = true;
    main.castShadow = false;
    main.receiveShadow = false;
    main.frustumCulled = false;
    outline.frustumCulled = false;
    root.add(main, outline);
  }
  mesaRing(46, 110, 122, 7, 11, 3, 6.5, PALETTE.mesa, 0.2);
  mesaRing(18, 152, 178, 12, 22, 6, 13, [PALETTE.mesaRings[0]], 0.4);
  mesaRing(16, 218, 248, 18, 30, 11, 22, [PALETTE.mesaRings[1]], 0.7);
  mesaRing(14, 292, 332, 25, 40, 16, 34, [PALETTE.mesaRings[2]], 1.0);

  const A0 = CFG.arena.radius;

  // ---------- 地面 ----------
  const ground = new THREE.Mesh(new THREE.CircleGeometry(CFG.arena.groundRadius, 72), toonMat(PALETTE.ground));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  root.add(ground);
  const outer = new THREE.Mesh(new THREE.CircleGeometry(700, 48), toonMat(PALETTE.outer));
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.6;
  root.add(outer);

  // 色块
  const patchGeo = cyl(1, 1, 1, 18);
  const patchCount = 46;
  const patches = new THREE.InstancedMesh(patchGeo, decalMat(0xffffff), patchCount);
  const patchColor = new THREE.Color();
  for (let i = 0; i < patchCount; i++) {
    const a = rng.range(0, TAU);
    const d = Math.sqrt(rng.next()) * 104;
    const s = rng.range(2.2, 6.5);
    setInstance(patches, i, Math.cos(a) * d, 0.015, Math.sin(a) * d, 0, rng.range(0, TAU), 0, s, 0.03, s * rng.range(0.55, 1));
    patchColor.setHex(i % 3 === 0 ? PALETTE.groundDark : PALETTE.groundLight);
    patches.setColorAt(i, patchColor);
  }
  patches.receiveShadow = true;
  patches.instanceMatrix.needsUpdate = true;
  patches.instanceColor.needsUpdate = true;
  root.add(patches);

  // 道路：环形 + 十字
  const roadMat = decalMat(PALETTE.road);
  const ring = new THREE.Mesh(new THREE.RingGeometry(49, 57, 80), roadMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  ring.receiveShadow = true;
  root.add(ring);
  for (let i = 0; i < 2; i++) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(7, 190), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.rotation.z = (i * Math.PI) / 2;
    road.position.y = 0.035;
    road.receiveShadow = true;
    root.add(road);
  }
  const dashGeo = new THREE.PlaneGeometry(0.4, 2.2);
  dashGeo.rotateX(-Math.PI / 2);
  const dashList = [];
  for (let d = -92; d <= 92; d += 6) {
    if (Math.abs(Math.abs(d) - 53) < 5) continue;
    dashList.push([0, d, 0]);
    dashList.push([d, 0, Math.PI / 2]);
  }
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    dashList.push([Math.cos(a) * 53, Math.sin(a) * 53, -a]);
  }
  const dashes = new THREE.InstancedMesh(dashGeo, decalMat(PALETTE.roadLine), dashList.length);
  dashList.forEach(([x, z, ry], i) => setInstance(dashes, i, x, 0.05, z, 0, ry, 0, 1, 1, 1));
  dashes.receiveShadow = true;
  dashes.instanceMatrix.needsUpdate = true;
  root.add(dashes);

  // 场地边界线
  const edge = new THREE.Mesh(new THREE.RingGeometry(A0 - 0.7, A0 + 0.7, 96), decalMat(PALETTE.roadLine));
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.04;
  edge.receiveShadow = true;
  root.add(edge);

  // ---------- 道具 ----------
  const placed = [];
  function onRoad(x, z, r) {
    const d = Math.hypot(x, z);
    if (Math.abs(d - 53) < 4 + r) return true;
    if (Math.abs(x) < 3.5 + r && d < 96) return true;
    if (Math.abs(z) < 3.5 + r && d < 96) return true;
    return false;
  }
  function tryPlace(r, gap) {
    for (let k = 0; k < 60; k++) {
      const a = rng.range(0, TAU);
      const d = Math.sqrt(rng.next()) * 88;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (d < CFG.arena.clearRadius + r) continue;
      if (onRoad(x, z, r)) continue;
      let ok = true;
      for (const p of placed) {
        if (Math.hypot(p.x - x, p.z - z) < p.r + r + gap) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      placed.push({ x, z, r });
      return { x, z };
    }
    return null;
  }

  const obstacles = [];
  const A = CFG.arena;

  // 岩石：三种合并好的石簇造型，每组一个实例
  const rockVariants = [rockClusterGeometry(11), rockClusterGeometry(23), rockClusterGeometry(37)];
  const rockDefs = [[], [], []];
  for (let i = 0; i < A.rocks; i++) {
    const r = rng.range(A.rockMin, A.rockMax);
    const pos = tryPlace(r, 5);
    if (!pos) continue;
    const v = i % 3;
    obstacles.push({ kind: "rock", index: -1, x: pos.x, z: pos.z, r, alive: true, indestructible: true });
    rockDefs[v].push({ x: pos.x, z: pos.z, ry: rng.range(0, TAU), s: r * 0.9, light: rng.range(-0.04, 0.04) });
  }
  const rockColor = new THREE.Color();
  rockVariants.forEach((geo, v) => {
    const defs = rockDefs[v];
    const inst = instancedWithOutline(geo, toonMat(0xffffff), defs.length, CFG.render.outline * 2);
    defs.forEach((d, i) => {
      setInstance(inst.main, i, d.x, 0, d.z, 0, d.ry, 0, d.s, d.s, d.s);
      rockColor.setHex(PALETTE.rock).offsetHSL(0, 0, d.light);
      inst.main.setColorAt(i, rockColor);
    });
    inst.main.instanceMatrix.needsUpdate = true;
    if (inst.main.instanceColor) inst.main.instanceColor.needsUpdate = true;
    root.add(inst.main, inst.outline);
  });


  // 可摧毁道具：仙人掌、木箱、油桶
  function makeProps(kind, count, radius, geo, material, outlineT, scaleFn) {
    const defs = [];
    for (let i = 0; i < count; i++) {
      const pos = tryPlace(radius, 1.4);
      if (!pos) continue;
      defs.push({ x: pos.x, z: pos.z, ry: rng.range(0, TAU), s: scaleFn() });
    }
    const inst = instancedWithOutline(geo, material, defs.length, outlineT);
    defs.forEach((d, i) => setInstance(inst.main, i, d.x, 0, d.z, 0, d.ry, 0, d.s, d.s, d.s));
    inst.main.instanceMatrix.needsUpdate = true;
    root.add(inst.main, inst.outline);
    defs.forEach((d, i) => obstacles.push({ kind, index: i, x: d.x, z: d.z, r: radius, alive: true, indestructible: false }));
    return { inst, defs };
  }
  const cacti = makeProps("cactus", A.cacti, A.cactusRadius, cactusGeometry(), toonMat(PALETTE.cactus), CFG.render.outline, () => rng.range(0.8, 1.25));
  const crates = makeProps("crate", A.crates, A.crateRadius, crateGeometry(), toonMat(PALETTE.crate), CFG.render.outline, () => 1);
  const barrels = makeProps("barrel", A.barrels, A.barrelRadius, barrelGeometry(), toonMat(PALETTE.barrel), CFG.render.outline, () => 1);
  const propSets = { cactus: cacti, crate: crates, barrel: barrels };

  // 油桶的浅色腰带与木箱的深色边框用第二个实例层表现
  const barrelBands = instancedWithOutline(mergeGeometries([
    cyl(0.64, 0.64, 0.16, 12).toNonIndexed().translate(0, 0.4, 0),
    cyl(0.64, 0.64, 0.16, 12).toNonIndexed().translate(0, -0.4, 0)
  ], false), toonMat(PALETTE.barrelBand), barrels.defs.length, 0);
  barrelBands.outline.visible = false;
  barrels.defs.forEach((d, i) => setInstance(barrelBands.main, i, d.x, 0.75, d.z, 0, d.ry, 0, 1, 1, 1));
  barrelBands.main.instanceMatrix.needsUpdate = true;
  root.add(barrelBands.main);
  const crateBands = instancedWithOutline(mergeGeometries([
    box(1.62, 0.22, 1.62).toNonIndexed().translate(0, 0.45, 0),
    box(1.62, 0.22, 1.62).toNonIndexed().translate(0, -0.45, 0)
  ], false), toonMat(PALETTE.crateDark), crates.defs.length, 0);
  crateBands.outline.visible = false;
  crates.defs.forEach((d, i) => setInstance(crateBands.main, i, d.x, 0.75, d.z, 0, d.ry, 0, 1, 1, 1));
  crateBands.main.instanceMatrix.needsUpdate = true;
  root.add(crateBands.main);

  function destroyProp(o) {
    if (!o || !o.alive || o.indestructible) return false;
    o.alive = false;
    const set = propSets[o.kind];
    hideInstance(set.inst.main, o.index);
    if (o.kind === "barrel") hideInstance(barrelBands.main, o.index);
    if (o.kind === "crate") hideInstance(crateBands.main, o.index);
    return true;
  }

  function resetProps() {
    for (const o of obstacles) {
      if (o.kind !== "crate" && o.kind !== "barrel") continue;
      o.alive = true;
      const set = propSets[o.kind];
      const d = set.defs[o.index];
      setInstance(set.inst.main, o.index, d.x, 0, d.z, 0, d.ry, 0, d.s, d.s, d.s);
      if (o.kind === "barrel") setInstance(barrelBands.main, o.index, d.x, 0.75, d.z, 0, d.ry, 0, 1, 1, 1);
      if (o.kind === "crate") setInstance(crateBands.main, o.index, d.x, 0.75, d.z, 0, d.ry, 0, 1, 1, 1);
    }
    for (const k of ["crate", "barrel"]) {
      propSets[k].inst.main.instanceMatrix.needsUpdate = true;
    }
    crateBands.main.instanceMatrix.needsUpdate = true;
    barrelBands.main.instanceMatrix.needsUpdate = true;
  }

  function update(dt, camera) {
    sky.position.copy(camera.position);
    sunDisc.position.copy(camera.position).addScaledVector(SUN_DIR, 470);
    sunDisc.lookAt(camera.position);
    for (const c of cloudMeshes) {
      c.main.rotation.y += dt * c.speed;
      c.outline.rotation.y = c.main.rotation.y;
    }
  }

  return { root, obstacles, update, destroyProp, resetProps, setShadowCenter };
}
