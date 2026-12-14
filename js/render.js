/* ==========================================================================
   Fanstodo Renderer — 2-Item Sidebar (Dashboard & To Do), Calendar, List/Board
   ========================================================================== */
(function (global) {
  'use strict';

  var Fanstodo = (global.Fanstodo = global.Fanstodo || {});
  var U = Fanstodo.Utils;
  var S = Fanstodo.Store;

  function getActiveViewTitle() {
    var view = S.getUI().activeView;
    return view === 'todo' ? 'To Do' : 'Dashboard';
  }

  /* ---------------- Simplified 2-Item Sidebar ---------------- */
  function renderSidebar() {
    var navEl = document.getElementById('sidebar-nav');
    var mobileTitleEl = document.getElementById('mobile-header-title');
    if (!navEl) return;

    var ui = S.getUI();
    var counts = S.getCounts();

    if (mobileTitleEl) {
      mobileTitleEl.textContent = getActiveViewTitle();
    }

    var navItemHTML = function (key, label, iconHTML, count, hotBadge) {
      var isActive = ui.activeView === key;
      var countStr = typeof count === 'number' && count > 0
        ? '<span class="nav-item-count' + (hotBadge ? ' hot' : '') + '">' + count + '</span>'
        : '';
      return (
        '<button type="button" class="nav-item' + (isActive ? ' active' : '') +
        '" data-nav="' + key + '" aria-current="' + (isActive ? 'page' : 'false') + '">' +
        '<span class="nav-item-icon">' + iconHTML + '</span>' +
        '<span class="nav-item-label">' + U.escapeHTML(label) + '</span>' +
        countStr +
        '</button>'
      );
    };

    var html = '<div class="nav-group">';
    html += navItemHTML('dashboard', 'Dashboard', U.ICONS.dashboard, 0, false);
    html += navItemHTML('todo', 'To Do', U.ICONS.today, counts.todo, true);
    html += '</div>';

    navEl.innerHTML = html;

    // Sync Mobile Bottom Navigation active state
    document.querySelectorAll('#mobile-bottom-nav [data-bottom-nav]').forEach(function (btn) {
      var target = btn.getAttribute('data-bottom-nav');
      var isAct = ui.activeView === target;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-current', isAct ? 'page' : 'false');
    });
  }

  /* ---------------- Shared Toolbar: Daftar | Papan + Filter ---------------- */
  function renderViewToolbar(showModeSwitcher) {
    var ui = S.getUI();
    var isBoard = S.isBoardModeActive();
    var filterActive = ui.filterOpen || S.hasActiveFilters();

    var html = '<div class="view-toolbar">';
    if (showModeSwitcher) {
      html +=
        '<div class="mode-switcher" role="tablist" aria-label="Mode tampilan To Do">' +
        '<button type="button" class="mode-btn' + (!isBoard ? ' active' : '') + '" data-set-mode="list" role="tab" aria-selected="' + (!isBoard) + '">' +
        U.ICONS.listMode + '<span>Daftar</span></button>' +
        '<button type="button" class="mode-btn' + (isBoard ? ' active' : '') + '" data-set-mode="board" role="tab" aria-selected="' + isBoard + '">' +
        U.ICONS.boardMode + '<span>Papan</span></button>' +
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
    var showChips = ui.filterOpen || Boolean(ui.filterLabel || ui.filterDue !== 'all');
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
        { k: 'upcoming', t: 'Mendatang', c: dueCounts.upcoming },
        { k: 'none', t: 'Tanpa Tenggat', c: dueCounts.none }
      ];
      dueOpts.forEach(function (o) {
        html +=
          '<button type="button" class="filter-chip' + (ui.filterDue === o.k ? ' active' : '') + '" data-filter-due="' + o.k + '">' +
          '<span>' + o.t + '</span><span class="filter-chip-count">' + o.c + '</span></button>';
      });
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

  /* ---------------- Reusable Task Row (List & Day Agenda) ---------------- */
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

    return (
      '<div class="task-row' +
      (isSelected ? ' selected' : '') +
      (isFocused && !isSelected ? ' kbd-focused' : '') +
      (isCompleting ? ' completing' : '') +
      (isCompleted ? ' completed-row' : '') +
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
      '</div>' +
      (metaItems.length ? '<div class="task-meta-sub">' + metaItems.join('') + '</div>' : '') +
      '</div>' +
      '</div>'
    );
  }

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

  /* ---------------- Kanban Card & Board Renderer ---------------- */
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
      '" style="width:17px;height:17px;margin-top:2px" data-toggle-task="' + safeId + '" aria-label="Tandai selesai">' +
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
        '<span>Tidak ada kartu yang cocok dengan filter atau pencarian saat ini.</span>' +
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
        '<span style="color:var(--text-muted);display:inline-flex">' + U.ICONS.plus + '</span>' +
        '<input type="text" class="kanban-quick-input" placeholder="Tambah kartu... (Enter)" autocomplete="off" />' +
        '</form>' +
        '</div>' +
        '</section>';
    });

    html += '<div class="kanban-add-col-wrap">';
    if (ui.addingKanbanCol) {
      html +=
        '<form id="new-kanban-col-form" class="kanban-add-col-form">' +
        '<input id="new-kanban-col-input" class="text-input" type="text" placeholder="Nama list baru..." autocomplete="off" required />' +
        '<div style="display:flex;gap:6px;justify-content:flex-end">' +
        '<button type="button" class="btn-ghost" id="cancel-kanban-col">Batal</button>' +
        '<button type="submit" class="btn-primary">Tambah List</button>' +
        '</div></form>';
    } else {
      html += '<button type="button" id="show-add-kanban-col" class="kanban-add-col-btn">+ Tambah List</button>';
    }
    html += '</div></div>';

    return html;
  }

  function renderQuickAdd(placeholder) {
    return (
      '<form class="quick-add-bar" id="inline-quick-add-form" data-default-bucket="anytime">' +
      '<span class="quick-add-plus" aria-hidden="true">' + U.ICONS.plus + '</span>' +
      '<input id="inline-quick-add-input" type="text" class="quick-add-input" placeholder="' +
      U.escapeHTML(placeholder) + '" autocomplete="off" />' +
      '<button type="submit" class="quick-add-submit">Tambah</button>' +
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

  /* ---------------- 1. DASHBOARD VIEW (Compact 1-Row Bento Metric Strip + Interactive Calendar) ---------------- */
  function renderDashboardView() {
    var ui = S.getUI();
    var today = U.todayISO();
    var counts = S.getCounts();
    var dateParts = U.parseISODate(today);
    var shortDateFull = dateParts
      ? dateParts.getDate() + ' ' + U.MONTH_SHORT_ID[dateParts.getMonth()] + ' ' + dateParts.getFullYear()
      : today;

    var totalAll = counts.totalActive + counts.completed;
    var progressPct = totalAll > 0 ? Math.round((counts.completed / totalAll) * 100) : 0;

    var html =
      '<section class="bento-metric-strip" aria-label="Ringkasan progres harian">' +
      '<div class="bento-metrics-row">' +
      '<button type="button" class="bento-stat-item" data-jump-todo="list" title="Lihat semua tugas aktif">' +
      '<span class="bento-stat-dot active" aria-hidden="true"></span>' +
      '<span class="bento-stat-meta"><span class="bento-stat-val">' + counts.totalActive + '</span><span class="bento-stat-lbl">Aktif</span></span>' +
      '</button>' +
      '<span class="bento-divider" aria-hidden="true"></span>' +
      '<button type="button" class="bento-stat-item" data-jump-todo="board" title="Buka Papan Kerja Kanban">' +
      '<span class="bento-stat-dot today" aria-hidden="true"></span>' +
      '<span class="bento-stat-meta"><span class="bento-stat-val">' + counts.today + '</span><span class="bento-stat-lbl">Hari Ini</span></span>' +
      '</button>' +
      '<span class="bento-divider" aria-hidden="true"></span>' +
      '<button type="button" class="bento-stat-item" data-jump-todo-due="overdue" title="Lihat tugas lewat tenggat">' +
      '<span class="bento-stat-dot overdue" aria-hidden="true"></span>' +
      '<span class="bento-stat-meta"><span class="bento-stat-val' + (counts.overdue > 0 ? ' danger' : '') + '">' + counts.overdue + '</span><span class="bento-stat-lbl">Overdue</span></span>' +
      '</button>' +
      '<span class="bento-divider" aria-hidden="true"></span>' +
      '<button type="button" class="bento-stat-item" data-jump-todo="list" title="Tugas tuntas">' +
      '<span class="bento-stat-dot done" aria-hidden="true"></span>' +
      '<span class="bento-stat-meta"><span class="bento-stat-val">' + counts.completed + '</span><span class="bento-stat-lbl">Tuntas</span></span>' +
      '</button>' +
      '<span class="bento-divider" aria-hidden="true"></span>' +
      '<div class="bento-progress-wrap" title="Progres penyelesaian tugas">' +
      '<div class="bento-progress-track"><div class="bento-progress-fill' + (progressPct === 100 ? ' complete' : '') + '" style="width:' + progressPct + '%"></div></div>' +
      '<span class="bento-progress-pct">' + progressPct + '%</span>' +
      '</div>' +
      '</div>' +
      '<div class="bento-strip-actions">' +
      '<span class="bento-date-pill">' + U.ICONS.upcoming + '<span>' + U.escapeHTML(shortDateFull) + '</span></span>' +
      '<button type="button" class="btn-primary" data-hero-add="true">' + U.ICONS.plus + '<span>Catat Tugas</span></button>' +
      '</div>' +
      '</section>';

    // Interactive Monthly Calendar + Selected Day Agenda Panel
    var year = ui.calendarYear;
    var month = ui.calendarMonth;
    var selectedDate = ui.selectedDate || today;
    var monthMap = S.getTasksMapForMonth(year, month);

    // Build 42-cell (6-week) Monday-first calendar grid
    var firstOfMonth = new Date(year, month, 1);
    var startOffset = (firstOfMonth.getDay() + 6) % 7; // Mon=0 .. Sun=6
    var gridStart = new Date(year, month, 1 - startOffset);

    var monthTitle = U.MONTH_FULL_ID[month] + ' ' + year;
    var weekdayLabels = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

    var cellsHTML = '';
    for (var i = 0; i < 42; i++) {
      var cellDate = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      var iso = U.toISODate(cellDate);
      var isOutside = cellDate.getMonth() !== month;
      var isToday = iso === today;
      var isSelected = iso === selectedDate;
      var dayTasks = isOutside ? S.getTasksForCalendarDate(iso) : (monthMap[iso] || []);

      var pillsHTML = '';
      var dotsHTML = '';
      if (dayTasks.length) {
        dayTasks.slice(0, 2).forEach(function (t) {
          var isDone = t.status === 'completed';
          var isOverdue = !isDone && t.deadline && t.deadline < today;
          var cls = isDone ? ' done' : (isOverdue ? ' overdue' : '');
          pillsHTML += '<span class="calendar-mini-pill' + cls + '">' + U.escapeHTML(t.title) + '</span>';
        });
        if (dayTasks.length > 2) {
          pillsHTML += '<span class="calendar-more-count">+' + (dayTasks.length - 2) + ' lagi</span>';
        }
        dayTasks.slice(0, 4).forEach(function (t) {
          var isDone = t.status === 'completed';
          var isOverdue = !isDone && t.deadline && t.deadline < today;
          var cls = isDone ? ' done' : (isOverdue ? ' overdue' : '');
          dotsHTML += '<span class="calendar-dot' + cls + '"></span>';
        });
      }

      cellsHTML +=
        '<button type="button" class="calendar-cell' +
        (isOutside ? ' outside' : '') +
        (isToday ? ' is-today' : '') +
        (isSelected ? ' selected' : '') +
        '" data-cal-select="' + iso + '" aria-label="Pilih tanggal ' + iso + ' (' + dayTasks.length + ' tugas)">' +
        '<div class="calendar-day-top">' +
        '<span class="calendar-day-num">' + cellDate.getDate() + '</span>' +
        (dayTasks.length ? '<span class="calendar-day-badge">' + dayTasks.length + '</span>' : '') +
        '</div>' +
        (pillsHTML ? '<div class="calendar-cell-events">' + pillsHTML + '</div>' : '') +
        (dotsHTML ? '<div class="calendar-day-dots">' + dotsHTML + '</div>' : '') +
        '</button>';
    }

    // Selected Day Agenda Panel
    var selTasks = S.getTasksForCalendarDate(selectedDate);
    var selDateHeading = U.formatTodayHeader(selectedDate);
    var selYear = (U.parseISODate(selectedDate) || new Date()).getFullYear();

    var agendaHTML =
      '<aside class="day-agenda-card" aria-label="Tugas pada tanggal terpilih">' +
      '<div class="day-agenda-header">' +
      '<div>' +
      '<h2 class="day-agenda-title">' + U.escapeHTML(selDateHeading) + '</h2>' +
      '<div class="day-agenda-sub">' + selYear + ' · ' + selTasks.length + ' tugas pada tanggal ini</div>' +
      '</div>' +
      '</div>' +
      '<form class="day-agenda-quick" id="calendar-day-add-form" data-target-date="' + selectedDate + '">' +
      '<span style="color:var(--accent-today);display:inline-flex">' + U.ICONS.plus + '</span>' +
      '<input id="calendar-day-add-input" type="text" placeholder="Tambah tugas di ' + U.escapeHTML(U.formatShortDate(selectedDate)) + '... (Enter)" autocomplete="off" />' +
      '</form>';

    if (selTasks.length === 0) {
      agendaHTML += '<div class="day-agenda-empty">Tidak ada tenggat atau agenda pada tanggal ini. Ketik di atas untuk menambahkan cepat.</div>';
    } else {
      agendaHTML += '<div class="task-list">';
      selTasks.forEach(function (t) {
        agendaHTML += renderTaskRow(t, { draggable: false, showColBadge: true, hideDeadline: true });
      });
      agendaHTML += '</div>';
    }
    agendaHTML += '</aside>';

    html +=
      '<div class="dashboard-calendar-grid">' +
      '<section class="calendar-card" aria-label="Kalender Bulanan">' +
      '<div class="calendar-header">' +
      '<div class="calendar-title-group">' +
      '<h2 class="calendar-month-title">' + U.escapeHTML(monthTitle) + '</h2>' +
      '<span class="calendar-subtitle">Klik tanggal untuk melihat atau menambah tugas</span>' +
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
      '</section>' +
      agendaHTML +
      '</div>';

    return html;
  }

  /* ---------------- 2. TO DO VIEW (Clean Daftar | Papan Toggle) ---------------- */
  function renderTodoView() {
    var isBoard = S.isBoardModeActive();
    var rawAll = S.getRawTasksForView('todo');
    var filteredAll = S.getTasksForTodo(true);
    var activeTasks = filteredAll.filter(function (t) { return t.status === 'active'; });
    var completedTasks = filteredAll.filter(function (t) { return t.status === 'completed'; });
    var totalActiveRaw = rawAll.filter(function (t) { return t.status === 'active'; }).length;

    var subtitle = isBoard
      ? totalActiveRaw + ' kartu aktif · seret kartu antar kolom atau tarik ke Done untuk menyelesaikan'
      : totalActiveRaw + ' tugas aktif · ' + completedTasks.length + ' selesai';

    var html =
      '<div class="surface-card">' +
      '<div class="view-header">' +
      '<div class="view-title-group">' +
      '<div class="view-title-row">' +
      '<span class="view-icon" style="color:var(--accent-today)">' + (isBoard ? U.ICONS.board : U.ICONS.today) + '</span>' +
      '<h1 class="view-title">To Do</h1>' +
      '</div>' +
      '<div class="view-subtitle">' + U.escapeHTML(subtitle) + '</div>' +
      '</div>' +
      renderViewToolbar(true) +
      '</div>' +
      renderFilterBar(rawAll);

    if (isBoard) {
      html += renderKanbanBoard(filteredAll, rawAll);
      html += '</div>';
      return html;
    }

    // List Mode (Daftar)
    html += renderQuickAdd('Tambah tugas baru... (Tekan Enter)');

    if (filteredAll.length === 0) {
      if (S.hasActiveFilters() && rawAll.length > 0) {
        html +=
          '<div class="kanban-filter-empty">' +
          '<span>Tidak ada tugas yang cocok dengan filter atau pencarian saat ini.</span>' +
          '<button type="button" class="pill-action" id="reset-filters-empty-btn">Reset Filter</button>' +
          '</div>';
      } else {
        html += renderEmptyState(U.ICONS.today, 'Belum ada tugas. Mulai tambahkan pekerjaan pertama Anda di atas.');
      }
      html += '</div>';
      return html;
    }

    if (activeTasks.length > 0) {
      html += '<section class="task-section"><div class="task-list">';
      activeTasks.forEach(function (t) {
        html += renderTaskRow(t, { draggable: true, showColBadge: true });
      });
      html += '</div></section>';
    }

    if (completedTasks.length > 0) {
      html +=
        '<section class="task-section">' +
        '<div class="section-header">' +
        '<span class="section-title">' + U.ICONS.logbook + ' Selesai</span>' +
        '<span class="section-count">' + completedTasks.length + '</span>' +
        '</div>' +
        '<div class="task-list">';
      completedTasks.forEach(function (t) {
        html += renderTaskRow(t, { draggable: false });
      });
      html += '</div></section>';
    }

    html += '</div>';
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
    var html = view === 'todo' ? renderTodoView() : renderDashboardView();

    container.innerHTML = html;

    var nextBoard = document.getElementById('kanban-board');
    if (nextBoard) {
      nextBoard.scrollLeft = prevScrollLeft;
    }
    if (S.getUI().addingKanbanCol) {
      var colInp = document.getElementById('new-kanban-col-input');
      if (colInp) colInp.focus();
    }
  }

  Fanstodo.Render = {
    renderSidebar: renderSidebar,
    renderMainView: renderMainView,
    getActiveViewTitle: getActiveViewTitle
  };
})(window);
