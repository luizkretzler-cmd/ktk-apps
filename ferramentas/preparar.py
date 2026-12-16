#!/usr/bin/env python3
"""Prepara os HTMLs do repositório antes de publicar:
  - sincroniza <meta name="ktk-version"> com o const VERSION de cada app
  - injeta/atualiza o atualizador dos APKs (ferramentas/ktk-boot.js)
  - Cineleve: garante o modo TV (navegação por controle) embutido, ligado só em TV Android
Depois rode ../gerar-versions.py. Uso: python3 ferramentas/preparar.py
"""
import re, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
BOOT = (ROOT / "ferramentas" / "ktk-boot.js").read_text(encoding="utf-8")
TVJS = (ROOT / "ferramentas" / "cineleve-tv.js").read_text(encoding="utf-8")
VER_RE = re.compile(r"""const\s+VERSION\s*=\s*["']v?([\d.]+)["']""")
BLOCK_RE = re.compile(r'\n?<meta name="ktk-version" content="[^"]*">\n?<!--ktk-boot-->.*?<!--/ktk-boot-->\n?', re.S)
TV_RE = re.compile(r'\n?<!--ktk-tv-->.*?<!--/ktk-tv-->\n?', re.S)
CHARSET_RE = re.compile(r'<meta charset=["\']?utf-8["\']?\s*/?>', re.I)

for app in ("cineleve", "kttube", "ktchef", "ktturnos"):
    f = ROOT / app / f"{app}.html"
    html = f.read_text(encoding="utf-8")
    m = VER_RE.search(html)
    if not m:
        raise SystemExit(f"{app}: não achei const VERSION")
    ver = m.group(1)
    html = BLOCK_RE.sub("\n", html, count=1)
    block = (f'\n<meta name="ktk-version" content="{ver}">\n<!--ktk-boot--><script>\n'
             + BOOT.replace("__APP__", app) + '</script><!--/ktk-boot-->\n')
    cm = CHARSET_RE.search(html)
    if not cm:
        raise SystemExit(f"{app}: sem <meta charset>")
    html = html[:cm.end()] + block + html[cm.end():].lstrip("\n")
    if app == "cineleve":
        html = TV_RE.sub("\n", html)
        i = html.lower().rfind("</body>")
        tv = "\n<!--ktk-tv--><script>\n" + TVJS + "</script><!--/ktk-tv-->\n"
        html = html[:i] + tv + html[i:] if i >= 0 else html + tv
    f.write_text(html, encoding="utf-8")
    print(f"{app:9} v{ver}  ok")
