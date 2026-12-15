/* ==========================================================================
   Fanstodo Renderer — Apple Reminders (iOS 18 HIG) Dashboard, Calendar & Kanban
   ========================================================================== */
(function (global) {
  'use strict';

  var Fanstodo = (global.Fanstodo = global.Fanstodo || {});
  var U = Fanstodo.Utils;
  var S = Fanstodo.Store;

  function getActiveViewTitle() {
    var ui = S.getUI();
    if (ui.activeView !== 'todo') return 'Dashboard';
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
    return 'To Do';
  }

  /* ---------------- iOS Translucent Sidebar (Smart Lists + Daftar Saya) ---------------- */
  function renderSidebar() {
    var navEl = document.getElementById('sidebar-nav');
    var mobileTitleEl = document.getElementById('mobile-header-title');
    if (!navEl) return;

    var ui = S.getUI();
    var counts = S.getCounts();
    var isDash = ui.activeView === 'dashboard';
    var isTodoAll = ui.activeView === 'todo' && !ui.filterProjectId && !ui.filterAreaId && ui.filterDue === 'all';

    if (mobileTitleEl) {
      mobileTitleEl.textContent = getActiveViewTitle();
    }

    var smartRow = function (attrs, label, iconHTML, badgeBg, count, active) {
      return (
        '<button type="button" class="nav-item' + (active ? ' active' : '') + '" ' + attrs +
        ' aria-current="' + (active ? 'page' : 'false') + '">' +
        '<span class="ios-circle-badge" style="background:' + badgeBg + '">' + iconHTML + '</span>' +
        '<span class="nav-item-label">' + U.escapeHTML(label) + '</span>' +
        '<span class="nav-item-count">' + count + '</span>' +
        '</button>'
      );
    };

    var html = '<div class="nav-section-label">Pintar</div>';
    html += '<div class="nav-group">';
    html += smartRow('data-nav="dashboard"', 'Dashboard', U.ICONS.dashboard, 'var(--accent-today)', counts.today, isDash);
    html += smartRow('data-nav="todo"', 'Semua Aktif', U.ICONS.listMode, 'var(--accent-slate)', counts.totalActive, isTodoAll);
    html += smartRow('data-smart-due="today"', 'Hari Ini', U.ICONS.today, 'var(--accent-today)', counts.today, ui.activeView === 'todo' && !ui.filterProjectId && !ui.filterAreaId && ui.filterDue === 'today');
    html += smartRow('data-smart-due="upcoming"', 'Terjadwal', U.ICONS.upcoming, 'var(--accent-red)', counts.upcoming, ui.activeView === 'todo' && !ui.filterProjectId && !ui.filterAreaId && ui.filterDue === 'upcoming');
    html += smartRow('data-smart-due="overdue"', 'Lewat Tenggat', U.ICONS.flag, 'var(--accent-orange)', counts.overdue, ui.activeView === 'todo' && !ui.filterProjectId && !ui.filterAreaId && ui.filterDue === 'overdue');
    html += '</div>';

    // Daftar Saya (Projects & Areas)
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

    // Sync Mobile Bottom Navigation active state
    document.querySelectorAll('#mobile-bottom-nav [data-bottom-nav]').forEach(function (btn) {
      var target = btn.getAttribute('data-bottom-nav');
      var isAct = ui.activeView === target;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-current', isAct ? 'page' : 'false');
    });

    if (Fanstodo.Motion) Fanstodo.Motion.syncAll();
  }

  /* ---------------- Shared Toolbar: Daftar | Papan + Filter ---------------- */
  function renderViewToolbar(showModeSwitcher) {
    var ui = S.getUI();
    var isBoard = S.isBoardModeActive();
    var filterActive = ui.filterOpen || S.hasActiveFilters();

    var html = '<div class="view-toolbar">';
    if (showModeSwitcher) {
      html +=
        '<div class="mode-switcher" data-motion-host="todo-mode" role="tablist" aria-label="Mode tampilan To Do">' +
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

  /* ---------------- Reusable Apple Reminders Task Row ---------------- */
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

  /* ---------------- Kanban Card & Board Renderer (iOS Column View) ---------------- */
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

  /* ---------------- 1. DASHBOARD VIEW (Personal Header + Live Clock + Progress Ring + Interactive Smart Tiles + 2-Col Calendar/Agenda) ---------------- */
  function resolveQuickTargetDate(ui, today) {
    if (ui.dashboardQuickPreset === 'today') return today;
    if (ui.dashboardQuickPreset === 'tomorrow') return U.addDaysISO(today, 1);
    if (ui.dashboardQuickPreset === 'nextweek') return U.addDaysISO(today, 7);
    return ui.selectedDate || today;
  }

  function renderDashboardView() {
    var ui = S.getUI();
    var today = U.todayISO();
    var counts = S.getCounts();
    var todayStats = S.getTodayCompletionStats();
    var liveClockStr = U.formatLiveHeaderClock(new Date());
    var activeTile = ui.dashboardFilter;

    var html =
      '<header class="ios-sticky-header">' +
      '<div class="ios-sticky-header-inner">' +
      '<div class="ios-title-block">' +
      '<h1 class="ios-large-title">Selamat datang, Irfan</h1>' +
      '<div id="live-clock-text" class="ios-header-sub tabular-nums">' + U.escapeHTML(liveClockStr) + '</div>' +
      '</div>' +
      '<div class="ios-header-actions">' +
      '<div class="ios-progress-pill" title="Persentase tugas harian tuntas (' + todayStats.done + '/' + todayStats.total + ')">' +
      U.progressRingSVG(todayStats.done, todayStats.total, 'var(--accent-logbook)', 20) +
      '<span class="tabular-nums">' + todayStats.pct + '% tuntas</span>' +
      '</div>' +
      '<button type="button" class="ios-primary-cta" data-hero-add="true">' +
      '<span class="ios-cta-plus" aria-hidden="true">' + U.ICONS.plus + '</span>' +
      '<span>Pengingat Baru</span>' +
      '</button>' +
      '</div>' +
      '</div>' +
      '</header>';

    html += '<div class="ios-page-body">';

    // 4 Interactive iPhone Reminders Smart List Tiles (filter right panel directly)
    html +=
      '<section class="smart-tiles-grid" aria-label="Daftar Pintar">' +
      '<button type="button" class="smart-tile tile-blue' + (activeTile === 'today' ? ' active' : '') + '" data-dashboard-filter="today" aria-pressed="' + (activeTile === 'today') + '">' +
      '<div class="smart-tile-top">' +
      '<span class="smart-tile-icon" style="background:var(--accent-today)">' + U.ICONS.today + '</span>' +
      '<span class="smart-tile-count">' + counts.today + '</span>' +
      '</div>' +
      '<span class="smart-tile-label">Hari Ini</span>' +
      '</button>' +
      '<button type="button" class="smart-tile tile-red' + (activeTile === 'upcoming' ? ' active' : '') + '" data-dashboard-filter="upcoming" aria-pressed="' + (activeTile === 'upcoming') + '">' +
      '<div class="smart-tile-top">' +
      '<span class="smart-tile-icon" style="background:var(--accent-red)">' + U.ICONS.upcoming + '</span>' +
      '<span class="smart-tile-count">' + counts.upcoming + '</span>' +
      '</div>' +
      '<span class="smart-tile-label">Terjadwal</span>' +
      '</button>' +
      '<button type="button" class="smart-tile tile-slate' + (activeTile === 'all' ? ' active' : '') + '" data-dashboard-filter="all" aria-pressed="' + (activeTile === 'all') + '">' +
      '<div class="smart-tile-top">' +
      '<span class="smart-tile-icon" style="background:var(--accent-slate)">' + U.ICONS.listMode + '</span>' +
      '<span class="smart-tile-count">' + counts.totalActive + '</span>' +
      '</div>' +
      '<span class="smart-tile-label">Semua Aktif</span>' +
      '</button>' +
      '<button type="button" class="smart-tile tile-orange' + (activeTile === 'overdue' ? ' active' : '') + '" data-dashboard-filter="overdue" aria-pressed="' + (activeTile === 'overdue') + '">' +
      '<div class="smart-tile-top">' +
      '<span class="smart-tile-icon" style="background:var(--accent-orange)">' + U.ICONS.flag + '</span>' +
      '<span class="smart-tile-count">' + counts.overdue + '</span>' +
      '</div>' +
      '<span class="smart-tile-label">Lewat Tenggat</span>' +
      '</button>' +
      '</section>';

    // Interactive Monthly Calendar (Clean iOS Transparent Cells + 4px Dots) & Right Agenda Panel (2 Columns)
    var year = ui.calendarYear;
    var month = ui.calendarMonth;
    var selectedDate = ui.selectedDate || today;
    var monthMap = S.getTasksMapForMonth(year, month);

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
      var isSelected = !activeTile && iso === selectedDate;
      var dayTasks = isOutside ? S.getTasksForCalendarDate(iso) : (monthMap[iso] || []);

      var dotsHTML = '';
      if (dayTasks.length) {
        dayTasks.slice(0, 4).forEach(function (t) {
          var isDone = t.status === 'completed';
          var isOverdue = !isDone && t.deadline && t.deadline < today;
          var cls = isDone ? ' done' : (isOverdue ? ' overdue' : '');
          dotsHTML += '<span class="calendar-ios-dot' + cls + '"></span>';
        });
      }

      cellsHTML +=
        '<button type="button" class="calendar-cell' +
        (isOutside ? ' outside' : '') +
        (isToday ? ' is-today' : '') +
        (isSelected ? ' selected' : '') +
        '" data-cal-select="' + iso + '" aria-label="Pilih tanggal ' + iso + ' (' + dayTasks.length + ' pengingat)">' +
        '<span class="calendar-day-num">' + cellDate.getDate() + '</span>' +
        '<span class="calendar-ios-dots" aria-hidden="true">' + dotsHTML + '</span>' +
        '</button>';
    }

    // Right Panel (shows either Smart Filter results or Selected Calendar Date agenda)
    var panelTasks = S.getTasksForDashboardPanel();
    var panelTitle = U.formatTodayHeader(selectedDate);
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
      '<aside class="day-agenda-card" aria-label="Agenda dan filter tugas">' +
      '<div class="day-agenda-header">' +
      '<div>' +
      '<h2 class="day-agenda-title">' + U.escapeHTML(panelTitle) + '</h2>' +
      '<div class="day-agenda-sub">' + U.escapeHTML(panelSub) + '</div>' +
      '</div>' +
      panelActionHTML +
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

    html +=
      '<div class="dashboard-calendar-grid">' +
      '<section class="calendar-card" aria-label="Kalender Bulanan">' +
      '<div class="calendar-header">' +
      '<div class="calendar-title-group">' +
      '<h2 class="calendar-month-title">' + U.escapeHTML(monthTitle) + '</h2>' +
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

    html += '</div>'; // close .ios-page-body
    return html;
  }

  /* ---------------- 2. TO DO VIEW (Sticky Vibrancy Header + Daftar | Papan Toggle) ---------------- */
  function renderTodoView() {
    var ui = S.getUI();
    var isBoard = S.isBoardModeActive();
    var rawAll = S.getRawTasksForView('todo');
    var filteredAll = S.getTasksForTodo(true);
    var activeTasks = filteredAll.filter(function (t) { return t.status === 'active'; });
    var completedTasks = filteredAll.filter(function (t) { return t.status === 'completed'; });
    var titleText = getActiveViewTitle();

    var subtitle = isBoard
      ? activeTasks.length + ' kartu aktif · seret antar kolom atau ke Done'
      : activeTasks.length + ' pengingat aktif · ' + completedTasks.length + ' selesai';

    var html =
      '<header class="ios-sticky-header is-todo-header">' +
      '<div class="ios-sticky-header-inner">' +
      '<div class="ios-title-block">' +
      '<h1 class="ios-large-title">' + U.escapeHTML(titleText) + '</h1>' +
      '<div class="ios-header-sub">' + U.escapeHTML(subtitle) + '</div>' +
      '</div>' +
      renderViewToolbar(true) +
      '</div>' +
      '</header>';

    html += '<div class="ios-page-body">';
    html += renderFilterBar(rawAll);

    if (isBoard) {
      html += renderKanbanBoard(filteredAll, rawAll);
      html += '</div>';
      return html;
    }

    // List Mode (Apple Reminders Grouped White/Dark Surface with Indented Hairlines & Bottom + Pengingat Baru)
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
    if (Fanstodo.Motion) Fanstodo.Motion.syncAll();
  }

  Fanstodo.Render = {
    renderSidebar: renderSidebar,
    renderMainView: renderMainView,
    getActiveViewTitle: getActiveViewTitle
  };
})(window);
