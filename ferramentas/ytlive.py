#!/usr/bin/env python3
"""Descobre a live atual de cada canal oficial do YouTube listado em tv/yt-canais.json
e grava tv/yt-live.json ({"t": epoch, "ch": {"UC...": {"v": videoId, "title": ...} | null}}).
Roda no GitHub Actions a cada ~10 min. Só usa páginas públicas do YouTube e só aceita
vídeos que o próprio canal liberou para incorporar (oEmbed 200)."""
import json, re, sys, time, urllib.request, urllib.parse, os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tv")
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36",
      "Accept-Language": "pt-BR,pt;q=0.9", "Cookie": "CONSENT=YES+cb; SOCS=CAI"}

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=25).read().decode("utf-8", "replace")

def lockups(html):
    m = re.search(r"ytInitialData\s*=\s*(\{.+?\});</script", html)
    if not m: return []
    out = []
    def f(x):
        if isinstance(x, dict):
            if "lockupViewModel" in x: out.append(x["lockupViewModel"]); return
            for v in x.values(): f(v)
        elif isinstance(x, list):
            for v in x: f(v)
    f(json.loads(m.group(1)))
    return out

def stream_lives(cid):
    """Vídeos marcados AO VIVO na aba Ao vivo, com o número de pessoas assistindo."""
    res = []
    for l in lockups(get(f"https://www.youtube.com/channel/{cid}/streams")):
        t = re.findall(r'"(?:text|content)": "([^"]{1,160})"', json.dumps(l, ensure_ascii=False))
        if t and t[0].upper() in ("AO VIVO", "LIVE"):
            w = next((x for x in t if "assistindo" in x or "watching" in x), "")
            n = re.sub(r"[^\d,]", "", w.split()[0]) if w else "0"
            mult = 1000 if " mil" in w else (1000000 if " mi" in w else 1)
            try: n = float(n.replace(",", ".")) * mult
            except ValueError: n = 0
            res.append({"v": l.get("contentId"), "title": t[1] if len(t) > 1 else "", "n": n})
    return res

def main_live(cid):
    html = get(f"https://www.youtube.com/channel/{cid}/live")
    m = re.search(r'"currentVideoEndpoint":\{.{0,400}?"videoId":"([\w-]{11})"', html)
    if not m: return None
    if re.search(r'"isLiveNow":false', html) or '"isUpcoming":true' in html or '"upcomingEventData"' in html: return None
    t = re.search(r'<meta name="title" content="([^"]*)"', html)
    return {"v": m.group(1), "title": t.group(1) if t else ""}

def embeddable(v):
    u = "https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(f"https://www.youtube.com/watch?v={v}", safe="")
    try:
        urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=15).read(); return True
    except urllib.error.HTTPError:
        return False

def resolve(cid):
    cands = []
    try:
        m = main_live(cid)
        if m: cands.append(m)
    except Exception as e: print("  /live falhou:", e, file=sys.stderr)
    try:
        cands += sorted(stream_lives(cid), key=lambda x: -x["n"])
    except Exception as e: print("  /streams falhou:", e, file=sys.stderr)
    seen = set()
    for c in cands:
        if c["v"] in seen: continue
        seen.add(c["v"])
        if embeddable(c["v"]): return {"v": c["v"], "title": c["title"]}
    return None

def run():
    chans = json.load(open(os.path.join(ROOT, "yt-canais.json"), encoding="utf-8"))
    path = os.path.join(ROOT, "yt-live.json")
    try: old = json.load(open(path, encoding="utf-8")).get("ch", {})
    except Exception: old = {}
    ch = {}
    for c in chans:
        try:
            ch[c["cid"]] = resolve(c["cid"])
        except Exception as e:
            print(c["name"], "erro:", e, file=sys.stderr); ch[c["cid"]] = old.get(c["cid"])
        print(c["name"], "->", ch[c["cid"]] and ch[c["cid"]]["v"])
        time.sleep(1)
    # só regrava quando alguma live mudou (evita commit à toa)
    if ch == old and os.path.exists(path): print("sem mudança"); return False
    json.dump({"t": int(time.time()), "ch": ch}, open(path, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    return True

if __name__ == "__main__":
    run()
