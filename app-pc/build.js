// Monta e empacota os 3 apps pra Windows (instalador NSIS) a partir do Linux.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = __dirname;
const UP = '/home/claude/ktk-apps';
const ICONS = '/mnt/user-data/outputs/apps';
const ELECTRON_VERSION = require('./node_modules/electron/package.json').version;

const apps = [
  { id: 'cineleve', name: 'Cineleve', file: 'cineleve.html', src: 'cineleve/cineleve.html', bg: '#0e1014', desc: 'Filmes e séries', badgePos: 'left:282px' },
  { id: 'kttube',   name: 'KtTube',   file: 'kttube.html',   src: 'kttube/kttube.html',       bg: '#111111', desc: 'Músicas e vídeos' },
  { id: 'ktchef',   name: 'KtChef',   file: 'ktchef.html',   src: 'ktchef/ktchef.html',       bg: '#ffffff', desc: 'Receitas e drinks' },
];
const only = process.argv[2];
const APPVER = '1.1.1';

for (const a of apps) {
  if (only && only !== a.id) continue;
  const dir = path.join(ROOT, 'build', a.id);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, 'web'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'src/main.js'), path.join(dir, 'main.js'));
  fs.copyFileSync(path.join(ROOT, 'src/updater.js'), path.join(dir, 'updater.js'));
  fs.copyFileSync(path.join(UP, a.src), path.join(dir, 'web', a.file));
  fs.copyFileSync(path.join(ICONS, a.id + '.ico'), path.join(dir, 'icon.ico'));
  fs.writeFileSync(path.join(dir, 'app.json'), JSON.stringify({ id: a.id, name: a.name, file: a.file, bg: a.bg, badgePos: a.badgePos }, null, 2));

  const pkg = {
    name: a.id,
    productName: a.name,
    version: APPVER,
    description: `${a.name} — ${a.desc}`,
    author: 'KtK',
    main: 'main.js',
    build: {
      appId: 'com.ktk.' + a.id,
      productName: a.name,
      copyright: 'KtK',
      electronVersion: ELECTRON_VERSION,
      directories: { output: path.join(ROOT, 'dist', a.id), buildResources: dir },
      files: ['main.js', 'updater.js', 'app.json', 'icon.ico', 'web/**'],
      asar: true,
      win: {
        target: [{ target: 'dir', arch: ['x64'] }],
        icon: path.join(dir, 'icon.ico'),
        signAndEditExecutable: false,
      },
      nsis: {
        oneClick: true,
        perMachine: false,
        createDesktopShortcut: 'always',
        createStartMenuShortcut: true,
        shortcutName: a.name,
        installerIcon: path.join(dir, 'icon.ico'),
        uninstallerIcon: path.join(dir, 'icon.ico'),
        deleteAppDataOnUninstall: false,
        artifactName: `${a.name}-Setup-1.0.0.exe`,
      },
      afterPack: path.join(ROOT, 'afterpack.js'),
    },
  };
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(pkg, null, 2));

  console.log(`\n=== ${a.name} ===`);
  execSync(`npx electron-builder --win dir --x64 --projectDir "${dir}"`, {
    cwd: ROOT, stdio: 'inherit',
    env: { ...process.env, ELECTRON_CACHE: path.join(ROOT, 'cache'), ELECTRON_BUILDER_CACHE: path.join(ROOT, 'ebcache') },
  });
}
