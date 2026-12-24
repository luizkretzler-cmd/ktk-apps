import json, os, re, shutil, sys, time, urllib.request, urllib.parse, unicodedata
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from yt import playlist
OUT = sys.argv[1] if len(sys.argv) > 1 else "/home/claude/ktk-apps/novelas"
TMK = "d4fd331025f7e6d1b03ddf6cb5827244"
# novelas dubladas em canais oficiais (distribuidoras/produtoras) no YouTube
NOV = [
 ("Amor Sem Fim","Kara Sevda","PLS_ZcdiLuxrIQW8yf_LpNu4jfBBC8YDs9"),
 ("Mãe","Anne","PL9zs0Elz4PmrBL7ozFIjtTA05Ds0MOvcb"),
 ("O Segredo de Feriha","Adını Feriha Koydum","PL-riF6Fq6CfxihgUii-WwwM-hF7zdX6ae"),
 ("Minha Menina","Kızım","PLWoNIGN_5aRY5GzEJ6zNZ-aJLYRH8K2od"),
 ("Força de Mulher","Kadın","PLVZ7X5JT5G8CTB079zc36VECJX5Q6bkcy"),
 ("Um Milagre","Mucize Doktor","PLxjZqdzpXIqluwTcC9GicVa-lOJrSYbWl"),
 ("Será Isso Amor?","Sen Çal Kapımı","PLVLJhkSYzymQ"),
 ("Amor, Lógica e Vingança","Aşk Mantık İntikam","PLCmdmPr9ZuXMzx39rYapXALi-UIGuLEMM"),
 ("Uma História de Amor","Bir Aşk Hikayesi","PLIhQdgasdODfzcUmHhGXEzv9s6Xt5HRM8"),
 ("Amor Sem Limites","Hudutsuz Sevda","PLgJnnchKbGeHVJQIx73CBTTnSn864vNHY"),
 ("Ezel","Ezel","PLeUS2vvOE9p8Rv2V7vs_E3CyjmpHfwM4Q"),
 ("Sabor a Paixão","Dolunay","PL39nFW77pB4b9uIoYrhIN9DpbszbUXcED"),
 ("A Filha do Embaixador","Sefirin Kızı","PLtdYSdskfrcHL1BYkUizUY8XlrjlkggeV"),
 ("A Sonhadora","Erkenci Kuş","PLILxlarEg4Hc"),
 ("Meu Lar, Meu Destino","Doğduğun Ev Kaderindir","PLcHBtXBViReqYvpZUpAP_DNM2V488TX1l"),
]
def slug(s): return re.sub(r"[^a-z0-9]+","-",unicodedata.normalize("NFKD",s).encode("ascii","ignore").decode().lower()).strip("-")
def tm(path):
    u="https://api.themoviedb.org/3/"+path+("&" if "?" in path else "?")+"api_key="+TMK+"&language=pt-BR"
    return json.loads(urllib.request.urlopen(u,timeout=20).read())
def epnum(t):
    m=re.search(r"(?:Epis[oó]dio|Cap[ií]tulo|Episode|Ep\.?)\s*(\d+)",t,re.I) or re.search(r"\b(\d{1,4})\b",t)
    return int(m.group(1)) if m else None
def w(path,obj):
    os.makedirs(os.path.dirname(path),exist_ok=True); json.dump(obj,open(path,"w",encoding="utf-8"),ensure_ascii=False,separators=(",",":"))
shutil.rmtree(OUT,ignore_errors=True)
metas=[]
for pt,orig,pid in NOV:
    vids=[]
    for tent in range(3):
        try: title,vids=playlist(pid)
        except Exception as e: print(pt,"tentativa",tent,e)
        if vids: break
        time.sleep(3)
    if not vids: print(pt,"SEM CAPÍTULOS, pulando"); continue
    seen=set(); eps=[]
    for v in vids:
        if not v["v"] or v["v"] in seen or (v["d"] and v["d"]<600): continue  # tira trailers/cenas curtas
        seen.add(v["v"]); eps.append(v)
    nums=[epnum(v["t"]) for v in eps]
    if sum(1 for n in nums if n) >= len(eps)*0.8:
        eps=[v for v,n in sorted(zip(eps,nums), key=lambda x:(x[1] is None, x[1] or 0))]
        nums=sorted(nums, key=lambda n:(n is None, n or 0))
    elif re.search(r"Amor de Aluguel",pt): eps=eps[::-1]
    try: # só entra se o canal deixa tocar fora do YouTube
        urllib.request.urlopen("https://www.youtube.com/oembed?format=json&url="+urllib.parse.quote("https://www.youtube.com/watch?v="+eps[0]["v"],safe=""),timeout=15).read()
    except Exception as e: print(pt,"não deixa tocar fora do YouTube, pulando"); continue
    sid="ktknov-"+slug(pt)
    poster=bg=None; desc=""; year=""
    try:
        r=tm("search/tv?query="+urllib.parse.quote(orig)).get("results",[])
        r=[x for x in r if x.get("original_language")=="tr"] or r
        if r:
            x=r[0]; poster=x.get("poster_path") and "https://image.tmdb.org/t/p/w342"+x["poster_path"]
            bg=x.get("backdrop_path") and "https://image.tmdb.org/t/p/w1280"+x["backdrop_path"]
            desc=x.get("overview") or ""; year=(x.get("first_air_date") or "")[:4]
    except Exception as e: print("tmdb",pt,e)
    thumb=lambda v:"https://i.ytimg.com/vi/%s/hqdefault.jpg"%v
    videos=[]
    for i,v in enumerate(eps,1):
        vid=f"{sid}:1:{i}"
        videos.append({"id":vid,"title":f"Capítulo {i}","season":1,"episode":i,"thumbnail":thumb(v["v"]),"overview":v["t"]})
        w(f"{OUT}/stream/series/{vid}.json",{"streams":[{"name":"YouTube","title":"Dublado · canal oficial","ytId":v["v"]}]})
    meta={"id":sid,"type":"series","name":pt,"poster":poster or thumb(eps[0]["v"]),"background":bg or thumb(eps[0]["v"]),
          "description":(desc+"\n\n" if desc else "")+f"Novela turca dublada em português, {len(eps)} capítulos no canal oficial do YouTube.",
          "releaseInfo":year,"genres":["Novela turca","Dublada"],"videos":videos}
    w(f"{OUT}/meta/series/{sid}.json",{"meta":meta})
    metas.append({k:meta[k] for k in ("id","type","name","poster","description","releaseInfo","genres")})
    print(f"{pt}: {len(eps)} capítulos (de {len(vids)})")
    time.sleep(1)
w(f"{OUT}/catalog/series/novelas.json",{"metas":metas})
# catálogos só de informação (TMDB, com código IMDb): o vídeo vem dos addons de vídeo que a pessoa tiver
cats=[{"type":"series","id":"novelas","name":"Novelas dubladas"}]
try:
    extra=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"tmdb_cats.json"),encoding="utf-8"))
except Exception: extra={}
for cid,(name,lst) in extra.items():
    for i in range(0,max(len(lst),1),100):
        path=f"{OUT}/catalog/series/{cid}.json" if i==0 else f"{OUT}/catalog/series/{cid}/skip={i}.json"
        w(path,{"metas":lst[i:i+100]})
    cats.append({"type":"series","id":cid,"name":name,"extra":[{"name":"skip"}]})
w(f"{OUT}/manifest.json",{"id":"ktk.novelas","version":"1.1.0","name":"Novelas (KtK)",
  "description":"Novelas turcas dubladas dos canais oficiais no YouTube, e listas de novelas brasileiras, turcas e latinas (o vídeo destas vem dos seus addons de vídeo).",
  "resources":["catalog",{"name":"meta","types":["series"],"idPrefixes":["ktknov-"]},{"name":"stream","types":["series"],"idPrefixes":["ktknov-"]}],
  "types":["series"],"idPrefixes":["ktknov-"],
  "catalogs":cats,"behaviorHints":{"configurable":False}})
print(len(metas),"novelas")
