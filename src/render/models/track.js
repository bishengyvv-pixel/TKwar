// 履带 / 车轮的跑道形几何工具。
import * as THREE from "three";
import { P, cyl, box, buildColored, toonMeshOf } from "../toon.js";

const HP = Math.PI / 2;

export function stadiumPath(L, R, cy) {
  const straight = 2 * L;
  const arc = Math.PI * R;
  const total = 2 * straight + 2 * arc;
  return {
    total,
    at(s, out) {
      s = ((s % total) + total) % total;
      if (s < L) {
        out.z = -s;
        out.y = cy - R;
        out.a = 0;
      } else if ((s -= L) < arc) {
        const t = s / R;
        out.z = -L - Math.sin(t) * R;
        out.y = cy - Math.cos(t) * R;
        out.a = t;
      } else if ((s -= arc) < straight) {
        out.z = -L + s;
        out.y = cy + R;
        out.a = Math.PI;
      } else {
        const t = (s - straight) / R;
        out.z = L + Math.sin(t) * R;
        out.y = cy + Math.cos(t) * R;
        out.a = Math.PI + t;
      }
      return out;
    }
  };
}

function stadiumShape(L, R) {
  const s = new THREE.Shape();
  s.moveTo(-L, -R);
  s.lineTo(L, -R);
  s.absarc(L, 0, R, -HP, HP, false);
  s.lineTo(-L, R);
  s.absarc(-L, 0, R, HP, Math.PI * 1.5, false);
  return s;
}

// 履带环：带孔的跑道形截面沿 x 方向拉伸；中心高度为 0
export function trackBandGeometry(L, R, thick, width) {
  const outer = stadiumShape(L, R);
  outer.holes.push(stadiumShape(L, R - thick));
  const g = new THREE.ExtrudeGeometry(outer, { depth: width, bevelEnabled: false, curveSegments: 8 });
  g.translate(0, 0, -width / 2);
  g.rotateY(HP);
  return g;
}

// 车轮：轴向 x，半径 1、宽 1；表面有一根横条，转动时看得出来
export function wheelGeometry(tireHex, hubHex, barHex) {
  const g = buildColored([
    P(cyl(1, 1, 1, 12), tireHex, 0, 0, 0, 0, 0, HP),
    P(cyl(0.52, 0.52, 1.1, 10), hubHex, 0, 0, 0, 0, 0, HP),
    P(box(1.16, 1.2, 0.3), barHex)
  ], 0);
  return toonMeshOf(g).geometry;
}
