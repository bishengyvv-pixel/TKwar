"""检查成品音效的电平、时长与频谱重心，确认没有静音/削波。"""
import json
import pathlib

import numpy as np
import soundfile as sf

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "sfx"
manifest = json.loads((OUT / "manifest.json").read_text(encoding="utf-8"))

print(f"{'id':16} {'peak':>6} {'rms':>7} {'db':>6} {'centroid':>9} {'attack':>7}")
for m in manifest:
    x, sr = sf.read(OUT / f"{m['id']}.ogg", dtype="float32")
    peak = float(np.max(np.abs(x)))
    rms = float(np.sqrt(np.mean(x**2)))
    db = 20 * np.log10(max(rms, 1e-9))
    spec = np.abs(np.fft.rfft(x[: min(len(x), 1 << 16)] * np.hanning(min(len(x), 1 << 16))))
    freqs = np.fft.rfftfreq(min(len(x), 1 << 16), 1 / sr)
    centroid = float((spec * freqs).sum() / max(spec.sum(), 1e-9))
    env = np.abs(x)
    peak_idx = int(np.argmax(env))
    # 衰减到峰值 -20dB 的时间
    below = np.flatnonzero(env[peak_idx:] < peak * 0.1)
    decay = below[0] / sr if below.size else len(x) / sr
    print(f"{m['id']:16} {peak:6.2f} {rms:7.3f} {db:6.1f} {centroid:9.0f} {decay:7.2f}s")
