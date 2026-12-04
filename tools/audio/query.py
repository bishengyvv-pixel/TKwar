"""按 bank + 名称正则 + 最长时长筛选采样，打印索引与参数。"""
import pathlib
import re
import sys

from fsb5 import FSB5

BANKS = pathlib.Path("docs/gamesound/RCSM_Build_September_7_2026")
CACHE = {}


def load(bank):
    if bank not in CACHE:
        data = (BANKS / f"{bank}.assets.bank").read_bytes()
        i = data.find(b"FSB5")
        CACHE[bank] = FSB5(data[i:]) if i >= 0 else None
    return CACHE[bank]


for spec in sys.argv[1:]:
    bank, pattern, maxdur = spec.split("::")
    maxdur = float(maxdur)
    fsb = load(bank)
    if fsb is None:
        print(f"--- {bank}: no FSB5")
        continue
    rx = re.compile(pattern, re.I)
    hits = [(n, s) for n, s in enumerate(fsb.samples) if rx.search(s.name) and s.samples / s.frequency <= maxdur]
    print(f"\n=== {bank} :: /{pattern}/ <= {maxdur}s   matched={len(hits)} ===")
    for n, s in hits[:25]:
        print(f"  [{n:5d}] {s.samples/s.frequency:5.2f}s {s.frequency:5d}Hz ch{s.channels}  {s.name[:66]}")
