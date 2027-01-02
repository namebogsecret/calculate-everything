#!/usr/bin/env python3
"""Обновляет ?v= (md5[:8]) у изменённых js во всех html, CE_CALC_VER и версию js/ref.js. Запуск из любого места: bump-versions.py [корень]."""
import hashlib, re, sys
from pathlib import Path
ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent)
h = lambda p: hashlib.md5(p.read_bytes()).hexdigest()[:8]
idx = ROOT / "js/calculators/calculators-index.js"
s = idx.read_text()
m = re.search(r"(window\.CE_CALC_VER = )(\{.*?\})", s)
vers = re.sub(r'"([\w-]+)":"[0-9a-f]{8}"', lambda q: f'"{q[1]}":"{h(ROOT / "js/calculators" / (q[1] + ".js"))}"', m[2])
s = s[:m.start(2)] + vers + s[m.end(2):]
if (ROOT / "js/ref.js").exists():
    line = f'window.CE_REF_VER = "{h(ROOT / "js/ref.js")}";'
    s = re.sub(r'window\.CE_REF_VER = "[^"]*";', line, s) if "CE_REF_VER" in s else s.rstrip("\n") + "\n" + line + "\n"
idx.write_text(s)
n = 0
for p in ROOT.rglob("*.html"):
    t = p.read_text()
    u = re.sub(r'((?:src|href)="/)(js/[^"?]+)\?v=[0-9a-f]{8}', lambda q: f"{q[1]}{q[2]}?v={h(ROOT / q[2])}" if (ROOT / q[2]).exists() else q[0], t)
    if u != t:
        p.write_text(u); n += 1
print("обновлено страниц:", n)
