#!/usr/bin/env python3
"""
KtTube - Servidor no PC (v2.7)
O app KtTube (celular, TV ou PC) pede, este programa baixa com o yt-dlp
usando a internet da sua casa e entrega o arquivo.

Uso no Windows: dê dois cliques em  INICIAR-SERVIDOR-KTTUBE.bat
Uso na TV box:  Termux + instalar-termux.sh (veja o LEIA-ME)
Uso manual:     pip install -U yt-dlp imageio-ffmpeg
                python server.py --lan
"""
import atexit, json, os, re, shutil, socket, sys, tempfile, threading, time, uuid, urllib.parse, urllib.request
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

VERSION = "2.7"
PORT = 8765

try:
    import yt_dlp
except ImportError:
    print("\n[!] Falta o yt-dlp. Rode:  pip install -U yt-dlp imageio-ffmpeg\n")
    try:
        if sys.stdin and sys.stdin.isatty(): input("Enter pra sair...")
    except Exception:
        pass
    sys.exit(1)

# ffmpeg: o do sistema ou o que vem com o pacote imageio-ffmpeg (sem instalar nada a mais)
FFMPEG = shutil.which("ffmpeg")
if not FFMPEG:
    try:
        import imageio_ffmpeg
        FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        FFMPEG = None

HERE = os.path.dirname(os.path.abspath(__file__))
TMP = tempfile.mkdtemp(prefix="kttube_")
atexit.register(lambda: shutil.rmtree(TMP, ignore_errors=True))
JOBS = {}        # downloads em andamento
PLAY = {}        # músicas resolvidas pra tocar: chave -> {url, headers, t}
ANSI = re.compile(r"\x1b\[[0-9;]*m")
# source_address 0.0.0.0 = usa só IPv4. Muitas internets de casa saem por IPv6, e o YouTube costuma
# desconfiar bem mais de IPv6 ("Sign in to confirm you're not a bot").
BASE = {"quiet": True, "no_warnings": True, "noplaylist": True, "socket_timeout": 20, "retries": 3, "source_address": "0.0.0.0"}

# Máquina fraca (TV box): fazer várias coisas pesadas ao mesmo tempo deixa TUDO lento.
# Então os downloads entram numa fila e rodam 1 por vez (2 num PC com 4+ núcleos).
FILA = threading.Semaphore(2 if (os.cpu_count() or 1) >= 4 and not os.path.isdir("/data/data/com.termux") else 1)
if FFMPEG:
    BASE["ffmpeg_location"] = FFMPEG

# Desde o fim de 2025 o YouTube exige um "motor de JavaScript" pro yt-dlp conseguir as músicas.
# Usa o que tiver: deno (instalado pelo pip no PC), node ou quickjs (TV box / Termux).
JS = {}
try:
    import deno as _deno
    _d = _deno.find_deno_bin()
    if _d and os.path.exists(_d):
        JS["deno"] = {"path": _d}
except Exception:
    pass
for _nome, _exe in (("deno", "deno"), ("node", "node"), ("quickjs", "qjs")):
    if _nome not in JS and shutil.which(_exe):
        JS[_nome] = {"path": shutil.which(_exe)}
if JS:
    BASE["js_runtimes"] = JS
    BASE["remote_components"] = ["ejs:github"]   # baixa o "resolvedor" do YouTube se o pacote yt-dlp-ejs faltar


def clean(s):
    return ANSI.sub("", str(s or "")).strip()


def norm(s):
    import unicodedata
    s = unicodedata.normalize("NFD", (s or "").lower())
    return re.sub(r"[^a-z0-9 ]", " ", "".join(c for c in s if unicodedata.category(c) != "Mn"))


RUIM = re.compile(r"\b(cover|karaoke|karaokê|8d|slowed|sped up|reverb|remix|instrumental|playback)\b", re.I)


def escolher(entries, query, dur):
    """Escolhe o resultado que mais parece a música pedida (nome + duração)."""
    palavras = [w for w in norm(query).split() if len(w) > 2]
    def nota(e):
        t = norm((e.get("title") or "") + " " + (e.get("uploader") or e.get("channel") or ""))
        n = sum(2 for w in palavras if w in t)
        d = e.get("duration") or 0
        if dur and d:
            diff = abs(d - dur)
            n += 6 if diff <= 5 else 4 if diff <= 15 else 1 if diff <= 40 else -6
        if RUIM.search(e.get("title") or "") and not RUIM.search(query):
            n -= 4
        if d and d > 1200 and (not dur or dur < 900):
            n -= 5          # evita "show completo" quando pediu uma música
        return n
    ok = [e for e in entries if e]
    return max(ok, key=nota) if ok else None


def busca_ou_url(body):
    """Recebe {url} ou {q, dur} e devolve a URL do vídeo escolhido."""
    url = (body.get("url") or "").strip()
    if url:
        return url, None
    q = (body.get("q") or "").strip()
    if not q:
        raise ValueError("faltou url ou q")
    with yt_dlp.YoutubeDL({**BASE, "extract_flat": True, "skip_download": True}) as y:
        r = y.extract_info(f"ytsearch6:{q}", download=False)
    e = escolher(r.get("entries") or [], q, float(body.get("dur") or 0))
    if not e:
        raise ValueError("não achei essa música")
    return e.get("url") or f"https://www.youtube.com/watch?v={e['id']}", e


# ---------------- tocar (streaming pelo PC) ----------------
RESOLVIDOS = {}   # mesma música de novo em até 3 h: responde na hora (o link do YouTube vale ~6 h)


def resolver(params):
    vid = params.get("id", [""])[0]
    q = params.get("q", [""])[0]
    dur = float(params.get("dur", ["0"])[0] or 0)
    chave = vid or params.get("url", [""])[0] or q.lower()
    c = RESOLVIDOS.get(chave)
    if c and time.time() - c["t"] < 3 * 3600 and c["key"] in PLAY:
        return c["res"]
    url = params.get("url", [""])[0] or (f"https://www.youtube.com/watch?v={vid}" if vid else "")
    if not url:
        url, _ = busca_ou_url({"q": q, "dur": dur})
    with yt_dlp.YoutubeDL({**BASE, "format": "bestaudio[ext=m4a]/bestaudio/best", "skip_download": True}) as y:
        i = y.extract_info(url, download=False)
    if i.get("_type") == "playlist":
        i = next(e for e in i.get("entries") or [] if e)
    key = uuid.uuid4().hex[:16]
    PLAY[key] = {"url": i.get("url"), "headers": i.get("http_headers") or {}, "t": time.time()}
    for k in [k for k, v in PLAY.items() if time.time() - v["t"] > 4 * 3600]:
        PLAY.pop(k, None)
    res = {"key": key, "id": i.get("id"), "title": i.get("title"), "duration": i.get("duration"),
           "ext": i.get("ext") or "m4a", "webpage": i.get("webpage_url")}
    RESOLVIDOS[chave] = {"res": res, "key": key, "t": time.time()}
    for k in [k for k, v in RESOLVIDOS.items() if time.time() - v["t"] > 3 * 3600]:
        RESOLVIDOS.pop(k, None)
    return res


# ---------------- baixar (com progresso) ----------------
def opcoes(kind, quality, pasta, hook):
    o = {**BASE, "outtmpl": os.path.join(pasta, "%(title).150B.%(ext)s"), "progress_hooks": [hook]}
    if kind == "audio":
        if FFMPEG:
            o["format"] = "bestaudio/best"
            o["postprocessors"] = [{"key": "FFmpegExtractAudio", "preferredcodec": "mp3", "preferredquality": "192"},
                                   {"key": "FFmpegMetadata"}]
        else:
            o["format"] = "bestaudio[ext=m4a]/bestaudio/best"
    else:
        cap = f"[height<={int(quality)}]" if str(quality).isdigit() else ""
        if FFMPEG:
            o["format"] = f"bv*{cap}[ext=mp4]+ba[ext=m4a]/bv*{cap}+ba/b{cap}/b"
            o["merge_output_format"] = "mp4"
        else:
            o["format"] = f"b{cap}[ext=mp4]/b{cap}/b"
    return o


def rodar_job(jid, body):
    job = JOBS[jid]
    pasta = os.path.join(TMP, jid)
    os.makedirs(pasta, exist_ok=True)

    def hook(s):
        if job.get("cancel"):
            raise yt_dlp.utils.DownloadCancelled("cancelado")
        if s["status"] == "downloading":
            total = s.get("total_bytes") or s.get("total_bytes_estimate")
            if total:
                job["progress"] = round(s.get("downloaded_bytes", 0) * 100 / total, 1)
            job["speed"] = clean(s.get("_speed_str"))
            job["eta"] = clean(s.get("_eta_str"))
            job["status"] = "baixando"
        elif s["status"] == "finished":
            job["status"] = "convertendo"
            job["progress"] = 100

    FILA.acquire()
    try:
        if job.get("cancel"):
            raise yt_dlp.utils.DownloadCancelled("cancelado")
        job["status"] = "procurando"
        url, _ = busca_ou_url(body)
        if job.get("cancel"):
            raise yt_dlp.utils.DownloadCancelled("cancelado")
        with yt_dlp.YoutubeDL(opcoes(body.get("kind", "audio"), body.get("quality", "720"), pasta, hook)) as y:
            y.download([url])
        arqs = [f for f in os.listdir(pasta) if not f.endswith((".part", ".ytdl", ".temp"))]
        if not arqs:
            raise RuntimeError("nenhum arquivo gerado")
        arqs.sort(key=lambda f: os.path.getsize(os.path.join(pasta, f)), reverse=True)
        job.update(file=os.path.join(pasta, arqs[0]), name=arqs[0], size=os.path.getsize(os.path.join(pasta, arqs[0])))
        if job.get("cancel"):
            raise yt_dlp.utils.DownloadCancelled("cancelado")
        if body.get("saveTo") and job.get("local"):
            salvar_na_pasta(job, body["saveTo"])
        job["status"] = "pronto"
    except Exception as e:
        if job.get("cancel"):
            job.update(status="cancelado")
        else:
            job.update(status="erro", error=clean(e)[:400])
    finally:
        FILA.release()
        if job.get("cancel"):
            shutil.rmtree(pasta, ignore_errors=True)   # apaga o que já tinha baixado


# ---------------- salvar direto numa pasta do PC (quando o app roda no mesmo PC) ----------------
def pasta_padrao():
    base = os.path.join(os.path.expanduser("~"), "Downloads")
    if os.name == "nt":
        try:
            import winreg
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders") as k:
                v = winreg.QueryValueEx(k, "{374DE290-123F-4565-9164-39C4925E467B}")[0]
                base = os.path.expandvars(v) or base
        except Exception:
            pass
    return os.path.join(base, "KtTube")


def nome_seguro(n):
    n = re.sub(r'[<>:"/\\|?*\x00-\x1f]', " ", str(n or "")).strip().rstrip(". ")
    return re.sub(r"\s+", " ", n)[:150] or "arquivo"


def salvar_na_pasta(job, save):
    destino = os.path.abspath(os.path.expanduser(save.get("dir") or pasta_padrao()))
    if save.get("sub"):
        destino = os.path.join(destino, nome_seguro(save["sub"]))
    os.makedirs(destino, exist_ok=True)
    ext = os.path.splitext(job["name"])[1]
    base = os.path.splitext(nome_seguro(save.get("name") or job["name"]))[0]
    alvo = os.path.join(destino, base + ext)
    i = 2
    while os.path.exists(alvo):
        alvo = os.path.join(destino, f"{base} ({i}){ext}")
        i += 1
    shutil.move(job["file"], alvo)
    job.update(file=alvo, saved=alvo, name=os.path.basename(alvo))


ESCOLHER_PASTA = r"""
import sys, tkinter as tk
from tkinter import filedialog
r = tk.Tk(); r.withdraw(); r.attributes('-topmost', True)
p = filedialog.askdirectory(title='KtTube - escolha a pasta dos downloads', initialdir=sys.argv[1] if len(sys.argv) > 1 else None, mustexist=False)
sys.stdout.write(p or '')
"""


def escolher_pasta(inicial):
    import subprocess
    try:
        os.makedirs(inicial, exist_ok=True)
    except Exception:
        pass
    r = subprocess.run([sys.executable, "-c", ESCOLHER_PASTA, inicial], capture_output=True, text=True, timeout=600)
    p = (r.stdout or "").strip()
    return os.path.normpath(p) if p else None


# ---------------- servidor HTTP ----------------
class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def local(self):
        return self.client_address[0] in ("127.0.0.1", "::1", "::ffff:127.0.0.1")

    def cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Range")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Expose-Headers", "Content-Length, Content-Range, Content-Disposition")
        self.send_header("Access-Control-Allow-Private-Network", "true")

    def json(self, data, code=200):
        b = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(b)))
        self.cors()
        self.end_headers()
        self.wfile.write(b)

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def mandar_arquivo(self, path, name, mime):
        size = os.path.getsize(path)
        rng = self.headers.get("Range")
        start, end = 0, size - 1
        m = re.match(r"bytes=(\d*)-(\d*)", rng or "")
        if m:
            if m.group(1):
                start = int(m.group(1))
            if m.group(2):
                end = min(int(m.group(2)), size - 1)
            self.send_response(206)
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        else:
            self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(end - start + 1))
        self.send_header("Content-Disposition", "attachment; filename*=UTF-8''" + urllib.parse.quote(name))
        self.cors()
        self.end_headers()
        with open(path, "rb") as f:
            f.seek(start)
            falta = end - start + 1
            while falta > 0:
                bloco = f.read(min(256 * 1024, falta))
                if not bloco:
                    break
                self.wfile.write(bloco)
                falta -= len(bloco)

    def proxy_play(self, key):
        """Repassa o áudio pro app (com suporte a avançar/voltar)."""
        p = PLAY.get(key)
        if not p:
            return self.json({"error": "expirou, toca de novo"}, 404)
        req = urllib.request.Request(p["url"], headers={**p["headers"], **({"Range": self.headers["Range"]} if self.headers.get("Range") else {})})
        try:
            r = urllib.request.urlopen(req, timeout=30)
        except urllib.error.HTTPError as e:
            r = e
            if e.code >= 400:
                return self.json({"error": f"origem respondeu {e.code}"}, 502)
        self.send_response(r.status if hasattr(r, "status") else 200)
        for h in ("Content-Type", "Content-Length", "Content-Range", "Accept-Ranges"):
            if r.headers.get(h):
                self.send_header(h, r.headers.get(h))
        self.cors()
        self.end_headers()
        try:
            shutil.copyfileobj(r, self.wfile, 128 * 1024)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        qs = urllib.parse.parse_qs(u.query)
        try:
            if u.path in ("/", "/index.html", "/kttube.html"):
                for nome in ("kttube.html", "index.html"):
                    f = os.path.join(HERE, nome)
                    if os.path.exists(f):
                        b = open(f, "rb").read()
                        self.send_response(200)
                        self.send_header("Content-Type", "text/html; charset=utf-8")
                        self.send_header("Content-Length", str(len(b)))
                        self.end_headers()
                        return self.wfile.write(b)
                return self.json({"ok": True, "msg": "Servidor KtTube rodando. Abra o app KtTube."})
            if u.path == "/api/status":
                return self.json({"ok": True, "app": "kttube-pc", "version": VERSION, "ffmpeg": bool(FFMPEG), "js": list(JS),
                                  "ytdlp": yt_dlp.version.__version__, "pc": socket.gethostname(),
                                  "local": self.local(), "home": pasta_padrao() if self.local() else "", "sep": os.sep})
            if u.path == "/api/resolve":
                return self.json(resolver(qs))
            if u.path == "/api/play":
                return self.proxy_play(qs.get("k", [""])[0])
            if u.path == "/api/progress":
                j = JOBS.get(qs.get("id", [""])[0])
                return self.json({k: v for k, v in j.items() if k != "file"} if j else {"error": "não encontrado"}, 200 if j else 404)
            if u.path == "/api/file":
                j = JOBS.get(qs.get("id", [""])[0])
                if not j or j.get("status") != "pronto":
                    return self.json({"error": "arquivo não está pronto"}, 404)
                mime = "audio/mpeg" if j["name"].endswith(".mp3") else "audio/mp4" if j["name"].endswith(".m4a") else "video/mp4" if j["name"].endswith(".mp4") else "application/octet-stream"
                return self.mandar_arquivo(j["file"], j["name"], mime)
            return self.json({"error": "rota inválida"}, 404)
        except Exception as e:
            return self.json({"error": clean(e)[:400]}, 400)

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        n = int(self.headers.get("Content-Length") or 0)
        try:
            body = json.loads(self.rfile.read(n) or b"{}")
        except Exception:
            body = {}
        if u.path == "/api/start":
            if not (body.get("url") or body.get("q")):
                return self.json({"error": "faltou url ou q"}, 400)
            jid = uuid.uuid4().hex[:12]
            JOBS[jid] = {"id": jid, "status": "na fila", "progress": 0, "speed": "", "eta": "", "kind": body.get("kind", "audio"), "local": self.local()}
            threading.Thread(target=rodar_job, args=(jid, body), daemon=True).start()
            return self.json({"id": jid})
        if u.path == "/api/cancel":
            job = JOBS.get(body.get("id") or "")
            if not job:
                return self.json({"error": "não achei esse download"}, 404)
            job["cancel"] = True
            return self.json({"ok": True})
        if u.path == "/api/pickfolder":
            if not self.local():
                return self.json({"error": "só funciona no próprio PC"}, 403)
            try:
                return self.json({"path": escolher_pasta(body.get("start") or pasta_padrao())})
            except Exception as e:
                return self.json({"error": clean(e)[:200]}, 500)
        return self.json({"error": "rota inválida"}, 404)


def ip_da_rede():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def ip_tailscale():
    """IP do Tailscale (100.64.0.0/10), se estiver instalado: serve pra usar o PC fora de casa."""
    ips = set()
    try:
        out = __import__("subprocess").run(["tailscale", "ip", "-4"], capture_output=True, text=True, timeout=4).stdout
        ips.update(x.strip() for x in out.split() if x.strip())
    except Exception:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ips.add(info[4][0])
    except Exception:
        pass
    for ip in sorted(ips):
        p = ip.split(".")
        if len(p) == 4 and p[0] == "100" and 64 <= int(p[1]) <= 127:
            return ip
    return None


if __name__ == "__main__":
    lan = "--lan" in sys.argv
    srv = ThreadingHTTPServer(("0.0.0.0" if lan else "127.0.0.1", PORT), H)
    ip = ip_da_rede()
    print("\n  ================================================")
    print(f"   KtTube - Servidor no PC  v{VERSION}")
    print("  ================================================")
    print(f"   Neste PC ............ http://127.0.0.1:{PORT}")
    if lan:
        print(f"   Celular / TV ........ http://{ip}:{PORT}")
        ts = ip_tailscale()
        if ts:
            print(f"   Fora de casa (Tailscale) http://{ts}:{PORT}   <- funciona em casa E no 4G")
        print("\n   No app: ⚙️ -> 'Seu PC como servidor' -> cole o endereço acima")
    print(f"\n   ffmpeg: {'OK' if FFMPEG else 'NÃO encontrado (sem MP3 e qualidade limitada)'}   |   yt-dlp {yt_dlp.version.__version__}")
    print(f"   JavaScript: {', '.join(JS) if JS else 'NENHUM (o YouTube pode recusar: instale o deno ou o node)'}")
    print("   Deixe esta janela aberta. Ctrl+C pra fechar.\n")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("Tchau!")
