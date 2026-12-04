// 雷达绘制：投影结果来自纯函数 projectRadar，这里只负责画布操作。
import { RADAR_R, RADAR_SIZE, createRadarFrame, projectRadar } from "../radar.js";

const TAU = Math.PI * 2;

export function createRadarWidget(el) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  el.radar.width = RADAR_SIZE * dpr;
  el.radar.height = RADAR_SIZE * dpr;
  const ctx = el.radar.getContext("2d");
  ctx.scale(dpr, dpr);
  const frame = createRadarFrame();

  return {
    update(model) {
      projectRadar(model, frame);
      draw(ctx, frame);
    }
  };
}

function drawArena(c, f) {
  c.beginPath();
  c.arc(f.arena.x, f.arena.y, f.arena.r, 0, TAU);
  c.strokeStyle = "rgba(255,210,63,0.7)";
  c.lineWidth = 2.5;
  c.stroke();
}

function drawPickups(c, f) {
  c.fillStyle = "#7dff9a";
  c.strokeStyle = "#1a1430";
  c.lineWidth = 1.5;
  for (let i = 0; i < f.pickupCount; i++) {
    const p = f.pickups[i];
    c.beginPath();
    c.rect(p.x - 1.5, p.y - 4.5, 3, 9);
    c.rect(p.x - 4.5, p.y - 1.5, 9, 3);
    c.fill();
    c.stroke();
  }
}

function drawBlips(c, f) {
  for (let i = 0; i < f.blipCount; i++) {
    const b = f.blips[i];
    c.beginPath();
    c.arc(b.x, b.y, b.r, 0, TAU);
    c.fillStyle = b.color;
    c.globalAlpha = b.alpha;
    c.fill();
    c.lineWidth = 1.5;
    c.strokeStyle = "#1a1430";
    c.stroke();
  }
  c.globalAlpha = 1;
}

// 距离环、车头箭头（相对镜头朝向，镜头正前方为上）与雷达外框
function drawOverlay(c, f, R) {
  c.beginPath();
  c.arc(0, 0, R * 0.5, 0, TAU);
  c.strokeStyle = "rgba(255,241,214,0.22)";
  c.lineWidth = 1.5;
  c.stroke();

  c.save();
  c.rotate(f.heading);
  c.beginPath();
  c.moveTo(0, -8);
  c.lineTo(6, 6);
  c.lineTo(0, 3);
  c.lineTo(-6, 6);
  c.closePath();
  c.fillStyle = "#ffd23f";
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = "#1a1430";
  c.stroke();
  c.restore();

  c.beginPath();
  c.arc(0, 0, R, 0, TAU);
  c.lineWidth = 5;
  c.strokeStyle = "#1a1430";
  c.stroke();
}

function draw(c, f) {
  const R = RADAR_R;
  c.clearRect(0, 0, RADAR_SIZE, RADAR_SIZE);
  c.save();
  c.translate(RADAR_SIZE / 2, RADAR_SIZE / 2);
  c.beginPath();
  c.arc(0, 0, R, 0, TAU);
  c.fillStyle = "rgba(26,20,48,0.74)";
  c.fill();
  c.save();
  c.clip();
  c.rotate(f.yaw);
  drawArena(c, f);
  drawPickups(c, f);
  drawBlips(c, f);
  c.restore();
  drawOverlay(c, f, R);
  c.restore();
}
