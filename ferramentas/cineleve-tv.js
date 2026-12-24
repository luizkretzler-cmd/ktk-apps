/* Navegação por controle remoto (setas) para o Cineleve na TV */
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
    ".poster:focus{outline:0!important;transform:scale(1.06);z-index:3}" +
    ".poster:focus .img{box-shadow:0 0 0 4px #ffb020}.poster:focus>p{color:#ffb020}" +
    ".dot,.arr{display:none!important}";
  document.head.appendChild(st);

  var SEL = 'a[href],button:not([disabled]),input,select,summary,video,[tabindex]:not([tabindex="-1"])';
  var KEYS = { ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1 };
  var side = function () { return document.getElementById("side"); };
  var inSide = function (e) { var s = side(); return !!(s && e && s.contains(e)); };
  var inMain = function (e) { return !!(e && e.closest && e.closest("main")); };
  var shown = function (e) { return e.offsetWidth > 0 || e.offsetHeight > 0; };
  var visible = function (e) { return shown(e) && getComputedStyle(e).visibility !== "hidden" && !(e.classList.contains("slide") && !e.classList.contains("on")); };

  function rectOk(r) { return r.width >= 6 && r.height >= 6 && r.bottom > -innerHeight && r.top < innerHeight * 2; }

  function hScroller(e) { // primeiro pai que rola na horizontal
    for (var p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      if (p.scrollWidth > p.clientWidth + 4) { var ox = getComputedStyle(p).overflowX; if (ox === "auto" || ox === "scroll") return p; }
    }
    return null;
  }
  function focusEl(e) {
    if (!e) return;
    e.focus({ preventScroll: true });
    if (inSide(e) || (modal() && modal().contains(e))) { e.scrollIntoView({ block: "nearest" }); return; }
    var r = e.getBoundingClientRect();
    var row = e.closest(".row") || hScroller(e); // fileiras normais e outras faixas que rolam de lado (ex.: filmes da coleção)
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

  /* ---------- barra lateral: lista simples em ordem ---------- */
  function railItems() {
    var s = side(); if (!s) return [];
    return [].slice.call(s.querySelectorAll("a.sl, summary, .chips a")).filter(shown);
  }
  function railCurrent() {
    var s = side(); if (!s) return null;
    return s.querySelector("a.sl.on") || railItems()[0] || null;
  }
  function railMove(cur, k) {
    if (k === "ArrowRight") { backToMain(); return; }
    if (k === "ArrowLeft") return;
    var it = railItems(), i = it.indexOf(cur);
    var n = it[i + (k === "ArrowDown" ? 1 : -1)];
    if (n) focusEl(n);
  }

  /* ---------- memória de foco por tela ---------- */
  var mem = {}, lastMain = null;
  function keyOf(e) {
    var a = e.closest("a[href]");
    if (a) return { href: a.getAttribute("href") };
    return { txt: (e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 60), tag: e.tagName };
  }
  function findKey(k) {
    if (!k) return null;
    if (k.href) { var all = document.querySelectorAll("main a[href]"); for (var i = 0; i < all.length; i++) if (all[i].getAttribute("href") === k.href && visible(all[i])) return all[i]; return null; }
    var cs = document.querySelectorAll("main " + k.tag.toLowerCase());
    for (var j = 0; j < cs.length; j++) if (((cs[j].getAttribute("aria-label") || cs[j].textContent || "").trim().slice(0, 60)) === k.txt && visible(cs[j])) return cs[j];
    return null;
  }
  addEventListener("focusin", function (ev) {
    var t = ev.target;
    if (inMain(t)) { lastMain = t; mem[location.hash || "#/"] = keyOf(t); }
  }, true);
  function backToMain() {
    if (lastMain && lastMain.isConnected && shown(lastMain)) { focusEl(lastMain); return; }
    autoFocus(true);
  }

  /* ---------- fileiras e destaques ---------- */
  function inRow(cur, dir) {
    var row = cur.closest(".row"); if (!row) return undefined;
    var items = [].slice.call(row.querySelectorAll("a[href],button:not([disabled])")).filter(function (e) { return !hiddenBtn(e) && e.offsetWidth > 6; });
    var i = items.indexOf(cur.closest("a[href]") || cur); if (i < 0) return undefined;
    var n = items[i + (dir === "ArrowRight" ? 1 : -1)];
    if (n) return n;
    if (dir === "ArrowLeft") return "rail"; // começo da fileira: vai pro menu
    var sec = row.closest("section"), more = sec && sec.querySelector(":scope > h2 a[href]");
    return more || null; // fim da fileira: vai pro "Ver tudo"
  }
  function slideMove(cur, dir) {
    var box = cur.closest(".hero-s"); if (!box) return false;
    var arr = box.querySelector(dir === "ArrowRight" ? ".arr.r" : ".arr.l");
    if (!arr) return false;
    arr.click();
    setTimeout(function () { var on = box.querySelector(".slide.on"); if (on) on.focus({ preventScroll: true }); }, 30);
    return true;
  }

  var modal = function () { return document.querySelector("[data-tvmodal]"); };
  // botões que só aparecem com o mouse em cima (salvar na lista, remover do "Continuar") — o controle pula eles
  // tela cheia de verdade ativa? (se a TV não avisou a saída, não prende o controle num player escondido)
  var fsLive = function () {
    var w = document.querySelector("#fshost .vw.fs"); if (!w) return null;
    var hs = document.getElementById("fshost");
    return (document.fullscreenElement === hs || document.webkitFullscreenElement === hs || hs.classList.contains("fake")) ? w : null;
  };
  var hiddenBtn = function (e) { return !!(e.closest && e.closest(".lib, .cw .rm")); };
  function pick(dir, cur) {
    var md = modal(), root = md || document;
    if (md && cur && !md.contains(cur)) cur = null; // tela por cima aberta: navega só dentro dela
    // desempenho: fileiras longe da tela nem entram na conta (antes media centenas de pôsteres a cada tecla)
    var far = [];
    if (!md) [].forEach.call(document.querySelectorAll("#app section"), function (sc) {
      var sr = sc.getBoundingClientRect(); if (sr.bottom < -innerHeight * 0.6 || sr.top > innerHeight * 1.6) far.push(sc);
    });
    var isFar = function (e) { for (var f = 0; f < far.length; f++) if (far[f].contains(e)) return true; return false; };
    var all = root.querySelectorAll(SEL), cands = [], vw2 = innerWidth;
    for (var j = 0; j < all.length; j++) {
      var e = all[j]; if (e === cur || inSide(e) || hiddenBtn(e) || (e.classList.contains("slide") && !e.classList.contains("on"))) continue;
      if (far.length && isFar(e)) continue;
      var r = e.getBoundingClientRect(); if (!rectOk(r) || r.right < -vw2 || r.left > vw2 * 2) continue;
      cands.push([e, r]);
    }
    if (!cur) {
      var best0 = null;
      cands.forEach(function (c) { var r = c[1]; if (r.top >= 0 && r.top < innerHeight && (md || inMain(c[0])) && (!best0 || r.top < best0[1].top - 4 || (Math.abs(r.top - best0[1].top) <= 4 && r.left < best0[1].left))) best0 = c; });
      return best0 ? best0[0] : null;
    }
    var a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    // ⬆️⬇️ nunca escolhem outro item da MESMA fileira (cartões de alturas diferentes enganavam o cálculo)
    var curRow = cur.closest && (cur.closest(".row") || cur.closest(".grid"));
    var sameRow = function (e) { return !!curRow && curRow.classList.contains("row") && curRow.contains(e); };
    var hits = [];
    cands.forEach(function (c) {
      var e = c[0], r = c[1];
      if (cur.contains(e) || e.contains(cur)) return;
      // direção pelo centro; distâncias pelas bordas (alvos grandes, como o destaque, não ficam "longe")
      var dx = r.left + r.width / 2 - ax, dy = r.top + r.height / 2 - ay, p, q;
      var gx = Math.max(0, r.left - ax, ax - r.right), gy = Math.max(0, r.top - ay, ay - r.bottom);
      if (dir === "ArrowRight") { if (dx <= 4 || r.right <= a.right) return; p = Math.max(0, r.left - a.right); q = gy; if (q > Math.max(a.height, r.height) * 0.9) return; }
      else if (dir === "ArrowLeft") { if (dx >= -4 || r.left >= a.left) return; p = Math.max(0, a.left - r.right); q = gy; if (q > Math.max(a.height, r.height) * 0.9) return; }
      else if (dir === "ArrowDown") { if (dy <= 4 || r.bottom <= a.bottom || sameRow(e) || r.top < a.bottom - Math.min(a.height, r.height) * 0.5) return; p = Math.max(0, r.top - a.bottom); q = gx; }
      else { if (dy >= -4 || r.top >= a.top || sameRow(e) || r.bottom > a.top + Math.min(a.height, r.height) * 0.5) return; p = Math.max(0, a.top - r.bottom); q = gx; }
      hits.push([e, p, q]);
    });
    if (!hits.length && (dir === "ArrowLeft" || dir === "ArrowRight")) {
      cands.forEach(function (c) {
        var e = c[0], r = c[1]; if (cur.contains(e) || e.contains(cur)) return;
        if (dir === "ArrowRight" ? r.left < a.right - 4 : r.right > a.left + 4) return;
        var p2 = dir === "ArrowRight" ? r.left - a.right : a.left - r.right, gy2 = Math.max(0, r.top - ay, ay - r.bottom);
        if (gy2 > innerHeight * 0.45 || inMain(e) !== inMain(cur) || (e.closest(".row") && e.closest(".row") !== cur.closest(".row"))) return; // só perto e na mesma área
        hits.push([e, Math.max(0, p2), gy2]);
      });
      // aqui a distância vertical pesa mais (fica o mais perto possível da mesma altura)
      hits.forEach(function (x) { var t = x[1]; x[1] = x[2]; x[2] = t; });
    }
    if ((dir === "ArrowLeft" || dir === "ArrowRight") && cur.closest) {
      // ⬅️➡️ dentro de uma grade de pôsteres: fica na grade enquanto houver item dela daquele lado
      var gr = cur.closest(".grid");
      if (gr) { var hg = hits.filter(function (x) { return gr.contains(x[0]); }); if (hg.length) hits = hg; }
    }
    if (dir === "ArrowUp" || dir === "ArrowDown") {
      // ⬆️⬇️ dos filmes: pula o "Ver tudo" e o topo enquanto houver filme/botão do conteúdo naquela direção
      var isMore = function (e) { return !!(e.closest && e.closest("section > h2")); };
      var keep = function (f) { var k = hits.filter(f); if (k.length) hits = k; };
      if (inMain(cur)) keep(function (x) { return inMain(x[0]); });
      // tela do filme: ⬆️⬇️ ficam na mesma coluna (fontes ↔ sinopse/Salvar | player ↔ controles)
      var col = cur.closest && (cur.closest(".wL") || cur.closest(".wR"));
      if (col) keep(function (x) { return col.contains(x[0]); });
      if (curRow || isMore(cur)) keep(function (x) { return !isMore(x[0]); });
      // ⬆️ no alto da página: o primeiro destino do topo é o botão Voltar (ex.: "‹ Todos os Filmes")
      if (dir === "ArrowUp" && inMain(cur) && hits.length && !hits.some(function (x) { return inMain(x[0]); })) {
        var bb = document.getElementById("backbtn");
        if (bb && !bb.hidden && visible(bb)) return bb;
      }
    }
    if (!hits.length && dir === "ArrowRight" && curRow && curRow.classList.contains("row")) {
      // fim da fileira: ➡️ vai pro "Ver tudo" dela
      var sec = curRow.closest("section"), more = sec && sec.querySelector(":scope > h2 a[href]");
      if (more) return more;
    }
    if (!hits.length) return null;
    // ⬆️⬇️: vai pra linha logo acima/abaixo (mesmo que o botão esteja na outra ponta, ex.: "Remover" de um addon)
    var minP = Infinity; hits.forEach(function (x) { if (x[1] < minP) minP = x[1]; });
    var band = (dir === "ArrowDown" || dir === "ArrowUp") ? 48 : 24;
    var best = null, bs = Infinity;
    hits.forEach(function (x) { if (x[1] > minP + band) return; var sc = x[2] * 2.5 + x[1]; if (sc < bs) { bs = sc; best = x[0]; } });
    return best;
  }

  /* ---------- foco ao abrir uma tela ---------- */
  var afTimer = 0;
  function autoFocus(force) {
    clearTimeout(afTimer);
    var tries = 0, h = location.hash || "#/";
    (function tryIt() {
      if (modal() || fsLive()) return;
      var a = document.activeElement;
      if (!force && a && a !== document.body && a.isConnected && (inMain(a) || inSide(a) || a.closest("header"))) {
        if (!(inSide(a) && a.tagName === "A")) return; // veio do menu: leva o foco pro conteúdo
      }
      var el = findKey(mem[h]);
      if (!el && mem[h] && tries < 12) { tries++; afTimer = setTimeout(tryIt, 200); return; } // espera a tela recarregar pra voltar onde estava
      if (!el && /^#\/item\//.test(h)) {
        el = document.querySelector("#app .resbig");
        if (!el) [].some.call(document.querySelectorAll("#app button"), function (x) { if (/Tocar|Continuar|Assistir/i.test(x.textContent) && shown(x)) { el = x; return true; } });
        if (!el) el = document.querySelector("#app .ep a, #app .ep button");
        if (!el && tries < 16) { tries++; afTimer = setTimeout(tryIt, 200); return; } // espera as fontes carregarem
        if (!el) el = document.querySelector("#app .hero .actions button");
      }
      if (!el && /^#\/addons/.test(h)) el = document.querySelector("#app .pairbox button, #app .pairbox input");
      if (!el) el = pick(null, null);
      if (el && inMain(el)) {
        if (!/^#\/item\//.test(h) && !findKey(mem[h])) { var rr = el.getBoundingClientRect(); if (rr.bottom < 0 || rr.top > innerHeight) scrollTo(0, 0); }
        focusEl(el);
        if (document.activeElement === el) return;
        var alt = pick(null, null); if (alt) { focusEl(alt); if (document.activeElement === alt) return; }
      }
      if (++tries < 25) afTimer = setTimeout(tryIt, 150);
    })();
  }
  // se o foco sumir (tela redesenhada, slide trocado), devolve pra algo visível
  addEventListener("focusout", function (ev) {
    if (ev.relatedTarget) return;
    var was = ev.target;
    setTimeout(function () {
      var a = document.activeElement;
      if (a && a !== document.body) return;
      var fsw1 = fsLive(), fsv = fsw1 && fsw1.querySelector("video"); if (fsv) { fsv.focus({ preventScroll: true }); return; }
      if (modal()) { var f = modal().querySelector("input,button"); if (f) f.focus(); return; }
      var hs = was.closest && was.closest(".hero-s"), on = hs && hs.isConnected && hs.querySelector(".slide.on");
      if (on) { on.focus({ preventScroll: true }); return; }
      if (inMain(was) || !was.isConnected) autoFocus(true);
    }, 60);
  }, true);
  addEventListener("hashchange", function () { setTimeout(function () { autoFocus(false); }, 120); });
  if (document.readyState === "complete") setTimeout(function () { autoFocus(false); }, 600);
  else addEventListener("load", function () { setTimeout(function () { autoFocus(false); }, 600); });

  /* segurar ⬅️➡️ na tela cheia: 10 s, depois 30 s, 1 min, 2 min por passo; o pulo acontece ao soltar */
  var sk = { to: null, from: 0, n: 0, last: 0, t: 0, v: null };
  function seekHold(v, dir) {
    var now = Date.now();
    if (sk.to == null || sk.v !== v || now - sk.last > 700) { sk.to = v.currentTime; sk.from = v.currentTime; sk.n = 0; sk.v = v; }
    sk.n++; sk.last = now;
    var step = sk.n < 4 ? 10 : sk.n < 10 ? 30 : sk.n < 20 ? 60 : 120, d = isFinite(v.duration) && v.duration > 0 ? v.duration : 1e9;
    sk.to = Math.max(0, Math.min(d - 2, sk.to + dir * step));
    var vw = v.closest(".vw"); if (vw && vw._preview) vw._preview(sk.to, sk.from);
    clearTimeout(sk.t);
    sk.t = setTimeout(function () { var to = sk.to; sk.to = null; if (to != null) v.currentTime = to; if (vw && vw._preview) vw._preview(null); }, 550);
  }
  addEventListener("keyup", function (ev) {
    if ((ev.key === "ArrowLeft" || ev.key === "ArrowRight") && sk.to != null) { clearTimeout(sk.t); sk.t = setTimeout(function () { var to = sk.to, v = sk.v; sk.to = null; if (v && to != null) v.currentTime = to; var vw = v && v.closest(".vw"); if (vw && vw._preview) vw._preview(null); }, 350); }
  }, true);

  var last = 0;
  addEventListener("keydown", function (ev) {
    if (document.querySelector('[data-ktk="modal"]')) return; // aviso de atualização aberto: ele cuida das teclas
    var fsw0 = fsLive();
    var hostEl = document.getElementById("fshost");
    if (fsw0 && !(hostEl && hostEl.contains(document.activeElement))) { var fv0 = fsw0.querySelector("video"); if (fv0) fv0.focus({ preventScroll: true }); }
    var k = ev.key, t = document.activeElement || ev.target, tag = t && t.tagName;
    // tela cheia: botões da contagem do próximo episódio / "Aperte OK" — setas andam entre eles
    if (fsw0 && hostEl && hostEl.contains(t) && !t.closest(".vw") && KEYS[k]) {
      ev.preventDefault();
      var hb = [].slice.call(hostEl.querySelectorAll(".toast button, .fsgo")), hi = hb.indexOf(t);
      var hn = k === "ArrowRight" ? hb[hi + 1] : k === "ArrowLeft" ? hb[hi - 1] : null;
      if (hn) hn.focus(); else if (k === "ArrowUp" || k === "ArrowDown") { var hv = fsw0.querySelector("video"); if (hv) hv.focus(); }
      return;
    }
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
      // player pequeno: OK abre a tela cheia (o próprio app cuida) e as setas navegam normalmente
      var fs = !!t.closest(".vw.fs");
      if (!fs && (k === "Enter" || k === " ")) return;
      if (fs) {
        if (k === "ArrowLeft" || k === "ArrowRight") { ev.preventDefault(); seekHold(t, k === "ArrowRight" ? 1 : -1); return; }
        if (k === "Enter" || k === " ") { t.paused ? t.play() : t.pause(); ev.preventDefault(); return; }
        if (k === "ArrowUp" || k === "ArrowDown") { ev.preventDefault(); var vw = t.closest(".vw"); var b = vw && vw.querySelector(k === "ArrowUp" ? ".vtop .vb" : ".vmid .vplay"); if (b) b.focus(); return; }
      }
    }
    // em tela cheia o foco não sai do player
    var vwf = t && t.closest && t.closest(".vw.fs");
    if (vwf && KEYS[k]) {
      ev.preventDefault();
      var bs = [].slice.call(vwf.querySelectorAll(".vb")).filter(shown), i = bs.indexOf(t);
      if (k === "ArrowDown" && t.closest(".vmid")) { var vv = vwf.querySelector("video"); if (vv) vv.focus(); return; }
      if (k === "ArrowDown" && t.closest(".vtop")) { var pl = vwf.querySelector(".vplay"); if (pl) pl.focus(); return; }
      if (k === "ArrowUp" && t.closest(".vmid")) { var tb = vwf.querySelector(".vtop .vb"); if (tb) tb.focus(); return; }
      var nb = bs[i + (k === "ArrowRight" ? 1 : k === "ArrowLeft" ? -1 : 0)];
      if (nb && nb !== t && (k === "ArrowLeft" || k === "ArrowRight")) nb.focus();
      return;
    }
    // tecla Voltar/Esc do controle (em TVs que mandam isso pra página): fecha o que estiver aberto ou volta uma tela
    if ((k === "Escape" || k === "GoBack" || k === "BrowserBack" || (k === "Backspace" && tag !== "INPUT" && tag !== "TEXTAREA"))) {
      ev.preventDefault();
      var mdl = document.querySelector("[data-tvmodal]");
      if (mdl) { if (mdl._close) mdl._close(); else history.back(); return; } // janela própria (ex.: Salvar em…) fecha sozinha
      var fsw = document.querySelector(".vw.fs");
      if (fsw) { var bk = fsw.querySelector(".vback"); if (bk) bk.click(); return; }
      if (t && inSide(t)) { backToMain(); return; }
      if (window.cineGoBack) window.cineGoBack();
      return;
    }
    if (tag === "INPUT" && (k === "ArrowLeft" || k === "ArrowRight") && t.value) return;
    if (!KEYS[k]) return;
    ev.preventDefault();
    var now = Date.now(); if (ev.repeat && now - last < 90) return; last = now;
    var cur = document.activeElement;
    if (cur === document.body || cur === document.documentElement || !cur.isConnected) cur = null;
    var md = modal();
    if (md) { // busca da TV aberta
      if (k === "ArrowDown" && cur && cur.tagName === "INPUT" && md.contains(cur)) {
        var first = md.querySelector(".tvshist button, .tvsi"); if (first) { focusEl(first); return; }
      }
      var nm = pick(k, cur && md.contains(cur) ? cur : null);
      if (nm) focusEl(nm);
      return;
    }

    if (cur && inSide(cur)) { railMove(cur, k); return; }
    if (!cur) { autoFocus(true); return; }

    if ((k === "ArrowLeft" || k === "ArrowRight") && cur.classList.contains("slide") && slideMove(cur, k)) return;

    var n;
    if (k === "ArrowLeft" || k === "ArrowRight") {
      var q = inRow(cur, k);
      if (q === "rail") { focusEl(railCurrent()); return; }
      if (q !== undefined) { if (q) focusEl(q); return; }
    }
    n = pick(k, cur);
    // sem nada à esquerda dentro do conteúdo: abre o menu na aba atual
    if (k === "ArrowLeft" && inMain(cur) && (!n || !inMain(n))) { focusEl(railCurrent()); return; }
    if (n) focusEl(n);
    else if (k === "ArrowDown" || k === "ArrowUp") scrollBy(0, k === "ArrowUp" ? -300 : 300);
  }, true);
})();
