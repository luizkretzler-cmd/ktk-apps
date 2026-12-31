#!/usr/bin/env python3
"""Robô semanal da TV Aberta (KtK): testa os canais abertos (links .m3u8) e tira do catálogo os que pararam.
- Um canal só some depois de falhar em 2 semanas seguidas (evita sumir por uma queda rápida).
- Canal escondido continua sendo testado; se voltar a funcionar, volta sozinho para a lista.
- Se mais de 30% falharem de uma vez, é problema de rede do robô: não mexe em nada.
- Canais do YouTube não entram aqui (quem cuida deles é o ytlive.py)."""
import json, os, sys, urllib.request, concurrent.futures as cf
TV = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tv")
ORDER = ["Notícias","Esportes","Públicos e educativos","Variedades","Religiosos","Regionais"]
H = {"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36","Origin":"https://luizkretzler-cmd.github.io","Referer":"https://luizkretzler-cmd.github.io/"}
def ok(url):
    for _ in range(2):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers=H), timeout=20)
            if b"#EXTM3U" in r.read(4096): return True
        except Exception: pass
    return False
metas = [json.load(open(f"{TV}/meta/tv/{f}"))["meta"] for f in sorted(os.listdir(f"{TV}/meta/tv")) if f.endswith(".json")]
def url(m): return json.load(open(f"{TV}/stream/tv/{m['id']}.json"))["streams"][0].get("url")
hls = [(m, url(m)) for m in metas if not m["id"].startswith("ktktv-yt-")]
hls = [(m, u) for m, u in hls if u]
with cf.ThreadPoolExecutor(12) as ex: res = dict(zip([m["id"] for m, _ in hls], ex.map(ok, [u for _, u in hls])))
falhas = [i for i, v in res.items() if not v]
print(f"{len(hls)} canais abertos testados, {len(falhas)} sem resposta")
if len(falhas) > 0.3 * len(hls): print("falhas demais de uma vez: provável problema de rede, nada foi mudado"); sys.exit(0)
sp = f"{TV}/saude.json"; st = json.load(open(sp)) if os.path.exists(sp) else {}
st = {i: (st.get(i, 0) + 1 if not v else 0) for i, v in res.items()}
st = {i: n for i, n in st.items() if n}
off = {i for i, n in st.items() if n >= 2}
cat = [m for m in metas if m["id"] not in off]
cat.sort(key=lambda m: (ORDER.index(m["genres"][0]), 0 if m["id"].startswith("ktktv-yt-") else 1, m["name"].lower()))
def w(p, o): json.dump(o, open(p, "w", encoding="utf-8"), ensure_ascii=False)
w(f"{TV}/catalog/tv/aberta.json", {"metas": cat})
for g in ORDER: w(f"{TV}/catalog/tv/aberta/genre={g}.json", {"metas": [m for m in cat if m["genres"][0] == g]})
json.dump(st, open(sp, "w", encoding="utf-8"), ensure_ascii=False, indent=1, sort_keys=True)
print(f"no catálogo: {len(cat)} · escondidos: {sorted(off)} · falharam só esta semana: {sorted(i for i, n in st.items() if n == 1)}")
