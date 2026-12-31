#!/usr/bin/env python3
"""Acrescenta canais ao addon TV Aberta (KtK) sem refazer os que já existem.
Uso: python3 add.py novos.json   (lista de {"name","url","logo","g"} para HLS ou {"h","name","g","cid","img"} para YouTube)"""
import json, os, re, sys, unicodedata
TV = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tv")
ORDER = ["Notícias","Esportes","Públicos e educativos","Variedades","Religiosos","Regionais"]
def slug(s): return re.sub(r"[^a-z0-9]+","-",unicodedata.normalize("NFKD",s).encode("ascii","ignore").decode().lower()).strip("-")
def w(p, o): os.makedirs(os.path.dirname(p), exist_ok=True); json.dump(o, open(p,"w",encoding="utf-8"), ensure_ascii=False)
cat = json.load(open(f"{TV}/catalog/tv/aberta.json"))["metas"]; ids = {m["id"] for m in cat}
yt = json.load(open(f"{TV}/yt-canais.json")); n = 0
for c in json.load(open(sys.argv[1])):
    if c.get("cid"):  # canal oficial do YouTube
        sid = "ktktv-yt-" + slug(c["h"][1:]); logo = c["img"]
        desc = "Live oficial no canal do YouTube. Quando o canal não estiver transmitindo, aparece fora do ar. · " + c["g"]
        st = {"name":"YouTube","title":"Ao vivo no canal oficial","ytId":"-----------","behaviorHints":{"ktkYt":c["cid"]}}
        if not any(y["cid"] == c["cid"] for y in yt): yt.append({k: c[k] for k in ("h","name","g","cid","img")})
    else:
        name = re.sub(r"\s*\((?:\d+p|Geo-blocked|Not 24/7)\)", "", c["name"]).strip()
        sid = "ktktv-" + slug(name); logo = c.get("logo") or ""
        desc = "Canal aberto ao vivo · " + c["g"]; c["name"] = name
        st = {"name":"Ao vivo","title":name,"url":c["url"]}
    if sid in ids: continue
    meta = {"id":sid,"type":"tv","name":c["name"],"poster":logo,"posterShape":"square","logo":logo,"genres":[c["g"]],"description":desc}
    w(f"{TV}/meta/tv/{sid}.json", {"meta":meta}); w(f"{TV}/stream/tv/{sid}.json", {"streams":[st]})
    cat.append(meta); ids.add(sid); n += 1
cat.sort(key=lambda m: (ORDER.index(m["genres"][0]), 0 if m["id"].startswith("ktktv-yt-") else 1, m["name"].lower()))
w(f"{TV}/catalog/tv/aberta.json", {"metas":cat})
for g in ORDER: w(f"{TV}/catalog/tv/aberta/genre={g}.json", {"metas":[m for m in cat if m["genres"][0] == g]})
json.dump(yt, open(f"{TV}/yt-canais.json","w",encoding="utf-8"), ensure_ascii=False, indent=1)
man = json.load(open(f"{TV}/manifest.json")); v = [int(x) for x in man["version"].split(".")]; v[1] += 1; man["version"] = ".".join(map(str, v[:2] + [0]))
w(f"{TV}/manifest.json", man)
print(n, "canais novos ·", len(cat), "no total ·", {g: sum(1 for m in cat if m["genres"][0] == g) for g in ORDER})
