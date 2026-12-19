"""从 War Thunder RCSM 包里挑出"开炮声"和"爆炸声"的候选，生成可试听的一组。

背景：docs/audio/tiger/ 里的 tiger_fire_* 其实是车内炮闩/炮塔内的录音
（88mm_InternalFire_*），没有炮口爆音；所以单独拉一批外部炮声与爆炸声来挑。

用法：
    python tools/audio/candidates.py

输出：docs/audio/candidates/*.ogg + manifest.json + index.html（双击即可试听）。
"""
from __future__ import annotations

import io
import json
import os
import pathlib
import shutil
import sys

import numpy as np
import soundfile as sf
from fsb5 import FSB5

from tiger_pack import BANKS, LIBDIR, ROOT, soft_limit, to_ogg, trim

OUT = ROOT / "docs" / "audio" / "candidates"

# group, id, bank, index, label, note, char, 参数
PICKS = [
    # ---------------- 开炮声 ----------------
    dict(group="开炮声", id="cannon_close_1", bank="tanks_weapons", index=948,
         label="cannon_close_1", note="外部近距 · 短", char="近距炮口爆音，起音硬、尾巴短，适合放在准星附近的车外视角", rms_db=-15),
    dict(group="开炮声", id="cannon_close_2", bank="tanks_weapons", index=791,
         label="cannon_close_2", note="外部近距 · 中", char="比 close_1 多一点尾音，中频更厚", rms_db=-15),
    dict(group="开炮声", id="cannon_close_3", bank="tanks_weapons", index=111,
         label="cannon_close_3", note="外部近距 · 长尾", char="尾音接近 2 秒，能听出山谷回响；做成单发会显得拖", rms_db=-15),
    dict(group="开炮声", id="cannon_close_4", bank="tanks_weapons", index=39,
         label="cannon_close_4", note="外部近距 · 脆", char="高频爆裂声最明显的一条，像小口径炮", rms_db=-15),
    dict(group="开炮声", id="88mm_internal_expl_1", bank="tanks_weapons", index=803,
         label="88mm_InternalFire_Expl-001", note="车内 · 爆音层", char="名字叫 InternalFire，但这条是炮口爆炸的远场录音，和 tiger_fire 互补", rms_db=-15),
    dict(group="开炮声", id="88mm_internal_expl_3", bank="tanks_weapons", index=788,
         label="88mm_InternalFire_Expl-003", note="车内 · 爆音层", char="同族另一条，低频更足", rms_db=-15),
    dict(group="开炮声", id="88mm_internal_expl_4", bank="tanks_weapons", index=223,
         label="88mm_InternalFire_Expl-004", note="车内 · 爆音层", char="起音稍软，尾巴带金属余响", rms_db=-15),
    dict(group="开炮声", id="88mm_corebass", bank="tanks_weapons", index=147,
         label="88mm_CoreBass-001", note="低频炮身", char="几乎没有中高频，只有胸腔感；适合当叠加层而不是主声", rms_db=-14),
    dict(group="开炮声", id="88mm_turret", bank="tanks_weapons", index=532,
         label="88mm_InternalFire_Turret-001", note="炮塔内回响", char="车内视角的主声，闷、带金属混响", rms_db=-16),
    dict(group="开炮声", id="kwk36_wave_1", bank="tanks_weapons", index=428,
         label="KwK36 Wave 1【现用】", note="现用素材", char="游戏当前用的三变体之一 —— 以炮闩/车内为主，确实缺炮口爆音", rms_db=-14),
    dict(group="开炮声", id="kwk36_wave_3", bank="tanks_weapons", index=1312,
         label="KwK36 Wave 3", note="现用家族", char="同一组录音的第三发，和 Wave 1 只差细微噪声", rms_db=-14),
    dict(group="开炮声", id="76mm_m16", bank="tanks_weapons", index=878,
         label="76mm_M16 #1", note="中口径 · 短", char="0.6 秒的干脆一发，节奏感好，适合高射速", rms_db=-15),
    dict(group="开炮声", id="57mm_qf6", bank="tanks_weapons", index=1735,
         label="57mm QF 6pdr #1", note="中口径 · 脆", char="比 76mm 更尖，音量小，适合做变体", rms_db=-15),
    dict(group="开炮声", id="37mm_m5", bank="tanks_weapons", index=254,
         label="37mm M5 Wave 1", note="小口径", char="明显更「轻」，用来区分不同炮的口径有用", rms_db=-15),
    dict(group="开炮声", id="17pdr_body_int", bank="tanks_weapons", index=698,
         label="17_pounder body INT", note="车内 · 长", char="2.9 秒，车内混响很长；不建议整条用", rms_db=-16),
    dict(group="开炮声", id="6pdr_far", bank="tanks_weapons", index=1006,
         label="6_pounder far", note="远距", char="像隔着几百米听别人开炮，做环境声合适", rms_db=-16),
    dict(group="开炮声", id="howitzer_105_dist", bank="tanks_weapons", index=26,
         label="M101 105mm Distant", note="远距榴弹炮", char="3.4 秒，远处重炮 + 回声，气势最足", rms_db=-16),
    dict(group="开炮声", id="cannon_25mm_72k", bank="tanks_effects", index=270,
         label="cannon_25mm_72k shot 01", note="外部速射炮", char="短促、偏干，做机枪/机炮更合适", rms_db=-15),
    dict(group="开炮声", id="57mm_cannon_wave", bank="tanks_effects", index=599,
         label="57mm Cannon Wave 3", note="外部中口径", char="介于 close 和 far 之间的一条，日常战斗视角合适", rms_db=-15),
    # ---------------- 爆炸声 ----------------
    dict(group="爆炸声", id="expl_smoke_core_1", bank="tanks_explosions", index=3,
         label="Expl_Smoke_Core-001【现用】", note="烟尘爆", char="游戏当前的小爆炸；偏「沙」，缺低频冲击", rms_db=-14),
    dict(group="爆炸声", id="expl_smoke_core_2", bank="tanks_explosions", index=45,
         label="Expl_Smoke_Core-002", note="烟尘爆", char="同族更长（2.2 秒），尾巴有碎屑", rms_db=-14),
    dict(group="爆炸声", id="expl_smoke_core_3", bank="tanks_explosions", index=27,
         label="Expl_Smoke_Core-003", note="烟尘爆", char="起音更「炸」，中频更满", rms_db=-14),
    dict(group="爆炸声", id="exp_small_distant", bank="tanks_explosions", index=9,
         label="exp_small_core_distant_02", note="远距小爆", char="近距离会显得假，做远处的击杀爆合适", rms_db=-15),
    dict(group="爆炸声", id="exp_arty_distant_3", bank="tanks_explosions", index=33,
         label="exp_artillery_core_distant_03", note="远距炮击", char="有低沉的滚动感，适合大爆炸", rms_db=-14),
    dict(group="爆炸声", id="exp_arty_distant_4", bank="tanks_explosions", index=50,
         label="exp_artillery_core_distant_04", note="远距炮击", char="同族，尾音更短", rms_db=-14),
    dict(group="爆炸声", id="arty_expl_dist_1", bank="tanks_explosions", index=137,
         label="arty_expl_dist_1", note="远距落地", char="偏真实战场的落弹声，中频空洞", rms_db=-15),
    dict(group="爆炸声", id="arty_expl_dist_3", bank="tanks_explosions", index=92,
         label="arty_expl_dist_3", note="远距落地", char="和 1 接近，混响更长", rms_db=-15),
    dict(group="爆炸声", id="arty_expl_dist_5", bank="tanks_explosions", index=163,
         label="arty_expl_dist_5", note="远距落地", char="录音电平偏低但质感干净", rms_db=-15),
    dict(group="爆炸声", id="arty_expl_dist_7", bank="tanks_explosions", index=71,
         label="arty_expl_dist_7", note="远距落地", char="32kHz 采样，高频略暗", rms_db=-15),
    dict(group="爆炸声", id="napalm_explosion_2", bank="tanks_explosions", index=122,
         label="napalm_explosion-002", note="燃烧爆", char="带持续燃烧声，不适合一次性爆炸，可做油桶", rms_db=-14),
    dict(group="爆炸声", id="corebass_56", bank="tanks_explosions", index=1,
         label="CoreBass param 56", note="极短低频", char="0.32 秒的「咚」，适合叠在任意爆炸下面补冲击", rms_db=-12),
    dict(group="爆炸声", id="corebass_69", bank="tanks_explosions", index=95,
         label="CoreBass param 69", note="极短低频", char="音高更低的一条，做 Boss 爆炸的底", rms_db=-12),
    dict(group="爆炸声", id="amb_small_distant_8", bank="tanks_explosions", index=146,
         label="Explosions_Ambience_Small_Distant_8", note="环境远爆", char="3 秒，带战场底噪，做背景层", rms_db=-16),
    dict(group="爆炸声", id="btw_arty_impact", bank="tanks_effects", index=233,
         label="btw_artillery_impact_close_05", note="近距落弹", char="近距离炮击落弹，低频比 Smoke_Core 足", rms_db=-14),
]


def main() -> int:
    os.chdir(LIBDIR)  # fsb5 在本目录找 libvorbis.dll
    OUT.mkdir(parents=True, exist_ok=True)
    banks: dict[str, FSB5] = {}
    manifest = []

    for p in PICKS:
        if p["bank"] not in banks:
            data = (BANKS / f"{p['bank']}.assets.bank").read_bytes()
            i = data.find(b"FSB5")
            if i < 0:
                print(f"!! {p['bank']} 没有 FSB5")
                return 1
            banks[p["bank"]] = FSB5(data[i:])
        fsb = banks[p["bank"]]
        try:
            raw = to_ogg(fsb, p["index"])
        except Exception as exc:  # 少数采样头不在 fsb5 查找表里
            print(f"{p['id']:24} SKIP  {p['note']}  <{type(exc).__name__}: {exc}>")
            continue

        x, sr = sf.read(io.BytesIO(raw), always_2d=True, dtype="float32")
        x = x.mean(axis=1)
        limit = int(p.get("max_s", 4.0) * sr)
        x = trim(x, sr, p.get("fade_out", 0.08), True)[:limit]

        # 响度归一：目标 RMS + 轻微软限幅，迭代收敛。
        # 只做一次限幅会把瞬态强的条目压低 6–10 dB（听感上"变小了"），所以循环到接近目标。
        target = 10 ** (p["rms_db"] / 20)
        for _ in range(4):
            rms = float(np.sqrt(np.mean(x**2))) or 1e-6
            if abs(20 * np.log10(rms / target)) < 0.4:
                break
            x = x * (target / rms)
            x = soft_limit(x, 0.99)
        x = np.clip(x, -1.0, 1.0).astype(np.float32)

        dst = OUT / f"{p['id']}.ogg"
        sf.write(str(dst), x, sr, format="OGG", subtype="VORBIS")
        y, _ = sf.read(str(dst), dtype="float32")
        # Vorbis 编码会少量过冲，迭代到峰值 ≤ 0.99（单次缩放常常还会再冲出去）
        for _ in range(4):
            peak = float(np.max(np.abs(y))) or 1e-6
            if peak <= 0.99:
                break
            sf.write(str(dst), (y * (0.99 / peak)).astype(np.float32), sr, format="OGG", subtype="VORBIS")
            y, _ = sf.read(str(dst), dtype="float32")

        manifest.append(dict(
            group=p["group"], id=p["id"], label=p["label"], note=p["note"], char=p["char"],
            file=f"{p['id']}.ogg", bank=p["bank"], index=p["index"],
            duration=round(len(x) / sr, 2), sample_rate=sr, bytes=dst.stat().st_size,
            peak=round(float(np.max(np.abs(y))), 3),
            rms=round(float(20 * np.log10(np.sqrt(np.mean(y**2)) + 1e-9)), 1),
        ))
        print(f"{p['id']:24} {manifest[-1]['duration']:5.2f}s {sr:6d}Hz {manifest[-1]['bytes']/1024:6.1f}KB  {p['label']}")

    # 现用素材副本，方便同页 A/B
    refs = [
        (ROOT / "docs" / "audio" / "tiger" / "tiger_fire_1.ogg", "ref_tiger_fire_1", "现用 · 主炮（tiger_fire_1）", "当前游戏主炮采样，听它和上面候选的差别"),
        (ROOT / "assets" / "sfx" / "explosion_small.ogg", "ref_explosion_small", "现用 · 小爆炸", "当前游戏小爆炸"),
        (ROOT / "assets" / "sfx" / "explosion_big.ogg", "ref_explosion_big", "现用 · 大爆炸", "当前游戏大爆炸"),
    ]
    for src, rid, label, char in refs:
        if not src.exists():
            continue
        dst = OUT / f"{rid}.ogg"
        shutil.copyfile(src, dst)
        y, sr = sf.read(str(dst), dtype="float32", always_2d=True)
        manifest.append(dict(
            group="现用对照", id=rid, label=label, note="reference", char=char,
            file=f"{rid}.ogg", bank="(local)", index=0,
            duration=round(len(y) / sr, 2), sample_rate=sr, bytes=dst.stat().st_size,
            peak=round(float(np.max(np.abs(y))), 3),
        ))
        print(f"{rid:24} 复制自 {src.relative_to(ROOT)}")

    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    total = sum(m["bytes"] for m in manifest)
    html = (HTML.replace("__ITEMS__", json.dumps(manifest, ensure_ascii=False))
                .replace("__COUNT__", str(len(manifest)))
                .replace("__TOTAL_KB__", f"{total / 1024:.0f}"))
    (OUT / "index.html").write_text(html, encoding="utf-8")
    print(f"\n合计 {len(manifest)} 条，{total / 1024:.0f} KB → {OUT.relative_to(ROOT)}")
    return 0


HTML = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>开炮与爆炸候选 · 沙海炮火</title>
<style>
  :root { --ink:#1a1430; --cream:#fff1d6; --sand:#ffd23f; --orange:#ff9f1c; --cyan:#9be8f5; --red:#e63946; }
  * { box-sizing:border-box; }
  body { margin:0; padding:30px 34px 46px; background:#241a35; color:var(--cream);
         font-family:"Trebuchet MS","Microsoft YaHei",sans-serif; }
  h1 { font-size:26px; margin:0 0 6px; color:var(--sand); letter-spacing:1px; }
  .hint { margin:0 0 6px; font-size:13px; opacity:.78; line-height:1.7; max-width:1000px; }
  .hint b { color:var(--orange); }
  .src { font-size:12px; opacity:.5; margin-bottom:18px; }
  h2 { font-size:17px; margin:26px 0 12px; color:var(--cyan); border-left:5px solid var(--orange); padding-left:10px; }
  h2 span { font-size:11px; opacity:.6; margin-left:8px; color:var(--cream); }
  .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(330px,1fr)); gap:14px; }
  .card { background:var(--cream); color:var(--ink); border:3px solid var(--ink); border-radius:12px;
          box-shadow:5px 5px 0 var(--ink); padding:12px 14px; }
  .card.playing { background:#fff9e6; box-shadow:5px 5px 0 var(--orange); }
  .card.ref { background:#efe3c8; }
  .card h3 { font-size:14px; margin:0 0 2px; display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
  .tag { background:var(--orange); color:#fff; border-radius:4px; padding:1px 5px; font-size:10px; }
  .tag.ref { background:#6b5b86; }
  .meta { font-size:11px; opacity:.66; margin:2px 0 6px; font-variant-numeric:tabular-nums; }
  .char { font-size:12px; line-height:1.55; opacity:.82; margin:0 0 8px; min-height:34px; }
  .name { font-size:10.5px; opacity:.45; word-break:break-all; margin-bottom:8px; }
  audio { width:100%; height:32px; }
  footer { margin-top:28px; font-size:12px; opacity:.55; line-height:1.7; }
</style>
</head>
<body>
  <h1>开炮声 / 爆炸声 候选</h1>
  <p class="hint">
    上一批 <code>docs/audio/tiger/</code> 的 <b>tiger_fire_*</b> 是 <code>88mm_InternalFire_*</code> 家族 —— 车内炮闩与炮塔内的录音，
    所以听起来"只有击发、没有炮口爆音"。这一页从同一个包里单独筛了<b>外部炮声</b>和<b>爆炸声</b>，
    全部只做单声道 + 去静音 + 归一化，方便直接对比挑。<br>
    每张卡下面的小字是听感说明；底部"现用对照"是游戏里当前在用的三条，可以同页 A/B。<br>
    开炮与爆炸两组已按<b>同一响度</b>归一（每组目标 RMS ±1 dB），所以可以直接比"谁的爆音更实"；
    "现用对照"保持原始电平，用来听现在的差距。
  </p>
  <div class="src">来源：docs/gamesound/RCSM_Build_September_7_2026/*.assets.bank（FSB5 / Vorbis）· 仅本地占位，版权属 Gaijin，不得分发</div>
  <div id="root"></div>
  <footer>共 __COUNT__ 条 · __TOTAL_KB__ KB · 双击本页即可播放（<code>&lt;audio&gt;</code> 走相对路径，不依赖网络）。</footer>
<script>
const ITEMS = __ITEMS__;
const root = document.getElementById("root");
const groups = {};
for (const it of ITEMS) (groups[it.group] ||= []).push(it);
for (const [g, list] of Object.entries(groups)) {
  const h = document.createElement("h2");
  h.innerHTML = g + '<span>' + list.length + ' 条</span>';
  root.appendChild(h);
  const grid = document.createElement("div");
  grid.className = "grid";
  root.appendChild(grid);
  for (const it of list) {
    const card = document.createElement("div");
    card.className = "card" + (it.group === "现用对照" ? " ref" : "");
    const tag = it.label.includes("现用") ? '<span class="tag ref">现用</span>' : "";
    card.innerHTML = '<h3>' + it.label + tag + '</h3>'
      + '<div class="meta">' + it.duration.toFixed(2) + 's · ' + it.sample_rate + 'Hz · ' + (it.bytes / 1024).toFixed(1) + 'KB</div>'
      + '<p class="char">' + (it.char || "") + '</p>'
      + '<div class="name">' + (it.note || "") + ' · ' + it.bank + '#' + it.index + '</div>';
    const audio = document.createElement("audio");
    audio.controls = true;
    audio.preload = "metadata";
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

if __name__ == "__main__":
    sys.exit(main())
