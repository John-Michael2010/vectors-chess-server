window.VC = window.VC || {};
(function (VC) {
  VC.$ = function (sel, root) { return (root || document).querySelector(sel); };
  VC.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  VC.el = function (tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };
  /* ---------- storage: real localStorage when the browser allows it,
     in-memory for this session when it does not (file:// with storage
     blocked, private modes, storage disabled on Android). Nothing here
     is allowed to throw: a dead button is worse than a lost profile. ---------- */
  VC.store = (function () {
    var mem = {};
    var persistent = false;
    var degradeListeners = [];
    try {
      var probe = '__vc_probe__';
      window.localStorage.setItem(probe, '1');
      persistent = window.localStorage.getItem(probe) === '1';
      window.localStorage.removeItem(probe);
    } catch (e) { persistent = false; }
    function degraded() {
      if (persistent) {
        persistent = false;
        for (var i = 0; i < degradeListeners.length; i++) {
          try { degradeListeners[i](); } catch (e) {}
        }
      }
    }
    return {
      get persistent() { return persistent; },
      onDegrade: function (fn) { degradeListeners.push(fn); },
      get: function (k, d) {
        if (persistent) {
          try { var v = window.localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) {}
        }
        return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : d;
      },
      set: function (k, v) {
        mem[k] = v;
        if (persistent) {
          try { window.localStorage.setItem(k, JSON.stringify(v)); return true; }
          catch (e) { degraded(); }
        }
        return false;
      },
      del: function (k) {
        delete mem[k];
        if (persistent) { try { window.localStorage.removeItem(k); } catch (e) { degraded(); } }
      }
    };
  })();

  /* A visible strip for anything that breaks, so the app never just sits there. */
  VC.showError = function (msg) {
    var bar = document.getElementById('vcErrBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'vcErrBar';
      bar.className = 'errBar';
      bar.innerHTML = '<span id="vcErrText"></span><button id="vcErrClose" aria-label="Dismiss">&times;</button>';
      document.body.appendChild(bar);
      bar.querySelector('#vcErrClose').onclick = function () { bar.hidden = true; };
    }
    bar.querySelector('#vcErrText').textContent = msg;
    bar.hidden = false;
  };
  window.addEventListener('error', function (e) {
    if (!e || !e.message) return;
    if (/Script error/i.test(e.message)) return;
    VC.showError('Something went wrong: ' + e.message + '. Reload the page if the app stops responding.');
  });
  window.addEventListener('unhandledrejection', function (e) {
    var m = (e && e.reason && (e.reason.message || e.reason)) || 'unknown error';
    VC.showError('Something went wrong: ' + m + '.');
  });
  /* The premium mark. One place decides what it looks like, so it reads the same
     in the account card, the lobby, the Players page, the archive and a game. */
  VC.nameChip = function (plan, role) {
    var out = '';
    if (plan === 'premium') out += '<span class="proChip" title="Premium plan">PRO</span>';
    if (role === 'admin') out += '<span class="roleChip" title="Administrator">ADMIN</span>';
    else if (role === 'moderator') out += '<span class="roleChip" title="Moderator">MOD</span>';
    return out;
  };
  VC.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  VC.fmtSec = function (ms) {
    var s = Math.max(0, Math.round(ms / 1000));
    if (s < 60) return s + 's';
    var m = Math.floor(s / 60), r = s % 60;
    if (m < 60) return m + 'm ' + (r < 10 ? '0' + r : r) + 's';
    var h = Math.floor(m / 60); return h + 'h ' + (m % 60) + 'm';
  };
  VC.fmtClock = function (ms) {
    var s = Math.round(ms / 1000);
    return s < 60 ? s + 's' : Math.floor(s / 60) + 'm' + (s % 60 ? '+' + (s % 60) + 's' : '');
  };
  VC.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  VC.nowMs = function () { return Date.now(); };
  VC.perf = function () { return (window.performance && performance.now) ? performance.now() : Date.now(); };
  var toastTimer = null;
  VC.toast = function (msg, ms) {
    var t = VC.$('#toast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, ms || 2000);
  };
  VC.copyText = function (text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (res, rej) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy');
        document.body.removeChild(ta); res();
      } catch (e) { rej(e); }
    });
  };
  VC.download = function (filename, text, mime) {
    try {
      var blob = new Blob([text], { type: mime || 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = filename; a.rel = 'noopener';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
      return true;
    } catch (e) { return false; }
  };
})(window.VC);
