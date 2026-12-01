// KtK desktop shell — carrega o HTML do app e recarrega sozinho quando sai versão nova.
const { app, BrowserWindow, protocol, net, shell, session, Menu, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const info = require('./app.json'); // { id, name, file, bg }
const { createUpdater } = require('./updater');

// Pasta onde ficam as versões (pode trocar em config.json, na pasta de dados do app)
const DEFAULT_DIR = 'B:\\CineLeve';

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }
]);

if (!app.requestSingleInstanceLock()) { app.quit(); }

let win = null;

function configPath() { return path.join(app.getPath('userData'), 'config.json'); }

function readConfig() {
  try { return JSON.parse(fs.readFileSync(configPath(), 'utf8')); } catch { return {}; }
}

function writeDefaultConfig() {
  if (!fs.existsSync(configPath())) {
    try {
      fs.mkdirSync(path.dirname(configPath()), { recursive: true });
      fs.writeFileSync(configPath(), JSON.stringify({ pasta: DEFAULT_DIR }, null, 2));
    } catch {}
  }
}

// HTML da pasta (versão mais nova) ou, se não existir, a cópia que vem dentro do app
function folder() { return readConfig().pasta || DEFAULT_DIR; }
function externalHtml() {
  const p = path.join(folder(), info.file);
  if (fs.existsSync(p)) return p;
  const d = downloadedHtml();             // baixado pelo atualizador quando a pasta não existe
  return fs.existsSync(d) ? d : null;
}
function downloadedHtml() { return path.join(app.getPath('userData'), 'web', info.file); }
function bundledHtml() { return path.join(__dirname, 'web', info.file); }
function currentHtml() { return externalHtml() || bundledHtml(); }
// onde o atualizador salva: na pasta (se ela existir) ou nos dados do app
function updatePaths() {
  const dir = folder();
  const useDir = fs.existsSync(dir);
  const target = useDir ? path.join(dir, info.file) : downloadedHtml();
  const backupDir = useDir ? path.join(dir, 'versoes-antigas') : path.join(app.getPath('userData'), 'versoes-antigas');
  return { current: currentHtml(), target, backupDir };
}

function setupProtocol() {
  protocol.handle('app', (req) => {
    const u = new URL(req.url);
    let rel = decodeURIComponent(u.pathname);
    if (rel === '/' || rel === '' || rel === '/index.html') {
      return net.fetch(pathToFileURL(currentHtml()).toString());
    }
    // arquivos relativos (se algum dia o app tiver), procurados ao lado do HTML
    const base = path.dirname(currentHtml());
    const target = path.normalize(path.join(base, rel));
    if (!target.startsWith(base)) return new Response('forbidden', { status: 403 });
    return net.fetch(pathToFileURL(target).toString());
  });
}

function setupNetwork() {
  const ses = session.defaultSession;
  // YouTube embutido precisa de um Referer http(s) válido
  ses.webRequest.onBeforeSendHeaders(
    { urls: ['*://*.youtube.com/*', '*://*.youtube-nocookie.com/*', '*://*.googlevideo.com/*', '*://*.ytimg.com/*'] },
    (details, cb) => {
      const h = details.requestHeaders;
      const ref = h['Referer'] || h['referer'] || '';
      if (!/^https?:/i.test(ref)) h['Referer'] = 'https://www.youtube-nocookie.com/';
      cb({ requestHeaders: h });
    }
  );
}

function isInternal(url) { return url.startsWith('app://'); }

function createWindow() {
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 420, minHeight: 500,
    backgroundColor: info.bg || '#0e1014',
    title: info.name,
    icon: path.join(__dirname, 'icon.ico'),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false,          // libera as APIs externas (CORS), como no navegador com o arquivo aberto
      allowRunningInsecureContent: true,
      spellcheck: false
    }
  });
  Menu.setApplicationMenu(null);
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.on('page-title-updated', (e) => { e.preventDefault(); win.setTitle(info.name); });

  // Popups / links: sites externos abrem no navegador padrão
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('blob:') || url.startsWith('data:')) return { action: 'allow' };
    if (!isInternal(url)) { shell.openExternal(url).catch(() => {}); return { action: 'deny' }; }
    return { action: 'allow' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!isInternal(url) && !url.startsWith('blob:') && !url.startsWith('data:')) {
      e.preventDefault(); shell.openExternal(url).catch(() => {});
    }
  });

  // Atalhos: F5/Ctrl+R recarrega, F11 tela cheia, F12 ferramentas, Ctrl+ +/- zoom
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    const k = input.key, c = input.control;
    if (k === 'F5' || (c && k.toLowerCase() === 'r')) { win.webContents.reloadIgnoringCache(); e.preventDefault(); }
    else if (k === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    else if (k === 'F12') { win.webContents.toggleDevTools(); e.preventDefault(); }
    else if (c && (k === '=' || k === '+')) { win.webContents.setZoomLevel(win.webContents.getZoomLevel() + 0.5); e.preventDefault(); }
    else if (c && k === '-') { win.webContents.setZoomLevel(win.webContents.getZoomLevel() - 0.5); e.preventDefault(); }
    else if (c && k === '0') { win.webContents.setZoomLevel(0); e.preventDefault(); }
  });

  // Downloads: pergunta onde salvar (padrão: Downloads)
  win.webContents.session.on('will-download', (_e, item) => {
    item.setSaveDialogOptions({ defaultPath: path.join(app.getPath('downloads'), item.getFilename()) });
  });

  createUpdater({
    win, info, getPaths: updatePaths,
    onUpdated: () => { lastStamp = stamp(); win.webContents.reloadIgnoringCache(); }
  });
  win.loadURL('app://local/');
  watchForUpdates();
}

// Recarrega sozinho quando o HTML da pasta muda
let watcher = null, timer = null, lastStamp = '';
function stamp() {
  const p = externalHtml();
  try { const s = fs.statSync(p); return p + '|' + s.mtimeMs + '|' + s.size; } catch { return 'bundled'; }
}
function watchForUpdates() {
  lastStamp = stamp();
  const dir = folder();
  const check = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const s = stamp();
      if (s !== lastStamp) { lastStamp = s; if (win && !win.isDestroyed()) win.webContents.reloadIgnoringCache(); }
    }, 1200);
  };
  try {
    watcher = fs.watch(dir, (_ev, name) => { if (!name || name.toLowerCase() === info.file.toLowerCase()) check(); });
  } catch {}
  setInterval(check, 15000); // reserva, caso o watch falhe (pendrive, rede etc.)
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

app.whenReady().then(() => {
  app.setAppUserModelId('com.ktk.' + info.id);
  writeDefaultConfig();
  setupProtocol();
  setupNetwork();
  createWindow();
});

app.on('window-all-closed', () => app.quit());
