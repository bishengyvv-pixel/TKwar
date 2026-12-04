// 环境道具的几何：台地、石簇、仙人掌、木箱、油桶。
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeRng } from "../../core/rng.js";
import { TAU } from "../../core/math.js";
import { cyl, sph, box, flat, P } from "../toon.js";

export function mesaGeometry() {
  const a = cyl(0.72, 1.0, 1.0, 7).toNonIndexed();
  a.translate(0, 0.5, 0);
  const b = cyl(0.42, 0.6, 0.28, 6).toNonIndexed();
  b.translate(0, 1.14, 0);
  const g = mergeGeometries([a, b], false);
  g.computeVertexNormals();
  return g;
}

export function rockClusterGeometry(seed) {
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

export function cactusGeometry() {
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

export function crateGeometry() {
  const geos = [
    box(1.5, 1.5, 1.5).toNonIndexed(),
    box(1.62, 0.22, 1.62).toNonIndexed().translate(0, 0.45, 0),
    box(1.62, 0.22, 1.62).toNonIndexed().translate(0, -0.45, 0)
  ];
  return mergeGeometries(geos, false);
}

export function barrelGeometry() {
  const geos = [
    cyl(0.58, 0.58, 1.5, 12).toNonIndexed(),
    cyl(0.64, 0.64, 0.16, 12).toNonIndexed().translate(0, 0.4, 0),
    cyl(0.64, 0.64, 0.16, 12).toNonIndexed().translate(0, -0.4, 0),
    cyl(0.2, 0.2, 0.12, 8).toNonIndexed().translate(0.25, 0.78, 0)
  ];
  return mergeGeometries(geos, false);
}
