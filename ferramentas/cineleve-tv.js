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
    ".poster:focus{outline:0!important;transform:scale(1.08);z-index:3}" +
    ".poster:focus .img{box-shadow:0 0 0 3px #ffb020,0 16px 40px rgba(0,0,0,.7)}" +
    ".slide:focus{outline-offset:-6px}" +
    ".dot,.arr{display:none!important}" +
    "button:focus,select:focus{background:#262b37}";
  document.head.appendChild(st);

  var SEL = 'a[href],button,input,select,summary,video,[tabindex]:not([tabindex="-1"])';

  function visible(e) {
    if (e.disabled || e.hidden) return false;
    var r = e.getBoundingClientRect();
    if (r.width < 6 || r.height < 6) return false;
    var c = getComputedStyle(e);
    return c.visibility !== "hidden" && c.display !== "none";
  }

  function focusEl(e) {
    e.focus({ preventScroll: true });
    e.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" });
  }

  function pick(dir) {
    var cur = document.activeElement;
    if (cur === document.body || cur === document.documentElement) cur = null;
    var all = [].slice.call(document.querySelectorAll(SEL)).filter(visible);
    if (!cur) {
      var inView = all.filter(function (e) {
        var r = e.getBoundingClientRect();
        return r.top >= 0 && r.top < innerHeight && r.left >= 0 && r.left < innerWidth;
      });
      var inMain = inView.filter(function (e) { return e.closest("main"); });
      return inMain[0] || inView[0] || all[0];
    }
    var a = cur.getBoundingClientRect();
    var ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    var best = null, bs = Infinity;
    all.forEach(function (e) {
      if (e === cur || cur.contains(e) || e.contains(cur)) return;
      var r = e.getBoundingClientRect();
      var dx = r.left + r.width / 2 - ax, dy = r.top + r.height / 2 - ay, p, q;
      if (dir === "ArrowRight") { if (dx <= 4) return; p = dx; q = Math.abs(dy); if (q > Math.max(a.height, r.height) * 0.9) return; }
      else if (dir === "ArrowLeft") { if (dx >= -4) return; p = -dx; q = Math.abs(dy); if (q > Math.max(a.height, r.height) * 0.9) return; }
      else if (dir === "ArrowDown") { if (dy <= 4) return; p = dy; q = Math.abs(dx); }
      else { if (dy >= -4) return; p = -dy; q = Math.abs(dx); }
      var score = p + q * 2.5;
      if (score < bs) { bs = score; best = e; }
    });
    return best;
  }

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
    if (tag === "INPUT" && (k === "ArrowLeft" || k === "ArrowRight")) return;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].indexOf(k) < 0) return;
    var n = pick(k);
    ev.preventDefault();
    if (n) focusEl(n);
    else if (k === "ArrowDown") scrollBy({ top: 300, behavior: "smooth" });
    else if (k === "ArrowUp") scrollBy({ top: -300, behavior: "smooth" });
  }, true);
})();
