# ktk-apps

Versões oficiais do **Cineleve**, **KtTube**, **KtChef** e **KtTurnos** (by KtK).

Os apps de PC consultam o `versions.json` ao abrir. Se a versão daqui for mais nova que a instalada, aparece o selo laranja "versão nova disponível" no topo, e um clique atualiza.

Os APKs (celular e TV) fazem o mesmo pelo atualizador embutido no próprio HTML (`ferramentas/ktk-boot.js`): selo no topo no celular, aviso grande navegável pelo controle na TV. A versão baixada fica guardada dentro do app e passa a abrir no lugar da embutida.

## Publicar uma versão nova

1. Aumente o `VERSION` dentro do HTML (ex.: `const VERSION = "1.13";`).
2. Substitua o arquivo em `cineleve/`, `kttube/`, `ktchef/` ou `ktturnos/` (mesmo nome).
3. Rode `python3 ferramentas/preparar.py` (coloca a marca de versão, o atualizador e, no Cineleve, o modo TV).
4. Rode `python3 gerar-versions.py` (opcional: `NOTAS_CINELEVE="o que mudou"`).
5. Commit + push.

O app só considera "nova" se o número de `VERSION` for maior que o instalado.

## Cineleve: um HTML pra tudo

O mesmo `cineleve.html` serve PC, celular e TV. O modo controle remoto (`ferramentas/cineleve-tv.js`) liga sozinho em TV Android (sem tela de toque).
