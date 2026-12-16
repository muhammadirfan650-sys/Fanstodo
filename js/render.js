/* ==========================================================================
   Fanstodo Renderer — Pinvale × Midnight Emerald (Calendar, Week, Pinboard, Kanban, Focus)
   ========================================================================== */
(function (global) {
  'use strict';

  var Fanstodo = (global.Fanstodo = global.Fanstodo || {});
  var U = Fanstodo.Utils;
  var S = Fanstodo.Store;

  function getActiveViewTitle() {
    var ui = S.getUI();
    if (ui.activeView === 'week') return 'Minggu Ini';
    if (ui.activeView === 'focus') return 'Timer Fokus';
    if (ui.activeView === 'todo') {
      if (ui.filterProjectId) {
        var proj = S.getProject(ui.filterProjectId);
        if (proj) return proj.title;
      }
      if (ui.filterAreaId) {
        var area = S.getArea(ui.filterAreaId);
        if (area) return area.name;
      }
      if (ui.filterDue === 'today') return 'Hari Ini';
      if (ui.filterDue === 'upcoming') return 'Terjadwal';
      if (ui.filterDue === 'overdue') return 'Lewat Tenggat';
      if (ui.displayMode === 'board') return 'Papan Kanban';
      if (ui.displayMode === 'list') return 'Daftar Tugas';
      return 'Pinboard';
    }
    return 'Kalender';
  }

  /* Sticky note pastel tint mapper (harmonized with Midnight Emerald) */
  function getNoteVariant(task) {
    var labels = task && task.labels ? task.labels : [];
    if (labels.indexOf('high') !== -1 || labels.indexOf('bug') !== -1) return 'rose';
    if (labels.indexOf('waiting') !== -1) return 'cream';
    if (labels.indexOf('feat') !== -1 || labels.indexOf('design') !== -1) return 'sky';
    if (labels.indexOf('ready') !== -1 || labels.indexOf('personal') !== -1) return 'sage';
    if (task && task.pinned) return 'mint';
    var sum = 0;
    var id = String((task && task.id) || 'a');
    for (var i = 0; i < id.length; i++) sum += id.charCodeAt(i);
    var variants = ['mint', 'cream', 'sky', 'sage', 'rose'];
    return variants[sum % variants.length];
  }

  /* ---------------- Shared Pinvale Liquid Glass Top Bar ---------------- */
  function renderPinvaleTopNav() {
    var ui = S.getUI();
    var items = [
      { key: 'dashboard', label: 'Kalender', icon: U.ICONS.upcoming },
      { key: 'week',      label: 'Minggu',   icon: U.ICONS.week },
      { key: 'todo',      label: 'Pinboard', icon: U.ICONS.pinboard },
      { key: 'focus',     label: 'Fokus',    icon: U.ICONS.focus }
    ];
    return (
      '<nav class="pinvale-top-tabs" data-motion-host="pinvale-top" data-motion-mask="true" aria-label="Navigasi Pinvale">' +
      items.map(function (it) {
        var act = ui.activeView === it.key;
        return (
          '<button type="button" class="pinvale-top-tab' + (act ? ' active' : '') + '" data-nav="' + it.key + '"' +
          ' aria-current="' + (act ? 'page' : 'false') + '">' +
          it.icon + '<span>' + it.label + '</span></button>'
        );
      }).join('') +
      '</nav>'
    );
  }

  function renderPinvaleHeader(titleText, subtitleHTML, rightActionsHTML, isTodo) {
    var isDark = document.documentElement.getAttribute('data-theme') !== 'light';
    var sheetsSt = Fanstodo.Sheets ? Fanstodo.Sheets.getStatus() : null;
    var dotClass = sheetsSt && sheetsSt.connected ? (sheetsSt.state || 'synced') : 'disconnected';
    return (
      '<header class="ios-sticky-header pinvale-floating-header' + (isTodo ? ' is-todo-header' : '') + '">' +
      '<div class="ios-sticky-header-inner">' +
      '<div class="pinvale-header-left">' +
      '<button type="button" class="glass-icon-btn desktop-drawer-btn" data-open-drawer="true" title="Menu, Proyek &amp; Daftar Pintar" aria-label="Buka drawer navigasi">' +
      U.ICONS.menu +
      '</button>' +
      '<div class="ios-title-block">' +
      '<div class="pinvale-brand-title-row">' +
      '<span class="brand-logo-dot" aria-hidden="true">' + U.ICONS.check + '</span>' +
      '<h1 class="ios-large-title">' + U.escapeHTML(titleText) + '</h1>' +
      '</div>' +
      subtitleHTML +
      '</div>' +
      '</div>' +
      renderPinvaleTopNav() +
      '<div class="ios-header-actions">' +
      (rightActionsHTML || '') +
      '<div class="glass-util-group">' +
      '<button type="button" class="glass-icon-btn" data-open-search="true" title="Pencarian cepat (Ctrl K)" aria-label="Pencarian cepat">' + U.ICONS.search + '</button>' +
      '<button type="button" class="glass-icon-btn" data-toggle-theme="true" title="Ganti tema Terang / Gelap" aria-label="Ganti tema">' + (isDark ? U.ICONS.sun : U.ICONS.moon) + '</button>' +
      '<button type="button" class="glass-icon-btn has-sync-dot" data-open-settings="true" title="Pengaturan, Google Sheets &amp; Backup" aria-label="Pengaturan">' +
      U.ICONS.settings +
      '<span class="sheets-status-dot ' + dotClass + '" id="topbar-sync-dot"></span>' +
      '</button>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '</header>'
    );
  }

  /* ---------------- Translucent Sidebar (Smart Lists + Daftar Saya) ---------------- */
  function renderSidebar() {
    var navEl = document.getElementById('sidebar-nav');
    var mobileTitleEl = document.getElementById('mobile-header-title');
    if (!navEl) return;

    var ui = S.getUI();
    var counts = S.getCounts();
    var isDash = ui.activeView === 'dashboard';
    var isWeek = ui.activeView === 'week';
    var isFocus = ui.activeView === 'focus';
    var isPinboard = ui.activeView === 'todo' && ui.displayMode === 'pinboard' && !ui.filterProjectId && !ui.filterAreaId && ui.filterDue === 'all';
    var isKanban = ui.activeView === 'todo' && ui.displayMode === 'board' && !ui.filterProjectId && !ui.filterAreaId && ui.filterDue === 'all';
    var isListAll = ui.activeView === 'todo' && ui.displayMode === 'list' && !ui.filterProjectId && !ui.filterAreaId && ui.filterDue === 'all';

    if (mobileTitleEl) {
      mobileTitleEl.textContent = getActiveViewTitle();
    }

    var smartRow = function (attrs, label, iconHTML, badgeBg, count, active) {
      return (
        '<button type="button" class="nav-item' + (active ? ' active' : '') + '" ' + attrs +
        ' aria-current="' + (active ? 'page' : 'false') + '">' +
        '<span class="ios-circle-badge" style="background:' + badgeBg + '">' + iconHTML + '</span>' +
        '<span class="nav-item-label">' + U.escapeHTML(label) + '</span>' +
        (count !== null && count !== undefined ? '<span class="nav-item-count">' + count + '</span>' : '') +
        '</button>'
      );
    };

    var html = '<div class="nav-section-label">Ruang Kerja</div>';
    html += '<div class="nav-group">';
    html += smartRow('data-nav="dashboard"', 'Kalender', U.ICONS.upcoming, 'var(--emerald-600)', counts.today, isDash);
    html += smartRow('data-nav="week"', 'Minggu Ini', U.ICONS.week, '#0D9488', null, isWeek);
    html += smartRow('data-jump-todo="pinboard"', 'Pinboard', U.ICONS.pinboard, '#D97706', counts.totalActive, isPinboard);
    html += smartRow('data-jump-todo="board"', 'Papan Kanban', U.ICONS.boardMode, '#2E7D5B', counts.board, isKanban);
    html += smartRow('data-jump-todo="list"', 'Daftar Semua', U.ICONS.listMode, '#174D38', counts.totalActive, isListAll);
    html += smartRow('data-nav="focus"', 'Timer Fokus', U.ICONS.focus, '#0F766E', null, isFocus);
    html += '</div>';

    html += '<div class="nav-divider"></div>';
    html += '<div class="nav-section-label">Pintar</div>';
    html += '<div class="nav-group">';
    html += smartRow('data-smart-due="today"', 'Hari Ini', U.ICONS.today, 'var(--emerald-600)', counts.today, ui.activeView === 'todo' && !ui.filterProjectId && !ui.filterAreaId && ui.filterDue === 'today');
    html += smartRow('data-smart-due="upcoming"', 'Terjadwal', U.ICONS.upcoming, '#D97706', counts.upcoming, ui.activeView === 'todo' && !ui.filterProjectId && !ui.filterAreaId && ui.filterDue === 'upcoming');
    html += smartRow('data-smart-due="overdue"', 'Lewat Tenggat', U.ICONS.flag, '#E11D48', counts.overdue, ui.activeView === 'todo' && !ui.filterProjectId && !ui.filterAreaId && ui.filterDue === 'overdue');
    html += '</div>';

    var projects = S.getState().projects.filter(function (p) { return p.status === 'active'; })
      .sort(function (a, b) { return a.order - b.order; });
    var areas = S.getState().areas.slice().sort(function (a, b) { return a.order - b.order; });

    if (projects.length || areas.length) {
      html += '<div class="nav-divider"></div>';
      html += '<div class="nav-section-label">Daftar Saya</div>';
      html += '<div class="nav-group">';
      projects.forEach(function (p) {
        var prog = S.getProjectProgress(p.id);
        var activeProj = ui.activeView === 'todo' && ui.filterProjectId === p.id;
        html += smartRow(
          'data-filter-project="' + U.escapeHTML(p.id) + '"',
          p.title,
          U.ICONS.project,
          U.swatchCSS(p.color),
          prog.active,
          activeProj
        );
      });
      areas.forEach(function (a) {
        var areaCount = S.getState().tasks.filter(function (t) {
          return t.status === 'active' && t.areaId === a.id;
        }).length;
        var activeArea = ui.activeView === 'todo' && !ui.filterProjectId && ui.filterAreaId === a.id;
        html += smartRow(
          'data-filter-area="' + U.escapeHTML(a.id) + '"',
          a.name,
          U.ICONS.area,
          U.swatchCSS(a.color),
          areaCount,
          activeArea
        );
      });
      html += '</div>';
    }

    navEl.innerHTML = html;

    if (Fanstodo.Motion) Fanstodo.Motion.syncAll();
  }

  /* ---------------- Shared Toolbar: Pinboard | Papan | Daftar + Filter ---------------- */
  function renderViewToolbar(showModeSwitcher) {
    var ui = S.getUI();
    var mode = ui.displayMode || 'pinboard';
    var filterActive = ui.filterOpen || S.hasActiveFilters();

    var html = '<div class="view-toolbar">';
    if (showModeSwitcher) {
      html +=
        '<div class="mode-switcher" data-motion-host="todo-mode" role="tablist" aria-label="Mode tampilan Pinboard dan To Do">' +
        '<button type="button" class="mode-btn' + (mode === 'pinboard' ? ' active' : '') + '" data-set-mode="pinboard" role="tab" aria-selected="' + (mode === 'pinboard') + '">' +
        U.ICONS.pinboard + '<span>Pinboard</span></button>' +
        '<button type="button" class="mode-btn' + (mode === 'board' ? ' active' : '') + '" data-set-mode="board" role="tab" aria-selected="' + (mode === 'board') + '">' +
        U.ICONS.boardMode + '<span>Papan</span></button>' +
        '<button type="button" class="mode-btn' + (mode === 'list' ? ' active' : '') + '" data-set-mode="list" role="tab" aria-selected="' + (mode === 'list') + '">' +
        U.ICONS.listMode + '<span>Daftar</span></button>' +
        '</div>';
    }
    html +=
      '<button type="button" class="filter-toggle-btn' + (filterActive ? ' active' : '') + '" id="view-filter-toggle" title="Filter label &amp; tenggat">' +
      U.ICONS.filter + '<span>Filter</span></button>';
    html += '</div>';
    return html;
  }

  function renderFilterBar(rawViewTasks) {
    var ui = S.getUI();
    var isBoard = S.isBoardModeActive();
    var hasContext = Boolean(ui.filterProjectId || ui.filterAreaId);
    var showChips = ui.filterOpen || Boolean(ui.filterLabel || ui.filterDue !== 'all' || hasContext);
    if (!isBoard && !showChips && !(ui.kanbanQuery && ui.kanbanQuery.trim())) return '';

    var baseTasks = rawViewTasks || S.getRawTasksForView('todo');
    var dueCounts = S.getDueFilterCounts(baseTasks);
    var qVal = ui.kanbanQuery || '';

    var html = '<div class="kanban-controls-bar" aria-label="Pencarian cepat dan filter">';

    html += '<div class="kanban-search-row">';
    html +=
      '<div class="kanban-search-box">' +
      U.ICONS.search +
      '<input id="kanban-quick-search-input" type="search" class="kanban-search-input" value="' + U.escapeHTML(qVal) +
      '" placeholder="Cari judul, catatan, checklist, atau label..." autocomplete="off" aria-label="Pencarian cepat tugas" />' +
      (qVal ? '<button type="button" class="icon-btn" style="width:24px;height:24px" id="kanban-search-clear" aria-label="Bersihkan pencarian">' + U.ICONS.close + '</button>' : '') +
      '</div>';

    if (showChips) {
      var dueOpts = [
        { k: 'all', t: 'Semua', c: dueCounts.all },
        { k: 'overdue', t: 'Lewat Tenggat', c: dueCounts.overdue },
        { k: 'today', t: 'Hari Ini', c: dueCounts.today },
        { k: 'upcoming', t: 'Terjadwal', c: dueCounts.upcoming },
        { k: 'none', t: 'Tanpa Tenggat', c: dueCounts.none }
      ];
      html += '<div class="ios-due-pills" data-motion-host="due-filters">';
      dueOpts.forEach(function (o) {
        html +=
          '<button type="button" class="filter-chip' + (ui.filterDue === o.k ? ' active' : '') + '" data-filter-due="' + o.k + '">' +
          '<span>' + o.t + '</span><span class="filter-chip-count">' + o.c + '</span></button>';
      });
      html += '</div>';
    }
    if (S.hasActiveFilters()) {
      html += '<button type="button" class="btn-ghost" style="padding:4px 8px;font-size:12px" id="reset-filters-btn">Reset</button>';
    }
    html += '</div>';

    if (showChips) {
      html += '<div class="filter-bar" style="padding:0">';
      html += '<span class="filter-bar-label">Label:</span>';
      U.LABELS.forEach(function (l) {
        var active = ui.filterLabel === l.id;
        html +=
          '<button type="button" class="filter-chip' + (active ? ' active' : '') + '" data-filter-label="' + l.id + '">' +
          '<span class="meta-dot" style="background:' + l.fg + '"></span>' + U.escapeHTML(l.name) + '</button>';
      });
      html +=
        '<button type="button" class="filter-chip' + (ui.filterLabel === '__none__' ? ' active' : '') + '" data-filter-label="__none__">Tanpa Label</button>';
      html += '</div>';
    }
    html += '</div>';

    return html;
  }

  /* ---------------- Reusable Task Row ---------------- */
  function renderTaskRow(task, options) {
    var opts = options || {};
    var ui = S.getUI();
    var isCompleting = Boolean(ui.completingIds[task.id]);
    var isCompleted = task.status === 'completed';
    var isSelected = ui.selectedTaskId === task.id;
    var isFocused = ui.focusedTaskId === task.id;

    var project = task.projectId ? S.getProject(task.projectId) : null;
    var area = !project && task.areaId ? S.getArea(task.areaId) : null;
    var col = S.getKanbanList(task.kanbanListId);
    var deadlineInfo = !isCompleted ? U.formatDeadlineBadge(task.deadline) : null;

    var checkTotal = task.checklist.length;
    var checkDone = task.checklist.filter(function (c) { return c.done; }).length;

    var metaItems = [];

    (task.labels || []).forEach(function (lid) {
      var lbl = U.getLabel(lid);
      if (lbl) {
        metaItems.push('<span class="label-pill" style="background:' + lbl.bg + ';color:' + lbl.fg + '">' + U.escapeHTML(lbl.name) + '</span>');
      }
    });

    if (opts.showColBadge && col && !isCompleted) {
      metaItems.push('<span class="meta-chip">' + U.escapeHTML(col.title) + '</span>');
    }

    if (task.notes && task.notes.trim()) {
      metaItems.push('<span class="meta-chip" title="Memiliki catatan">' + U.ICONS.note + '</span>');
    }

    if (checkTotal > 0) {
      metaItems.push('<span class="meta-chip" title="Checklist">' + U.ICONS.checklist + ' ' + checkDone + '/' + checkTotal + '</span>');
    }

    if (task.reminderAt && !isCompleted) {
      metaItems.push('<span class="meta-chip" title="Pengingat">' + U.ICONS.bell + ' ' + U.escapeHTML(task.reminderAt) + '</span>');
    }

    if (task.recurrence && task.recurrence !== 'none' && !isCompleted) {
      metaItems.push('<span class="meta-chip" title="Tugas berulang">' + U.ICONS.repeat + ' ' + U.escapeHTML(U.getRecurrenceLabel(task.recurrence)) + '</span>');
    }

    if (!opts.hideContext) {
      if (project) {
        metaItems.push(
          '<span class="meta-chip"><span class="meta-dot" style="background:' +
          U.swatchCSS(project.color) + '"></span>' + U.escapeHTML(project.title) + '</span>'
        );
      } else if (area) {
        metaItems.push(
          '<span class="meta-chip"><span class="meta-dot" style="background:' +
          U.swatchCSS(area.color) + '"></span>' + U.escapeHTML(area.name) + '</span>'
        );
      }
    }

    if (deadlineInfo && !opts.hideDeadline) {
      metaItems.push(
        '<span class="meta-chip meta-deadline' + (deadlineInfo.urgent ? ' urgent' : '') + '">' +
        U.ICONS.flag + ' ' + U.escapeHTML(deadlineInfo.label) +
        '</span>'
      );
    }

    if (isCompleted && task.completedAt) {
      metaItems.push('<span class="meta-chip">Selesai ' + U.escapeHTML(U.formatCompletedTimestamp(task.completedAt)) + '</span>');
    }

    var isOverdue = !isCompleted && Boolean(deadlineInfo && deadlineInfo.status === 'overdue');
    var draggableAttr = opts.draggable ? ' draggable="true"' : '';
    var safeId = U.escapeHTML(task.id);
    var pinBtnHTML = opts.showPin && !isCompleted
      ? '<button type="button" class="task-pin-btn' + (task.pinned ? ' pinned' : '') +
        '" data-toggle-pin="' + safeId + '" title="' + (task.pinned ? 'Lepas semat prioritas' : 'Sematkan di atas') +
        '" aria-label="' + (task.pinned ? 'Lepas semat ' : 'Sematkan ') + U.escapeHTML(task.title) + '">' +
        U.ICONS.pin + '</button>'
      : '';

    return (
      '<div class="task-row' +
      (isSelected ? ' selected' : '') +
      (isFocused && !isSelected ? ' kbd-focused' : '') +
      (isCompleting ? ' completing' : '') +
      (isCompleted ? ' completed-row' : '') +
      (task.pinned && !isCompleted ? ' is-pinned' : '') +
      (isOverdue ? ' is-overdue' : '') +
      '" data-task-id="' + safeId + '"' + draggableAttr + '>' +
      (opts.draggable ? '<span class="drag-handle" aria-hidden="true">' + U.ICONS.grip + '</span>' : '') +
      '<button type="button" class="task-checkbox' +
      (isCompleting || isCompleted ? ' checked' : '') +
      (isCompleted ? ' logbook-check' : '') +
      '" data-toggle-task="' + safeId + '" aria-label="' +
      (isCompleted ? 'Batalkan selesai ' : 'Tandai selesai ') + U.escapeHTML(task.title) + '">' +
      U.ICONS.check +
      '</button>' +
      '<div class="task-body">' +
      '<div class="task-main-line">' +
      '<span class="task-title">' + U.escapeHTML(task.title) + '</span>' +
      pinBtnHTML +
      '</div>' +
      (metaItems.length ? '<div class="task-meta-sub">' + metaItems.join('') + '</div>' : '') +
      '</div>' +
      '</div>'
    );
  }

  /* ---------------- Sticky Note Card (Pinvale Pinboard & Tear Sheet) ---------------- */
  function renderStickyNote(task, options) {
    var opts = options || {};
    var ui = S.getUI();
    var isCompleting = Boolean(ui.completingIds[task.id]);
    var isCompleted = task.status === 'completed';
    var isSelected = ui.selectedTaskId === task.id;
    var variant = getNoteVariant(task);
    var safeId = U.escapeHTML(task.id);

    var project = task.projectId ? S.getProject(task.projectId) : null;
    var area = !project && task.areaId ? S.getArea(task.areaId) : null;
    var due = !isCompleted ? U.formatDeadlineBadge(task.deadline) : null;
    var chkTotal = task.checklist.length;
    var chkDone = task.checklist.filter(function (c) { return c.done; }).length;
    var pct = chkTotal > 0 ? Math.round((chkDone / chkTotal) * 100) : 0;

    var tags = [];
    if (due) {
      tags.push('<span class="sticky-meta-chip' + (due.urgent ? ' urgent' : '') + '">' + U.ICONS.flag + ' ' + U.escapeHTML(due.label) + '</span>');
    } else if (task.whenDate) {
      tags.push('<span class="sticky-meta-chip">' + U.escapeHTML(U.formatShortDate(task.whenDate)) + '</span>');
    }
    if (project) {
      tags.push('<span class="sticky-meta-chip"><span class="meta-dot" style="background:' + U.swatchCSS(project.color) + '"></span>' + U.escapeHTML(project.title) + '</span>');
    } else if (area) {
      tags.push('<span class="sticky-meta-chip"><span class="meta-dot" style="background:' + U.swatchCSS(area.color) + '"></span>' + U.escapeHTML(area.name) + '</span>');
    }
    if (chkTotal > 0) {
      tags.push('<span class="sticky-meta-chip">' + U.ICONS.checklist + ' ' + chkDone + '/' + chkTotal + '</span>');
    }

    return (
      '<article class="sticky-note note-' + variant +
      (isSelected ? ' selected' : '') +
      (isCompleting ? ' completing' : '') +
      (isCompleted ? ' completed-note' : '') +
      (task.pinned ? ' is-pinned' : '') +
      '" data-task-id="' + safeId + '"' + (opts.draggable ? ' draggable="true"' : '') + '>' +
      '<span class="sticky-pushpin' + (task.pinned ? ' is-pinned' : '') + '" aria-hidden="true">' +
      '<span class="pushpin-head"></span><span class="pushpin-needle"></span>' +
      '</span>' +
      '<div class="sticky-note-head">' +
      '<button type="button" class="task-checkbox sticky-check' +
      (isCompleting || isCompleted ? ' checked' : '') +
      '" data-toggle-task="' + safeId + '" aria-label="Selesaikan ' + U.escapeHTML(task.title) + '">' +
      U.ICONS.check +
      '</button>' +
      '<button type="button" class="sticky-pin-btn' + (task.pinned ? ' pinned' : '') + '" data-toggle-pin="' + safeId + '" title="' +
      (task.pinned ? 'Lepas semat' : 'Sematkan catatan') + '" aria-label="Sematkan">' + U.ICONS.pin + '</button>' +
      '</div>' +
      '<div class="sticky-note-title">' + U.escapeHTML(task.title) + '</div>' +
      (task.notes && task.notes.trim()
        ? '<p class="sticky-note-excerpt">' + U.escapeHTML(task.notes.trim().slice(0, 110)) + '</p>'
        : '') +
      (chkTotal > 0
        ? '<div class="sticky-note-prog"><span style="width:' + pct + '%"></span></div>'
        : '') +
      (tags.length ? '<div class="sticky-note-meta">' + tags.join('') + '</div>' : '') +
      '</article>'
    );
  }

  /* ---------------- Kanban Card & Board Renderer ---------------- */
  function getColumnAccentKey(col) {
    if (!col) return 'custom';
    if (col.isDone || col.id === 'col_done') return 'done';
    if (col.id === 'col_todo') return 'todo';
    if (col.id === 'col_prog') return 'prog';
    if (col.id === 'col_rev') return 'rev';
    var title = String(col.title || '').toLowerCase();
    if (title.indexOf('done') !== -1 || title.indexOf('selesai') !== -1) return 'done';
    if (title.indexOf('progress') !== -1 || title.indexOf('jalan') !== -1 || title.indexOf('kerja') !== -1) return 'prog';
    if (title.indexOf('review') !== -1 || title.indexOf('tinjau') !== -1) return 'rev';
    if (title.indexOf('to do') !== -1 || title.indexOf('backlog') !== -1) return 'todo';
    return 'custom';
  }

  function renderKanbanCard(task) {
    var ui = S.getUI();
    var isCompleting = Boolean(ui.completingIds[task.id]);
    var isCompleted = task.status === 'completed';
    var isSelected = ui.selectedTaskId === task.id;
    var isFocused = ui.focusedTaskId === task.id;
    var project = task.projectId ? S.getProject(task.projectId) : null;
    var area = !project && task.areaId ? S.getArea(task.areaId) : null;

    var labelsHTML = (task.labels || []).length
      ? '<div class="kanban-card-labels">' +
        task.labels.map(function (lid) {
          var l = U.getLabel(lid);
          if (!l) return '';
          return '<span class="label-pill" style="background:' + l.bg + ';color:' + l.fg + '">' + U.escapeHTML(l.name) + '</span>';
        }).join('') +
        '</div>'
      : '';

    var chkTotal = task.checklist.length;
    var chkDone = task.checklist.filter(function (c) { return c.done; }).length;
    var allDone = chkTotal > 0 && chkDone === chkTotal;
    var progressBar = chkTotal > 0
      ? '<div class="kanban-card-progress' + (allDone ? ' done' : '') + '"><span style="width:' + Math.round((chkDone / chkTotal) * 100) + '%"></span></div>'
      : '';

    var meta = [];
    var due = !isCompleted ? U.formatDeadlineBadge(task.deadline) : null;
    if (due) {
      var dueCls = due.status === 'overdue' ? ' overdue' : (due.status === 'today' ? ' due-today' : '');
      meta.push('<span class="kb-pill' + dueCls + '">' + U.ICONS.flag + ' ' + U.escapeHTML(due.label) + '</span>');
    } else if (task.whenDate && !isCompleted) {
      meta.push('<span class="kb-pill">' + U.escapeHTML(U.formatShortDate(task.whenDate)) + '</span>');
    }

    if (chkTotal > 0) {
      meta.push('<span class="kb-pill' + (allDone ? ' all-done' : '') + '">' + U.ICONS.checklist + ' ' + chkDone + '/' + chkTotal + '</span>');
    }

    if (project) {
      meta.push('<span class="kb-pill"><span class="meta-dot" style="background:' + U.swatchCSS(project.color) + '"></span>' + U.escapeHTML(project.title) + '</span>');
    } else if (area) {
      meta.push('<span class="kb-pill"><span class="meta-dot" style="background:' + U.swatchCSS(area.color) + '"></span>' + U.escapeHTML(area.name) + '</span>');
    }

    if (task.notes && task.notes.trim()) {
      meta.push('<span class="kb-pill" title="Memiliki catatan">' + U.ICONS.note + '</span>');
    }

    if (task.recurrence && task.recurrence !== 'none' && !isCompleted) {
      meta.push('<span class="kb-pill" title="Tugas berulang">' + U.ICONS.repeat + ' ' + U.escapeHTML(U.getRecurrenceLabel(task.recurrence)) + '</span>');
    }

    var isOverdue = !isCompleted && Boolean(due && due.status === 'overdue');
    var safeId = U.escapeHTML(task.id);
    var cols = S.getState().kanbanLists;
    var curColIdx = cols.findIndex(function (c) { return c.id === task.kanbanListId; });
    var prevCol = curColIdx > 0 ? cols[curColIdx - 1] : null;
    var nextCol = (curColIdx >= 0 && curColIdx < cols.length - 1) ? cols[curColIdx + 1] : null;

    var hoverArrowsHTML = cols.length > 1
      ? '<span class="kanban-card-hover-arrows">' +
        '<button type="button" class="kb-hover-arrow" data-quick-step-col="' + safeId + '" data-step-target="' + (prevCol ? U.escapeHTML(prevCol.id) : '') + '"' +
        (!prevCol ? ' disabled' : '') + ' title="Pindah ke kolom kiri" aria-label="Pindah ke kolom sebelumnya">' + U.ICONS.chevronLeft + '</button>' +
        '<button type="button" class="kb-hover-arrow" data-quick-step-col="' + safeId + '" data-step-target="' + (nextCol ? U.escapeHTML(nextCol.id) : '') + '"' +
        (!nextCol ? ' disabled' : '') + ' title="Pindah ke kolom kanan" aria-label="Pindah ke kolom berikutnya">' + U.ICONS.chevronRight + '</button>' +
        '</span>'
      : '';

    var quickMoveHTML = cols.length > 1
      ? '<div class="kanban-card-quickmove">' +
        '<button type="button" class="kb-move-arrow" data-quick-step-col="' + safeId + '" data-step-target="' + (prevCol ? U.escapeHTML(prevCol.id) : '') + '"' +
        (!prevCol ? ' disabled' : '') + ' title="Pindah ke kolom sebelumnya" aria-label="Pindah ke kolom sebelumnya">' + U.ICONS.chevronLeft + '</button>' +
        '<select class="kb-move-select" data-quick-move-col="' + safeId + '" aria-label="Pindah status kolom">' +
        cols.map(function (c) {
          return '<option value="' + U.escapeHTML(c.id) + '"' + (c.id === task.kanbanListId ? ' selected' : '') + '>' + U.escapeHTML(c.title) + '</option>';
        }).join('') +
        '</select>' +
        '<button type="button" class="kb-move-arrow" data-quick-step-col="' + safeId + '" data-step-target="' + (nextCol ? U.escapeHTML(nextCol.id) : '') + '"' +
        (!nextCol ? ' disabled' : '') + ' title="Pindah ke kolom berikutnya" aria-label="Pindah ke kolom berikutnya">' + U.ICONS.chevronRight + '</button>' +
        '</div>'
      : '';

    return (
      '<article class="kanban-card' +
      (isSelected ? ' selected' : '') +
      (isFocused && !isSelected ? ' kbd-focused' : '') +
      (isCompleted ? ' completed-card' : '') +
      (isCompleting ? ' completing' : '') +
      (isOverdue ? ' is-overdue' : '') +
      '" draggable="true" data-task-id="' + safeId + '" data-col-id="' + U.escapeHTML(task.kanbanListId) + '">' +
      labelsHTML +
      '<div class="kanban-card-top">' +
      '<button type="button" class="task-checkbox' +
      (isCompleting || isCompleted ? ' checked' : '') +
      (isCompleted ? ' logbook-check' : '') +
      '" style="width:20px;height:20px;margin-top:1px" data-toggle-task="' + safeId + '" aria-label="Tandai selesai">' +
      U.ICONS.check +
      '</button>' +
      '<span class="kanban-card-title">' + U.escapeHTML(task.title) + '</span>' +
      hoverArrowsHTML +
      '</div>' +
      (meta.length ? '<div class="kanban-card-meta">' + meta.join('') + '</div>' : '') +
      progressBar +
      quickMoveHTML +
      '</article>'
    );
  }

  function renderKanbanBoard(tasks, rawTasks) {
    var ui = S.getUI();
    var cols = S.getState().kanbanLists;
    var filtered = S.hasActiveFilters();

    var html = '';
    if (filtered && tasks.length === 0 && rawTasks.length > 0) {
      html +=
        '<div class="kanban-filter-empty">' +
        '<span>Tidak ada pengingat yang cocok dengan filter saat ini.</span>' +
        '<button type="button" class="pill-action" id="reset-filters-empty-btn">Reset Filter</button>' +
        '</div>';
    }

    html += '<div class="kanban-board" id="kanban-board" aria-label="Papan Kanban">';

    cols.forEach(function (col) {
      var colTasks = tasks.filter(function (t) { return t.kanbanListId === col.id; });
      var colTotal = rawTasks.filter(function (t) { return t.kanbanListId === col.id; }).length;
      var countText = filtered && colTasks.length !== colTotal
        ? colTasks.length + '/' + colTotal
        : String(colTasks.length);

      var safeColId = U.escapeHTML(col.id);
      html +=
        '<section class="kanban-col" data-kanban-col="' + safeColId + '" data-col-accent="' + getColumnAccentKey(col) + '">' +
        '<div class="kanban-col-header">' +
        '<button type="button" class="kanban-col-grip" draggable="true" data-col-grip="' + safeColId + '" title="Geser untuk urutkan kolom" aria-label="Urutkan kolom">' +
        U.ICONS.grip +
        '</button>' +
        '<input type="text" class="kanban-col-title" data-rename-col="' + safeColId + '" value="' + U.escapeHTML(col.title) + '" aria-label="Nama kolom" />' +
        '<span class="kanban-col-count">' + countText + '</span>' +
        '<button type="button" class="icon-btn danger" style="width:26px;height:26px" data-delete-col="' + safeColId + '" title="Hapus kolom" aria-label="Hapus kolom">' +
        U.ICONS.trash +
        '</button>' +
        '</div>' +
        '<div class="kanban-col-cards" data-col-cards="' + safeColId + '">' +
        (colTasks.length
          ? colTasks.map(renderKanbanCard).join('')
          : '<div class="kanban-empty-drop">' + (filtered && colTotal > 0 ? 'Tidak cocok filter' : 'Tarik kartu ke sini atau tambah baru') + '</div>') +
        '</div>' +
        '<div class="kanban-col-footer">' +
        '<form class="kanban-quick-form" data-kanban-add-col="' + safeColId + '" data-default-bucket="anytime">' +
        '<span style="color:var(--accent-today);display:inline-flex">' + U.ICONS.plus + '</span>' +
        '<input type="text" class="kanban-quick-input" placeholder="Pengingat Baru... (Enter)" autocomplete="off" />' +
        '</form>' +
        '</div>' +
        '</section>';
    });

    html += '<div class="kanban-add-col-wrap">';
    if (ui.addingKanbanCol) {
      html +=
        '<form id="new-kanban-col-form" class="kanban-add-col-form">' +
        '<input id="new-kanban-col-input" class="text-input" type="text" placeholder="Nama kolom baru..." autocomplete="off" required />' +
        '<div style="display:flex;gap:6px;justify-content:flex-end">' +
        '<button type="button" class="btn-ghost" id="cancel-kanban-col">Batal</button>' +
        '<button type="submit" class="btn-primary">Tambah</button>' +
        '</div></form>';
    } else {
      html += '<button type="button" id="show-add-kanban-col" class="kanban-add-col-btn">+ Tambah Kolom</button>';
    }
    html += '</div></div>';

    return html;
  }

  function renderQuickAddBottom(formId, inputId, placeholder, extraAttrs) {
    return (
      '<form class="ios-add-reminder-bar" id="' + formId + '" ' + (extraAttrs || '') + '>' +
      '<span class="ios-add-plus-circle" aria-hidden="true">' + U.ICONS.plus + '</span>' +
      '<input id="' + inputId + '" type="text" class="ios-add-reminder-input" placeholder="' +
      U.escapeHTML(placeholder || 'Pengingat Baru') + '" autocomplete="off" />' +
      '<button type="submit" class="ios-add-submit">Simpan</button>' +
      '</form>'
    );
  }

  function renderEmptyState(iconHTML, message) {
    return (
      '<div class="empty-state">' +
      '<div class="empty-state-icon" aria-hidden="true">' + iconHTML + '</div>' +
      '<p class="empty-state-text">' + U.escapeHTML(message) + '</p>' +
      '</div>'
    );
  }

  /* ---------------- 1. CALENDAR / DASHBOARD VIEW (Pinvale Desk Pad + Tear-Off Sheet + Right Today + Mini Focus) ---------------- */
  function resolveQuickTargetDate(ui, today) {
    if (ui.dashboardQuickPreset === 'today') return today;
    if (ui.dashboardQuickPreset === 'tomorrow') return U.addDaysISO(today, 1);
    if (ui.dashboardQuickPreset === 'nextweek') return U.addDaysISO(today, 7);
    return ui.selectedDate || today;
  }

  function renderSpiralRingsHTML(count) {
    var html = '<div class="pad-spiral-rings" aria-hidden="true">';
    for (var r = 0; r < (count || 9); r++) {
      html += '<span class="pad-ring"></span>';
    }
    html += '</div>';
    return html;
  }

  function renderTornEdgeSVG() {
    var pts = [];
    for (var x = 0; x <= 600; x += 15) {
      var y = (x / 15) % 2 === 0 ? 14 : 2;
      pts.push(x + ',' + y);
    }
    pts.push('600,18', '0,18');
    return (
      '<svg class="tear-edge-svg" viewBox="0 0 600 18" preserveAspectRatio="none" aria-hidden="true">' +
      '<polygon points="' + pts.join(' ') + '" fill="var(--bg-canvas)" />' +
      '</svg>'
    );
  }

  function renderDashboardView() {
    var ui = S.getUI();
    var today = U.todayISO();
    var counts = S.getCounts();
    var todayStats = S.getTodayCompletionStats();
    var liveClockStr = U.formatLiveHeaderClock(new Date());
    var activeTile = ui.dashboardFilter;
    var selectedDate = ui.selectedDate || today;
    var subMode = ui.calendarSubMode || 'month';

    var dashRightHTML =
      '<div class="ios-progress-pill" title="Persentase tugas harian tuntas (' + todayStats.done + '/' + todayStats.total + ')">' +
      U.progressRingSVG(todayStats.done, todayStats.total, 'var(--accent-logbook)', 18) +
      '<span class="tabular-nums">' + todayStats.pct + '%</span>' +
      '</div>' +
      '<button type="button" class="ios-primary-cta" data-hero-add="true">' +
      '<span class="ios-cta-plus" aria-hidden="true">' + U.ICONS.plus + '</span>' +
      '<span>Catatan</span>' +
      '</button>';

    var html = renderPinvaleHeader(
      'Fanstodo',
      '<div id="live-clock-text" class="ios-header-sub tabular-nums">' + U.escapeHTML(liveClockStr) + '</div>',
      dashRightHTML,
      false
    );

    html += '<div class="ios-page-body pinvale-stage-body">';

    // Left Column: Pinvale Desk Calendar Pad (Month Grid OR Day Tear-Off Sheet)
    var leftDeskHTML = '';
    if (subMode === 'sheet') {
      var parsedSel = U.parseISODate(selectedDate) || new Date();
      var dayTasks = S.getTasksForCalendarDate(selectedDate);
      var dayNameFull = U.DAY_FULL_ID[parsedSel.getDay()];
      var monthYearFull = U.MONTH_FULL_ID[parsedSel.getMonth()] + ' ' + parsedSel.getFullYear();

      leftDeskHTML =
        '<section class="tear-sheet-card" aria-label="Lembar Kalender Sobek">' +
        renderSpiralRingsHTML(10) +
        '<div class="tear-sheet-toolbar">' +
        '<button type="button" class="pad-mode-btn" data-cal-submode="month">' + U.ICONS.chevronLeft + ' <span>Bulan</span></button>' +
        '<div class="tear-sheet-nav">' +
        '<button type="button" class="calendar-nav-btn" data-tear-step="-1" aria-label="Hari sebelumnya">' + U.ICONS.chevronLeft + '</button>' +
        '<button type="button" class="calendar-today-btn" data-cal-today="true">Hari Ini</button>' +
        '<button type="button" class="calendar-nav-btn" data-tear-step="1" aria-label="Sobek ke hari berikutnya">' + U.ICONS.chevronRight + '</button>' +
        '</div>' +
        '</div>' +
        '<div class="tear-sheet-body">' +
        '<div class="tear-sheet-date-col">' +
        '<div class="tear-sheet-month">' + U.escapeHTML(monthYearFull) + '</div>' +
        '<div class="tear-sheet-daynum tabular-nums">' + parsedSel.getDate() + '</div>' +
        '<div class="tear-sheet-weekday">' + U.escapeHTML(dayNameFull) + '</div>' +
        '</div>' +
        '<div class="tear-sheet-notes-col">' +
        (dayTasks.length
          ? '<div class="tear-notes-grid">' +
            dayTasks.slice(0, 4).map(function (t) {
              return renderStickyNote(t, { draggable: false });
            }).join('') +
            '</div>'
          : '<div class="tear-sheet-empty">Belum ada sticky note ditempel untuk tanggal ini.<br/>Tambahkan tugas di panel sebelah kanan.</div>') +
        '</div>' +
        '</div>' +
        renderTornEdgeSVG() +
        '</section>';
    } else {
      var year = ui.calendarYear;
      var month = ui.calendarMonth;
      var monthMap = S.getTasksMapForMonth(year, month);
      var firstOfMonth = new Date(year, month, 1);
      var startOffset = (firstOfMonth.getDay() + 6) % 7;
      var gridStart = new Date(year, month, 1 - startOffset);
      var monthTitle = U.MONTH_FULL_ID[month] + ' ' + year;
      var weekdayLabels = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

      var cellsHTML = '';
      for (var i = 0; i < 42; i++) {
        var cellDate = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
        var iso = U.toISODate(cellDate);
        var isOutside = cellDate.getMonth() !== month;
        var isToday = iso === today;
        var isSelected = !activeTile && iso === selectedDate;
        var cellTasks = isOutside ? S.getTasksForCalendarDate(iso) : (monthMap[iso] || []);

        var dotsHTML = '';
        var miniNoteHTML = '';
        if (cellTasks.length) {
          cellTasks.slice(0, 4).forEach(function (t) {
            var isDone = t.status === 'completed';
            var isOverdue = !isDone && t.deadline && t.deadline < today;
            var cls = isDone ? ' done' : (isOverdue ? ' overdue' : '');
            dotsHTML += '<span class="calendar-ios-dot' + cls + '"></span>';
          });
          var firstActive = cellTasks.find(function (t) { return t.status === 'active'; }) || cellTasks[0];
          if (firstActive) {
            miniNoteHTML = '<span class="cal-mini-note note-' + getNoteVariant(firstActive) + '">' + U.escapeHTML(firstActive.title) + '</span>';
          }
        }

        cellsHTML +=
          '<button type="button" class="calendar-cell' +
          (isOutside ? ' outside' : '') +
          (isToday ? ' is-today' : '') +
          (isSelected ? ' selected' : '') +
          '" data-cal-select="' + iso + '" aria-label="Pilih tanggal ' + iso + ' (' + cellTasks.length + ' tugas)">' +
          '<span class="calendar-day-num">' + cellDate.getDate() + '</span>' +
          miniNoteHTML +
          '<span class="calendar-ios-dots" aria-hidden="true">' + dotsHTML + '</span>' +
          '</button>';
      }

      leftDeskHTML =
        '<section class="calendar-card desk-pad-card" aria-label="Kalender Bulanan Desk Pad">' +
        renderSpiralRingsHTML(11) +
        '<div class="calendar-header">' +
        '<div class="calendar-title-group">' +
        '<h2 class="calendar-month-title">' + U.escapeHTML(monthTitle) + '</h2>' +
        '<button type="button" class="pad-mode-btn" data-cal-submode="sheet" title="Tampilan lembar sobek harian">' +
        U.ICONS.tearSheet + '<span>Lembar Sobek</span></button>' +
        '</div>' +
        '<div class="calendar-nav">' +
        '<button type="button" class="calendar-nav-btn" data-cal-nav="-1" aria-label="Bulan sebelumnya">' + U.ICONS.chevronLeft + '</button>' +
        '<button type="button" class="calendar-today-btn" data-cal-today="true">Hari Ini</button>' +
        '<button type="button" class="calendar-nav-btn" data-cal-nav="1" aria-label="Bulan berikutnya">' + U.ICONS.chevronRight + '</button>' +
        '</div>' +
        '</div>' +
        '<div class="calendar-weekdays">' +
        weekdayLabels.map(function (w) { return '<div class="calendar-weekday">' + w + '</div>'; }).join('') +
        '</div>' +
        '<div class="calendar-days">' + cellsHTML + '</div>' +
        '</section>';
    }

    // Right Column: Today/Agenda Card + Mini Focus Card
    var panelTasks = S.getTasksForDashboardPanel();
    var panelTitle = U.formatTodayHeader(selectedDate);
    var parsedDayNum = (U.parseISODate(selectedDate) || new Date()).getDate();
    var panelSub = ((U.parseISODate(selectedDate) || new Date()).getFullYear()) + ' · ' + panelTasks.length + ' pengingat';
    var panelActionHTML = '';

    if (activeTile) {
      var filterTitles = {
        today: 'Hari Ini',
        upcoming: 'Terjadwal',
        all: 'Semua Aktif',
        overdue: 'Lewat Tenggat'
      };
      panelTitle = filterTitles[activeTile] || 'Pengingat';
      panelSub = panelTasks.length + ' pengingat aktif · filter Smart List';
      panelActionHTML =
        '<button type="button" class="ios-panel-clear-btn" data-dashboard-filter="' + activeTile + '">Kalender</button>';
    }

    var targetDate = resolveQuickTargetDate(ui, today);
    var preset = ui.dashboardQuickPreset || 'selected';
    var isTodayActive = preset === 'today' || (preset === 'selected' && targetDate === today);
    var isTomorrowActive = preset === 'tomorrow' || (preset === 'selected' && targetDate === U.addDaysISO(today, 1));
    var isNextWeekActive = preset === 'nextweek' || (preset === 'selected' && targetDate === U.addDaysISO(today, 7));

    var contextOptionsHTML = Fanstodo.Detail && Fanstodo.Detail.buildContextOptions
      ? Fanstodo.Detail.buildContextOptions(null, null)
      : '<option value="">Tanpa Proyek / Area</option>';

    var agendaHTML =
      '<div class="dashboard-right-stack">' +
      '<aside class="day-agenda-card" aria-label="Agenda dan filter tugas">' +
      '<div class="day-agenda-header">' +
      '<div class="day-agenda-title-wrap">' +
      (!activeTile ? '<span class="day-agenda-num-badge tabular-nums">' + parsedDayNum + '</span>' : '') +
      '<div>' +
      '<h2 class="day-agenda-title">' + U.escapeHTML(panelTitle) + '</h2>' +
      '<div class="day-agenda-sub">' + U.escapeHTML(panelSub) + '</div>' +
      '</div></div>' +
      panelActionHTML +
      '</div>' +
      '<div class="agenda-smart-strip" aria-label="Filter Pintar">' +
      '<button type="button" class="agenda-smart-pill' + (activeTile === 'today' ? ' active' : '') + '" data-dashboard-filter="today">Hari Ini <span class="tabular-nums">' + counts.today + '</span></button>' +
      '<button type="button" class="agenda-smart-pill' + (activeTile === 'upcoming' ? ' active' : '') + '" data-dashboard-filter="upcoming">Terjadwal <span class="tabular-nums">' + counts.upcoming + '</span></button>' +
      '<button type="button" class="agenda-smart-pill' + (activeTile === 'all' ? ' active' : '') + '" data-dashboard-filter="all">Semua <span class="tabular-nums">' + counts.totalActive + '</span></button>' +
      '<button type="button" class="agenda-smart-pill warn' + (activeTile === 'overdue' ? ' active' : '') + '" data-dashboard-filter="overdue">Lewat <span class="tabular-nums">' + counts.overdue + '</span></button>' +
      '</div>';

    if (panelTasks.length === 0) {
      agendaHTML += '<div class="day-agenda-empty">Tidak ada pengingat pada tampilan ini.</div>';
    } else {
      agendaHTML += '<div class="task-list ios-grouped-rows">';
      panelTasks.forEach(function (t) {
        agendaHTML += renderTaskRow(t, { draggable: false, showColBadge: true, hideDeadline: !activeTile, showPin: true });
      });
      agendaHTML += '</div>';
    }

    agendaHTML += renderQuickAddBottom(
      'calendar-day-add-form',
      'calendar-day-add-input',
      '+ Tambah tugas di ' + U.formatShortDate(targetDate) + '...',
      'data-target-date="' + targetDate + '"'
    );

    agendaHTML +=
      '<div class="ios-quick-toolbar" aria-label="Toolbar cepat jadwal dan proyek">' +
      '<div class="ios-quick-pills" data-motion-host="dash-quick-pills" data-motion-mask="true">' +
      '<button type="button" class="ios-quick-pill' + (isTodayActive ? ' active' : '') + '" data-quick-date-pill="today">Hari Ini</button>' +
      '<button type="button" class="ios-quick-pill' + (isTomorrowActive ? ' active' : '') + '" data-quick-date-pill="tomorrow">Besok</button>' +
      '<button type="button" class="ios-quick-pill' + (isNextWeekActive ? ' active' : '') + '" data-quick-date-pill="nextweek">Minggu Depan</button>' +
      '</div>' +
      '<select id="dashboard-quick-context" class="ios-quick-select" aria-label="Pilih Proyek atau Area">' +
      contextOptionsHTML +
      '</select>' +
      '</div>';

    agendaHTML += '</aside>';

    // Mini Focus Card matching bottom-right Pinvale layout
    var focusSt = Fanstodo.Focus ? Fanstodo.Focus.getState() : { remainingSec: 1500, durationSec: 1500, running: false };
    var focusClock = Fanstodo.Focus ? Fanstodo.Focus.formatClock(focusSt.remainingSec) : '25:00';
    agendaHTML +=
      '<section class="mini-focus-card" aria-label="Ringkasan Sesi Fokus">' +
      '<div class="mini-focus-info">' +
      '<span class="mini-focus-label" id="mini-focus-status">' + (focusSt.running ? 'Sesi berjalan' : 'Sesi fokus') + '</span>' +
      '<strong class="mini-focus-time tabular-nums" id="mini-focus-time">' + focusClock + '</strong>' +
      '</div>' +
      '<div class="mini-focus-actions">' +
      '<button type="button" class="mini-focus-open-btn" data-nav="focus">Buka Timer</button>' +
      '<button type="button" class="mini-focus-play-btn' + (focusSt.running ? ' running' : '') + '" data-focus-toggle="true" aria-label="' + (focusSt.running ? 'Jeda timer' : 'Mulai timer') + '">' +
      (focusSt.running ? U.ICONS.pause : U.ICONS.play) +
      '</button>' +
      '</div>' +
      '</section>';

    agendaHTML += '</div>'; // close .dashboard-right-stack

    html += '<div class="dashboard-calendar-grid">' + leftDeskHTML + agendaHTML + '</div>';
    html += '</div>'; // close .ios-page-body
    return html;
  }

  /* ---------------- 2. WEEK PLANNER VIEW (Pinvale 2-Page Spiral Notebook) ---------------- */
  function renderWeekDayRow(dayObj, tasks, today) {
    var isToday = dayObj.iso === today;
    var itemsHTML = tasks.length
      ? tasks.map(function (t) {
          var isDone = t.status === 'completed';
          var safeId = U.escapeHTML(t.id);
          return (
            '<div class="week-task-item' + (isDone ? ' is-done' : '') + '" data-task-id="' + safeId + '">' +
            '<button type="button" class="task-checkbox week-check' + (isDone ? ' checked' : '') +
            '" data-toggle-task="' + safeId + '" aria-label="Selesaikan ' + U.escapeHTML(t.title) + '">' + U.ICONS.check + '</button>' +
            '<span class="week-task-title">' + U.escapeHTML(t.title) + '</span>' +
            (t.pinned ? '<span class="week-pin-dot" title="Diprioritaskan">' + U.ICONS.pin + '</span>' : '') +
            '</div>'
          );
        }).join('')
      : '<div class="week-empty-line">Tidak ada jadwal</div>';

    return (
      '<div class="week-day-row' + (isToday ? ' is-today' : '') + '" data-drop-date="' + dayObj.iso + '">' +
      '<div class="week-day-margin">' +
      '<span class="week-day-num tabular-nums">' + dayObj.dateNum + '</span>' +
      '<span class="week-day-name">' + U.escapeHTML(dayObj.dayShort) + '</span>' +
      '</div>' +
      '<div class="week-day-lines">' +
      itemsHTML +
      '<form class="week-inline-add" data-week-add-form="' + dayObj.iso + '">' +
      '<input type="text" class="week-inline-input" placeholder="+ Tambah di ' + U.escapeHTML(dayObj.dayShort) + '..." autocomplete="off" />' +
      '</form>' +
      '</div>' +
      '</div>'
    );
  }

  function renderWeekView() {
    var ui = S.getUI();
    var today = U.todayISO();
    var days = U.getWeekRangeDates(ui.weekOffset || 0);
    var first = days[0];
    var last = days[6];
    var rangeLabel = first.monthFull === last.monthFull
      ? first.dateNum + ' – ' + last.dateNum + ' ' + first.monthFull + ' ' + first.year
      : first.dateNum + ' ' + first.monthShort + ' – ' + last.dateNum + ' ' + last.monthShort + ' ' + last.year;

    var weekTotal = 0;
    var weekDone = 0;
    var dayBuckets = days.map(function (d) {
      var list = S.getTasksForCalendarDate(d.iso);
      weekTotal += list.length;
      weekDone += list.filter(function (t) { return t.status === 'completed'; }).length;
      return { day: d, tasks: list };
    });
    var weekPct = weekTotal > 0 ? Math.round((weekDone / weekTotal) * 100) : 0;

    var weekNavHTML =
      '<div class="calendar-nav">' +
      '<button type="button" class="calendar-nav-btn" data-week-nav="-1" aria-label="Minggu sebelumnya">' + U.ICONS.chevronLeft + '</button>' +
      '<button type="button" class="calendar-today-btn" data-week-nav="0">Minggu Ini</button>' +
      '<button type="button" class="calendar-nav-btn" data-week-nav="1" aria-label="Minggu berikutnya">' + U.ICONS.chevronRight + '</button>' +
      '</div>';

    var html = renderPinvaleHeader(
      'Perencana Mingguan',
      '<div class="ios-header-sub tabular-nums">' + U.escapeHTML(rangeLabel) + '</div>',
      weekNavHTML,
      false
    );

    html += '<div class="ios-page-body pinvale-stage-body">';
    html += '<div class="week-notebook">';

    // Left page (Mon, Tue, Wed)
    html += '<section class="week-page week-page-left" aria-label="Senin sampai Rabu">';
    for (var i = 0; i < 3; i++) {
      html += renderWeekDayRow(dayBuckets[i].day, dayBuckets[i].tasks, today);
    }
    html += '</section>';

    // Center spiral rings
    html += '<div class="week-spine" aria-hidden="true">';
    for (var s = 0; s < 14; s++) html += '<span class="week-spine-coil"></span>';
    html += '</div>';

    // Right page (Thu, Fri, Sat, Sun + Weekly progress)
    html += '<section class="week-page week-page-right" aria-label="Kamis sampai Minggu">';
    for (var j = 3; j < 7; j++) {
      html += renderWeekDayRow(dayBuckets[j].day, dayBuckets[j].tasks, today);
    }
    html +=
      '<div class="week-progress-footer">' +
      '<div class="week-progress-meta">' +
      '<span>Progres Mingguan</span>' +
      '<strong class="tabular-nums">' + weekDone + '/' + weekTotal + ' tuntas (' + weekPct + '%)</strong>' +
      '</div>' +
      '<div class="week-progress-track"><span style="width:' + weekPct + '%"></span></div>' +
      '</div>';
    html += '</section>';

    html += '</div></div>';
    return html;
  }

  /* ---------------- 3. PINBOARD & TO DO VIEW (Sticky Notes | Papan Kanban | Daftar) ---------------- */
  function renderPinboardGrid(activeTasks, completedTasks) {
    var html =
      '<section class="pinboard-surface" aria-label="Papan Tempel Catatan">' +
      '<form id="pinboard-quick-form" class="pinboard-quick-form">' +
      '<span class="pinboard-quick-icon" aria-hidden="true">' + U.ICONS.plus + '</span>' +
      '<input id="pinboard-quick-input" type="text" class="pinboard-quick-input" placeholder="Tempel sticky note baru... (Tekan Enter)" autocomplete="off" />' +
      '<button type="submit" class="btn-primary">Tempel</button>' +
      '</form>';

    if (activeTasks.length === 0) {
      html += renderEmptyState(U.ICONS.pinboard, 'Pinboard masih bersih. Tempel catatan atau tugas di atas.');
    } else {
      html += '<div class="pinboard-grid" id="pinboard-grid">';
      activeTasks.forEach(function (t) {
        html += renderStickyNote(t, { draggable: true });
      });
      html += '</div>';
    }

    if (completedTasks.length > 0) {
      html +=
        '<details class="pinboard-completed-drawer">' +
        '<summary>Arsip Selesai (' + completedTasks.length + ')</summary>' +
        '<div class="pinboard-grid is-completed">' +
        completedTasks.slice(0, 12).map(function (t) {
          return renderStickyNote(t, { draggable: false });
        }).join('') +
        '</div></details>';
    }

    html += '</section>';
    return html;
  }

  function renderTodoView() {
    var ui = S.getUI();
    var mode = ui.displayMode || 'pinboard';
    var isBoard = S.isBoardModeActive();
    var rawAll = S.getRawTasksForView('todo');
    var filteredAll = S.getTasksForTodo(true);
    var activeTasks = filteredAll.filter(function (t) { return t.status === 'active'; });
    var completedTasks = filteredAll.filter(function (t) { return t.status === 'completed'; });
    var titleText = getActiveViewTitle();

    var subtitle = isBoard
      ? activeTasks.length + ' kartu aktif · seret antar kolom'
      : (mode === 'pinboard'
          ? activeTasks.length + ' catatan ditempel · seret atau klik detail'
          : activeTasks.length + ' pengingat aktif · ' + completedTasks.length + ' selesai');

    var html = renderPinvaleHeader(
      titleText,
      '<div class="ios-header-sub">' + U.escapeHTML(subtitle) + '</div>',
      renderViewToolbar(true),
      true
    );

    html += '<div class="ios-page-body pinvale-stage-body">';
    html += renderFilterBar(rawAll);

    if (isBoard) {
      html += renderKanbanBoard(filteredAll, rawAll);
      html += '</div>';
      return html;
    }

    if (mode === 'pinboard') {
      html += renderPinboardGrid(activeTasks, completedTasks);
      html += '</div>';
      return html;
    }

    // List Mode
    var ctxAttrs = 'data-default-bucket="' + (ui.filterDue === 'today' ? 'scheduled' : 'anytime') + '"' +
      (ui.filterDue === 'today' ? ' data-default-when="' + U.todayISO() + '"' : '') +
      (ui.filterProjectId ? ' data-default-project="' + U.escapeHTML(ui.filterProjectId) + '"' : '') +
      (ui.filterAreaId ? ' data-default-area="' + U.escapeHTML(ui.filterAreaId) + '"' : '');

    html += '<section class="ios-grouped-card">';
    if (activeTasks.length === 0) {
      if (S.hasActiveFilters() && rawAll.length > 0 && completedTasks.length === 0) {
        html +=
          '<div class="kanban-filter-empty" style="margin:12px">' +
          '<span>Tidak ada pengingat yang cocok dengan filter saat ini.</span>' +
          '<button type="button" class="pill-action" id="reset-filters-empty-btn">Reset Filter</button>' +
          '</div>';
      } else if (completedTasks.length === 0) {
        html += renderEmptyState(U.ICONS.today, 'Belum ada pengingat. Ketik di bawah untuk menambahkan.');
      }
    } else {
      html += '<div class="task-list ios-grouped-rows">';
      activeTasks.forEach(function (t) {
        html += renderTaskRow(t, { draggable: true, showColBadge: true, showPin: true });
      });
      html += '</div>';
    }
    html += renderQuickAddBottom('inline-quick-add-form', 'inline-quick-add-input', '+ Pengingat Baru... (Tekan Enter)', ctxAttrs);
    html += '</section>';

    if (completedTasks.length > 0) {
      html +=
        '<section class="task-section" style="margin-top:20px">' +
        '<div class="section-header" style="padding:0 4px 8px">' +
        '<span class="section-title">' + U.ICONS.logbook + ' Selesai</span>' +
        '<span class="section-count">' + completedTasks.length + '</span>' +
        '</div>' +
        '<div class="ios-grouped-card"><div class="task-list ios-grouped-rows">';
      completedTasks.forEach(function (t) {
        html += renderTaskRow(t, { draggable: false });
      });
      html += '</div></div></section>';
    }

    html += '</div>';
    return html;
  }

  /* ---------------- 4. FOCUS TIMER VIEW (Pinvale Mechanical Dial) ---------------- */
  function renderFocusView() {
    var st = Fanstodo.Focus
      ? Fanstodo.Focus.getState()
      : { durationSec: 1500, remainingSec: 1500, running: false, linkedTaskId: '', sessions: [] };
    var clockStr = Fanstodo.Focus ? Fanstodo.Focus.formatClock(st.remainingSec) : '25:00';
    var deg = Math.max(0, Math.min(360, (st.remainingSec / 3600) * 360));
    var currentMins = Math.round(st.durationSec / 60);

    var activeTasks = S.getState().tasks.filter(function (t) { return t.status === 'active'; });
    var taskOpts = '<option value="">Sesi Fokus Bebas (tanpa tugas)</option>' +
      activeTasks.map(function (t) {
        return '<option value="' + U.escapeHTML(t.id) + '"' + (st.linkedTaskId === t.id ? ' selected' : '') + '>' + U.escapeHTML(t.title) + '</option>';
      }).join('');

    var ticksHTML = '';
    for (var i = 0; i < 60; i++) {
      var isMajor = i % 5 === 0;
      var angle = i * 6;
      ticksHTML += '<span class="dial-tick' + (isMajor ? ' major' : '') + '" style="transform:rotate(' + angle + 'deg)"></span>';
    }
    var numsHTML = '';
    for (var n = 0; n < 12; n++) {
      var val = n * 5;
      var rad = (n * 30 - 90) * (Math.PI / 180);
      var rx = 50 + Math.cos(rad) * 39;
      var ry = 50 + Math.sin(rad) * 39;
      numsHTML += '<span class="dial-num tabular-nums" style="left:' + rx.toFixed(1) + '%;top:' + ry.toFixed(1) + '%">' + val + '</span>';
    }

    var sessionsHTML = st.sessions.length
      ? st.sessions.slice(0, 5).map(function (ses) {
          return (
            '<div class="focus-session-row">' +
            '<span class="focus-session-title">' + U.escapeHTML(ses.taskTitle) + '</span>' +
            '<span class="focus-session-mins tabular-nums">' + ses.minutes + ' mnt</span>' +
            '</div>'
          );
        }).join('')
      : '<div class="focus-sessions-empty">Belum ada sesi fokus terekam.</div>';

    var html = renderPinvaleHeader(
      'Timer Fokus',
      '<div class="ios-header-sub">Putar atau pilih durasi untuk sesi fokus mendalam</div>',
      '',
      false
    );

    html += '<div class="ios-page-body pinvale-stage-body">';
    html += '<div class="focus-stage">';

    // Left Mechanical Dial
    html +=
      '<section class="focus-dial-card" aria-label="Dial Timer Mekanis">' +
      '<div class="focus-dial" id="focus-dial-ring" role="slider" aria-label="Atur durasi fokus (menit)" aria-valuemin="1" aria-valuemax="60" aria-valuenow="' + currentMins + '">' +
      '<div class="focus-dial-wedge" id="focus-dial-wedge" style="background:conic-gradient(var(--accent-today) 0deg ' + deg.toFixed(1) + 'deg, transparent ' + deg.toFixed(1) + 'deg 360deg)"></div>' +
      '<div class="focus-dial-ticks">' + ticksHTML + '</div>' +
      '<div class="focus-dial-nums">' + numsHTML + '</div>' +
      '<div class="focus-dial-knob" id="focus-dial-knob" style="transform:rotate(' + deg.toFixed(1) + 'deg)">' +
      '<span class="focus-knob-bar"></span>' +
      '</div>' +
      '</div>' +
      '<div class="focus-dial-hint">Klik tepi dial untuk memilih 1–60 menit</div>' +
      '</section>';

    // Right Focus Control Panel
    html +=
      '<section class="focus-control-card" aria-label="Kontrol Sesi Fokus">' +
      '<div class="focus-card-top">' +
      '<span class="focus-status-badge' + (st.running ? ' running' : '') + '">' + (st.running ? 'Sedang Fokus' : 'Siap Fokus') + '</span>' +
      '<div class="focus-presets" data-motion-host="focus-presets">' +
      [15, 25, 45, 60].map(function (m) {
        return '<button type="button" class="focus-preset-btn' + (currentMins === m ? ' active' : '') + '" data-focus-mins="' + m + '">' + m + 'm</button>';
      }).join('') +
      '</div>' +
      '</div>' +
      '<div class="focus-readout tabular-nums" id="focus-readout">' + clockStr + '</div>' +
      '<div class="focus-working-on">' +
      '<label for="focus-task-select" class="form-label">Sedang mengerjakan</label>' +
      '<select id="focus-task-select" class="text-input">' + taskOpts + '</select>' +
      '</div>' +
      '<div class="focus-btn-row">' +
      '<button type="button" class="btn-primary focus-main-btn" data-focus-toggle="true">' +
      (st.running ? U.ICONS.pause + '<span>Jeda</span>' : U.ICONS.play + '<span>Mulai Fokus</span>') +
      '</button>' +
      '<button type="button" class="btn-secondary" data-focus-reset="true">' + U.ICONS.reset + '<span>Reset</span></button>' +
      (st.linkedTaskId ? '<button type="button" class="btn-secondary" data-focus-complete-task="true">' + U.ICONS.logbook + '<span>Selesai</span></button>' : '') +
      '</div>' +
      '<div class="focus-recent-box">' +
      '<div class="focus-recent-title">Sesi Terbaru</div>' +
      sessionsHTML +
      '</div>' +
      '</section>';

    html += '</div></div>';
    return html;
  }

  function renderMainView() {
    var canvas = document.getElementById('main-canvas');
    var container = document.getElementById('main-container');
    if (!container) return;

    var prevBoard = document.getElementById('kanban-board');
    var prevScrollLeft = prevBoard ? prevBoard.scrollLeft : 0;

    var isBoard = S.isBoardModeActive();
    if (canvas) {
      canvas.classList.toggle('board-mode', isBoard);
    }

    var view = S.getUI().activeView;
    var html;
    if (view === 'week') html = renderWeekView();
    else if (view === 'focus') html = renderFocusView();
    else if (view === 'todo') html = renderTodoView();
    else html = renderDashboardView();

    container.innerHTML = html;

    var nextBoard = document.getElementById('kanban-board');
    if (nextBoard) {
      nextBoard.scrollLeft = prevScrollLeft;
    }
    if (S.getUI().addingKanbanCol) {
      var colInp = document.getElementById('new-kanban-col-input');
      if (colInp) colInp.focus();
    }
    if (Fanstodo.Motion) Fanstodo.Motion.syncAll();
    if (Fanstodo.Focus) Fanstodo.Focus.syncLiveElements();
  }

  Fanstodo.Render = {
    renderSidebar: renderSidebar,
    renderMainView: renderMainView,
    getActiveViewTitle: getActiveViewTitle
  };
})(window);
