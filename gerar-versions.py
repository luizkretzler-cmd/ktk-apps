#!/usr/bin/env python3
"""Lê o VERSION de cada HTML e gera o versions.json que os apps consultam.
Uso: python3 gerar-versions.py  "nota da versão do cineleve" (opcional, via NOTAS_<APP>=...)"""
import json, os, re, hashlib, datetime, pathlib
ROOT = pathlib.Path(__file__).resolve().parent
APPS = {"cineleve": "Cineleve", "kttube": "KtTube", "ktchef": "KtChef", "ktturnos": "KtTurnos"}
pat = re.compile(r"""(?:<meta\s+name=["']ktk-version["']\s+content=["']v?([\d.]+)["'])|(?:const\s+VERSION\s*=\s*["']v?([\d.]+)["'])""")
old = {}
vf = ROOT / "versions.json"
if vf.exists():
    old = json.loads(vf.read_text(encoding="utf-8")).get("apps", {})
out = {"schema": 1, "apps": {}}
for key, name in APPS.items():
    f = ROOT / key / f"{key}.html"
    data = f.read_bytes()
    m = pat.search(data.decode("utf-8", "replace"))
    ver = (m.group(1) or m.group(2)) if m else "0"
    sha = hashlib.sha256(data).hexdigest()
    prev = old.get(key, {})
    same = prev.get("sha256") == sha
    out["apps"][key] = {
        "name": name,
        "version": ver,
        "file": f"{key}/{key}.html",
        "sha256": sha,
        "bytes": len(data),
        "date": prev.get("date") if same else datetime.date.today().isoformat(),
        "notes": os.environ.get(f"NOTAS_{key.upper()}", prev.get("notes", "") if same else ""),
    }
    print(f"{name:9} v{ver}  {len(data):>9} bytes  {'(sem mudança)' if same else '(NOVO)'}")
vf.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
