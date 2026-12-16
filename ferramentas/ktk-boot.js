/* KtK updater v2 — selo de versão + atualização pelo GitHub.
   Ao abrir, se tiver versão nova, mostra a janela "Atualizar agora / Depois" NA FRENTE
   (celular, TV e app de PC). No app de PC (app://) o download é feito pelo próprio app de PC:
   a janela só aciona o atualizador dele. No navegador de PC fica desligado. */
(function () {
  var APP = "__APP__";
  var RAW = "https://raw.githubusercontent.com/luizkretzler-cmd/ktk-apps/main/";
  var K = "ktk-upd-" + APP, DB = "ktk-upd", ST = "html";
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  var UA = navigator.userAgent || "";
  var PC = location.protocol === "app:";
  var ON = PC || /Android/i.test(UA) || ls("ktk-upd-force") === "1";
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
  if (!PC && !window.__KTK_INJECTED) {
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
    if (PC) return;                       // no PC o selo é do próprio app de PC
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

  // Aviso na frente ao abrir (celular, TV e PC). TV: setas + OK; Voltar = depois.
  var NOMES = { cineleve: "CineLeve", kttube: "KtTube", ktchef: "KtChef", ktturnos: "KtTurnos" };
  function prompt() {
    if (modal || !remote) return;
    try { if (sessionStorage.getItem(K + "-depois") === remote.version) return; } catch (e) {}
    var cur = meta ? meta.content : SELF;
    modal = document.createElement("div");
    modal.setAttribute("data-ktk", "modal");
    modal.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;font:16px system-ui,Roboto,'Segoe UI',sans-serif;color:#fff;-webkit-tap-highlight-color:transparent";
    modal.innerHTML = '<div style="background:#15181f;border:1px solid #333a48;border-radius:20px;padding:26px 24px 22px;width:100%;max-width:560px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.6);box-sizing:border-box">' +
      '<div style="font-size:42px;line-height:1;margin-bottom:10px">⬆️</div>' +
      '<div style="font-size:24px;font-weight:800;margin-bottom:4px"></div>' +
      '<div style="font-size:13px;opacity:.6;margin-bottom:14px"></div>' +
      '<div style="opacity:.85;margin:0 auto 22px;line-height:1.45;font-size:15px;max-height:38vh;overflow:auto;text-align:left;background:rgba(255,255,255,.04);border-radius:12px;padding:12px 14px"></div>' +
      '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">' +
      '<button data-a="1" style="flex:1 1 200px;font:700 17px system-ui,Roboto,sans-serif;padding:14px 22px;border-radius:14px;border:0;background:#ff8a1f;color:#111;cursor:pointer">Atualizar agora</button>' +
      '<button data-a="0" style="flex:1 1 140px;font:600 17px system-ui,Roboto,sans-serif;padding:14px 22px;border-radius:14px;border:1px solid #444;background:#222833;color:#fff;cursor:pointer">Depois</button></div></div>';
    var d = modal.firstChild.childNodes;
    d[1].textContent = (NOMES[APP] || APP) + " " + remote.version + " disponível";
    d[2].textContent = "Você está na versão " + cur;
    d[3].textContent = remote.notes ? "Novidades: " + remote.notes : "Uma versão nova está pronta pra instalar.";
    var bs = modal.querySelectorAll("button"), i = 0;
    function f(n) { i = n; bs[i].focus({ preventScroll: true }); bs[0].style.outline = bs[1].style.outline = "none"; if (TV || PC) bs[i].style.outline = "3px solid #ffb020"; }
    function close() { removeEventListener("keydown", kh, true); if (modal) modal.remove(); modal = null; }
    function later() { try { sessionStorage.setItem(K + "-depois", remote.version); } catch (e) {} close(); }
    function go() { close(); if (PC) { console.log("__KTK_UPDATE__"); } else update(); }
    function kh(e) {
      var k = e.key;
      if (k === "ArrowLeft" || k === "ArrowRight" || k === "ArrowUp" || k === "ArrowDown" || k === "Tab") f(i ? 0 : 1);
      else if (k === "Enter" || k === " ") { if (i === 0) go(); else later(); }
      else if (k === "Escape" || k === "Backspace" || k === "GoBack" || k === "BrowserBack") later();
      else return;
      e.preventDefault(); e.stopImmediatePropagation();
    }
    bs[0].onclick = go; bs[1].onclick = later;
    modal.addEventListener("click", function (e) { if (e.target === modal) later(); });
    addEventListener("keydown", kh, true);
    (document.body || document.documentElement).appendChild(modal); f(0);
  }
  window.ktkFecharAviso = function () { if (modal) { try { sessionStorage.setItem(K + "-depois", remote.version); } catch (e) {} modal.querySelector('[data-a="0"]').click(); return true; } return false; };

  function check() {
    if (busy) return; lastCheck = Date.now();
    var cur = meta ? meta.content : SELF;
    fetch(RAW + "versions.json?t=" + Date.now(), { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw 0; return r.json();
    }).then(function (all) {
      remote = all && all.apps && all.apps[APP];
      if (!remote) throw 0;
      if (cmp(remote.version, cur) > 0) { badge("new", "v" + remote.version + " disponível · atualizar", false); prompt(); }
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
