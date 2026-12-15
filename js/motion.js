/* ==========================================================================
   Fanstodo Elastic Pill Motion — Leading-Edge-First ClipPath Engine
   "the leading edge goes first, the trailing edge catches up"
   Includes atomic clipped text-mask mirror for zero-flicker high-contrast text.
   ========================================================================== */
(function (global) {
  'use strict';

  var Fanstodo = (global.Fanstodo = global.Fanstodo || {});
  var cache = {}; // hostKey -> { st, rect, targetId, rafId }

  function easePower3Out(t) {
    var inv = 1 - t;
    return 1 - inv * inv * inv;
  }

  function easePower3InOut(t) {
    return t < 0.5
      ? 4 * t * t * t
      : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function prefersReducedMotion() {
    return Boolean(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function clipString(st, radius) {
    return (
      'inset(' +
      Math.max(0, st.t).toFixed(2) + 'px ' +
      Math.max(0, st.r).toFixed(2) + 'px ' +
      Math.max(0, st.b).toFixed(2) + 'px ' +
      Math.max(0, st.l).toFixed(2) + 'px round ' +
      radius + 'px)'
    );
  }

  function getTargetId(el) {
    return (
      el.getAttribute('data-nav') ||
      el.getAttribute('data-smart-due') ||
      el.getAttribute('data-filter-project') ||
      el.getAttribute('data-filter-area') ||
      el.getAttribute('data-set-mode') ||
      el.getAttribute('data-quick-date-pill') ||
      el.getAttribute('data-filter-due') ||
      el.getAttribute('data-theme-choice') ||
      el.getAttribute('data-create-type') ||
      el.textContent.trim()
    );
  }

  function measureInset(host, btn) {
    var hostRect = host.getBoundingClientRect();
    var btnRect = btn.getBoundingClientRect();
    if (hostRect.width <= 0 || hostRect.height <= 0 || btnRect.width <= 0 || btnRect.height <= 0) {
      return null;
    }
    var pillW = Math.max(host.clientWidth, host.scrollWidth);
    var pillH = Math.max(host.clientHeight, host.scrollHeight);
    var t = (btnRect.top - hostRect.top - host.clientTop) + host.scrollTop;
    var l = (btnRect.left - hostRect.left - host.clientLeft) + host.scrollLeft;
    var b = pillH - (t + btnRect.height);
    var r = pillW - (l + btnRect.width);
    var radius = parseFloat(getComputedStyle(btn).borderTopLeftRadius) || 10;
    return {
      rect: { t: t, r: r, b: b, l: l },
      pillW: pillW,
      pillH: pillH,
      radius: radius
    };
  }

  function buildClippedMaskClone(host) {
    var hostCS = getComputedStyle(host);
    var cloneWrap = document.createElement('div');
    cloneWrap.className = 'motion-pill-mask-inner';
    cloneWrap.style.paddingTop = hostCS.paddingTop;
    cloneWrap.style.paddingRight = hostCS.paddingRight;
    cloneWrap.style.paddingBottom = hostCS.paddingBottom;
    cloneWrap.style.paddingLeft = hostCS.paddingLeft;
    cloneWrap.style.gap = hostCS.gap;
    cloneWrap.style.display = hostCS.display;
    cloneWrap.style.flexDirection = hostCS.flexDirection;
    cloneWrap.style.flexWrap = hostCS.flexWrap;
    cloneWrap.style.alignItems = hostCS.alignItems;

    for (var i = 0; i < host.children.length; i++) {
      var ch = host.children[i];
      if (ch.classList && ch.classList.contains('motion-pill')) continue;
      var cloned = ch.cloneNode(true);
      if (cloned.removeAttribute) {
        cloned.removeAttribute('id');
        cloned.removeAttribute('data-motion-host');
      }
      if (cloned.querySelectorAll) {
        cloned.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });
      }
      cloneWrap.appendChild(cloned);
    }
    return cloneWrap;
  }

  function ensurePill(host, pillW, pillH) {
    var pill = host.querySelector(':scope > .motion-pill');
    var needsMask = host.hasAttribute('data-motion-mask');
    if (!pill) {
      pill = document.createElement('div');
      pill.className = 'motion-pill' + (needsMask ? ' has-mask' : '');
      pill.setAttribute('aria-hidden', 'true');
      if (needsMask) {
        pill.appendChild(buildClippedMaskClone(host));
        host.appendChild(pill);
      } else {
        host.insertBefore(pill, host.firstChild);
      }
    } else if (needsMask) {
      pill.innerHTML = '';
      pill.appendChild(buildClippedMaskClone(host));
    }
    pill.style.width = pillW + 'px';
    pill.style.height = pillH + 'px';
    return pill;
  }

  function animateHost(host, forceSnap) {
    var hostKey = host.getAttribute('data-motion-host');
    if (!hostKey) return;

    var activeBtn = host.querySelector('.active');
    if (!activeBtn) {
      var oldPill = host.querySelector(':scope > .motion-pill');
      if (oldPill) oldPill.style.opacity = '0';
      return;
    }

    var m = measureInset(host, activeBtn);
    if (!m) return;

    var pill = ensurePill(host, m.pillW, m.pillH);
    pill.style.opacity = '1';

    var to = m.rect;
    var radius = m.radius;
    var targetId = getTargetId(activeBtn);
    var entry = cache[hostKey];

    if (!forceSnap && entry && entry.rafId && entry.targetId === targetId &&
        Math.abs(entry.rect.t - to.t) < 0.5 &&
        Math.abs(entry.rect.r - to.r) < 0.5 &&
        Math.abs(entry.rect.b - to.b) < 0.5 &&
        Math.abs(entry.rect.l - to.l) < 0.5) {
      if (entry.st) {
        var curCp = clipString(entry.st, radius);
        pill.style.clipPath = curCp;
        pill.style.webkitClipPath = curCp;
      }
      return;
    }

    if (entry && entry.rafId) {
      global.cancelAnimationFrame(entry.rafId);
      entry.rafId = null;
    }

    var prev = host.__st
      ? { t: host.__st.t, r: host.__st.r, b: host.__st.b, l: host.__st.l }
      : (entry && entry.st ? { t: entry.st.t, r: entry.st.r, b: entry.st.b, l: entry.st.l } : null);

    var sameTarget = entry && entry.targetId === targetId;
    var tinyDelta = prev &&
      Math.abs(to.t - prev.t) < 0.5 &&
      Math.abs(to.r - prev.r) < 0.5 &&
      Math.abs(to.b - prev.b) < 0.5 &&
      Math.abs(to.l - prev.l) < 0.5;

    if (forceSnap || !prev || (sameTarget && tinyDelta) || prefersReducedMotion()) {
      var snapped = { t: to.t, r: to.r, b: to.b, l: to.l };
      host.__st = snapped;
      cache[hostKey] = { st: snapped, rect: to, targetId: targetId, rafId: null };
      pill.style.clipPath = clipString(snapped, radius);
      pill.style.webkitClipPath = clipString(snapped, radius);
      return;
    }

    // Exact leading-edge-first / trailing-edge-catches-up logic from src/motion.ts
    var st = { t: prev.t, r: prev.r, b: prev.b, l: prev.l };
    var from = { t: prev.t, r: prev.r, b: prev.b, l: prev.l };
    host.__st = st;

    var vertical = Math.abs(to.t - prev.t) > Math.abs(to.l - prev.l);
    var fwd = vertical ? to.t > prev.t : to.l > prev.l;
    var lead = vertical ? (fwd ? 'b' : 't') : (fwd ? 'r' : 'l');
    var trail = vertical ? (fwd ? 't' : 'b') : (fwd ? 'l' : 'r');
    var cross0 = vertical ? 'l' : 't';
    var cross1 = vertical ? 'r' : 'b';

    var LEAD_MS = 360;
    var TRAIL_MS = 550;
    var CROSS_MS = 450;
    var nowFn = function () {
      return (global.performance && global.performance.now) ? global.performance.now() : Date.now();
    };
    var startTs = nowFn();

    var paint = function () {
      var cp = clipString(st, radius);
      pill.style.clipPath = cp;
      pill.style.webkitClipPath = cp;
    };

    paint();

    var step = function () {
      var elapsed = Math.max(0, nowFn() - startTs);

      var pLead = Math.min(1, elapsed / LEAD_MS);
      var pTrail = Math.min(1, elapsed / TRAIL_MS);
      var pCross = Math.min(1, elapsed / CROSS_MS);

      st[lead] = from[lead] + (to[lead] - from[lead]) * easePower3Out(pLead);
      st[trail] = from[trail] + (to[trail] - from[trail]) * easePower3InOut(pTrail);
      st[cross0] = from[cross0] + (to[cross0] - from[cross0]) * easePower3InOut(pCross);
      st[cross1] = from[cross1] + (to[cross1] - from[cross1]) * easePower3InOut(pCross);

      paint();

      if (elapsed < TRAIL_MS) {
        var nextId = global.requestAnimationFrame(step);
        cache[hostKey] = { st: st, rect: to, targetId: targetId, rafId: nextId };
      } else {
        st.t = to.t; st.r = to.r; st.b = to.b; st.l = to.l;
        paint();
        cache[hostKey] = { st: { t: to.t, r: to.r, b: to.b, l: to.l }, rect: to, targetId: targetId, rafId: null };
      }
    };

    var firstId = global.requestAnimationFrame(step);
    cache[hostKey] = { st: st, rect: to, targetId: targetId, rafId: firstId };
  }

  function syncAll(forceSnap) {
    var hosts = document.querySelectorAll('[data-motion-host]');
    for (var i = 0; i < hosts.length; i++) {
      animateHost(hosts[i], Boolean(forceSnap));
    }
  }

  var resizeTimer = null;
  global.addEventListener('resize', function () {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { syncAll(true); }, 90);
  });

  Fanstodo.Motion = {
    syncAll: syncAll
  };
})(window);
