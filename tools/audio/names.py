"""列出各 bank 内 FSB5 采样的名称，用于建立"游戏事件 ↔ 原始采样"映射。"""
import pathlib
import sys

from fsb5 import FSB5

ROOT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "docs/gamesound/RCSM_Build_September_7_2026")
ONLY = sys.argv[2] if len(sys.argv) > 2 else None

for f in sorted(ROOT.glob("*.assets.bank")):
    if ONLY and ONLY not in f.name:
        continue
    data = f.read_bytes()
    i = data.find(b"FSB5")
    if i < 0:
        continue
    try:
        fsb = FSB5(data[i:])
    except Exception:  # noqa: BLE001
        continue
    names = [s.name for s in fsb.samples]
    print(f"\n=== {f.name}  n={len(names)} ===")
    for n in names[:60]:
        print("  ", n)
    if len(names) > 60:
        print(f"   ... (+{len(names)-60})")
