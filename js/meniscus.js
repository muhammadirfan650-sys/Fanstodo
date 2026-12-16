/* ==========================================================================
   Fanstodo Meniscus Dock — Molten SVG Pocket + Draggable Spring Bead
   "The active tab doesn't slide — the bar melts."
   ========================================================================== */
(function (global) {
  'use strict';

  var Fanstodo = (global.Fanstodo = global.Fanstodo || {});
  var U = Fanstodo.Utils;
  var S = Fanstodo.Store;

  var TABS = [
    { id: 'dashboard', label: 'Kalender', icon: 'dashboard', rgb: [94, 190, 151],  fg: '#071D16' },
    { id: 'week',      label: 'Minggu',   icon: 'week',      rgb: [46, 204, 143],  fg: '#052E16' },
    { id: 'pinboard',  label: 'Pinboard', icon: 'pinboard',  rgb: [250, 204, 21],  fg: '#422006' },
    { id: 'board',     label: 'Papan',    icon: 'boardMode', rgb: [110, 231, 183], fg: '#064E3B' },
    { id: 'focus',     label: 'Fokus',    icon: 'focus',     rgb: [214, 247, 232], fg: '#071D16' }
  ];

  var BAR_HEIGHT = 60;
  var BAR_RADIUS = 22;
  var POCKET_DEPTH = 25;
  var SHOULDER_W = 46;
  var BEAD_R = 21;

  var dom = null;
  var state = {
    x: 0,
    vx: 0,
    targetX: 0,
    activeIdx: 0,
    hoverIdx: 0,
    width: 0,
    centers: [],
    dragging: false,
    dragStartX: 0,
    dragStartBeadX: 0,
    didDragMove: false,
    rafId: null,
    lastTs: 0,
    meltDepth: POCKET_DEPTH
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function prefersReducedMotion() {
    return Boolean(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function rgbString(rgb, alpha) {
    if (alpha !== undefined) {
      return 'rgba(' + Math.round(rgb[0]) + ',' + Math.round(rgb[1]) + ',' + Math.round(rgb[2]) + ',' + alpha + ')';
    }
    return 'rgb(' + Math.round(rgb[0]) + ',' + Math.round(rgb[1]) + ',' + Math.round(rgb[2]) + ')';
  }

  function sampleColorAtX(x) {
    var cs = state.centers;
    if (!cs.length) return TABS[0].rgb;
    if (x <= cs[0]) return TABS[0].rgb;
    if (x >= cs[cs.length - 1]) return TABS[cs.length - 1].rgb;
    for (var i = 0; i < cs.length - 1; i++) {
      if (x >= cs[i] && x <= cs[i + 1]) {
        var span = cs[i + 1] - cs[i];
        var t = span > 0 ? (x - cs[i]) / span : 0;
        var a = TABS[i].rgb;
        var b = TABS[i + 1].rgb;
        return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
      }
    }
    return TABS[0].rgb;
  }

  function nearestTabIdx(x) {
    var cs = state.centers;
    if (!cs.length) return 0;
    var best = 0;
    var bestDist = Infinity;
    for (var i = 0; i < cs.length; i++) {
      var d = Math.abs(x - cs[i]);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  }

  /* Smooth parametric SVG meniscus pocket path along top edge of bar */
  function buildBarPath(w, h, bx, depth) {
    var r = Math.min(BAR_RADIUS, w * 0.22, h * 0.45);
    var minBx = r + 24;
    var maxBx = Math.max(minBx, w - r - 24);
    var safeBx = clamp(bx, minBx, maxBx);
    var s = clamp(SHOULDER_W, 24, Math.min(safeBx - r, (w - safeBx) - r));
    var d = clamp(depth, 0, h - 18);

    var leftEdge = safeBx - s;
    var rightEdge = safeBx + s;
    var c1x = safeBx - s * 0.54;
    var c2x = safeBx - BEAD_R * 1.12;
    var c3x = safeBx + BEAD_R * 1.12;
    var c4x = safeBx + s * 0.54;

    return (
      'M ' + r.toFixed(2) + ' 0 ' +
      'L ' + leftEdge.toFixed(2) + ' 0 ' +
      'C ' + c1x.toFixed(2) + ' 0, ' + c2x.toFixed(2) + ' ' + d.toFixed(2) + ', ' + safeBx.toFixed(2) + ' ' + d.toFixed(2) + ' ' +
      'C ' + c3x.toFixed(2) + ' ' + d.toFixed(2) + ', ' + c4x.toFixed(2) + ' 0, ' + rightEdge.toFixed(2) + ' 0 ' +
      'L ' + (w - r).toFixed(2) + ' 0 ' +
      'Q ' + w.toFixed(2) + ' 0, ' + w.toFixed(2) + ' ' + r.toFixed(2) + ' ' +
      'L ' + w.toFixed(2) + ' ' + (h - r).toFixed(2) + ' ' +
      'Q ' + w.toFixed(2) + ' ' + h.toFixed(2) + ', ' + (w - r).toFixed(2) + ' ' + h.toFixed(2) + ' ' +
      'L ' + r.toFixed(2) + ' ' + h.toFixed(2) + ' ' +
      'Q 0 ' + h.toFixed(2) + ', 0 ' + (h - r).toFixed(2) + ' ' +
      'L 0 ' + r.toFixed(2) + ' ' +
      'Q 0 0, ' + r.toFixed(2) + ' 0 Z'
    );
  }

  function buildGooNeckPath(bx, meltFactor) {
    var wSpan = 16 + meltFactor * 16;
    var neckTopY = -2;
    var neckBotY = 18;
    return (
      'M ' + (bx - wSpan).toFixed(2) + ' ' + neckBotY + ' ' +
      'Q ' + (bx - wSpan * 0.35).toFixed(2) + ' 6, ' + (bx - 12).toFixed(2) + ' ' + neckTopY + ' ' +
      'L ' + (bx + 12).toFixed(2) + ' ' + neckTopY + ' ' +
      'Q ' + (bx + wSpan * 0.35).toFixed(2) + ' 6, ' + (bx + wSpan).toFixed(2) + ' ' + neckBotY + ' Z'
    );
  }

  function resolveTabIdxFromStore() {
    var ui = S.getUI();
    if (ui.activeView === 'week') return 1;
    if (ui.activeView === 'focus') return 4;
    if (ui.activeView === 'todo') {
      if (ui.displayMode === 'board') return 3;
      return 2; // Pinboard / Daftar
    }
    return 0; // Kalender (Dashboard)
  }

  function applyTabAction(idx) {
    var tab = TABS[idx] || TABS[0];
    if (tab.id === 'dashboard') {
      S.navigate({ activeView: 'dashboard' });
    } else if (tab.id === 'week') {
      S.navigate({ activeView: 'week' });
    } else if (tab.id === 'pinboard') {
      S.navigate({ activeView: 'todo', displayMode: 'pinboard', due: 'all', projectId: null, areaId: null });
    } else if (tab.id === 'board') {
      S.navigate({ activeView: 'todo', displayMode: 'board', due: 'all', projectId: null, areaId: null });
    } else if (tab.id === 'focus') {
      S.navigate({ activeView: 'focus' });
    }
  }

  function measureGeometry() {
    if (!dom || !dom.dock) return false;
    var rect = dom.dock.getBoundingClientRect();
    if (rect.width <= 0) return false;
    state.width = rect.width;
    var centers = [];
    for (var i = 0; i < dom.buttons.length; i++) {
      var bRect = dom.buttons[i].getBoundingClientRect();
      centers.push((bRect.left - rect.left) + bRect.width / 2);
    }
    state.centers = centers;
    dom.svg.setAttribute('viewBox', '0 0 ' + rect.width.toFixed(1) + ' ' + BAR_HEIGHT);
    dom.svg.setAttribute('width', rect.width.toFixed(1));
    dom.svg.setAttribute('height', String(BAR_HEIGHT));
    if (dom.gooSvg) {
      dom.gooSvg.setAttribute('viewBox', '0 -28 ' + rect.width.toFixed(1) + ' ' + (BAR_HEIGHT + 28));
    }
    return true;
  }

  function paint() {
    if (!dom || !state.width) return;
    var bx = state.x;
    var speed = Math.abs(state.vx);
    var meltNorm = state.dragging ? 0.55 : clamp(speed / 900, 0, 1);

    // Pocket gently softens while dragging/gliding fast, then hugs deeply when settled
    var targetDepth = POCKET_DEPTH - meltNorm * 10;
    state.meltDepth += (targetDepth - state.meltDepth) * 0.28;

    var d = buildBarPath(state.width, BAR_HEIGHT, bx, state.meltDepth);
    dom.barPath.setAttribute('d', d);
    if (dom.clipPath) dom.clipPath.setAttribute('d', d);
    if (dom.barStroke) dom.barStroke.setAttribute('d', d);

    if (dom.gooNeck) {
      dom.gooNeck.setAttribute('d', buildGooNeckPath(bx, meltNorm));
      dom.gooNeck.style.opacity = meltNorm > 0.04 ? String(Math.min(0.9, meltNorm * 1.35)) : '0';
    }

    var rgb = sampleColorAtX(bx);
    var hoverIdx = nearestTabIdx(bx);
    var tab = TABS[hoverIdx] || TABS[0];

    // Bead rises smoothly slightly during melt/motion and glows with interpolated RGB
    var beadY = -18 + meltNorm * 5;
    var scaleX = 1 + meltNorm * 0.12;
    var scaleY = 1 - meltNorm * 0.07;

    dom.bead.style.transform =
      'translate3d(' + (bx - BEAD_R).toFixed(2) + 'px, ' + beadY.toFixed(2) + 'px, 0) ' +
      'scale(' + scaleX.toFixed(3) + ', ' + scaleY.toFixed(3) + ')';
    dom.bead.style.background =
      'radial-gradient(circle at 32% 24%, rgba(255,255,255,0.58) 0%, rgba(255,255,255,0.08) 44%, rgba(7,29,22,0.16) 100%), ' +
      rgbString(rgb);
    dom.bead.style.color = tab.fg;
    dom.bead.style.boxShadow =
      '0 10px 26px ' + rgbString(rgb, 0.48) + ', inset 0 1.5px 1.5px rgba(255,255,255,0.72), inset 0 -2px 4px rgba(7,29,22,0.22)';

    if (state.hoverIdx !== hoverIdx || !dom.beadIcon.innerHTML) {
      state.hoverIdx = hoverIdx;
      dom.beadIcon.innerHTML = U.ICONS[tab.icon] || '';
    }

    for (var i = 0; i < dom.buttons.length; i++) {
      var isCur = i === hoverIdx;
      dom.buttons[i].classList.toggle('is-active', isCur);
      dom.buttons[i].setAttribute('aria-current', isCur ? 'page' : 'false');
    }
  }

  function startLoop() {
    if (state.rafId) return;
    state.lastTs = 0;

    var tick = function (now) {
      if (!state.lastTs) state.lastTs = now;
      var dt = Math.min(0.04, Math.max(0.001, (now - state.lastTs) / 1000));
      state.lastTs = now;

      if (!state.dragging) {
        if (prefersReducedMotion()) {
          state.x = state.targetX;
          state.vx = 0;
        } else {
          // Crisp critically-slightly-underdamped spring
          var stiffness = 270;
          var damping = 24;
          var force = (state.targetX - state.x) * stiffness;
          var accel = force - state.vx * damping;
          state.vx += accel * dt;
          state.x += state.vx * dt;
        }
      }

      paint();

      var settled = !state.dragging &&
        Math.abs(state.targetX - state.x) < 0.15 &&
        Math.abs(state.vx) < 1.5 &&
        Math.abs(state.meltDepth - POCKET_DEPTH) < 0.2;

      if (settled) {
        state.x = state.targetX;
        state.vx = 0;
        state.meltDepth = POCKET_DEPTH;
        paint();
        state.rafId = null;
      } else {
        state.rafId = global.requestAnimationFrame(tick);
      }
    };

    state.rafId = global.requestAnimationFrame(tick);
  }

  function selectTab(idx, animate) {
    if (!measureGeometry()) return;
    var safeIdx = clamp(idx, 0, TABS.length - 1);
    state.activeIdx = safeIdx;
    state.targetX = state.centers[safeIdx] || 0;
    if (animate === false || prefersReducedMotion()) {
      state.x = state.targetX;
      state.vx = 0;
      state.meltDepth = POCKET_DEPTH;
      paint();
      return;
    }
    startLoop();
  }

  function syncFromStore(snap) {
    if (!dom) return;
    var idx = resolveTabIdxFromStore();
    if (!state.dragging) {
      selectTab(idx, snap !== true);
    }
  }

  function buildDOM() {
    var root = document.getElementById('meniscus-dock-root');
    if (!root) return null;

    var tabsHTML = TABS.map(function (t, i) {
      return (
        '<button type="button" class="meniscus-tab" data-meniscus-idx="' + i + '" aria-label="' + U.escapeHTML(t.label) + '">' +
        '<span class="meniscus-tab-icon">' + (U.ICONS[t.icon] || '') + '</span>' +
        '<span class="meniscus-tab-label">' + U.escapeHTML(t.label) + '</span>' +
        '</button>'
      );
    }).join('');

    root.innerHTML =
      '<div class="meniscus-dock" id="meniscus-dock" role="navigation" aria-label="Navigasi Cepat Meniscus">' +
      '<svg class="meniscus-goo-svg" aria-hidden="true">' +
      '<defs>' +
      '<filter id="meniscus-goo-filter">' +
      '<feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur" />' +
      '<feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -8" result="goo" />' +
      '<feComposite in="SourceGraphic" in2="goo" operator="atop" />' +
      '</filter>' +
      '</defs>' +
      '<g filter="url(#meniscus-goo-filter)">' +
      '<path class="meniscus-goo-neck"></path>' +
      '</g>' +
      '</svg>' +
      '<div class="meniscus-glass-backing" aria-hidden="true"></div>' +
      '<svg class="meniscus-bar-svg" aria-hidden="true">' +
      '<defs>' +
      '<clipPath id="meniscus-bar-clip" clipPathUnits="userSpaceOnUse">' +
      '<path class="meniscus-clip-path"></path>' +
      '</clipPath>' +
      '<linearGradient id="meniscus-rim-grad" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="rgba(214,247,232,0.52)" />' +
      '<stop offset="48%" stop-color="rgba(94,190,151,0.14)" />' +
      '<stop offset="100%" stop-color="rgba(214,247,232,0.22)" />' +
      '</linearGradient>' +
      '</defs>' +
      '<path class="meniscus-bar-fill"></path>' +
      '<path class="meniscus-bar-stroke"></path>' +
      '</svg>' +
      '<button type="button" class="meniscus-bead" id="meniscus-bead" aria-label="Geser untuk berpindah tampilan">' +
      '<span class="meniscus-bead-icon"></span>' +
      '</button>' +
      '<div class="meniscus-tabs">' + tabsHTML + '</div>' +
      '</div>';

    var dock = root.querySelector('#meniscus-dock');
    return {
      root: root,
      dock: dock,
      svg: root.querySelector('.meniscus-bar-svg'),
      gooSvg: root.querySelector('.meniscus-goo-svg'),
      gooNeck: root.querySelector('.meniscus-goo-neck'),
      barPath: root.querySelector('.meniscus-bar-fill'),
      clipPath: root.querySelector('.meniscus-clip-path'),
      barStroke: root.querySelector('.meniscus-bar-stroke'),
      bead: root.querySelector('#meniscus-bead'),
      beadIcon: root.querySelector('.meniscus-bead-icon'),
      buttons: Array.prototype.slice.call(root.querySelectorAll('.meniscus-tab'))
    };
  }

  function bindEvents() {
    if (!dom || !dom.dock) return;

    var lastPreviewIdx = -1;

    var finishDrag = function (clientX) {
      if (!state.dragging) return;
      state.dragging = false;
      dom.dock.classList.remove('is-dragging');
      var dockRect = dom.dock.getBoundingClientRect();
      var relX = clamp(clientX - dockRect.left, state.centers[0] || 0, state.centers[state.centers.length - 1] || state.width);
      var targetIdx = state.didDragMove ? nearestTabIdx(relX) : state.activeIdx;
      selectTab(targetIdx, true);
      applyTabAction(targetIdx);
      lastPreviewIdx = -1;
    };

    dom.bead.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      measureGeometry();
      state.dragging = true;
      state.didDragMove = false;
      state.dragStartX = e.clientX;
      state.dragStartBeadX = state.x;
      state.vx = 0;
      dom.dock.classList.add('is-dragging');
      if (dom.bead.setPointerCapture) {
        try { dom.bead.setPointerCapture(e.pointerId); } catch (err) {}
      }
      startLoop();
    });

    dom.dock.addEventListener('pointerdown', function (e) {
      if (e.target.closest('#meniscus-bead')) return;
      var btn = e.target.closest('.meniscus-tab');
      if (!btn) return;
      var idx = parseInt(btn.getAttribute('data-meniscus-idx'), 10);
      if (isNaN(idx)) return;
      measureGeometry();
      state.dragging = true;
      state.didDragMove = false;
      state.dragStartX = e.clientX;
      state.dragStartBeadX = state.x;
      state.targetX = state.centers[idx];
      state.activeIdx = idx;
      dom.dock.classList.add('is-dragging');
      if (dom.dock.setPointerCapture) {
        try { dom.dock.setPointerCapture(e.pointerId); } catch (err) {}
      }
      startLoop();
    });

    global.addEventListener('pointermove', function (e) {
      if (!state.dragging || !state.centers.length) return;
      var dx = e.clientX - state.dragStartX;
      if (Math.abs(dx) > 4) state.didDragMove = true;
      if (!state.didDragMove) return;

      var minX = state.centers[0];
      var maxX = state.centers[state.centers.length - 1];
      var nextX = clamp(state.dragStartBeadX + dx, minX, maxX);
      state.vx = (nextX - state.x) * 42;
      state.x = nextX;
      state.targetX = nextX;

      var nearIdx = nearestTabIdx(nextX);
      if (nearIdx !== lastPreviewIdx) {
        lastPreviewIdx = nearIdx;
        applyTabAction(nearIdx);
      }
      paint();
    });

    global.addEventListener('pointerup', function (e) {
      if (!state.dragging) return;
      finishDrag(e.clientX);
    });

    global.addEventListener('pointercancel', function (e) {
      if (!state.dragging) return;
      finishDrag(e.clientX);
    });

    global.addEventListener('resize', function () {
      syncFromStore(true);
    });
  }

  function init() {
    dom = buildDOM();
    if (!dom) return;
    bindEvents();
    syncFromStore(true);
  }

  Fanstodo.Meniscus = {
    init: init,
    syncFromStore: syncFromStore,
    selectTab: selectTab,
    getState: function () { return state; },
    TABS: TABS
  };
})(window);
