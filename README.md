# ktk-apps

Versões oficiais do **Cineleve**, **KtTube** e **KtChef** (by KtK).

Os apps de PC consultam o `versions.json` ao abrir. Se a versão daqui for mais nova que a instalada, aparece o selo laranja "versão nova disponível" no topo, e um clique atualiza.

## Publicar uma versão nova

1. Aumente o `VERSION` dentro do HTML (ex.: `const VERSION = "1.13";`).
2. Substitua o arquivo em `cineleve/`, `kttube/` ou `ktchef/` (mesmo nome).
3. Rode `python3 gerar-versions.py` (opcional: `NOTAS_CINELEVE="o que mudou"`).
4. Commit + push.

O app só considera "nova" se o número de `VERSION` for maior que o instalado.
