import re,json,urllib.request,urllib.parse
UA={"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36","Accept-Language":"pt-BR,pt;q=0.9","Cookie":"CONSENT=YES+cb; SOCS=CAI"}
def get(u): return urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=25).read().decode("utf-8","replace")
def idata(html):
    m=re.search(r"ytInitialData\s*=\s*(\{.+?\});</script",html); return json.loads(m.group(1)) if m else {}
def walk(o,key,out):
    if isinstance(o,dict):
        if key in o: out.append(o[key])
        for v in o.values(): walk(v,key,out)
    elif isinstance(o,list):
        for v in o: walk(v,key,out)
    return out
def search_channels(q):
    d=idata(get("https://www.youtube.com/results?sp=EgIQAg%253D%253D&search_query="+urllib.parse.quote(q)))
    res=[]
    for c in walk(d,"channelRenderer",[]):
        s=json.dumps(c,ensure_ascii=False)
        res.append(dict(cid=c.get("channelId"),name=c.get("title",{}).get("simpleText"),verified="BADGE_STYLE_TYPE_VERIFIED" in s or "CHECK_CIRCLE" in s,
                        handle=(re.search(r'"canonicalBaseUrl":"(/@[^"]+)"',s) or [None,None])[1], subs=(re.search(r'"(?:subscriberCountText|videoCountText)":\{[^}]*"simpleText":"([^"]+)"',s) or [None,""])[1]))
    return res
if __name__=="__main__":
    import sys
    for q in sys.argv[1:]:
        print("##",q)
        for r in search_channels(q)[:6]: print("  ",r)

def _dur(txt):
    p=[int(x) for x in re.findall(r"\d+",txt or "")]
    n=0
    for x in p: n=n*60+x
    return n
def _items(o, out):
    for l in walk(o,"lockupViewModel",[]):
        if l.get("contentType") not in (None,"LOCKUP_CONTENT_TYPE_VIDEO"): continue
        t=l.get("metadata",{}).get("lockupMetadataViewModel",{}).get("title",{}).get("content","")
        s=json.dumps(l,ensure_ascii=False); du=re.search(r'"thumbnailBadgeViewModel": \{"text": "([\d:]+)"',s)
        out.append(dict(v=l.get("contentId"), t=t, d=_dur(du.group(1) if du else ""), ok=True))
    for c in walk(o,"continuationItemViewModel",[]):
        pass
    for r in walk(o,"playlistVideoRenderer",[]):
        t=r.get("title",{}); t=t.get("simpleText") or "".join(x.get("text","") for x in t.get("runs",[]))
        out.append(dict(v=r.get("videoId"), t=t, d=int(r.get("lengthSeconds") or 0), ok=r.get("isPlayable",True)))
    toks=[c.get("continuationEndpoint",{}).get("continuationCommand",{}).get("token") for c in walk(o,"continuationItemRenderer",[])]
    toks+= [t for t in re.findall(r'"continuationCommand": \{"token": "([^"]+)"', json.dumps(o)) ]
    return [t for t in toks if t]
def playlist(pid, maxn=2000):
    html=get("https://www.youtube.com/playlist?list="+pid)
    ver=(re.search(r'"INNERTUBE_CLIENT_VERSION":"([^"]+)"',html) or [None,"2.20261201.00.00"])[1]
    d=idata(html); out=[]; toks=_items(d,out)
    title=(re.search(r'<meta property="og:title" content="([^"]*)"',html) or [None,""])[1]
    while toks and len(out)<maxn:
        body=json.dumps({"context":{"client":{"clientName":"WEB","clientVersion":ver,"hl":"pt","gl":"BR"}},"continuation":toks[0]}).encode()
        rq=urllib.request.Request("https://www.youtube.com/youtubei/v1/browse?prettyPrint=false",data=body,headers={**UA,"Content-Type":"application/json","X-Youtube-Client-Name":"1","X-Youtube-Client-Version":ver})
        j=json.loads(urllib.request.urlopen(rq,timeout=25).read()); toks=_items(j,out)
    return title,out
