"""从 FMOD Designer 音效包（War Thunder RCSM）里提取指定采样，处理成游戏可直接用的 Ogg。

用法：
    python tools/audio/build_sfx.py

流程：FSB5 → 还原 Ogg（libvorbis）→ 解码 → 去首尾静音 / 单声道 / 归一化
      →（可选）做无缝循环 → 写 assets/sfx/*.ogg + manifest.json

依赖：fsb5（pip）、soundfile（pip）、pyogg 自带的 libvorbis.dll / libogg.dll。
"""
from __future__ import annotations

import io
import json
import os
import pathlib
import sys

import numpy as np
import soundfile as sf
from fsb5 import FSB5

ROOT = pathlib.Path(__file__).resolve().parents[2]
BANKS = ROOT / "docs" / "gamesound" / "RCSM_Build_September_7_2026"
OUT = ROOT / "assets" / "sfx"
LIBDIR = ROOT / "tools" / "audio" / "lib"

# id, bank, 采样索引, 说明, 处理参数
PICKS = [
    # 主炮：近距离坦克炮，取炮响 + 少量尾音
    dict(id="cannon_01", bank="tanks_weapons", index=39, note="cannon_close_4", max_s=1.15, fade_out=0.30, head_only=True, rms_db=-14),
    dict(id="cannon_02", bank="tanks_weapons", index=111, note="cannon_close_3", max_s=1.25, fade_out=0.30, head_only=True, rms_db=-14),
    # 机枪：单发，0.1s
    dict(id="mg_01", bank="tanks_weapons", index=13, note="M1919_Browning_MG_body_3p_20", max_s=0.12, rms_db=-16),
    dict(id="mg_02", bank="tanks_weapons", index=16, note="M1919_Browning_MG_body_3p_15", max_s=0.12, rms_db=-16),
    # 命中金属
    dict(id="hit_metal", bank="tanks_object_crash", index=198, note="road_barrier_impact-001", max_s=0.45, fade_out=0.08, rms_db=-15),
    # 弹壳落地
    dict(id="casing", bank="tanks_weapons", index=21, note="shell_50cal_vehicle_28", max_s=0.60, rms_db=-26),
    # 爆炸：小（击杀）/ 大（油桶、Boss）
    dict(id="explosion_small", bank="tanks_explosions", index=3, note="Expl_Smoke_Core-001", max_s=1.40, fade_out=0.50, head_only=True, rms_db=-14),
    dict(id="explosion_big", bank="tanks_explosions", index=56, note="Expl_Med_CoreBass_Close-002", max_s=2.40, fade_out=0.60, head_only=True, rms_db=-13),
    # 引擎：取一段平稳段做无缝循环
    dict(id="engine_loop", bank="tanks_engines", index=56, note="centauro_idle", start_s=0.8, max_s=3.2, loop=True, rms_db=-20),
    # 履带声（移动时低频点缀）
    dict(id="track_loop", bank="tanks_effects", index=39, note="track_hit_middle-002", start_s=0.0, max_s=1.0, loop=True, rms_db=-22),
]


def to_ogg(fsb: FSB5, index: int) -> bytes:
    return fsb.rebuild_sample(fsb.samples[index])


def trim(x: np.ndarray, sr: int, fade_out: float, head_only: bool = False) -> np.ndarray:
    """去掉首尾静音（head_only 时只去头部），尾部补淡出。"""
    peak = float(np.max(np.abs(x))) or 1.0
    thresh = peak * 0.01
    loud = np.flatnonzero(np.abs(x) > thresh)
    if loud.size == 0:
        return x
    start = max(0, loud[0] - int(0.005 * sr))
    end = len(x) if head_only else min(len(x), loud[-1] + int(0.02 * sr))
    x = x[start:end]
    n = min(len(x), int(fade_out * sr))
    if n > 0:
        ramp = np.linspace(1.0, 0.0, n, dtype=np.float32) ** 1.5
        x = x.copy()
        x[-n:] *= ramp
    return x


def make_loop(x: np.ndarray, sr: int, xfade: float = 0.12) -> np.ndarray:
    """把尾部一段与头部交叉淡化，消除循环接缝。"""
    n = int(xfade * sr)
    if len(x) <= 2 * n:
        return x
    head = x[:n].copy()
    tail = x[-n:].copy()
    ramp = np.linspace(0.0, 1.0, n, dtype=np.float32)
    blended = tail * (1 - ramp) + head * ramp
    out = np.concatenate([blended, x[n:-n]])
    return out


def soft_limit(x: np.ndarray, ceiling: float) -> np.ndarray:
    """tanh 软限幅：压掉瞬态峰值，保住主体响度。"""
    peak = float(np.max(np.abs(x))) or 1.0
    if peak <= ceiling:
        return x
    k = np.arctanh(ceiling) / peak
    return np.tanh(k * x).astype(np.float32)


PREVIEW_TMPL = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>音效试听 · 沙海炮火</title>
<style>
  :root { --ink:#1a1430; --cream:#fff1d6; --sand:#ffd23f; --orange:#ff9f1c; --red:#e63946; --green:#7dff9a; }
  * { box-sizing: border-box; }
  body { margin:0; padding:32px; background:#2a1f3d; color:var(--cream);
         font-family:"Trebuchet MS","Microsoft YaHei",sans-serif; }
  h1 { font-size:24px; margin:0 0 6px; color:var(--sand); }
  p.hint { margin:0 0 20px; opacity:.72; font-size:13px; line-height:1.6; }
  p.hint b { color:var(--orange); }
  .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(280px,1fr)); gap:14px; }
  .card { background:var(--cream); color:var(--ink); border:3px solid var(--ink);
          border-radius:12px; box-shadow:5px 5px 0 var(--ink); padding:12px 14px; }
  .card.playing { background:#fff9e6; box-shadow:5px 5px 0 var(--orange); }
  .card h2 { font-size:16px; margin:0 0 3px; display:flex; align-items:center; gap:6px; }
  .card .src { font-size:11px; opacity:.62; word-break:break-all; margin-bottom:6px; }
  .card .meta { font-size:11px; opacity:.8; margin-bottom:10px; font-variant-numeric:tabular-nums; }
  .tag { display:inline-block; background:var(--orange); color:#fff; border-radius:4px;
         padding:1px 5px; font-size:10px; }
  .bar { display:flex; gap:8px; align-items:center; }
  button { font:inherit; font-weight:800; font-size:13px; cursor:pointer; background:var(--sand);
           color:var(--ink); border:2px solid var(--ink); border-radius:8px;
           box-shadow:3px 3px 0 var(--ink); padding:6px 12px; }
  button:active { transform:translate(3px,3px); box-shadow:none; }
  button.ghost { background:var(--cream); }
  .wave { height:34px; margin:8px 0 10px; display:block; width:100%; }
  footer { margin-top:22px; font-size:12px; opacity:.6; line-height:1.7; }
</style>
</head>
<body>
  <h1>音效试听</h1>
  <p class="hint">10 个成品音效，来自 War Thunder RCSM 包的 FSB5 采样，已做单声道 / 去静音 / 循环交叉淡化 / 软限幅（峰值 ≤0.80，编码后 ≤0.99）。<br>
  <b>仅作开发占位</b>，发布前必须换成自录或已授权素材。点击卡片播放；循环音可切换连续播放。</p>
  <div class="grid" id="grid"></div>
  <footer>单页完全离线（manifest 已内联，音频用相对路径），可直接双击打开。</footer>
<script>
const ITEMS = __ITEMS__;
const grid = document.getElementById("grid");
let current = null;

for (const item of ITEMS) {
  const card = document.createElement("div");
  card.className = "card";
  card.innerHTML = `
    <h2>${item.id}${item.loop ? '<span class="tag">循环</span>' : ""}</h2>
    <div class="src">${item.source}</div>
    <div class="meta">${item.duration.toFixed(2)}s · ${item.sample_rate}Hz · ${(item.bytes/1024).toFixed(1)}KB</div>
    <canvas class="wave" width="600" height="68"></canvas>
    <div class="bar"></div>`;

  const audio = new Audio(item.file);
  audio.preload = "auto";
  const canvas = card.querySelector("canvas");

  const playBtn = document.createElement("button");
  playBtn.textContent = "▶ 播放";
  playBtn.onclick = () => {
    if (current && current !== audio) { current.pause(); current.currentTime = 0; }
    current = audio;
    audio.currentTime = 0;
    audio.play();
  };

  const loopBtn = document.createElement("button");
  loopBtn.className = "ghost";
  loopBtn.textContent = "↻ 循环";
  loopBtn.style.display = item.loop ? "" : "none";
  loopBtn.onclick = () => {
    audio.loop = !audio.loop;
    loopBtn.textContent = audio.loop ? "■ 停止" : "↻ 循环";
    if (audio.loop) { if (current && current !== audio) { current.pause(); } current = audio; audio.currentTime = 0; audio.play(); }
    else audio.pause();
  };

  audio.onplay = () => card.classList.add("playing");
  audio.onended = () => { card.classList.remove("playing"); };
  audio.onpause = () => card.classList.remove("playing");

  card.querySelector(".bar").append(playBtn, loopBtn);
  grid.appendChild(card);

  // 解码后画波形
  const ctx = canvas.getContext("2d");
  audio.addEventListener("loadedmetadata", () => draw(canvas, ctx, null));
  audio.addEventListener("canplay", () => draw(canvas, ctx, audio));
}

function draw(canvas, ctx, audio) {
  const w = canvas.width, h = canvas.height, mid = h / 2;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#1a1430";
  ctx.fillRect(0, mid - 0.5, w, 1);
  if (!audio) return;
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    fetch(audio.src).then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b)).then(buf => {
      const d = buf.getChannelData(0), step = Math.ceil(d.length / w);
      ctx.fillStyle = "#ff9f1c";
      for (let x = 0; x < w; x++) {
        let peak = 0;
        for (let i = 0; i < step; i++) { const v = Math.abs(d[x * step + i] || 0); if (v > peak) peak = v; }
        const hh = Math.max(1, peak * (h - 4));
        ctx.fillRect(x, mid - hh / 2, 1, hh);
      }
      ac.close();
    }).catch(() => {});
  } catch (e) {}
}
</script>
</body>
</html>
"""


def write_preview(manifest: list) -> str:
    data = json.dumps(
        [{k: m[k] for k in ("id", "file", "source", "duration", "sample_rate", "loop", "bytes")} for m in manifest],
        ensure_ascii=False,
        indent=2,
    )
    return PREVIEW_TMPL.replace("__ITEMS__", data)


def main() -> int:
    os.chdir(LIBDIR)  # fsb5 在本目录找 libvorbis.dll
    OUT.mkdir(parents=True, exist_ok=True)
    banks: dict[str, FSB5] = {}
    manifest = []

    for p in PICKS:
        path = BANKS / f"{p['bank']}.assets.bank"
        if p["bank"] not in banks:
            data = path.read_bytes()
            i = data.find(b"FSB5")
            if i < 0:
                print(f"!! {path.name} 没有 FSB5 数据")
                return 1
            banks[p["bank"]] = FSB5(data[i:])
        fsb = banks[p["bank"]]
        ogg = to_ogg(fsb, p["index"])
        x, sr = sf.read(io.BytesIO(ogg), always_2d=True, dtype="float32")
        x = x.mean(axis=1)  # 单声道
        start = int(p.get("start_s", 0.0) * sr)
        if start:
            x = x[start:]
        limit = int(p.get("max_s", 3.0) * sr)
        if p.get("loop"):
            x = x[: limit + int(0.12 * sr)]
            x = trim(x, sr, 0.0)
            x = make_loop(x, sr)
        else:
            x = trim(x, sr, p.get("fade_out", 0.05), p.get("head_only", False))
            x = x[:limit]

        peak = float(np.max(np.abs(x))) or 1.0
        rms = float(np.sqrt(np.mean(x**2))) or 1e-6
        target = 10 ** (p.get("rms_db", -16) / 20)
        x = x * (target / rms)
        x = soft_limit(x, 0.80)
        x = np.clip(x, -1.0, 1.0).astype(np.float32)

        dst = OUT / f"{p['id']}.ogg"
        sf.write(str(dst), x, sr, format="OGG", subtype="VORBIS")
        # Vorbis 编码会让瞬态小幅过冲，读回来后必要时再压一次
        y, _ = sf.read(str(dst), dtype="float32")
        over = float(np.max(np.abs(y))) / 0.99
        if over > 1.0:
            sf.write(str(dst), (y / over).astype(np.float32), sr, format="OGG", subtype="VORBIS")
        dur = len(x) / sr
        manifest.append(
            dict(
                id=p["id"],
                file=f"{p['id']}.ogg",
                path=f"assets/sfx/{p['id']}.ogg",
                source=f"{p['bank']}#{p['index']} ({p['note']})",
                duration=round(dur, 3),
                sample_rate=sr,
                channels=1,
                loop=bool(p.get("loop")),
                bytes=dst.stat().st_size,
            )
        )
        print(f"{p['id']:16} {dur:5.2f}s {sr:6d}Hz  {dst.stat().st_size/1024:6.1f}KB  {p['note']}")

    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    (OUT / "preview.html").write_text(write_preview(manifest), encoding="utf-8")
    total = sum(m["bytes"] for m in manifest)
    print(f"\n合计 {len(manifest)} 个文件，{total/1024:.0f} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
