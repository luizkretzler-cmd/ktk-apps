/* Navegação por controle remoto (setas) para o Cineleve na TV — versão leve */
(function () {
  // Liga só em TV Android (sem tela de toque). Pra forçar: localStorage 'cineleve-tv' = '1' ou '0'.
  var force = null; try { force = localStorage.getItem("cineleve-tv"); } catch (e) {}
  var isTV = force === "1" || (force !== "0" && /Android/i.test(navigator.userAgent || "") && !navigator.maxTouchPoints);
  if (!isTV || window.__cineTV) return;
  window.__cineTV = 1;
  document.documentElement.classList.add("tv");

  var st = document.createElement("style");
  st.textContent =
    "*:focus{outline:3px solid #ffb020!important;outline-offset:3px;border-radius:12px}" +
    ".poster:focus{outline:0!important;transform:scale(1.08);z-index:3}" +
    ".poster:focus .img{box-shadow:0 0 0 3px #ffb020,0 10px 26px rgba(0,0,0,.6)}" +
    ".slide:focus{outline-offset:-6px}" +
    ".dot,.arr{display:none!important}" +
    "button:focus,select:focus{background:#262b37}";
  document.head.appendChild(st);

  var SEL = 'a[href],button:not([disabled]),input,select,summary,video,[tabindex]:not([tabindex="-1"])';
  var KEYS = { ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1 };

  // Visível = tem tamanho e está perto da tela (não varre a página inteira a cada tecla)
  function rectOk(r) { return r.width >= 6 && r.height >= 6 && r.bottom > -innerHeight && r.top < innerHeight * 2; }

  function focusEl(e) {
    e.focus({ preventScroll: true });
    // rolagem instantânea: em TV a rolagem suave trava
    var r = e.getBoundingClientRect();
    var row = e.closest(".row");
    if (row) {
      var rr = row.getBoundingClientRect();
      if (r.left < rr.left + 8 || r.right > rr.right - 8) row.scrollLeft += (r.left + r.width / 2) - (rr.left + rr.width / 2);
    }
    var sec = row && row.closest("section");
    if (sec) { // mostra a fileira inteira com o título dela
      var sr = sec.getBoundingClientRect();
      if (sr.top < 70 || sr.bottom > innerHeight - 6) scrollBy(0, sr.top - 76);
    } else if (r.top < 70 || r.bottom > innerHeight - 20) scrollBy(0, (r.top + r.height / 2) - innerHeight / 2);
  }

  // Caminho rápido: esquerda/direita dentro de uma fileira de pôsteres
  function inRow(cur, dir) {
    var row = cur.closest(".row"); if (!row) return undefined;
    var items = [].slice.call(row.querySelectorAll("a[href],button:not([disabled])")).filter(function (e) { return !e.closest(".lib") && e.offsetWidth > 6; });
    var i = items.indexOf(cur.closest("a[href]") || cur); if (i < 0) return undefined;
    var n = items[i + (dir === "ArrowRight" ? 1 : -1)];
    return n || (dir === "ArrowLeft" ? undefined : null); // fim da fileira à direita: fica parado
  }

  function pick(dir, cur) {
    if (cur && (dir === "ArrowLeft" || dir === "ArrowRight")) {
      var q = inRow(cur, dir);
      if (q !== undefined) return q;
    }
    var all = document.querySelectorAll(SEL), cands = [];
    for (var j = 0; j < all.length; j++) {
      var e = all[j]; if (e === cur) continue;
      var r = e.getBoundingClientRect(); if (!rectOk(r)) continue;
      cands.push([e, r]);
    }
    if (!cur) {
      var best0 = null;
      cands.forEach(function (c) { var r = c[1]; if (r.top >= 0 && r.top < innerHeight && c[0].closest("main") && (!best0 || r.top < best0[1].top - 4 || (Math.abs(r.top - best0[1].top) <= 4 && r.left < best0[1].left))) best0 = c; });
      return best0 ? best0[0] : (cands[0] && cands[0][0]);
    }
    var a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    var best = null, bs = Infinity;
    cands.forEach(function (c) {
      var e = c[0], r = c[1];
      if (cur.contains(e) || e.contains(cur)) return;
      var dx = r.left + r.width / 2 - ax, dy = r.top + r.height / 2 - ay, p, q2;
      if (dir === "ArrowRight") { if (dx <= 4) return; p = dx; q2 = Math.abs(dy); if (q2 > Math.max(a.height, r.height) * 0.9) return; }
      else if (dir === "ArrowLeft") { if (dx >= -4) return; p = -dx; q2 = Math.abs(dy); if (q2 > Math.max(a.height, r.height) * 0.9) return; }
      else if (dir === "ArrowDown") { if (dy <= 4) return; p = dy; q2 = Math.abs(dx); }
      else { if (dy >= -4) return; p = -dy; q2 = Math.abs(dx); }
      var score = p + q2 * 2.5;
      if (score < bs) { bs = score; best = e; }
    });
    return best;
  }

  // Ao trocar de tela, já deixa algo útil focado (não precisa "acordar" o foco com uma seta)
  function autoFocus() {
    var tries = 0;
    (function tryIt() {
      var a = document.activeElement;
      if (a && a !== document.body && a.isConnected && a.closest("main")) return;
      var h = location.hash, el = null;
      if (/^#\/item\//.test(h)) {
        el = document.querySelector("#app .resbig");
        if (!el) [].some.call(document.querySelectorAll("#app button"), function (x) { if (/Tocar|Continuar|Assistir/i.test(x.textContent) && x.offsetWidth) { el = x; return true; } });
        if (!el) el = document.querySelector("#app .ep a, #app .ep button");
        if (!el && tries < 16) { tries++; setTimeout(tryIt, 200); return; } // espera as fontes do filme carregarem
        if (!el) el = document.querySelector("#app .hero .actions button");
      }
      else if (/^#\/addons/.test(h)) el = document.querySelector("#app .pairbox button, #app .pairbox input");
      if (!el) el = pick(null, null);
      if (el && el.closest("main")) { el.focus({ preventScroll: true }); return; }
      if (++tries < 20) setTimeout(tryIt, 150);
    })();
  }
  addEventListener("hashchange", function () { setTimeout(autoFocus, 120); });
  if (document.readyState === "complete") setTimeout(autoFocus, 600); else addEventListener("load", function () { setTimeout(autoFocus, 600); });

  var last = 0;
  addEventListener("keydown", function (ev) {
    var k = ev.key, t = ev.target, tag = t && t.tagName;
    if (/^Media/.test(k)) {
      var mv = document.querySelector("video");
      if (mv) {
        if (k === "MediaPlayPause") mv.paused ? mv.play() : mv.pause();
        else if (k === "MediaPlay") mv.play();
        else if (k === "MediaPause") mv.pause();
        else if (k === "MediaFastForward") mv.currentTime += 30;
        else if (k === "MediaRewind") mv.currentTime -= 10;
        ev.preventDefault();
      }
      return;
    }
    if (tag === "VIDEO") {
      if (k === "ArrowLeft" || k === "ArrowRight") { t.currentTime += k === "ArrowRight" ? 10 : -10; ev.preventDefault(); return; }
      if (k === "Enter" || k === " ") { t.paused ? t.play() : t.pause(); ev.preventDefault(); return; }
    }
    if (tag === "INPUT" && (k === "ArrowLeft" || k === "ArrowRight") && t.value) return;
    if (!KEYS[k]) return;
    ev.preventDefault();
    // segurar a seta não enfileira dezenas de movimentos
    var now = Date.now(); if (ev.repeat && now - last < 90) return; last = now;
    var cur = document.activeElement;
    if (cur === document.body || cur === document.documentElement || !cur.isConnected) cur = null;
    var n = pick(k, cur);
    if (n) focusEl(n);
    else if (!cur || k === "ArrowDown" || k === "ArrowUp") scrollBy(0, k === "ArrowUp" ? -300 : 300);
  }, true);
})();
