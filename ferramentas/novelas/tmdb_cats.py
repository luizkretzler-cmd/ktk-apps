import json, os, sys, time, urllib.request, concurrent.futures as cf
TMK="d4fd331025f7e6d1b03ddf6cb5827244"
CACHE="/home/claude/novelas/tm2im.json"
cache=json.load(open(CACHE)) if os.path.exists(CACHE) else {}
def tm(path):
    u="https://api.themoviedb.org/3/"+path+("&" if "?" in path else "?")+"api_key="+TMK+"&language=pt-BR"
    for t in range(3):
        try: return json.loads(urllib.request.urlopen(u,timeout=20).read())
        except Exception as e: time.sleep(1+t)
    return {}
def imdb(i):
    k=str(i)
    if k not in cache: cache[k]=tm(f"tv/{i}/external_ids").get("imdb_id") or ""
    return cache[k]
def discover(q, pages):
    res=[]
    for p in range(1,pages+1):
        j=tm(f"discover/tv?{q}&page={p}"); r=j.get("results",[])
        res+=r
        if p>=j.get("total_pages",1): break
    seen=set(); out=[]
    for r in res:
        if r["id"] in seen: continue
        seen.add(r["id"]); out.append(r)
    with cf.ThreadPoolExecutor(8) as ex: ims=list(ex.map(lambda r: imdb(r["id"]), out))
    metas=[]
    for r,im in zip(out,ims):
        if not im or not r.get("poster_path"): continue
        metas.append({"id":im,"type":"series","name":r.get("name") or r.get("original_name"),
            "poster":"https://image.tmdb.org/t/p/w342"+r["poster_path"],
            "background":("https://image.tmdb.org/t/p/w1280"+r["backdrop_path"]) if r.get("backdrop_path") else None,
            "description":r.get("overview") or "","releaseInfo":(r.get("first_air_date") or "")[:4],
            "imdbRating":("%.1f"%r["vote_average"]) if r.get("vote_average") else None})
    json.dump(cache,open(CACHE,"w"))
    return [{k:v for k,v in m.items() if v} for m in metas]
CATS=[("brasileiras","Novelas brasileiras","with_origin_country=BR&with_genres=10766&sort_by=popularity.desc",25),
      ("turcas","Novelas turcas","with_origin_country=TR&with_genres=18&sort_by=popularity.desc&vote_count.gte=3",15),
      ("latinas","Novelas mexicanas e latinas","with_origin_country=MX|CO|AR|VE|CL|PE&with_genres=10766&sort_by=popularity.desc",15)]
if __name__=="__main__":
    out={}
    for cid,name,q,pages in CATS:
        m=discover(q,pages); out[cid]=(name,m); print(name,len(m))
    json.dump(out,open("/home/claude/novelas/tmdb_cats.json","w"),ensure_ascii=False)
