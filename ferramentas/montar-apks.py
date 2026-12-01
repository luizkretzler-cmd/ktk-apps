#!/usr/bin/env python3
"""Remonta os APKs com o HTML novo (com atualizador), versionCode +1 e assina com a chave do Cineleve."""
# Precisa: build-tools do Android (zipalign/apksigner), pip pyaxml, os APKs originais em in/ e a chave em in/chave.jks.
# A senha vai só pela variável de ambiente KS_PASS (nunca salva no repositório).
import zipfile, subprocess, os, sys, shutil, pathlib
import pyaxml
from lxml import etree

ROOT = pathlib.Path(__file__).resolve().parent
REPO = pathlib.Path('/home/claude/ktk-apps')
BT = ROOT / 'sdk/android-37.0'
OUT = ROOT / 'out'; OUT.mkdir(exist_ok=True)
NS = '{http://schemas.android.com/apk/res/android}'
PASS = os.environ['KS_PASS']  # senha só via variável de ambiente, não fica em arquivo

apps = [
    # (apk de entrada, asset html, html do repo, nome de saída, permissões extras)
    ('cineleve.apk',    'assets/index.html',  'cineleve/cineleve.html', 'Cineleve.apk',    []),
    ('cineleve-tv.apk', 'assets/index.html',  'cineleve/cineleve.html', 'Cineleve-TV.apk', []),
    ('kttube.apk',      'assets/index.html',  'kttube/kttube.html',     'KtTube.apk',      []),
    ('ktchef.apk',      'assets/ktchef.html', 'ktchef/ktchef.html',     'KtChef.apk',      ['android.permission.INTERNET']),
]

def patch_manifest(data, extra_perms):
    axml, _ = pyaxml.AXML.from_axml(data)
    root = axml.to_xml()
    vc = int(root.get(NS + 'versionCode')) + 1
    root.set(NS + 'versionCode', str(vc))
    have = {e.get(NS + 'name') for e in root.findall('uses-permission')}
    for p in extra_perms:
        if p not in have:
            el = etree.Element('uses-permission'); el.set(NS + 'name', p)
            # entra logo depois do uses-sdk
            root.insert(1, el)
    new = pyaxml.AXML()
    new.from_xml(root)
    return new.pack(), vc

for src, asset, html, outname, perms in apps:
    zin = zipfile.ZipFile(ROOT / 'in' / src)
    tmp = OUT / ('tmp-' + outname)
    with zipfile.ZipFile(tmp, 'w') as zout:
        for info in zin.infolist():
            n = info.filename
            if n.startswith('META-INF/') and (n.endswith('.SF') or n.endswith('.RSA') or n.endswith('.EC') or n == 'META-INF/MANIFEST.MF'):
                continue  # assinatura antiga sai, a nova é feita pelo apksigner
            data = zin.read(n)
            if n == asset:
                data = (REPO / html).read_bytes()
            elif n == 'AndroidManifest.xml':
                data, vc = patch_manifest(data, perms)
            zi = zipfile.ZipInfo(n, date_time=info.date_time)
            zi.external_attr = info.external_attr
            # resources.arsc e arquivos já guardados sem compressão continuam assim
            zi.compress_type = zipfile.ZIP_STORED if (info.compress_type == zipfile.ZIP_STORED or n == 'resources.arsc') else zipfile.ZIP_DEFLATED
            zout.writestr(zi, data)
    aligned = OUT / ('al-' + outname)
    subprocess.run([str(BT / 'zipalign'), '-f', '-p', '4', str(tmp), str(aligned)], check=True)
    final = OUT / outname
    subprocess.run([str(BT / 'apksigner'), 'sign', '--ks', str(ROOT / 'in/chave.jks'), '--ks-key-alias', 'cineleve',
                    '--ks-pass', 'env:KS_PASS', '--key-pass', 'env:KS_PASS',
                    '--v1-signing-enabled', 'true', '--v2-signing-enabled', 'true', '--v3-signing-enabled', 'true',
                    '--out', str(final), str(aligned)], check=True)
    tmp.unlink(); aligned.unlink()
    idsig = final.with_suffix('.apk.idsig')
    if idsig.exists(): idsig.unlink()
    print(f'{outname:16} versionCode {vc}  {final.stat().st_size:>9} bytes')
