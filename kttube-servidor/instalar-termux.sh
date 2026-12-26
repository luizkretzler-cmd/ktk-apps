#!/data/data/com.termux/files/usr/bin/bash
# KtTube - instala o Servidor KtTube numa TV box / celular Android (Termux)
# Uso (dentro do Termux):
#   curl -sLo i.sh https://raw.githubusercontent.com/luizkretzler-cmd/ktk-apps/main/kttube-servidor/instalar-termux.sh && bash i.sh
set -e
REPO="https://raw.githubusercontent.com/luizkretzler-cmd/ktk-apps/main/kttube-servidor"
PASTA="$HOME/kttube-servidor"

echo ""
echo " ====================================================="
echo "   KtTube - instalando o servidor nesta TV box"
echo "   (demora uns minutos na primeira vez, deixa rodar)"
echo " ====================================================="
echo ""

echo "[1/4] Atualizando o Termux (essa é a parte mais demorada)..."
# precisa atualizar TUDO antes (senão o ffmpeg reclama de biblioteca velha)
yes | pkg upgrade -y -o Dpkg::Options::="--force-confnew" || true
echo "[2/4] Instalando Python, ffmpeg e Node (o YouTube exige um motor de JavaScript)..."
pkg install -y -o Dpkg::Options::="--force-confnew" python ffmpeg curl nodejs </dev/null || pkg install -y python ffmpeg curl quickjs </dev/null
echo "[3/4] Instalando o yt-dlp..."
pip install -U --quiet --disable-pip-version-check yt-dlp yt-dlp-ejs

echo "[4/4] Baixando o servidor..."
mkdir -p "$PASTA" "$HOME/.termux/boot"
curl -sL "$REPO/server.py" -o "$PASTA/server.py"

# script que deixa o servidor sempre rodando (se cair, volta sozinho)
cat > "$PASTA/iniciar.sh" <<'EOS'
#!/data/data/com.termux/files/usr/bin/bash
termux-wake-lock 2>/dev/null || true          # não deixa a box "dormir" e derrubar o servidor
cd "$HOME/kttube-servidor"
# liga o servidor PRIMEIRO; as atualizações rodam depois, em segundo plano, e valem no próximo ligar
(
  sleep 90
  nice -n 15 pip install -U --quiet --disable-pip-version-check yt-dlp yt-dlp-ejs >/dev/null 2>&1
  curl -sfL "https://raw.githubusercontent.com/luizkretzler-cmd/ktk-apps/main/kttube-servidor/server.py" -o server.py.novo && mv server.py.novo server.py || rm -f server.py.novo
  curl -sfL "https://raw.githubusercontent.com/luizkretzler-cmd/ktk-apps/main/kttube-servidor/instalar-termux.sh" -o "$HOME/i.sh" || true
) &
while true; do
  python server.py --lan
  echo "servidor parou, voltando em 3 segundos..."
  sleep 3
done
EOS
chmod +x "$PASTA/iniciar.sh"

# liga sozinho quando a box liga (precisa do app Termux:Boot aberto uma vez)
cat > "$HOME/.termux/boot/kttube.sh" <<'EOS'
#!/data/data/com.termux/files/usr/bin/bash
pgrep -f "server.py --lan" >/dev/null || nohup "$HOME/kttube-servidor/iniciar.sh" > "$HOME/kttube-servidor/log.txt" 2>&1 &
EOS
chmod +x "$HOME/.termux/boot/kttube.sh"

# e também quando você abrir o Termux
grep -q "kttube.sh" "$HOME/.bashrc" 2>/dev/null || echo 'bash "$HOME/.termux/boot/kttube.sh"' >> "$HOME/.bashrc"

# se já tinha um servidor rodando (instalação antiga), reinicia com a versão nova
pkill -f "kttube-servidor/iniciar.sh" 2>/dev/null || true
pkill -f "server.py --lan" 2>/dev/null || true
sleep 1
bash "$HOME/.termux/boot/kttube.sh"
sleep 6
IP=$(python - <<'EOP'
import socket
s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM)
try:
    s.connect(("8.8.8.8",80)); print(s.getsockname()[0])
except Exception: print("?")
EOP
)
echo ""
echo " ====================================================="
echo "   PRONTO! Servidor KtTube rodando nesta box."
echo "   Endereço:  http://$IP:8765"
echo "   No app KtTube: ⚙️ -> 🔎 Procurar na rede"
echo "   Pode fechar o Termux: ele continua rodando."
echo " ====================================================="
echo ""
