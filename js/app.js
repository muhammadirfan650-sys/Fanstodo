/* ==========================================================================
   Fanstodo Bootstrapper — Theme Management, Render Loop, Midnight Rollover
   ========================================================================== */
(function (global) {
  'use strict';

  var Fanstodo = (global.Fanstodo = global.Fanstodo || {});
  var U = Fanstodo.Utils;
  var S = Fanstodo.Store;
  var R = Fanstodo.Render;
  var D = Fanstodo.Detail;
  var I = Fanstodo.Interactions;

  var THEME_KEY = 'fanstodo_theme';
  var lastKnownToday = U.todayISO();

  function getStoredTheme() {
    try { return localStorage.getItem(THEME_KEY) || 'dark'; } catch (e) { return 'dark'; }
  }

  function getResolvedTheme(pref) {
    var mode = pref || getStoredTheme();
    if (mode === 'system') {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
    }
    return mode === 'dark' ? 'dark' : 'light';
  }

  function applyTheme() {
    var pref = getStoredTheme();
    var resolved = getResolvedTheme(pref);
    document.documentElement.setAttribute('data-theme', resolved);

    var metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolved === 'dark' ? '#071D16' : '#EBF9F2');
    }

    var btn = document.getElementById('theme-toggle-btn');
    if (btn) {
      btn.innerHTML = resolved === 'dark' ? U.ICONS.sun : U.ICONS.moon;
      btn.setAttribute('title', resolved === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap');
      btn.setAttribute('aria-label', resolved === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap');
    }
    var topThemeBtn = document.querySelector('[data-toggle-theme]');
    if (topThemeBtn) {
      topThemeBtn.innerHTML = resolved === 'dark' ? U.ICONS.sun : U.ICONS.moon;
    }
  }

  function setThemePreference(pref) {
    try { localStorage.setItem(THEME_KEY, pref); } catch (e) {}
    applyTheme();
  }

  function toggleQuickTheme() {
    var resolved = getResolvedTheme();
    setThemePreference(resolved === 'dark' ? 'light' : 'dark');
  }

  function renderAll(meta) {
    var source = (meta && meta.source) || '';

    // Keep sidebar counts & project progress rings live
    R.renderSidebar();
    if (Fanstodo.Meniscus) Fanstodo.Meniscus.syncFromStore();

    // Avoid re-rendering main view if editing project title/notes or Kanban column title inline
    var activeEl = document.activeElement;
    var editingProjectHeader = activeEl && (activeEl.id === 'project-title-edit' || activeEl.id === 'project-notes-edit');
    var editingKanbanCol = activeEl && activeEl.hasAttribute('data-rename-col');
    var typingKanbanSearch = source === 'kanban-search' && activeEl && activeEl.id === 'kanban-quick-search-input';
    var selStart = typingKanbanSearch ? activeEl.selectionStart : null;
    var selEnd = typingKanbanSearch ? activeEl.selectionEnd : null;

    if (!(source === 'update-project' && editingProjectHeader) && !(source === 'kanban-col-rename' && editingKanbanCol)) {
      R.renderMainView();
      if (typingKanbanSearch) {
        var nextSearch = document.getElementById('kanban-quick-search-input');
        if (nextSearch) {
          nextSearch.focus();
          if (selStart !== null && nextSearch.setSelectionRange) {
            try { nextSearch.setSelectionRange(selStart, selEnd); } catch (e) {}
          }
        }
      }
    }

    // Re-render detail panel (preserving focus when user is actively typing inside it)
    var forceDetail = source === 'select' ||
      source === 'detail-update' ||
      source === 'checklist' ||
      source === 'undo' ||
      source === 'import' ||
      source === 'completing-start' ||
      source === 'cancel-complete' ||
      source === 'complete-task' ||
      source === 'restore-task';
    D.renderDetail(forceDetail);
  }

  function startPeriodicWatchers() {
    // Live 1-second clock updater (DOM text-only update to avoid layout thrash)
    setInterval(function () {
      var clockEl = document.getElementById('live-clock-text');
      if (clockEl) {
        clockEl.textContent = U.formatLiveHeaderClock(new Date());
      }
    }, 1000);

    // Watch for midnight rollover & reminders every 30s
    setInterval(function () {
      var nowToday = U.todayISO();
      if (nowToday !== lastKnownToday) {
        lastKnownToday = nowToday;
        renderAll({ source: 'midnight-rollover' });
      }
      S.checkReminders();
    }, 30000);

    // Watch OS theme changes when preference is 'system'
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) {
        mq.addEventListener('change', applyTheme);
      }
    }

    // Re-sync detail backdrop when crossing tablet/desktop breakpoint
    window.addEventListener('resize', function () {
      var backdrop = document.getElementById('detail-backdrop');
      if (!backdrop) return;
      if (S.getUI().selectedTaskId && window.innerWidth <= 1024) {
        backdrop.classList.add('visible');
      } else {
        backdrop.classList.remove('visible');
      }
    });
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    var isHttp = window.location.protocol === 'https:' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1';
    if (!isHttp) return;
    var hadController = Boolean(navigator.serviceWorker.controller);
    var reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (hadController && !reloaded) {
        reloaded = true;
        window.location.reload();
      }
    });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(function () {});
  }

  function bootstrap() {
    S.load();
    applyTheme();

    var hash = (window.location.hash || '').replace('#', '').toLowerCase();
    var validHashes = ['dashboard', 'week', 'todo', 'focus'];
    if (validHashes.indexOf(hash) !== -1) {
      S.setActiveView(hash);
    }

    var themeBtn = document.getElementById('theme-toggle-btn');
    if (themeBtn) themeBtn.addEventListener('click', toggleQuickTheme);

    S.subscribe(renderAll);
    if (Fanstodo.Focus) {
      Fanstodo.Focus.subscribe(function () {
        var curView = S.getUI().activeView;
        if (curView === 'focus' || curView === 'dashboard') {
          R.renderMainView();
        }
      });
    }
    if (Fanstodo.Sheets) Fanstodo.Sheets.init();
    I.init();
    if (Fanstodo.Meniscus) Fanstodo.Meniscus.init();
    if (Fanstodo.Security) Fanstodo.Security.init();
    renderAll({ source: 'init' });
    startPeriodicWatchers();
    registerServiceWorker();
  }

  Fanstodo.App = {
    setThemePreference: setThemePreference,
    toggleQuickTheme: toggleQuickTheme
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(window);
