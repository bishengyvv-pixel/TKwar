"""按名称筛选 bank 内采样，打印索引/时长，用于挑选成品音效。"""
import pathlib
import re
import sys

from fsb5 import FSB5

BANKS = pathlib.Path("docs/gamesound/RCSM_Build_September_7_2026").resolve()
QUERIES = {
    "explosions": ("tanks_explosions", r"explosion|expl_|boom|blast"),
    "impacts": ("tanks_object_crash", r"impact|hit_metal|metal|crash"),
    "engines": ("tanks_engines", r"engine_00|idle|cruise|max|rev"),
    "weapons": ("tanks_weapons", r"browning|mg42|pkm|m240|coax"),
    "gui": ("masterbank", r"click|button|ui_|gui"),
    "effects": ("tanks_effects", r"track|dust|wind|squeak"),
}

which = sys.argv[1:]
for key, (bank, pattern) in QUERIES.items():
    if which and key not in which:
        continue
    data = (BANKS / f"{bank}.assets.bank").read_bytes()
    i = data.find(b"FSB5")
    if i < 0:
        print(f"--- {bank}: no FSB5")
        continue
    fsb = FSB5(data[i:])
    rx = re.compile(pattern, re.I)
    hits = [(n, s) for n, s in enumerate(fsb.samples) if rx.search(s.name)]
    print(f"\n=== {bank} ({key})  n={len(fsb.samples)} matched={len(hits)} ===")
    for n, s in hits[:40]:
        dur = s.samples / s.frequency
        print(f"  [{n:5d}] {dur:5.2f}s {s.frequency:5d}Hz ch{s.channels}  {s.name[:64]}")
