#!/usr/bin/env python3
"""Varredura de canais abertos para o addon TV Aberta (KtK).
Lê listas públicas (.m3u), filtra só canais brasileiros abertos/gratuitos com link https,
confere se o link responde como HLS e libera CORS, e grava candidatos em cand.json.
Uso: python3 scan.py lista1.m3u lista2.m3u ...  (depois rode playcheck e add.py)"""
import json, re, sys, os, glob, urllib.request, concurrent.futures as cf
from urllib.parse import urlparse
TV = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tv")
# marcas pagas / redes cujo sinal na internet é fechado: links delas nessas listas são retransmissão
PAGO = re.compile(r"\b(globo(?!.*news.*youtube)|sportv|premiere|combate|telecine|hbo|max\b|warner|tnt|space|espn|fox|disney|nick|cartoon|discovery|animal planet|history|a&e|axn|sony|universal|paramount|multishow|gnt|viva\b|gloob|megapix|canal brasil|off\b|bis\b|band ?sports|bandnews|sbt\b|record ?tv|rede ?tv|band\b|cnn|history|nat ?geo|amc|film ?&? ?arts|star ?channel|lifetime|tlc|comedy central|mtv|e!|vh1|food network|hgtv|discovery|dazn|cazé|caze)", re.I)
FAST = re.compile(r"pluto|jmp2\.uk|samsung|tvplus|roku|plex\.tv|stirr|xumo|lg.?channels|rakuten|amagi.*(samsung|lg)", re.I)
RUIM = re.compile(r"\.(ru|xyz|top|click|cf|ga|ml|tk)(/|:|$)|pfsense|:\d{4,5}/|iptv|xtream|/live/[^/]+/[^/]+/\d+", re.I)
def parse(fn, grp=None):
    L = open(fn, encoding="utf-8", errors="ignore").read().split("\n"); out = []; i = 0
    while i < len(L):
        l = L[i]
        if l.startswith("#EXTINF"):
            j = i + 1; opts = []
            while j < len(L) and L[j].startswith("#"): opts.append(L[j]); j += 1
            url = L[j].strip() if j < len(L) else ""
            g = (re.search(r'group-title="([^"]*)"', l) or [None, ""])[1]
            if not grp or re.search(grp, g, re.I):
                out.append(dict(name=l.split(",", 1)[1].strip(), url=url, logo=(re.search(r'tvg-logo="([^"]*)"', l) or [None, ""])[1], grp=g, opts=opts))
            i = j + 1
        else: i += 1
    return out
def ok_url(u):
    p = urlparse(u)
    return p.scheme == "https" and p.hostname and not re.fullmatch(r"[\d.]+", p.hostname) and not RUIM.search(u) and not FAST.search(u)
def check(c):
    try:
        rq = urllib.request.Request(c["url"], headers={"User-Agent": "Mozilla/5.0", "Origin": "https://luizkretzler-cmd.github.io"})
        r = urllib.request.urlopen(rq, timeout=12); body = r.read(3000).decode("utf-8", "ignore")
        c["cors"] = r.headers.get("access-control-allow-origin") in ("*", "https://luizkretzler-cmd.github.io")
        return c if body.lstrip().startswith("#EXTM3U") and c["cors"] else None
    except Exception: return None
if __name__ == "__main__":
    have_urls, have_names = set(), set()
    for f in glob.glob(os.path.join(TV, "stream/tv/*.json")):
        for s in json.load(open(f))["streams"]:
            if s.get("url"): have_urls.add(s["url"].split("?")[0])
    for m in json.load(open(os.path.join(TV, "catalog/tv/aberta.json")))["metas"]:
        have_names.add(re.sub(r"[^a-z0-9]", "", m["name"].lower()))
    cands, seen = [], set()
    for fn in sys.argv[1:]:
        for c in parse(fn, r"brazil|brasil" if "playlist" in open(fn, errors="ignore").read(400).lower() or "free" in fn.lower() else None):
            base = c["url"].split("?")[0]; nk = re.sub(r"\(.*?\)|\[.*?\]|[^a-z0-9]", "", c["name"].lower())
            if base in have_urls or base in seen or nk in have_names: continue
            if not ok_url(c["url"]) or PAGO.search(c["name"]) or any("EXTVLCOPT" in o for o in c["opts"]) or "Geo-blocked" in c["name"]: continue
            seen.add(base); cands.append(c)
    print(len(cands), "candidatos novos; conferindo links…")
    with cf.ThreadPoolExecutor(16) as ex: okc = [c for c in ex.map(check, cands) if c]
    json.dump(okc, open("cand.json", "w"), ensure_ascii=False, indent=1)
    print(len(okc), "respondem como HLS com CORS"); [print(" ", c["name"], "|", c["grp"], "|", c["url"][:70]) for c in okc]
