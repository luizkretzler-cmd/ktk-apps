# Servidor KtTube na TV box (Android)

Com o servidor rodando numa TV box que fica sempre ligada, o celular e a TV
baixam e tocam pelo servidor **sem precisar do PC ligado**.

## Instalar (uma vez só)
1. Na box, instale o **Termux** (APK do F-Droid ou do GitHub do Termux; o da Play Store é antigo).
2. Instale também o **Termux:Boot** (mesmo lugar) e **abra ele uma vez** — é o que liga o servidor quando a box liga.
3. Abra o Termux e digite (com o mini teclado):

```
curl -sLo i.sh https://raw.githubusercontent.com/luizkretzler-cmd/ktk-apps/main/kttube-servidor/instalar-termux.sh && bash i.sh
```

4. Espere aparecer **PRONTO!** com o endereço. Pode fechar o Termux.
5. No KtTube (celular/TV): ⚙️ → **🔎 Procurar na rede**.

## Se a box tiver economia de bateria
Configurações → Apps → Termux → Bateria: **sem restrição**. Assim o Android não fecha o servidor.
