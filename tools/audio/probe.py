"""探测 FMOD Designer 音效包：找出内嵌的 FSB5 采样容器并统计。"""
import pathlib
import sys

from fsb5 import FSB5, SoundFormat

ROOT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "docs/gamesound/RCSM_Build_September_7_2026")

for f in sorted(ROOT.glob("*.bank")):
    data = f.read_bytes()
    hits = []
    start = 0
    while True:
        i = data.find(b"FSB5", start)
        if i < 0:
            break
        hits.append(i)
        start = i + 4
    if not hits:
        print(f"{f.name:40} size={len(data):>10}  FSB5=0")
        continue
    for i in hits:
        try:
            fsb = FSB5(data[i:])
        except Exception as e:  # noqa: BLE001
            print(f"{f.name:40} @{i}  parse-fail {e!r}")
            continue
        h = fsb.header
        fmt = h.mode
        total = sum(s.samples for s in fsb.samples)
        freqs = sorted({s.frequency for s in fsb.samples})
        chans = sorted({s.channels for s in fsb.samples})
        print(
            f"{f.name:40} @{i:>9}  n={h.numSamples:<4} fmt={getattr(fmt, 'name', fmt):<12}"
            f" data={h.dataSize:>9} samples~{total:<8} freq={freqs[:6]} ch={chans}"
        )
