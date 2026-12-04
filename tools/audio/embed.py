"""把 assets/sfx/*.ogg 打包成 data URL，供 file:// 离线单文件使用。

产出：
  assets/sfx/samples.b64.json   { id: "data:audio/ogg;base64,..." }
  assets/sfx/embedded-demo.html 用 data URL + decodeAudioData 播放的验证页

用法：python tools/audio/embed.py
"""
from __future__ import annotations

import base64
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "sfx"
MANIFEST = OUT / "manifest.json"

DEMO = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>data URL 播放验证 · 沙海炮火</title>
<style>
  :root { --ink:#1a1430; --cream:#fff1d6; --sand:#ffd23f; --orange:#ff9f1c; }
  body { margin:0; padding:32px; background:#2a1f3d; color:var(--cream);
         font-family:"Trebuchet MS","Microsoft YaHei",sans-serif; }
  h1 { font-size:22px; color:var(--sand); margin:0 0 6px; }
  p { font-size:13px; opacity:.75; line-height:1.7; margin:0 0 18px; }
  button { font:inherit; font-weight:800; font-size:13px; cursor:pointer; background:var(--sand);
           color:var(--ink); border:2px solid var(--ink); border-radius:8px;
           box-shadow:3px 3px 0 var(--ink); padding:6px 12px; margin:0 8px 8px 0; }
  button:active { transform:translate(3px,3px); box-shadow:none; }
  #log { font-size:12px; opacity:.8; white-space:pre-wrap; margin-top:12px;
         background:#1d1530; border-radius:8px; padding:10px 12px; min-height:60px; }
  .ok { color:#7dff9a; } .bad { color:#e63946; }
</style>
</head>
<body>
  <h1>data URL 播放验证</h1>
  <p>这些按钮播放的音频来自内联 base64（没有任何文件请求），也就是打包进 <code>game.js</code> 时用的形式。<br>
  验证点：<code>decodeAudioData</code> 能解开 Ogg Vorbis、<code>AudioBufferSourceNode</code> 能出声、全程离线可用。</p>
  <div id="btns"></div>
  <div id="log">等待用户手势…</div>
<script>
const SAMPLES = __SAMPLES__;
const META = __META__;
const log = document.getElementById("log");
const ac = new (window.AudioContext || window.webkitAudioContext)();
const buffers = {};
function say(msg, cls) {
  const line = document.createElement("div");
  if (cls) line.className = cls;
  line.textContent = msg;
  log.appendChild(line);
}
function b64ToBuf(dataUrl) {
  const b64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8.buffer;
}
async function load(id) {
  if (buffers[id]) return buffers[id];
  const t0 = performance.now();
  const buf = await ac.decodeAudioData(b64ToBuf(SAMPLES[id]));
  buffers[id] = buf;
  say(`解码 ${id}: ${(buf.duration).toFixed(2)}s ${buf.sampleRate}Hz ${buf.numberOfChannels}ch (${(performance.now()-t0).toFixed(0)}ms)`, "ok");
  return buf;
}
const btns = document.getElementById("btns");
say(`共 ${Object.keys(SAMPLES).length} 条内联采样，AudioContext = ${ac.state}`);
for (const id of Object.keys(SAMPLES)) {
  const b = document.createElement("button");
  b.textContent = "▶ " + id;
  b.onclick = async () => {
    await ac.resume();
    const buf = await load(id);
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.connect(ac.destination);
    src.start();
  };
  btns.appendChild(b);
}
// 供无头验证用
window.__demo = {
  ids: Object.keys(SAMPLES),
  decodeAll: async () => { for (const id of Object.keys(SAMPLES)) await load(id); return Object.keys(buffers).length; },
  play: async (id, gain = 1) => {
    await ac.resume();
    const buf = await load(id);
    const src = ac.createBufferSource();
    const g = ac.createGain();
    g.gain.value = gain;
    src.buffer = buf; src.connect(g); g.connect(ac.destination); src.start();
    return { id, duration: buf.duration, state: ac.state, t: ac.currentTime };
  },
  state: () => ({ state: ac.state, decoded: Object.keys(buffers), t: ac.currentTime })
};
</script>
</body>
</html>
"""


def main() -> int:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    samples, meta = {}, []
    total_raw = 0
    for m in manifest:
        p = OUT / m["file"]
        raw = p.read_bytes()
        total_raw += len(raw)
        samples[m["id"]] = "data:audio/ogg;base64," + base64.b64encode(raw).decode("ascii")
        meta.append({"id": m["id"], "loop": m["loop"], "duration": m["duration"]})

    (OUT / "samples.b64.json").write_text(json.dumps(samples, ensure_ascii=False), encoding="utf-8")
    (OUT / "embedded-demo.html").write_text(
        DEMO.replace("__SAMPLES__", json.dumps(samples, ensure_ascii=False)).replace(
            "__META__", json.dumps(meta, ensure_ascii=False)
        ),
        encoding="utf-8",
    )
    b64 = sum(len(v) for v in samples.values())
    print(f"{len(manifest)} 个采样：原始 {total_raw/1024:.0f} KB → base64 {b64/1024:.0f} KB")
    print("写好 assets/sfx/samples.b64.json 与 assets/sfx/embedded-demo.html")
    return 0


if __name__ == "__main__":
    sys.exit(main())
