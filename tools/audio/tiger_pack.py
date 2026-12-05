"""从 War Thunder RCSM 包里提取"虎式坦克"相关采样，生成可试听的这一套。

用法：
    python tools/audio/tiger_pack.py

输出：docs/audio/tiger/*.ogg + manifest.json + index.html（双击即可试听）

流程与 build_sfx.py 相同：FSB5 → Ogg → 单声道 → 去静音 → 归一化 → 软限幅。
引擎取平稳段做无缝循环；主炮取起音 + 短尾。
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
OUT = ROOT / "docs" / "audio" / "tiger"
LIBDIR = ROOT / "tools" / "audio" / "lib"

# group, id, bank, index, 中文名, 说明, 参数
# 注：fsb5 只能还原"已知 Vorbis 头"的采样，22050/24000Hz 的少数几条会抛
# ValueError（Could not find header info for crc32=…），下面只列可还原的。
PICKS = [
    # ---- 引擎（虎式 SLA / 迈巴赫 HL230） ----
    dict(group="引擎", id="tiger_idle", bank="tanks_engines", index=2536, label="怠速",
         note="tiger_sla_idle", start_s=1.0, max_s=3.0, loop=True, rms_db=-20),
    dict(group="引擎", id="tiger_rpm66", bank="tanks_engines", index=1342, label="66% 转速",
         note="tiger_sla_66", start_s=1.0, max_s=3.0, loop=True, rms_db=-20),
    dict(group="引擎", id="tiger_rpm99", bank="tanks_engines", index=190, label="99% 转速",
         note="tiger_sla_99", start_s=1.0, max_s=3.0, loop=True, rms_db=-20),
    dict(group="引擎", id="tiger_cruise", bank="tanks_engines", index=389, label="巡航",
         note="tiger_sla_cruise", start_s=4.0, max_s=3.0, loop=True, rms_db=-20),
    dict(group="引擎", id="tiger_max", bank="tanks_engines", index=1267, label="全油门",
         note="tiger_max", start_s=4.0, max_s=3.0, loop=True, rms_db=-20),
    dict(group="引擎", id="tiger_start", bank="tanks_engines", index=292, label="启动",
         note="tiger_sla_start", max_s=4.5, fade_out=0.35, head_only=True, rms_db=-18),
    dict(group="引擎", id="tiger_stop", bank="tanks_engines", index=821, label="熄火",
         note="tiger_sla_stop", max_s=5.2, fade_out=0.5, head_only=True, rms_db=-18),
    # ---- 履带（虎式专用） ----
    dict(group="履带", id="tiger_tracks", bank="tanks_engines", index=739, label="履带行进",
         note="VEH_Tank_Tiger_I_Tracks_Wave", start_s=3.0, max_s=2.0, loop=True, rms_db=-22),
    dict(group="履带", id="tiger_tracks_scrape", bank="tanks_engines", index=775, label="履带刮蹭",
         note="VEH_Tank_Tiger_I_Tracks_Scrape_Wave", start_s=3.0, max_s=2.0, loop=True, rms_db=-26),
    # ---- 外部细节 ----
    dict(group="外部", id="tiger_exhaust", bank="tanks_engines", index=139, label="排气",
         note="Tiger_External_Exhasut_01-001", start_s=2.0, max_s=3.0, loop=True, rms_db=-24),
    # ---- 主炮（88mm KwK36） ----
    dict(group="主炮", id="tiger_fire_1", bank="tanks_weapons", index=428, label="开火 Wave 1",
         note="88mm_KwK36_Wave_1", max_s=1.28, fade_out=0.25, head_only=True, rms_db=-14),
    dict(group="主炮", id="tiger_fire_2", bank="tanks_weapons", index=454, label="开火 Wave 2",
         note="88mm_KwK36_Wave_2", max_s=1.19, fade_out=0.25, head_only=True, rms_db=-14),
    dict(group="主炮", id="tiger_fire_4", bank="tanks_weapons", index=593, label="开火 Wave 4",
         note="88mm_KwK36_Wave_4", max_s=1.22, fade_out=0.25, head_only=True, rms_db=-14),
    dict(group="主炮", id="tiger_trigger", bank="tanks_weapons", index=327, label="击发（短）",
         note="88mm_InternalFire_Trigger-001", max_s=0.50, fade_out=0.06, rms_db=-16),
    dict(group="主炮", id="tiger_corebass", bank="tanks_weapons", index=147, label="炮身低频",
         note="88mm_CoreBass-001", max_s=2.0, fade_out=0.4, head_only=True, rms_db=-14),
    dict(group="主炮", id="tiger_body_int", bank="tanks_weapons", index=103, label="车内炮身",
         note="88mm_cannon_body_INT_01", max_s=2.2, fade_out=0.45, head_only=True, rms_db=-16),
    dict(group="主炮", id="tiger_turret", bank="tanks_weapons", index=532, label="炮塔内回响",
         note="88mm_InternalFire_Turret-001", max_s=2.4, fade_out=0.5, head_only=True, rms_db=-18),
    dict(group="主炮", id="tiger_far", bank="tanks_weapons", index=79, label="远处炮声",
         note="88mm_cannon_far-att_03", max_s=2.6, fade_out=0.6, head_only=True, rms_db=-16),
]


def to_ogg(fsb: FSB5, index: int) -> bytes:
    return fsb.rebuild_sample(fsb.samples[index])


def trim(x: np.ndarray, sr: int, fade_out: float, head_only: bool = False) -> np.ndarray:
    peak = float(np.max(np.abs(x))) or 1.0
    loud = np.flatnonzero(np.abs(x) > peak * 0.01)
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


def make_loop(x: np.ndarray, sr: int, xfade: float = 0.15) -> np.ndarray:
    n = int(xfade * sr)
    if len(x) <= 2 * n:
        return x
    head, tail = x[:n].copy(), x[-n:].copy()
    ramp = np.linspace(0.0, 1.0, n, dtype=np.float32)
    out = np.concatenate([tail * (1 - ramp) + head * ramp, x[n:-n]])
    return out


def soft_limit(x: np.ndarray, ceiling: float) -> np.ndarray:
    peak = float(np.max(np.abs(x))) or 1.0
    if peak <= ceiling:
        return x
    return np.tanh((np.arctanh(ceiling) / peak) * x).astype(np.float32)


HTML = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>虎式坦克音效 · 沙海炮火</title>
<style>
  :root { --ink:#1a1430; --cream:#fff1d6; --sand:#ffd23f; --orange:#ff9f1c; --cyan:#9be8f5; }
  * { box-sizing:border-box; }
  body { margin:0; padding:30px 34px 46px; background:#241a35; color:var(--cream);
         font-family:"Trebuchet MS","Microsoft YaHei",sans-serif; }
  h1 { font-size:26px; margin:0 0 4px; color:var(--sand); letter-spacing:1px; }
  .hint { margin:0 0 8px; font-size:13px; opacity:.72; line-height:1.65; }
  .hint b { color:var(--orange); }
  .src { font-size:12px; opacity:.55; margin-bottom:22px; }
  h2 { font-size:16px; margin:24px 0 12px; color:var(--cyan); }
  h2 span { font-size:11px; opacity:.6; margin-left:8px; color:var(--cream); }
  .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(320px,1fr)); gap:14px; }
  .card { background:var(--cream); color:var(--ink); border:3px solid var(--ink); border-radius:12px;
          box-shadow:5px 5px 0 var(--ink); padding:12px 14px; }
  .card.playing { background:#fff9e6; box-shadow:5px 5px 0 var(--orange); }
  .card h3 { font-size:15px; margin:0 0 2px; display:flex; align-items:center; gap:6px; }
  .tag { background:var(--orange); color:#fff; border-radius:4px; padding:1px 5px; font-size:10px; }
  .meta { font-size:11px; opacity:.66; margin:3px 0 6px; font-variant-numeric:tabular-nums; }
  .name { font-size:11px; opacity:.5; word-break:break-all; margin-bottom:8px; }
  audio { width:100%; height:32px; }
  footer { margin-top:28px; font-size:12px; opacity:.55; line-height:1.7; }
</style>
</head>
<body>
  <h1>虎式坦克音效</h1>
  <p class="hint">从 War Thunder RCSM 包里按名称筛出的虎式（Tiger I / Tiger II SLA）采样，<b>只做了单声道 + 去静音 + 归一化</b>，还没接进游戏。<br>
  引擎段做成了无缝循环，可直接连续播放对比转速；<b>仅本地占位，版权属 Gaijin，不得分发</b>。</p>
  <div class="src">来源：docs/gamesound/RCSM_Build_September_7_2026/*.assets.bank（FSB5 / Vorbis）</div>
  <div id="root"></div>
  <footer>共 __COUNT__ 条 · __TOTAL_KB__ KB · 双击本页即可播放（<code>&lt;audio&gt;</code> 走相对路径，不依赖网络）。</footer>
<script>
const ITEMS = __ITEMS__;
const root = document.getElementById("root");
const groups = {};
for (const it of ITEMS) (groups[it.group] ||= []).push(it);
let current = null;
for (const [g, list] of Object.entries(groups)) {
  const h = document.createElement("h2");
  h.innerHTML = g + '<span>' + list.length + ' 条</span>';
  root.appendChild(h);
  const grid = document.createElement("div");
  grid.className = "grid";
  root.appendChild(grid);
  for (const it of list) {
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = '<h3>' + it.label + (it.loop ? '<span class="tag">循环</span>' : '') + '</h3>'
      + '<div class="meta">' + it.duration.toFixed(2) + 's · ' + it.sample_rate + 'Hz · ' + (it.bytes / 1024).toFixed(1) + 'KB</div>'
      + '<div class="name">' + it.note + ' · ' + it.bank + '#' + it.index + '</div>';
    const audio = document.createElement("audio");
    audio.controls = true;
    audio.preload = "metadata";
    audio.loop = !!it.loop;
    audio.src = it.file;
    audio.onplay = () => {
      for (const other of document.querySelectorAll("audio")) if (other !== audio) other.pause();
      card.classList.add("playing");
    };
    audio.onpause = () => card.classList.remove("playing");
    card.appendChild(audio);
    grid.appendChild(card);
  }
}
</script>
</body>
</html>
"""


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
        try:
            raw = to_ogg(fsb, p["index"])
        except Exception as exc:  # 少数采样头不在 fsb5 的查找表里
            print(f"{p['id']:14} SKIP  {p['note']}  <{type(exc).__name__}: {exc}>")
            continue
        x, sr = sf.read(io.BytesIO(raw), always_2d=True, dtype="float32")
        x = x.mean(axis=1)
        start = int(p.get("start_s", 0.0) * sr)
        if start:
            x = x[start:]
        limit = int(p.get("max_s", 3.0) * sr)
        if p.get("loop"):
            x = make_loop(trim(x[: limit + int(0.15 * sr)], sr, 0.0), sr)
        else:
            x = trim(x, sr, p.get("fade_out", 0.05), p.get("head_only", False))[:limit]

        rms = float(np.sqrt(np.mean(x**2))) or 1e-6
        x = x * ((10 ** (p.get("rms_db", -16) / 20)) / rms)
        x = np.clip(soft_limit(x, 0.80), -1.0, 1.0).astype(np.float32)

        dst = OUT / f"{p['id']}.ogg"
        sf.write(str(dst), x, sr, format="OGG", subtype="VORBIS")
        y, _ = sf.read(str(dst), dtype="float32")
        over = float(np.max(np.abs(y))) / 0.99
        if over > 1.0:
            sf.write(str(dst), (y / over).astype(np.float32), sr, format="OGG", subtype="VORBIS")

        manifest.append(dict(
            group=p["group"], id=p["id"], label=p["label"], file=f"{p['id']}.ogg",
            note=p["note"], bank=p["bank"], index=p["index"],
            duration=round(len(x) / sr, 3), sample_rate=sr, channels=1,
            loop=bool(p.get("loop")), bytes=dst.stat().st_size,
            peak=round(float(np.max(np.abs(sf.read(str(dst), dtype="float32")[0]))), 3),
        ))
        print(f"{p['id']:14} {manifest[-1]['duration']:5.2f}s {sr:6d}Hz "
              f"{manifest[-1]['bytes']/1024:6.1f}KB  {p['label']}  ({p['note']})")

    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    total = sum(m["bytes"] for m in manifest)
    html = (HTML.replace("__ITEMS__", json.dumps(manifest, ensure_ascii=False))
                .replace("__COUNT__", str(len(manifest)))
                .replace("__TOTAL_KB__", f"{total / 1024:.0f}"))
    (OUT / "index.html").write_text(html, encoding="utf-8")
    print(f"\n合计 {len(manifest)} 条，{total / 1024:.0f} KB → {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
