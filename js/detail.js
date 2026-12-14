/* ==========================================================================
   Fanstodo Task Detail Panel (Desktop Right Slide-In / Mobile Bottom Sheet)
   ========================================================================== */
(function (global) {
  'use strict';

  var Fanstodo = (global.Fanstodo = global.Fanstodo || {});
  var U = Fanstodo.Utils;
  var S = Fanstodo.Store;

  function isOverlayMode() {
    return window.innerWidth <= 1024;
  }

  function autoResize(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.max(el.scrollHeight, 26) + 'px';
  }

  function buildContextOptions(selectedProjectId, selectedAreaId) {
    var data = S.getState();
    var currentVal = selectedProjectId
      ? 'project:' + selectedProjectId
      : (selectedAreaId ? 'area:' + selectedAreaId : '');

    var html = '<option value=""' + (currentVal === '' ? ' selected' : '') + '>Tanpa Proyek / Area</option>';

    var standalone = S.getStandaloneProjects();
    if (standalone.length) {
      html += '<optgroup label="Projects">';
      standalone.forEach(function (p) {
        var val = 'project:' + p.id;
        html += '<option value="' + val + '"' + (currentVal === val ? ' selected' : '') + '>' + U.escapeHTML(p.title) + '</option>';
      });
      html += '</optgroup>';
    }

    var areas = data.areas.slice().sort(function (a, b) { return a.order - b.order; });
    areas.forEach(function (area) {
      html += '<optgroup label="' + U.escapeHTML(area.name) + '">';
      var aVal = 'area:' + area.id;
      html += '<option value="' + aVal + '"' + (currentVal === aVal ? ' selected' : '') + '>' + U.escapeHTML(area.name) + ' (Area)</option>';
      S.getAreaProjects(area.id).forEach(function (p) {
        var pVal = 'project:' + p.id;
        html += '<option value="' + pVal + '"' + (currentVal === pVal ? ' selected' : '') + '>&nbsp;&nbsp;• ' + U.escapeHTML(p.title) + '</option>';
      });
      html += '</optgroup>';
    });

    return html;
  }

  function renderDetail(force) {
    var panel = document.getElementById('detail-panel');
    var backdrop = document.getElementById('detail-backdrop');
    var content = document.getElementById('detail-content');
    if (!panel || !content) return;

    var ui = S.getUI();
    var task = ui.selectedTaskId ? S.getTask(ui.selectedTaskId) : null;

    if (!task) {
      panel.classList.remove('open');
      panel.setAttribute('aria-hidden', 'true');
      if (backdrop) backdrop.classList.remove('visible');
      return;
    }

    // Avoid interrupting active typing inside detail text fields unless forced
    if (!force && content.contains(document.activeElement)) {
      var activeId = document.activeElement.id;
      if (activeId === 'detail-title-input' || activeId === 'detail-notes-input' || document.activeElement.classList.contains('checklist-text-input')) {
        return;
      }
    }

    panel.classList.add('open');
    panel.setAttribute('aria-hidden', 'false');
    if (backdrop) {
      if (isOverlayMode()) backdrop.classList.add('visible');
      else backdrop.classList.remove('visible');
    }

    var today = U.todayISO();
    var tomorrow = U.addDaysISO(today, 1);
    var weekend = U.getWeekendISO();
    var isCompleted = task.status === 'completed';
    var isCompleting = Boolean(ui.completingIds[task.id]);

    var isTodayActive = task.whenDate && task.whenDate <= today && !task.isEvening;
    var isEveningActive = task.whenDate && task.whenDate <= today && task.isEvening;
    var isTomorrowActive = task.whenDate === tomorrow;
    var isWeekendActive = task.whenDate === weekend && weekend !== tomorrow;
    var isSomedayActive = !task.whenDate && task.bucket === 'someday';
    var isAnytimeActive = !task.whenDate && task.bucket === 'anytime';

    var checkDone = task.checklist.filter(function (c) { return c.done; }).length;
    var checkTotal = task.checklist.length;
    var checkPct = checkTotal > 0 ? Math.round((checkDone / checkTotal) * 100) : 0;

    var taskLabels = task.labels || [];
    var hasLabels = taskLabels.length > 0;
    var pickerList = U.LABELS.slice();
    // Preserve any legacy label chips (e.g. bug/personal from old backups) so users can toggle them cleanly
    taskLabels.forEach(function (lid) {
      var exists = pickerList.some(function (x) { return x.id === lid; });
      if (!exists) {
        var legacy = U.getLabel(lid);
        if (legacy) pickerList.push(legacy);
      }
    });
    var labelPickerHTML = pickerList.map(function (l) {
      var sel = taskLabels.indexOf(l.id) !== -1;
      return (
        '<button type="button" class="label-toggle-btn' + (sel ? ' selected' : '') +
        '" data-detail-label="' + l.id + '" style="background:' + l.bg + ';color:' + l.fg + '">' +
        (sel ? '✓ ' : '') + U.escapeHTML(l.name) +
        '</button>'
      );
    }).join('') +
      '<button type="button" class="label-none-btn' + (!hasLabels ? ' selected' : '') + '" data-clear-labels="true">Tanpa Label</button>';

    var kanbanColOptions = S.getState().kanbanLists.map(function (col) {
      return '<option value="' + col.id + '"' + (col.id === task.kanbanListId ? ' selected' : '') + '>' + U.escapeHTML(col.title) + '</option>';
    }).join('');

    var checklistHTML = task.checklist
      .slice()
      .sort(function (a, b) { return a.order - b.order; })
      .map(function (c) {
        return (
          '<div class="checklist-item' + (c.done ? ' done' : '') + '" draggable="true" data-chk-id="' + c.id + '">' +
          '<button type="button" class="mini-check' + (c.done ? ' checked' : '') + '" data-toggle-chk="' + c.id + '" aria-label="Centang langkah">' +
          U.ICONS.check +
          '</button>' +
          '<input type="text" class="checklist-text-input" data-edit-chk="' + c.id + '" value="' + U.escapeHTML(c.title) + '" aria-label="Edit langkah checklist" />' +
          '<button type="button" class="icon-btn" style="width:24px;height:24px" data-delete-chk="' + c.id + '" aria-label="Hapus langkah">' +
          U.ICONS.close +
          '</button>' +
          '</div>'
        );
      })
      .join('');

    var statusLabel = isCompleted
      ? 'Selesai · ' + U.formatLogbookDateGroup(task.completedAt)
      : (task.whenDate ? U.formatShortDate(task.whenDate) + (task.isEvening ? ' · Malam' : '') : (task.bucket === 'someday' ? 'Someday' : (task.bucket === 'anytime' ? 'Anytime' : 'Inbox')));

    content.innerHTML =
      '<div class="detail-header">' +
      '<span class="detail-breadcrumb">' + U.escapeHTML(statusLabel) + '</span>' +
      '<button type="button" class="icon-btn" id="detail-close-btn" aria-label="Tutup detail">' + U.ICONS.close + '</button>' +
      '</div>' +

      '<div class="detail-title-row">' +
      '<button type="button" class="task-checkbox' + (isCompleted || isCompleting ? ' checked' : '') + (isCompleted ? ' logbook-check' : '') + '" data-toggle-task="' + task.id + '" aria-label="Tandai selesai">' +
      U.ICONS.check +
      '</button>' +
      '<textarea id="detail-title-input" class="detail-title-input" rows="1" placeholder="Judul tugas...">' + U.escapeHTML(task.title) + '</textarea>' +
      '</div>' +

      '<textarea id="detail-notes-input" class="detail-notes-input" placeholder="Tambahkan catatan, tautan, atau konteks singkat...">' + U.escapeHTML(task.notes || '') + '</textarea>' +

      '<div class="checklist-block">' +
      '<div class="checklist-header">' +
      '<span>Checklist</span>' +
      (checkTotal > 0 ? '<span>' + checkDone + '/' + checkTotal + ' (' + checkPct + '%)</span>' : '') +
      '</div>' +
      (checkTotal > 0
        ? '<div class="checklist-progress-row"><div class="checklist-progress-track"><div class="checklist-progress-fill' + (checkPct === 100 ? ' done' : '') + '" style="width:' + checkPct + '%"></div></div></div>'
        : '') +
      '<div id="detail-checklist-list">' + checklistHTML + '</div>' +
      '<div class="checklist-add-row">' +
      '<span style="color:var(--text-muted);display:inline-flex">' + U.ICONS.plus + '</span>' +
      '<input id="detail-checklist-add" type="text" class="checklist-add-input" placeholder="Tambah langkah kecil... (Enter)" autocomplete="off" />' +
      '</div>' +
      '</div>' +

      '<div class="detail-fields">' +
      '<div class="detail-field-row">' +
      '<span class="detail-field-label">Label Kategori</span>' +
      '<div class="label-picker">' + labelPickerHTML + '</div>' +
      '</div>' +

      '<div class="detail-field-row">' +
      '<label for="detail-kanban-select" class="detail-field-label">Status Papan (Kanban)</label>' +
      '<select id="detail-kanban-select" class="compact-select">' + kanbanColOptions + '</select>' +
      '</div>' +
      '<div class="detail-field-row">' +
      '<div class="detail-field-label"><span>Jadwal (When)</span>' +
      (task.whenDate ? '<button type="button" class="section-add-btn" data-schedule-preset="clear">Hapus</button>' : '') +
      '</div>' +
      '<div class="quick-schedule-pills">' +
      '<button type="button" class="schedule-chip' + (isTodayActive ? ' active' : '') + '" data-schedule-preset="today">Hari Ini</button>' +
      '<button type="button" class="schedule-chip evening' + (isEveningActive ? ' active' : '') + '" data-schedule-preset="evening">' + U.ICONS.evening + ' Malam Ini</button>' +
      '<button type="button" class="schedule-chip' + (isTomorrowActive ? ' active' : '') + '" data-schedule-preset="tomorrow">Besok</button>' +
      '<button type="button" class="schedule-chip' + (isWeekendActive ? ' active' : '') + '" data-schedule-preset="weekend">Akhir Pekan</button>' +
      '<button type="button" class="schedule-chip' + (isAnytimeActive ? ' active' : '') + '" data-schedule-preset="anytime">Anytime</button>' +
      '<button type="button" class="schedule-chip someday' + (isSomedayActive ? ' active' : '') + '" data-schedule-preset="someday">Someday</button>' +
      '</div>' +
      '<div class="detail-inline-input-row">' +
      '<input id="detail-when-date" type="date" class="text-input tabular-nums" value="' + U.escapeHTML(task.whenDate || '') + '" aria-label="Pilih tanggal jadwal" />' +
      '</div>' +
      '</div>' +

      '<div class="detail-field-row">' +
      '<div class="detail-field-label"><span>Tenggat (Deadline)</span>' +
      (task.deadline ? '<button type="button" class="section-add-btn" id="detail-clear-deadline">Hapus</button>' : '') +
      '</div>' +
      '<input id="detail-deadline-date" type="date" class="text-input tabular-nums" value="' + U.escapeHTML(task.deadline || '') + '" aria-label="Pilih tanggal tenggat" />' +
      '</div>' +

      '<div class="detail-field-row">' +
      '<label for="detail-recurrence-select" class="detail-field-label">Pengulangan (Berulang)</label>' +
      '<select id="detail-recurrence-select" class="compact-select">' +
      '<option value="none"' + (!task.recurrence || task.recurrence === 'none' ? ' selected' : '') + '>Tidak berulang</option>' +
      '<option value="daily"' + (task.recurrence === 'daily' ? ' selected' : '') + '>Harian (Setiap hari)</option>' +
      '<option value="weekly"' + (task.recurrence === 'weekly' ? ' selected' : '') + '>Mingguan (Setiap minggu)</option>' +
      '<option value="monthly"' + (task.recurrence === 'monthly' ? ' selected' : '') + '>Bulanan (Setiap bulan)</option>' +
      '</select>' +
      '</div>' +

      '<div class="detail-field-row">' +
      '<div class="detail-field-label"><span>Pengingat</span>' +
      (task.reminderAt ? '<button type="button" class="section-add-btn" id="detail-clear-reminder">Hapus</button>' : '') +
      '</div>' +
      '<input id="detail-reminder-time" type="time" class="text-input tabular-nums" value="' + U.escapeHTML(task.reminderAt || '') + '" aria-label="Pilih jam pengingat" />' +
      '</div>' +

      '<div class="detail-field-row">' +
      '<label for="detail-context-select" class="detail-field-label">Proyek / Area</label>' +
      '<select id="detail-context-select" class="compact-select">' + buildContextOptions(task.projectId, task.areaId) + '</select>' +
      '</div>' +
      '</div>' +

      '<div class="detail-footer">' +
      '<span class="detail-timestamp">Dibuat ' + U.escapeHTML(U.formatShortDate(U.toISODate(new Date(task.createdAt)))) + '</span>' +
      '<button type="button" class="btn-danger-ghost" id="detail-delete-btn">' + U.ICONS.trash + ' Hapus</button>' +
      '</div>';

    autoResize(document.getElementById('detail-title-input'));
    bindDetailEvents(task.id);
  }

  function bindDetailEvents(taskId) {
    var titleEl = document.getElementById('detail-title-input');
    var notesEl = document.getElementById('detail-notes-input');
    var closeBtn = document.getElementById('detail-close-btn');
    var deleteBtn = document.getElementById('detail-delete-btn');
    var whenInput = document.getElementById('detail-when-date');
    var deadlineInput = document.getElementById('detail-deadline-date');
    var clearDeadline = document.getElementById('detail-clear-deadline');
    var recurrenceSelect = document.getElementById('detail-recurrence-select');
    var reminderInput = document.getElementById('detail-reminder-time');
    var clearReminder = document.getElementById('detail-clear-reminder');
    var contextSelect = document.getElementById('detail-context-select');
    var kanbanSelect = document.getElementById('detail-kanban-select');
    var chkAdd = document.getElementById('detail-checklist-add');
    var chkList = document.getElementById('detail-checklist-list');

    document.querySelectorAll('#detail-content [data-detail-label]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        S.toggleTaskLabel(taskId, btn.getAttribute('data-detail-label'));
      });
    });

    var clearLabelsBtn = document.querySelector('#detail-content [data-clear-labels]');
    if (clearLabelsBtn) {
      clearLabelsBtn.addEventListener('click', function () {
        S.clearTaskLabels(taskId);
      });
    }

    if (kanbanSelect) {
      kanbanSelect.addEventListener('change', function () {
        S.updateTask(taskId, { kanbanListId: kanbanSelect.value }, { source: 'detail-update' });
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', function () {
        S.selectTask(null);
      });
    }

    if (titleEl) {
      titleEl.addEventListener('input', function () {
        autoResize(titleEl);
        var val = titleEl.value.replace(/\n/g, ' ');
        if (val.trim()) {
          S.updateTask(taskId, { title: val }, { source: 'detail-typing' });
        }
      });
      titleEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (notesEl) notesEl.focus();
        }
      });
    }

    if (notesEl) {
      notesEl.addEventListener('input', function () {
        S.updateTask(taskId, { notes: notesEl.value }, { source: 'detail-typing' });
      });
    }

    if (chkAdd) {
      chkAdd.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          var text = chkAdd.value.trim();
          if (!text) return;
          S.addChecklistItem(taskId, text);
          var nextInput = document.getElementById('detail-checklist-add');
          if (nextInput) nextInput.focus();
        }
      });
    }

    if (chkList) {
      chkList.addEventListener('click', function (e) {
        var toggleBtn = e.target.closest('[data-toggle-chk]');
        if (toggleBtn) {
          S.toggleChecklistItem(taskId, toggleBtn.getAttribute('data-toggle-chk'));
          return;
        }
        var delBtn = e.target.closest('[data-delete-chk]');
        if (delBtn) {
          S.deleteChecklistItem(taskId, delBtn.getAttribute('data-delete-chk'));
        }
      });

      chkList.addEventListener('input', function (e) {
        var editEl = e.target.closest('[data-edit-chk]');
        if (editEl) {
          S.updateChecklistItem(taskId, editEl.getAttribute('data-edit-chk'), editEl.value);
        }
      });

      // Checklist drag-and-drop reorder
      var draggedChkId = null;
      chkList.addEventListener('dragstart', function (e) {
        var item = e.target.closest('.checklist-item');
        if (!item) return;
        draggedChkId = item.getAttribute('data-chk-id');
        item.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
      });
      chkList.addEventListener('dragover', function (e) {
        if (!draggedChkId) return;
        e.preventDefault();
      });
      chkList.addEventListener('drop', function (e) {
        if (!draggedChkId) return;
        e.preventDefault();
        var target = e.target.closest('.checklist-item');
        if (target) {
          var targetId = target.getAttribute('data-chk-id');
          if (targetId && targetId !== draggedChkId) {
            S.reorderChecklist(taskId, draggedChkId, targetId);
            renderDetail(true);
          }
        }
        draggedChkId = null;
      });
      chkList.addEventListener('dragend', function () {
        draggedChkId = null;
        chkList.querySelectorAll('.dragging').forEach(function (el) { el.classList.remove('dragging'); });
      });
    }

    // Schedule Presets
    var presets = document.querySelectorAll('#detail-content [data-schedule-preset]');
    presets.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var mode = btn.getAttribute('data-schedule-preset');
        var today = U.todayISO();
        if (mode === 'today') {
          S.updateTask(taskId, { whenDate: today, isEvening: false, bucket: 'scheduled' }, { source: 'detail-update' });
        } else if (mode === 'evening') {
          S.updateTask(taskId, { whenDate: today, isEvening: true, bucket: 'scheduled' }, { source: 'detail-update' });
        } else if (mode === 'tomorrow') {
          S.updateTask(taskId, { whenDate: U.addDaysISO(today, 1), isEvening: false, bucket: 'scheduled' }, { source: 'detail-update' });
        } else if (mode === 'weekend') {
          S.updateTask(taskId, { whenDate: U.getWeekendISO(), isEvening: false, bucket: 'scheduled' }, { source: 'detail-update' });
        } else if (mode === 'anytime') {
          S.updateTask(taskId, { whenDate: null, isEvening: false, bucket: 'anytime' }, { source: 'detail-update' });
        } else if (mode === 'someday') {
          S.updateTask(taskId, { whenDate: null, isEvening: false, bucket: 'someday' }, { source: 'detail-update' });
        } else if (mode === 'clear') {
          S.updateTask(taskId, { whenDate: null, isEvening: false }, { source: 'detail-update' });
        }
      });
    });

    if (whenInput) {
      whenInput.addEventListener('change', function () {
        S.updateTask(taskId, { whenDate: whenInput.value || null, isEvening: false }, { source: 'detail-update' });
      });
    }

    if (deadlineInput) {
      deadlineInput.addEventListener('change', function () {
        S.updateTask(taskId, { deadline: deadlineInput.value || null }, { source: 'detail-update' });
      });
    }

    if (clearDeadline) {
      clearDeadline.addEventListener('click', function () {
        S.updateTask(taskId, { deadline: null }, { source: 'detail-update' });
      });
    }

    if (recurrenceSelect) {
      recurrenceSelect.addEventListener('change', function () {
        S.updateTask(taskId, { recurrence: recurrenceSelect.value || 'none' }, { source: 'detail-update' });
      });
    }

    if (reminderInput) {
      reminderInput.addEventListener('change', function () {
        S.updateTask(taskId, { reminderAt: reminderInput.value || null }, { source: 'detail-update' });
      });
    }

    if (clearReminder) {
      clearReminder.addEventListener('click', function () {
        S.updateTask(taskId, { reminderAt: null }, { source: 'detail-update' });
      });
    }

    if (contextSelect) {
      contextSelect.addEventListener('change', function () {
        var v = contextSelect.value;
        if (!v) {
          S.updateTask(taskId, { projectId: null, areaId: null }, { source: 'detail-update' });
        } else if (v.indexOf('project:') === 0) {
          var pid = v.slice(8);
          var proj = S.getProject(pid);
          S.updateTask(taskId, { projectId: pid, areaId: proj ? proj.areaId : null }, { source: 'detail-update' });
        } else if (v.indexOf('area:') === 0) {
          S.updateTask(taskId, { projectId: null, areaId: v.slice(5) }, { source: 'detail-update' });
        }
      });
    }

    if (deleteBtn) {
      deleteBtn.addEventListener('click', function () {
        S.deleteTask(taskId);
      });
    }
  }

  Fanstodo.Detail = {
    renderDetail: renderDetail,
    buildContextOptions: buildContextOptions
  };
})(window);
