(function (VC) {
  'use strict';
  function Board(root, opts) {
    opts = opts || {};
    this.root = root;
    this.chess = opts.chess;
    this.orientation = opts.orientation || 'w';
    this.interactive = opts.interactive !== false;
    this.locked = false;
    this.onMove = opts.onMove || function () {};
    this.promoEl = opts.promoEl || null;
    this.selected = null;
    this.lastMove = null;
    this.hint = null;
    this.showCoords = opts.showCoords !== false;
    this._targets = null;
    var self = this;
    this.root.addEventListener('pointerdown', function (e) { self._down(e); });
    this.render();
  }
  Board.prototype.files = function () { return this.orientation === 'w' ? ['a','b','c','d','e','f','g','h'] : ['h','g','f','e','d','c','b','a']; };
  Board.prototype.ranks = function () { return this.orientation === 'w' ? [8,7,6,5,4,3,2,1] : [1,2,3,4,5,6,7,8]; };
  Board.prototype.setChess = function (c) {
    this.chess = c; this.selected = null; this.lastMove = null; this.hint = null; this._targets = null;
    this.render();
  };
  Board.prototype.setOrientation = function (o) { this.orientation = o; this.render(); };
  Board.prototype.setLocked = function (v) { this.locked = !!v; if (v) { this.selected = null; this._targets = null; this.render(); } };
  Board.prototype.setHint = function (from, to) { this.hint = from ? { from: from, to: to } : null; this.render(); };
  Board.prototype.setLastMove = function (from, to) { this.lastMove = from ? { from: from, to: to } : null; this.render(); };

  Board.prototype.render = function () {
    if (!this.chess) return;
    var chess = this.chess;
    var map = {};
    var b = chess.board();
    for (var r = 0; r < 8; r++) for (var f = 0; f < 8; f++) { var p = b[r][f]; if (p) map[p.square] = p; }
    var turn = chess.turn();
    var checkSq = null;
    if (chess.in_check()) {
      for (var sq0 in map) { if (map[sq0].type === 'k' && map[sq0].color === turn) checkSq = sq0; }
    }
    var targets = {};
    if (this.selected && map[this.selected]) {
      var ms = chess.moves({ square: this.selected, verbose: true });
      for (var i = 0; i < ms.length; i++) targets[ms[i].to] = ms[i];
    }
    var files = this.files(), ranks = this.ranks();
    var html = '';
    for (var ri = 0; ri < 8; ri++) {
      for (var fi = 0; fi < 8; fi++) {
        var file = files[fi], rank = ranks[ri], sq = file + rank;
        var fileIdx = file.charCodeAt(0) - 97;
        var light = ((fileIdx + rank) % 2 === 0);
        var cls = 'sq ' + (light ? 'light' : 'dark');
        if (this.lastMove && (sq === this.lastMove.from || sq === this.lastMove.to)) cls += ' last';
        if (this.selected === sq) cls += ' sel';
        if (checkSq === sq) cls += ' check';
        if (this.hint && (sq === this.hint.from || sq === this.hint.to)) cls += ' hint';
        if (targets[sq] && map[sq]) cls += ' cap';
        html += '<div class="' + cls + '" data-sq="' + sq + '">';
        if (targets[sq]) html += '<span class="dot"></span>';
        if (map[sq]) html += '<div class="pc p-' + map[sq].color + map[sq].type.toUpperCase() + '" data-sq="' + sq + '"></div>';
        if (this.showCoords) {
          if (ri === 7) html += '<span class="coord f">' + file + '</span>';
          if (fi === 0) html += '<span class="coord r">' + rank + '</span>';
        }
        html += '</div>';
      }
    }
    this.root.innerHTML = html;
    this._targets = targets;
  };

  Board.prototype._isTarget = function (sq) { return !!(this._targets && this._targets[sq]); };

  Board.prototype._down = function (e) {
    if (!this.interactive || this.locked || !this.chess) return;
    var t = e.target;
    var sqEl = t && t.closest ? t.closest('.sq') : null;
    if (!sqEl || !this.root.contains(sqEl)) return;
    var sq = sqEl.getAttribute('data-sq');
    var piece = this.chess.get(sq);
    var turn = this.chess.turn();
    if (this.selected && this.selected !== sq && this._isTarget(sq)) {
      e.preventDefault();
      this._tryMove(this.selected, sq);
      return;
    }
    if (!piece || piece.color !== turn) {
      if (this.selected) { this.selected = null; this._targets = null; this.render(); }
      return;
    }
    e.preventDefault();
    this.selected = sq;
    this.render();
    this._drag(e, sq, piece);
  };

  Board.prototype._drag = function (e, sq, piece) {
    var self = this;
    var startX = e.clientX, startY = e.clientY;
    var moved = false, fly = null;
    var rect = this.root.getBoundingClientRect();
    var size = rect.width / 8;
    function onMove(ev) {
      var dx = ev.clientX - startX, dy = ev.clientY - startY;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 9) return;
      moved = true;
      if (!fly) {
        fly = VC.el('div', 'pc fly p-' + piece.color + piece.type.toUpperCase());
        fly.style.width = size + 'px'; fly.style.height = size + 'px';
        document.body.appendChild(fly);
        var orig = self.root.querySelector('.pc[data-sq="' + sq + '"]');
        if (orig) orig.classList.add('dragging');
      }
      fly.style.left = (ev.clientX - size / 2) + 'px';
      fly.style.top = (ev.clientY - size / 2) + 'px';
      if (ev.cancelable) ev.preventDefault();
    }
    function onUp(ev) {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      if (fly && fly.parentNode) fly.parentNode.removeChild(fly);
      if (!moved) return;
      var el = document.elementFromPoint(ev.clientX, ev.clientY);
      var targetEl = el && el.closest ? el.closest('.sq') : null;
      var target = targetEl ? targetEl.getAttribute('data-sq') : null;
      if (target && target !== sq && self._isTarget(target)) {
        self._tryMove(sq, target);
      } else {
        self.selected = null; self._targets = null; self.render();
      }
    }
    document.addEventListener('pointermove', onMove, { passive: false });
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
  };

  Board.prototype._tryMove = function (from, to) {
    var ms = this.chess.moves({ square: from, verbose: true }).filter(function (m) { return m.to === to; });
    if (!ms.length) { this.selected = null; this._targets = null; this.render(); return; }
    var isPromo = ms.some(function (m) { return !!m.promotion; });
    if (isPromo && this.promoEl) { this._askPromo(from, to); return; }
    this._apply({ from: from, to: to, promotion: isPromo ? 'q' : undefined });
  };

  Board.prototype._askPromo = function (from, to) {
    var self = this;
    var el = this.promoEl;
    var row = el.querySelector('#promoRow') || el.querySelector('.promoRow');
    var color = this.chess.turn();
    row.innerHTML = '';
    ['q', 'r', 'b', 'n'].forEach(function (p) {
      var btn = document.createElement('button');
      btn.className = 'p-' + color + p.toUpperCase();
      btn.setAttribute('aria-label', p);
      btn.addEventListener('click', function () {
        el.hidden = true;
        self._apply({ from: from, to: to, promotion: p });
      });
      row.appendChild(btn);
    });
    el.hidden = false;
  };

  Board.prototype._apply = function (mv) {
    var made;
    try { made = this.chess.move(mv); } catch (err) { made = null; }
    if (!made) { this.selected = null; this._targets = null; this.render(); return; }
    this.selected = null; this._targets = null; this.hint = null;
    this.lastMove = { from: made.from, to: made.to };
    this.render();
    this.onMove(made);
  };
  VC.Board = Board;
})(window.VC);
