# App de PC (Electron)

Código do "motor" dos apps de Windows do Cineleve, KtTube e KtChef (v1.2.0).

- `main.js` — janela, protocolo `app://`, links externos, downloads, recarga automática quando o HTML da pasta muda.
- `updater.js` — consulta `versions.json` deste repositório e mostra o selo no topo (verde = atualizado, laranja = versão nova; um clique baixa, confere o SHA-256, guarda a anterior em `versoes-antigas` e recarrega).
- `build.js` + `afterpack.js` — empacota com electron-builder (`--win dir`) e aplica ícone/versão com resedit (sem wine).
- `installer.nsi` — instalador NSIS (`makensis -DVERSION=... -DAPPID=... -DAPPNAME=... -DSRCDIR=... -DOUTFILE=... -DICON=...`).

Ordem de busca do HTML: `B:\CineLeve\<app>.html` (configurável em `%APPDATA%\<App>\config.json`) → cópia baixada pelo atualizador → cópia embutida.
- Instalador 1.2.0: tela para escolher a unidade/pasta (sempre numa subpasta com o nome do app; a atualização abre na pasta já instalada).
