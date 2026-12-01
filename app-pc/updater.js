// Atualizador KtK: consulta o versions.json no GitHub e mostra um selo no topo do app.
const { net } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const REPO_RAW = 'https://raw.githubusercontent.com/luizkretzler-cmd/ktk-apps/main/';
const CHECK_EVERY_MS = 30 * 60 * 1000;

const VER_RE = /(?:<meta\s+name=["']ktk-version["']\s+content=["']v?([\d.]+)["'])|(?:const\s+VERSION\s*=\s*["']v?([\d.]+)["'])/;

function versionOf(html) {
  const m = VER_RE.exec(html);
  return m ? (m[1] || m[2]) : '0';
}
function cmp(a, b) {
  const pa = String(a).split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}
async function getText(url) {
  const r = await net.fetch(url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r;
}

// O código do selo que roda dentro da página (sem acesso a nada além do próprio selo).
const BADGE_JS = `(() => {
  if (window.__ktkBadge) return window.__ktkBadge;
  const host = document.createElement('div');
  host.id = 'ktk-update-badge';
  host.style.cssText = 'position:fixed;top:0;' + (__POS__) + ';z-index:2147483647;pointer-events:auto';
  const sh = host.attachShadow({ mode: 'closed' });
  sh.innerHTML = \`<style>
    .b{display:flex;align-items:center;gap:7px;font:600 11.5px/1 system-ui,Segoe UI,sans-serif;color:#fff;
       background:rgba(20,22,28,.9);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.14);border-top:0;
       border-radius:0 0 11px 11px;padding:5px 11px 6px 9px;box-shadow:0 3px 12px rgba(0,0,0,.3);cursor:default;
       transition:max-width .35s ease,opacity .3s ease;max-width:420px;overflow:hidden;white-space:nowrap;user-select:none}
    .d{width:8px;height:8px;border-radius:50%;flex:none;box-shadow:0 0 0 3px rgba(255,255,255,.08)}
    .ok .d{background:#2ecc71}.new .d{background:#ff8a1f;animation:p 1.6s infinite}.off .d{background:#8a8f98}.busy .d{background:#4ea3ff;animation:p .8s infinite}.err .d{background:#ff4d4d}
    .new{cursor:pointer;border-color:rgba(255,138,31,.6)} .new:hover{background:rgba(255,138,31,.95)}
    .mini{max-width:28px;opacity:.6;padding-right:9px} .mini .t{visibility:hidden} .mini:hover{max-width:420px;opacity:1;padding-right:11px} .mini:hover .t{visibility:visible}
    .t{overflow:hidden;text-overflow:ellipsis}
    @keyframes p{50%{box-shadow:0 0 0 6px rgba(255,138,31,0)}}
    @media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
  </style><div class="b off" role="status" title=""><span class="d"></span><span class="t">verificando…</span></div>\`;
  const b = sh.querySelector('.b'), t = sh.querySelector('.t');
  let timer = null;
  const api = {
    set(state, text, tip, mini) {
      b.className = 'b ' + state; t.textContent = text; b.title = tip || '';
      clearTimeout(timer); if (mini) timer = setTimeout(() => b.classList.add('mini'), 5000);
    },
    onClick: null
  };
  b.addEventListener('click', () => { if (b.classList.contains('new') && api.onClick) api.onClick(); });
  (document.body || document.documentElement).appendChild(host);
  window.__ktkBadge = api;
  return true;
})()`;

function createUpdater({ win, info, getPaths, onUpdated }) {
  let remote = null;      // entrada do versions.json pra este app
  let checking = false;

  const run = (code) => win && !win.isDestroyed() ? win.webContents.executeJavaScript(code, true).catch(() => {}) : Promise.resolve();
  const setBadge = (state, text, tip, mini) =>
    run(`window.__ktkBadge && window.__ktkBadge.set(${JSON.stringify(state)}, ${JSON.stringify(text)}, ${JSON.stringify(tip || '')}, ${!!mini})`);

  function localVersion() {
    try { return versionOf(fs.readFileSync(getPaths().current, 'utf8')); } catch { return '0'; }
  }

  async function check() {
    if (checking) return; checking = true;
    const local = localVersion();
    try {
      const r = await getText(REPO_RAW + 'versions.json');
      const all = await r.json();
      remote = all && all.apps && all.apps[info.id];
      if (!remote) throw new Error('app não listado');
      if (cmp(remote.version, local) > 0) {
        const tip = (remote.notes ? 'Novidades: ' + remote.notes + '\n' : '') + 'Clique pra atualizar (v' + local + ' → v' + remote.version + ')';
        await setBadge('new', `v${remote.version} disponível · atualizar`, tip, false);
      } else {
        await setBadge('ok', `v${local} · atualizado`, 'Você está na versão mais recente', true);
      }
    } catch (e) {
      await setBadge('off', `v${local} · sem conexão`, 'Não deu pra checar atualizações agora', true);
    } finally { checking = false; }
  }

  async function update() {
    if (!remote) return;
    const local = localVersion();
    await setBadge('busy', `baixando v${remote.version}…`, '', false);
    try {
      const r = await getText(REPO_RAW + remote.file);
      const buf = Buffer.from(await r.arrayBuffer());
      const sha = crypto.createHash('sha256').update(buf).digest('hex');
      if (remote.sha256 && sha !== remote.sha256) throw new Error('arquivo diferente do esperado (tente de novo em alguns minutos)');
      const html = buf.toString('utf8');
      if (!/<html/i.test(html.slice(0, 2000))) throw new Error('arquivo inválido');

      const { target, backupDir } = getPaths();
      fs.mkdirSync(path.dirname(target), { recursive: true });
      if (fs.existsSync(target)) {
        fs.mkdirSync(backupDir, { recursive: true });
        const stamp = new Date().toISOString().slice(0, 10);
        fs.copyFileSync(target, path.join(backupDir, `${info.id}-v${local}-${stamp}.html`));
      }
      const tmp = target + '.baixando';
      fs.writeFileSync(tmp, buf);
      fs.renameSync(tmp, target);
      onUpdated && onUpdated(remote.version);
    } catch (e) {
      await setBadge('err', 'falhou: ' + (e.message || 'erro'), 'Clique de novo mais tarde', false);
      setTimeout(check, 8000);
    }
  }

  async function inject() {
    const pos = info.badgePos || 'left:50%;transform:translateX(-50%)';
    await run(BADGE_JS.replace('__POS__', JSON.stringify(pos)));
    await run(`window.__ktkBadge && (window.__ktkBadge.onClick = () => console.log('__KTK_UPDATE__'))`);
    check();
  }

  // a página avisa o processo principal via console (sem expor nada de Node pra ela)
  win.webContents.on('console-message', (e, _lvl, msg) => {
    const m = (e && typeof e.message === 'string') ? e.message : msg;
    if (m === '__KTK_UPDATE__') update();
  });
  win.webContents.on('did-finish-load', () => { inject(); });

  setInterval(check, CHECK_EVERY_MS);
  return { check, update };
}

module.exports = { createUpdater, versionOf, cmp };
