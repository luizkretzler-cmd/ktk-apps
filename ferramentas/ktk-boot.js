/* KtK updater v1 — selo de versão + atualização pelo GitHub (só nos APKs Android).
   No PC (app://) e no navegador de PC fica desligado: lá quem cuida é o app de PC. */
(function () {
  var APP = "__APP__";
  var RAW = "https://raw.githubusercontent.com/luizkretzler-cmd/ktk-apps/main/";
  var K = "ktk-upd-" + APP, DB = "ktk-upd", ST = "html";
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  var UA = navigator.userAgent || "";
  var ON = location.protocol !== "app:" && (/Android/i.test(UA) || ls("ktk-upd-force") === "1");
  if (!ON) return;
  var TV = /Android/i.test(UA) && !navigator.maxTouchPoints;
  var meta = document.querySelector('meta[name="ktk-version"]');
  var SELF = meta ? meta.content : "0";

  function cmp(a, b) {
    var pa = String(a).replace(/^v/, "").split("."), pb = String(b).replace(/^v/, "").split(".");
    for (var i = 0; i < Math.max(pa.length, pb.length); i++) {
      var d = (parseInt(pa[i], 10) || 0) - (parseInt(pb[i], 10) || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  }
  function idb(mode, fn) {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(ST); };
      r.onerror = function () { rej(r.error); };
      r.onsuccess = function () {
        var tx = r.result.transaction(ST, mode), st = tx.objectStore(ST), q = fn(st);
        tx.oncomplete = function () { res(q && q.result); };
        tx.onerror = function () { rej(tx.error); };
      };
    });
  }

  // 1) Já existe uma versão baixada mais nova que a embutida no APK? Troca a página por ela.
  if (!window.__KTK_INJECTED) {
    var stored = ls(K);
    if (stored && cmp(stored, SELF) > 0) {
      // congela o resto da página embutida (vira texto oculto, nenhum script dela roda)
      document.write('<plaintext style="display:none">');
      idb("readonly", function (s) { return s.get(APP); }).then(function (html) {
        if (!html) throw new Error("vazio");
        window.__KTK_INJECTED = stored;
        document.open(); document.write(html); document.close();
      }).catch(function () { ls(K, null); location.reload(); });
      return;
    }
    if (stored) { ls(K, null); idb("readwrite", function (s) { return s.delete(APP); }).catch(function () {}); }
  }

  // 2) Selo + checagem
  var host, box, txt, modal, remote = null, busy = false, lastCheck = 0;
  function pos() {
    if (APP === "cineleve" && innerWidth >= 900) return "left:282px";
    return "left:50%;transform:translateX(-50%)";
  }
  function badge(state, text, mini) {
    if (!host || !host.isConnected) {
      host = document.createElement("div");
      host.setAttribute("data-ktk", "badge");
      var sh = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;
      sh.innerHTML = '<style>' +
        '.b{display:flex;align-items:center;gap:7px;font:600 12px/1 system-ui,Roboto,sans-serif;color:#fff;background:rgba(20,22,28,.9);' +
        'border:1px solid rgba(255,255,255,.14);border-top:0;border-radius:0 0 11px 11px;padding:5px 11px 6px 9px;box-shadow:0 3px 12px rgba(0,0,0,.3);' +
        'transition:max-width .35s ease,opacity .3s ease;max-width:360px;overflow:hidden;white-space:nowrap;-webkit-tap-highlight-color:transparent}' +
        '.d{width:8px;height:8px;border-radius:50%;flex:none}.ok .d{background:#2ecc71}.new .d{background:#ff8a1f;animation:p 1.6s infinite}.off .d{background:#8a8f98}.busy .d{background:#4ea3ff;animation:p .8s infinite}.err .d{background:#ff4d4d}' +
        '.new{border-color:rgba(255,138,31,.65)}.mini{max-width:28px;opacity:.6;padding-right:9px}.mini .t{visibility:hidden}' +
        '@keyframes p{50%{box-shadow:0 0 0 5px rgba(255,138,31,0)}}' +
        '</style><div class="b off"><span class="d"></span><span class="t"></span></div>';
      box = sh.querySelector(".b"); txt = sh.querySelector(".t");
      box.addEventListener("click", function () {
        if (box.classList.contains("new")) update();
        else if (box.classList.contains("mini")) { box.classList.remove("mini"); setTimeout(function () { box.classList.add("mini"); }, 3000); }
      });
      (document.body || document.documentElement).appendChild(host);
    }
    host.style.cssText = "position:fixed;top:0;" + pos() + ";z-index:2147483646";
    box.className = "b " + state; txt.textContent = text;
    clearTimeout(badge.t); if (mini) badge.t = setTimeout(function () { box.classList.add("mini"); }, 5000);
  }

  // Na TV: aviso grande navegável pelo controle (OK = atualizar, Voltar/← = depois)
  function tvPrompt() {
    if (modal || !TV) return;
    modal = document.createElement("div");
    modal.setAttribute("data-ktk", "modal");
    modal.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;font:16px system-ui,Roboto,sans-serif;color:#fff";
    modal.innerHTML = '<div style="background:#15181f;border:1px solid #333a48;border-radius:18px;padding:28px 32px;max-width:560px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.6)">' +
      '<div style="font-size:26px;font-weight:700;margin-bottom:8px"></div><div style="opacity:.8;margin-bottom:22px;line-height:1.4"></div>' +
      '<button data-a="1" style="font:600 18px system-ui;padding:12px 26px;border-radius:12px;border:0;background:#ff8a1f;color:#111;margin:0 8px">Atualizar agora</button>' +
      '<button data-a="0" style="font:600 18px system-ui;padding:12px 26px;border-radius:12px;border:1px solid #444;background:#222833;color:#fff;margin:0 8px">Depois</button></div>';
    var d = modal.firstChild.childNodes;
    d[0].textContent = "Versão " + remote.version + " disponível";
    d[1].textContent = remote.notes ? remote.notes : "Uma versão nova está pronta pra instalar.";
    var bs = modal.querySelectorAll("button"), i = 0;
    function f(n) { i = n; bs[i].focus(); bs[0].style.outline = bs[1].style.outline = "none"; bs[i].style.outline = "3px solid #ffb020"; }
    function close() { removeEventListener("keydown", kh, true); modal.remove(); modal = null; }
    function kh(e) {
      var k = e.key;
      if (k === "ArrowLeft" || k === "ArrowRight") f(i ? 0 : 1);
      else if (k === "Enter" || k === " ") { if (i === 0) { close(); update(); } else close(); }
      else if (k === "Escape" || k === "Backspace" || k === "GoBack" || k === "BrowserBack") close();
      else return;
      e.preventDefault(); e.stopImmediatePropagation();
    }
    bs[0].onclick = function () { close(); update(); }; bs[1].onclick = close;
    addEventListener("keydown", kh, true);
    document.body.appendChild(modal); f(0);
  }

  function check() {
    if (busy) return; lastCheck = Date.now();
    var cur = meta ? meta.content : SELF;
    fetch(RAW + "versions.json?t=" + Date.now(), { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw 0; return r.json();
    }).then(function (all) {
      remote = all && all.apps && all.apps[APP];
      if (!remote) throw 0;
      if (cmp(remote.version, cur) > 0) { badge("new", "v" + remote.version + " disponível · atualizar", false); tvPrompt(); }
      else badge("ok", "v" + cur + " · atualizado", true);
    }).catch(function () { badge("off", "v" + cur + " · sem conexão", true); });
  }

  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }
  function update() {
    if (!remote || busy) return; busy = true;
    badge("busy", "baixando v" + remote.version + "…", false);
    var html;
    fetch(RAW + remote.file + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status); return r.arrayBuffer();
    }).then(function (buf) {
      html = new TextDecoder("utf-8").decode(buf);
      if (!/<html/i.test(html.slice(0, 3000)) || html.indexOf('name="ktk-version" content="' + remote.version + '"') < 0) throw new Error("arquivo inválido");
      if (remote.sha256 && window.crypto && crypto.subtle) {
        return crypto.subtle.digest("SHA-256", buf).then(function (h) { if (hex(h) !== remote.sha256) throw new Error("download incompleto"); });
      }
    }).then(function () {
      return idb("readwrite", function (s) { return s.put(html, APP); });
    }).then(function () {
      ls(K, remote.version);
      badge("busy", "atualizando…", false);
      setTimeout(function () { location.reload(); }, 400);
    }).catch(function (e) {
      busy = false;
      badge("err", "falhou: " + ((e && e.message) || "erro") + " · tocar pra tentar", false);
      box.className = "b err new";
    });
  }

  function start() { setTimeout(check, 1500); }
  if (document.readyState === "complete") start(); else addEventListener("load", start);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && Date.now() - lastCheck > 30 * 60 * 1000) check();
  });
  addEventListener("resize", function () { if (host) host.style.cssText = "position:fixed;top:0;" + pos() + ";z-index:2147483646"; });
})();
