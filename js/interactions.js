/* ==========================================================================
   Fanstodo Unified Interactions — List + Kanban DnD, Filters, Quick Find, Backup
   ========================================================================== */
(function (global) {
  'use strict';

  var Fanstodo = (global.Fanstodo = global.Fanstodo || {});
  var U = Fanstodo.Utils;
  var S = Fanstodo.Store;

  var toastTimer = null;
  var searchFlatItems = [];
  var searchActiveIdx = 0;
  var pendingImportData = null;
  var pendingDeleteColId = null;
  var createListType = 'project';
  var createListColor = 'sky';
  var mobileSheetSchedule = { whenDate: null, isEvening: false, bucket: 'inbox' };
  var mobileSheetLabels = [];
  var isTouchDragging = false;

  /* ---------------- Toast (Undo & Feedback) ---------------- */
  function showToast(message, options) {
    var region = document.getElementById('toast-region');
    if (!region) return;
    var opts = options || {};

    if (toastTimer) clearTimeout(toastTimer);
    region.innerHTML =
      '<div class="toast" role="status">' +
      '<span>' + U.escapeHTML(message) + '</span>' +
      (opts.canUndo ? '<button type="button" class="toast-undo-btn" id="toast-undo-btn">Undo</button>' : '') +
      '</div>';

    var undoBtn = document.getElementById('toast-undo-btn');
    if (undoBtn) {
      undoBtn.addEventListener('click', function () {
        region.innerHTML = '';
        S.undo();
      });
    }

    toastTimer = setTimeout(function () {
      region.innerHTML = '';
    }, opts.canUndo ? 5000 : 3200);
  }

  /* ---------------- Mobile Sidebar Drawer ---------------- */
  function openSidebar() {
    var sb = document.getElementById('sidebar');
    var bd = document.getElementById('sidebar-backdrop');
    if (sb) sb.classList.add('open');
    if (bd) bd.classList.add('visible');
    if (Fanstodo.Motion) setTimeout(function () { Fanstodo.Motion.syncAll(true); }, 30);
  }

  function closeSidebar() {
    var sb = document.getElementById('sidebar');
    var bd = document.getElementById('sidebar-backdrop');
    if (sb) sb.classList.remove('open');
    if (bd) bd.classList.remove('visible');
  }

  /* ---------------- Modal Helpers ---------------- */
  function openModal(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
    if (Fanstodo.Motion) setTimeout(function () { Fanstodo.Motion.syncAll(true); }, 20);
  }

  function closeModal(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('open');
    el.setAttribute('aria-hidden', 'true');
  }

  function closeAllModals() {
    ['quick-add-modal', 'search-modal', 'create-list-modal', 'delete-col-modal', 'settings-modal'].forEach(closeModal);
  }

  function isAnyModalOpen() {
    return Boolean(document.querySelector('.modal-overlay.open'));
  }

  /* ---------------- Delete Kanban Column Modal ---------------- */
  function openDeleteColModal(colId) {
    var col = S.getKanbanList(colId);
    if (!col) return;
    if (S.getState().kanbanLists.length <= 1) {
      showToast('Minimal harus ada 1 kolom di papan Kanban.');
      return;
    }
    pendingDeleteColId = colId;
    var tasksInCol = S.getState().tasks.filter(function (t) { return t.kanbanListId === colId; });
    var others = S.getState().kanbanLists.filter(function (l) { return l.id !== colId; });
    var body = document.getElementById('delete-col-body');

    var html = '<p style="margin:0">Yakin ingin menghapus kolom <strong style="color:var(--text-primary)">' + U.escapeHTML(col.title) + '</strong>?</p>';
    if (tasksInCol.length > 0) {
      html += '<div class="form-field">';
      html += '<label class="form-label" for="move-col-cards-select">Kolom ini memiliki <strong class="tabular-nums">' + tasksInCol.length + '</strong> kartu. Pilih tindakan:</label>';
      html += '<select id="move-col-cards-select" class="text-input">';
      others.forEach(function (o) {
        html += '<option value="' + o.id + '">Pindahkan semua kartu ke "' + U.escapeHTML(o.title) + '"</option>';
      });
      html += '<option value="__delete__">Hapus kolom beserta seluruh kartunya</option>';
      html += '</select></div>';
    }
    if (body) body.innerHTML = html;
    openModal('delete-col-modal');
  }

  /* ---------------- Quick Find (Ctrl/Cmd + K) ---------------- */
  function openQuickFind() {
    closeSidebar();
    openModal('search-modal');
    var input = document.getElementById('search-input');
    if (input) {
      input.value = '';
      renderSearchResults('');
      setTimeout(function () { input.focus(); }, 30);
    }
  }

  function renderSearchResults(query) {
    var box = document.getElementById('search-results');
    var clearBtn = document.getElementById('search-clear-btn');
    if (!box) return;

    if (clearBtn) {
      if (query.trim()) clearBtn.classList.remove('hidden');
      else clearBtn.classList.add('hidden');
    }

    var res = S.searchAll(query);
    searchFlatItems = [];
    searchActiveIdx = 0;

    var html = '';

    var pushSection = function (label, items, mapFn) {
      if (!items.length) return;
      html += '<div class="command-group-label">' + U.escapeHTML(label) + '</div>';
      items.forEach(function (item) {
        var idx = searchFlatItems.length;
        var entry = mapFn(item);
        searchFlatItems.push(entry);
        html +=
          '<button type="button" class="command-item' + (idx === 0 ? ' active' : '') + '" data-search-idx="' + idx + '" role="option">' +
          '<div class="command-item-main">' +
          '<span class="command-item-title">' + U.highlightMatch(entry.title, query) + '</span>' +
          (entry.sub ? '<span class="command-item-sub">' + U.highlightMatch(entry.sub, query) + '</span>' : '') +
          '</div>' +
          '<span class="section-count">' + U.escapeHTML(entry.badge || '') + '</span>' +
          '</button>';
      });
    };

    pushSection(query.trim() ? 'Tugas Aktif' : 'Fokus Hari Ini', res.activeTasks, function (t) {
      var proj = t.projectId ? S.getProject(t.projectId) : null;
      var col = S.getKanbanList(t.kanbanListId);
      var subParts = [];
      if (proj) subParts.push(proj.title);
      if (col) subParts.push(col.title);
      if (t.notes) subParts.push(t.notes.slice(0, 50));
      return {
        kind: 'task',
        id: t.id,
        title: t.title,
        sub: subParts.join(' · '),
        badge: t.whenDate ? U.formatShortDate(t.whenDate) : (t.bucket === 'someday' ? 'Someday' : 'Aktif')
      };
    });

    pushSection('Projects', res.projects, function (p) {
      var prog = S.getProjectProgress(p.id);
      return { kind: 'project', id: p.id, title: p.title, sub: p.notes || '', badge: prog.done + '/' + prog.total };
    });

    pushSection('Areas', res.areas, function (a) {
      return { kind: 'area', id: a.id, title: a.name, sub: '', badge: 'Area' };
    });

    pushSection('Logbook (Selesai)', res.completedTasks, function (t) {
      return { kind: 'completed-task', id: t.id, title: t.title, sub: t.notes ? t.notes.slice(0, 60) : '', badge: 'Selesai' };
    });

    if (!searchFlatItems.length) {
      html = '<div style="padding:28px 16px;text-align:center;font-size:13.5px;color:var(--text-muted)">Tidak ditemukan hasil untuk "' + U.escapeHTML(query) + '".</div>';
    }

    box.innerHTML = html;
  }

  function executeSearchItem(idx) {
    var item = searchFlatItems[idx];
    if (!item) return;
    closeModal('search-modal');

    if (item.kind === 'task' || item.kind === 'completed-task') {
      S.setFilter({ due: 'all', projectId: null, areaId: null, source: 'nav' });
      S.setActiveView('todo');
      S.selectTask(item.id);
    } else if (item.kind === 'project') {
      S.setFilter({ due: 'all', projectId: item.id, areaId: null, source: 'nav' });
      S.setActiveView('todo');
      S.selectTask(null);
    } else if (item.kind === 'area') {
      S.setFilter({ due: 'all', projectId: null, areaId: item.id, source: 'nav' });
      S.setActiveView('todo');
      S.selectTask(null);
    }
  }

  /* ---------------- Mobile Quick-Add Sheet ---------------- */
  function openMobileQuickAdd(overrideDate, overrideEvening) {
    var ui = S.getUI();
    var view = ui.activeView;
    var today = U.todayISO();
    mobileSheetSchedule = { whenDate: null, isEvening: false, bucket: 'anytime' };
    mobileSheetLabels = [];

    if (overrideDate) {
      mobileSheetSchedule = { whenDate: overrideDate, isEvening: Boolean(overrideEvening), bucket: 'scheduled' };
    } else if (view === 'dashboard') {
      mobileSheetSchedule = { whenDate: ui.selectedDate || today, isEvening: false, bucket: 'scheduled' };
    }

    var titleInput = document.getElementById('quick-add-sheet-input');
    var notesInput = document.getElementById('quick-add-sheet-notes');
    var projSelect = document.getElementById('quick-add-sheet-project');
    if (titleInput) titleInput.value = '';
    if (notesInput) notesInput.value = '';
    if (projSelect) {
      projSelect.innerHTML = Fanstodo.Detail.buildContextOptions(null, null);
    }

    renderMobileQuickAddChips();
    renderMobileQuickAddLabels();
    openModal('quick-add-modal');
    setTimeout(function () { if (titleInput) titleInput.focus(); }, 60);
  }

  function renderMobileQuickAddLabels() {
    var box = document.getElementById('quick-add-sheet-labels');
    if (!box) return;
    var noneActive = mobileSheetLabels.length === 0;
    box.innerHTML = U.LABELS.map(function (l) {
      var sel = mobileSheetLabels.indexOf(l.id) !== -1;
      return (
        '<button type="button" class="label-toggle-btn' + (sel ? ' selected' : '') +
        '" data-sheet-label="' + l.id + '" style="background:' + l.bg + ';color:' + l.fg + '">' +
        (sel ? '✓ ' : '') + U.escapeHTML(l.name) + '</button>'
      );
    }).join('') +
      '<button type="button" class="label-none-btn' + (noneActive ? ' selected' : '') + '" data-sheet-label="__none__">Tanpa Label</button>';
  }

  function renderMobileQuickAddChips() {
    var box = document.getElementById('quick-add-sheet-chips');
    if (!box) return;
    var today = U.todayISO();
    var tomorrow = U.addDaysISO(today, 1);
    var m = mobileSheetSchedule;

    var chips = [
      { key: 'today', label: 'Hari Ini', active: m.whenDate === today && !m.isEvening },
      { key: 'evening', label: 'Malam Ini', active: m.whenDate === today && m.isEvening },
      { key: 'tomorrow', label: 'Besok', active: m.whenDate === tomorrow },
      { key: 'inbox', label: 'Inbox', active: !m.whenDate && m.bucket === 'inbox' },
      { key: 'someday', label: 'Someday', active: !m.whenDate && m.bucket === 'someday' }
    ];

    if (m.whenDate && m.whenDate !== today && m.whenDate !== tomorrow) {
      chips.unshift({ key: 'custom', label: U.formatShortDate(m.whenDate), active: true });
    }

    box.innerHTML = chips
      .map(function (c) {
        return '<button type="button" class="schedule-chip' + (c.active ? ' active' : '') + '" data-sheet-when="' + c.key + '">' + U.escapeHTML(c.label) + '</button>';
      })
      .join('');
  }

  /* ---------------- Create Area / Project Modal ---------------- */
  function openCreateListModal() {
    createListType = 'project';
    createListColor = 'sky';
    updateCreateListModalUI();
    openModal('create-list-modal');
    var nameInput = document.getElementById('create-list-name');
    if (nameInput) {
      nameInput.value = '';
      setTimeout(function () { nameInput.focus(); }, 40);
    }
    var notesInput = document.getElementById('create-project-notes');
    if (notesInput) notesInput.value = '';
  }

  function updateCreateListModalUI() {
    document.querySelectorAll('[data-create-type]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-create-type') === createListType);
    });
    var nameLabel = document.getElementById('create-list-name-label');
    var nameInput = document.getElementById('create-list-name');
    var areaField = document.getElementById('create-project-area-field');
    var notesField = document.getElementById('create-project-notes-field');
    var areaSelect = document.getElementById('create-project-area');

    if (createListType === 'project') {
      if (nameLabel) nameLabel.textContent = 'Nama Project';
      if (nameInput) nameInput.placeholder = 'mis. Redesign Website';
      if (areaField) areaField.classList.remove('hidden');
      if (notesField) notesField.classList.remove('hidden');
      if (areaSelect) {
        var areas = S.getState().areas;
        areaSelect.innerHTML =
          '<option value="">Tanpa Area (Mandiri)</option>' +
          areas.map(function (a) { return '<option value="' + a.id + '">' + U.escapeHTML(a.name) + '</option>'; }).join('');
      }
    } else {
      if (nameLabel) nameLabel.textContent = 'Nama Area';
      if (nameInput) nameInput.placeholder = 'mis. Keuangan, Belajar, Keluarga';
      if (areaField) areaField.classList.add('hidden');
      if (notesField) notesField.classList.add('hidden');
    }

    var picker = document.getElementById('color-picker-row');
    if (picker) {
      picker.innerHTML = U.SWATCH_COLORS.map(function (c) {
        return (
          '<button type="button" class="color-swatch-btn' + (c.key === createListColor ? ' active' : '') +
          '" data-pick-color="' + c.key + '" style="background:' + c.css + '" title="' + U.escapeHTML(c.label) + '" aria-label="' + U.escapeHTML(c.label) + '"></button>'
        );
      }).join('');
    }
  }

  /* ---------------- Settings & JSON Backup Modal ---------------- */
  function openSettingsModal() {
    closeSidebar();
    pendingImportData = null;
    var preview = document.getElementById('import-preview-box');
    if (preview) preview.classList.add('hidden');
    var fileInput = document.getElementById('import-json-input');
    if (fileInput) fileInput.value = '';

    updateSettingsUI();
    openModal('settings-modal');
  }

  function updateSettingsUI() {
    var pref = 'light';
    try { pref = localStorage.getItem('fanstodo_theme') || 'light'; } catch (e) {}
    document.querySelectorAll('[data-theme-choice]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-theme-choice') === pref);
    });

    var notifBtn = document.getElementById('enable-notifications-btn');
    var notifDesc = document.getElementById('notification-status-text');
    if (!('Notification' in global)) {
      if (notifDesc) notifDesc.textContent = 'Peramban ini tidak mendukung notifikasi sistem (pengingat tetap tampil di dalam aplikasi).';
      if (notifBtn) notifBtn.classList.add('hidden');
    } else if (Notification.permission === 'granted') {
      if (notifDesc) notifDesc.textContent = 'Notifikasi pengingat aktif.';
      if (notifBtn) { notifBtn.textContent = 'Aktif'; notifBtn.disabled = true; }
    } else if (Notification.permission === 'denied') {
      if (notifDesc) notifDesc.textContent = 'Izin notifikasi ditolak di pengaturan peramban.';
      if (notifBtn) { notifBtn.textContent = 'Ditolak'; notifBtn.disabled = true; }
    }

    if (Fanstodo.Sheets) {
      updateSheetsUI(Fanstodo.Sheets.getStatus(), true);
    }
    if (Fanstodo.Security) {
      updateAppLockUI(Fanstodo.Security.getLockStatus());
      updateBackupReminderUI();
    }
  }

  function updateAppLockUI(st) {
    if (!st) return;
    var overlay = document.getElementById('app-lock-overlay');
    if (overlay) {
      overlay.classList.toggle('hidden', !st.locked);
      if (st.locked) {
        var inp = document.getElementById('app-lock-pin-input');
        var err = document.getElementById('app-lock-error');
        if (err) err.classList.add('hidden');
        if (inp) { inp.value = ''; setTimeout(function () { inp.focus(); }, 40); }
      }
    }

    var lockHeaderBtn = document.getElementById('lock-now-btn');
    if (lockHeaderBtn) lockHeaderBtn.classList.toggle('hidden', !st.enabled);

    var dot = document.getElementById('applock-status-dot');
    var txt = document.getElementById('applock-status-text');
    var pinLabel = document.getElementById('applock-pin-label');
    var saveBtn = document.getElementById('applock-save-btn');
    var lockBtn = document.getElementById('applock-lock-btn');
    var disBtn = document.getElementById('applock-disable-btn');
    var idleSel = document.getElementById('applock-idle-select');

    if (dot) dot.className = 'sheets-status-dot ' + (st.enabled ? 'synced' : 'disconnected');
    if (txt) {
      txt.textContent = st.enabled
        ? 'App Lock aktif (SHA-256)' + (st.idleMinutes > 0 ? ' · Auto-lock ' + st.idleMinutes + ' menit.' : ' · Auto-lock nonaktif.')
        : 'App Lock nonaktif.';
    }
    if (pinLabel) pinLabel.textContent = st.enabled ? 'Ganti PIN / Masukkan PIN (4–6 angka)' : 'PIN Baru (4–6 angka)';
    if (saveBtn) saveBtn.textContent = st.enabled ? 'Ubah PIN' : 'Aktifkan PIN';
    if (lockBtn) lockBtn.classList.toggle('hidden', !st.enabled);
    if (disBtn) disBtn.classList.toggle('hidden', !st.enabled);
    if (idleSel) idleSel.value = String(st.idleMinutes);
  }

  function updateBackupReminderUI() {
    if (!Fanstodo.Security) return;
    var el = document.getElementById('backup-reminder-banner');
    if (!el) return;
    var info = Fanstodo.Security.getBackupReminder();
    el.textContent = info.label;
    el.classList.toggle('warn', Boolean(info.needsReminder));
  }

  function updateSheetsUI(st, populateInputs) {
    if (!st) return;
    var sidebarStatus = document.getElementById('sidebar-sync-status');
    var sidebarDot = document.getElementById('sidebar-sync-dot');
    if (sidebarDot) {
      sidebarDot.className = 'sheets-status-dot ' + (st.connected ? (st.state || 'synced') : 'disconnected');
    }
    var topbarDot = document.getElementById('topbar-sync-dot');
    if (topbarDot) {
      topbarDot.className = 'sheets-status-dot ' + (st.connected ? (st.state || 'synced') : 'disconnected');
    }
    if (sidebarStatus) {
      if (!st.connected) {
        sidebarStatus.textContent = 'Mode Lokal · Pengaturan';
      } else if (st.state === 'syncing') {
        sidebarStatus.textContent = 'Menyimpan · Spreadsheet';
      } else if (st.state === 'offline') {
        sidebarStatus.textContent = 'Offline · Cache lokal';
      } else if (st.state === 'error') {
        sidebarStatus.textContent = 'Cek koneksi · Spreadsheet';
      } else {
        sidebarStatus.textContent = 'Tersinkron · Spreadsheet';
      }
    }

    var dot = document.getElementById('sheets-status-dot');
    var txt = document.getElementById('sheets-status-text');
    var pullBtn = document.getElementById('sheets-pull-btn');
    var pushBtn = document.getElementById('sheets-push-btn');
    var discBtn = document.getElementById('sheets-disconnect-btn');
    var connBtn = document.getElementById('sheets-connect-btn');

    if (dot) dot.className = 'sheets-status-dot ' + (st.state || 'disconnected');
    if (txt) txt.textContent = st.message || '';
    if (pullBtn) pullBtn.classList.toggle('hidden', !st.connected);
    if (pushBtn) pushBtn.classList.toggle('hidden', !st.connected);
    if (discBtn) discBtn.classList.toggle('hidden', !st.connected || Boolean(st.nativeHost));
    if (connBtn) {
      connBtn.classList.toggle('hidden', Boolean(st.nativeHost));
      connBtn.disabled = st.state === 'syncing';
      connBtn.textContent = st.state === 'syncing'
        ? 'Menghubungkan...'
        : (st.connected ? 'Simpan & Sinkronkan' : 'Hubungkan & Sinkronkan');
    }

    var urlField = document.getElementById('sheets-url-input');
    var tokField = document.getElementById('sheets-token-input');
    if (urlField && urlField.parentElement) urlField.parentElement.classList.toggle('hidden', Boolean(st.nativeHost));
    if (tokField && tokField.parentElement) tokField.parentElement.classList.toggle('hidden', Boolean(st.nativeHost));

    if (populateInputs) {
      var urlEl = document.getElementById('sheets-url-input');
      var tokEl = document.getElementById('sheets-token-input');
      var autoEl = document.getElementById('sheets-autosync-toggle');
      if (urlEl) urlEl.value = st.url || '';
      if (tokEl) tokEl.value = st.token || '';
      if (autoEl) autoEl.checked = st.autoSync !== false;
    }
  }

  function downloadJSONFile(obj, filename) {
    var blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function triggerExportJSON() {
    var payload = S.buildExportPayload();
    var passEl = document.getElementById('backup-password-input');
    var password = passEl ? passEl.value.trim() : '';

    if (password && Fanstodo.Security) {
      Fanstodo.Security.encryptBackup(payload, password)
        .then(function (encryptedObj) {
          downloadJSONFile(encryptedObj, 'fanstodo-backup-encrypted-' + U.todayISO() + '.json');
          if (passEl) passEl.value = '';
          Fanstodo.Security.recordBackup();
          updateBackupReminderUI();
          showToast('Backup JSON terenkripsi (AES-GCM) berhasil diunduh.');
        })
        .catch(function (err) {
          showToast(err.message || 'Gagal mengenkripsi backup.');
        });
      return;
    }

    downloadJSONFile(payload, 'fanstodo-backup-' + U.todayISO() + '.json');
    if (Fanstodo.Security) {
      Fanstodo.Security.recordBackup();
      updateBackupReminderUI();
    }
    showToast('Backup JSON berhasil diunduh.');
  }

  function renderImportPreview(res) {
    var preview = document.getElementById('import-preview-box');
    if (!preview) return;
    preview.classList.remove('hidden');
    if (!res.ok) {
      pendingImportData = null;
      preview.innerHTML = '<div style="color:var(--accent-danger)">' + U.escapeHTML(res.error) + '</div>';
      return;
    }
    pendingImportData = res.data;
    preview.innerHTML =
      '<div><strong>Siap diimpor:</strong> ' +
      '<span class="tabular-nums">' + res.counts.tasks + ' tugas</span>, ' +
      '<span class="tabular-nums">' + res.counts.projects + ' project</span>, ' +
      '<span class="tabular-nums">' + res.counts.areas + ' area</span>, ' +
      '<span class="tabular-nums">' + res.counts.kanbanLists + ' kolom papan</span>.</div>' +
      '<div class="import-preview-actions">' +
      '<button type="button" class="btn-primary" id="import-merge-btn">Gabungkan (Merge)</button>' +
      '<button type="button" class="btn-danger-ghost" id="import-replace-btn">Timpa Semua Data</button>' +
      '</div>';

    document.getElementById('import-merge-btn').addEventListener('click', function () {
      if (!pendingImportData) return;
      S.applyImport(pendingImportData, 'merge');
      closeModal('settings-modal');
    });

    document.getElementById('import-replace-btn').addEventListener('click', function () {
      if (!pendingImportData) return;
      S.applyImport(pendingImportData, 'replace');
      closeModal('settings-modal');
    });
  }

  function handleImportFile(file) {
    var preview = document.getElementById('import-preview-box');
    if (!file || !preview) return;
    var reader = new FileReader();
    reader.onload = function () {
      var rawText = String(reader.result || '');
      var parsed = null;
      try { parsed = JSON.parse(rawText); } catch (e) {}

      if (parsed && Fanstodo.Security && Fanstodo.Security.isEncryptedBackup(parsed)) {
        pendingImportData = null;
        preview.classList.remove('hidden');
        preview.innerHTML =
          '<div><strong>Berkas backup terenkripsi (AES-GCM).</strong> Masukkan password untuk membuka:</div>' +
          '<div style="display:flex;gap:8px;align-items:center">' +
          '<input id="import-decrypt-pass" type="password" class="text-input" placeholder="Password enkripsi..." autocomplete="off" />' +
          '<button type="button" id="import-decrypt-btn" class="btn-primary">Dekripsi</button>' +
          '</div>' +
          '<div id="import-decrypt-err" class="hidden" style="color:var(--accent-danger);font-size:12.5px"></div>';

        var runDecrypt = function () {
          var pInp = document.getElementById('import-decrypt-pass');
          var errEl = document.getElementById('import-decrypt-err');
          Fanstodo.Security.decryptBackup(parsed, pInp ? pInp.value : '')
            .then(function (plainText) {
              renderImportPreview(S.validateImportJSON(plainText));
            })
            .catch(function (err) {
              if (errEl) { errEl.textContent = err.message; errEl.classList.remove('hidden'); }
            });
        };
        document.getElementById('import-decrypt-btn').addEventListener('click', runDecrypt);
        document.getElementById('import-decrypt-pass').addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter') { ev.preventDefault(); runDecrypt(); }
        });
        return;
      }

      renderImportPreview(S.validateImportJSON(rawText));
    };
    reader.readAsText(file);
  }

  /* ---------------- Unified Drag & Drop (List Rows + Kanban Cards + Kanban Columns) ---------------- */
  function bindDragAndDrop() {
    var main = document.getElementById('main-container');
    if (!main) return;

    var drag = { kind: null, id: null }; // kind: 'task' | 'col'

    function clearDragIndicators() {
      main.querySelectorAll('.drag-over-top, .drag-over-bottom, .dragging, .drop-target-active, .col-dragging, .col-drop-left, .col-drop-right, .card-drop-highlight').forEach(function (el) {
        el.classList.remove('drag-over-top', 'drag-over-bottom', 'dragging', 'drop-target-active', 'col-dragging', 'col-drop-left', 'col-drop-right', 'card-drop-highlight');
      });
    }

    main.addEventListener('dragstart', function (e) {
      var colGrip = e.target.closest('[data-col-grip]');
      if (colGrip) {
        drag = { kind: 'col', id: colGrip.getAttribute('data-col-grip') };
        var colEl = colGrip.closest('.kanban-col');
        if (colEl) colEl.classList.add('col-dragging');
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', 'col:' + drag.id); } catch (err) {}
        return;
      }

      var item = e.target.closest('.task-row[draggable="true"], .kanban-card[draggable="true"], .sticky-note[draggable="true"]');
      if (!item) return;
      drag = { kind: 'task', id: item.getAttribute('data-task-id') };
      item.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', 'task:' + drag.id); } catch (err) {}
    });

    main.addEventListener('dragover', function (e) {
      if (!drag.kind) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';

      // Auto-scroll Kanban board horizontally near edges
      var board = document.getElementById('kanban-board');
      if (board) {
        var bRect = board.getBoundingClientRect();
        if (e.clientX < bRect.left + 54) board.scrollLeft -= 12;
        else if (e.clientX > bRect.right - 54) board.scrollLeft += 12;
      }

      main.querySelectorAll('.drag-over-top, .drag-over-bottom, .drop-target-active, .col-drop-left, .col-drop-right, .card-drop-highlight').forEach(function (el) {
        el.classList.remove('drag-over-top', 'drag-over-bottom', 'drop-target-active', 'col-drop-left', 'col-drop-right', 'card-drop-highlight');
      });

      if (drag.kind === 'col') {
        var overCol = e.target.closest('.kanban-col[data-kanban-col]');
        if (overCol && overCol.getAttribute('data-kanban-col') !== drag.id) {
          var cr = overCol.getBoundingClientRect();
          overCol.classList.add(e.clientX > cr.left + cr.width / 2 ? 'col-drop-right' : 'col-drop-left');
        }
        return;
      }

      // Kanban Card Drop Target
      var kbCol = e.target.closest('.kanban-col[data-kanban-col]');
      if (kbCol) {
        kbCol.classList.add('card-drop-highlight');
        var overCard = e.target.closest('.kanban-card[data-task-id]');
        if (overCard && overCard.getAttribute('data-task-id') !== drag.id) {
          var kRect = overCard.getBoundingClientRect();
          overCard.classList.add((e.clientY - kRect.top) > kRect.height / 2 ? 'drag-over-bottom' : 'drag-over-top');
        }
        return;
      }

      // Sticky Note Drop Target (Pinboard)
      var overNote = e.target.closest('.sticky-note[data-task-id]');
      if (overNote && overNote.getAttribute('data-task-id') !== drag.id) {
        var nRect = overNote.getBoundingClientRect();
        overNote.classList.add(e.clientX > nRect.left + nRect.width / 2 ? 'drag-over-bottom' : 'drag-over-top');
        return;
      }

      // List Row Drop Target
      var row = e.target.closest('.task-row[data-task-id]');
      if (row && row.getAttribute('data-task-id') !== drag.id) {
        var rect = row.getBoundingClientRect();
        row.classList.add((e.clientY - rect.top) > rect.height / 2 ? 'drag-over-bottom' : 'drag-over-top');
        return;
      }

      var section = e.target.closest('[data-drop-section], [data-drop-date]');
      if (section) section.classList.add('drop-target-active');
    });

    main.addEventListener('drop', function (e) {
      if (!drag.kind) return;
      e.preventDefault();

      if (drag.kind === 'col') {
        var overCol = e.target.closest('.kanban-col[data-kanban-col]');
        if (overCol && overCol.getAttribute('data-kanban-col') !== drag.id) {
          var cr = overCol.getBoundingClientRect();
          S.reorderKanbanList(drag.id, overCol.getAttribute('data-kanban-col'), e.clientX > cr.left + cr.width / 2);
        }
      } else if (drag.kind === 'task') {
        var kbCol = e.target.closest('.kanban-col[data-kanban-col]');
        if (kbCol) {
          var colId = kbCol.getAttribute('data-kanban-col');
          var overCard = e.target.closest('.kanban-card[data-task-id]');
          if (overCard && overCard.getAttribute('data-task-id') !== drag.id) {
            var kRect = overCard.getBoundingClientRect();
            var kPos = (e.clientY - kRect.top) > kRect.height / 2 ? 'after' : 'before';
            S.reorderTask(drag.id, overCard.getAttribute('data-task-id'), kPos, { kanbanListId: colId });
          } else {
            S.reorderTask(drag.id, null, 'after', { kanbanListId: colId });
          }
        } else {
          var overNote = e.target.closest('.sticky-note[data-task-id]');
          var row = e.target.closest('.task-row[data-task-id]');
          var section = e.target.closest('[data-drop-section], [data-drop-date]');
          var overrides = {};
          if (section) {
            var secType = section.getAttribute('data-drop-section');
            var dropDate = section.getAttribute('data-drop-date');
            if (secType === 'evening') { overrides.isEvening = true; overrides.whenDate = U.todayISO(); }
            else if (secType === 'daytime') { overrides.isEvening = false; }
            if (dropDate) overrides.whenDate = dropDate;
          }
          if (overNote && overNote.getAttribute('data-task-id') !== drag.id) {
            var nRect = overNote.getBoundingClientRect();
            var nPos = e.clientX > nRect.left + nRect.width / 2 ? 'after' : 'before';
            S.reorderTask(drag.id, overNote.getAttribute('data-task-id'), nPos, overrides);
          } else if (row && row.getAttribute('data-task-id') !== drag.id) {
            var rect = row.getBoundingClientRect();
            var position = (e.clientY - rect.top) > rect.height / 2 ? 'after' : 'before';
            S.reorderTask(drag.id, row.getAttribute('data-task-id'), position, overrides);
          } else if (Object.keys(overrides).length > 0) {
            S.reorderTask(drag.id, null, 'after', overrides);
          }
        }
      }

      clearDragIndicators();
      drag = { kind: null, id: null };
    });

    main.addEventListener('dragend', function () {
      clearDragIndicators();
      drag = { kind: null, id: null };
    });

    // Mobile Touch Drag-and-Drop (Instant on Kanban Col Grip, Long-Press on List Row or Kanban Card)
    main.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) return;
      var colGrip = e.target.closest('[data-col-grip]');
      if (!colGrip && e.target.closest('button, input, textarea, select')) return;

      var taskItem = !colGrip ? e.target.closest('.task-row[draggable="true"], .kanban-card[draggable="true"]') : null;
      if (!colGrip && !taskItem) return;

      var t0 = e.touches[0];
      var startX = t0.clientX;
      var startY = t0.clientY;
      var active = null;
      var ghost = null;
      var dropInfo = null;

      var activate = function () {
        isTouchDragging = true;
        var sourceEl = colGrip ? colGrip.closest('.kanban-col') : taskItem;
        var rect = sourceEl.getBoundingClientRect();
        active = {
          kind: colGrip ? 'col' : 'task',
          id: colGrip ? colGrip.getAttribute('data-col-grip') : taskItem.getAttribute('data-task-id'),
          offsetX: startX - rect.left,
          offsetY: startY - rect.top
        };
        sourceEl.classList.add(active.kind === 'col' ? 'col-dragging' : 'dragging');
        ghost = sourceEl.cloneNode(true);
        ghost.classList.add('drag-ghost');
        ghost.style.width = rect.width + 'px';
        ghost.style.left = rect.left + 'px';
        ghost.style.top = rect.top + 'px';
        document.body.appendChild(ghost);
        if (navigator.vibrate) navigator.vibrate(14);
      };

      var timer = colGrip ? (activate(), null) : setTimeout(activate, 260);

      var onMove = function (ev) {
        var t = ev.touches[0];
        if (!active) {
          if (Math.abs(t.clientX - startX) > 10 || Math.abs(t.clientY - startY) > 10) {
            clearTimeout(timer);
            cleanup();
          }
          return;
        }
        ev.preventDefault();
        ghost.style.left = (t.clientX - active.offsetX) + 'px';
        ghost.style.top = (t.clientY - active.offsetY) + 'px';

        var board = document.getElementById('kanban-board');
        if (board) {
          if (t.clientX < 46) board.scrollLeft -= 14;
          else if (t.clientX > window.innerWidth - 46) board.scrollLeft += 14;
        }

        ghost.style.visibility = 'hidden';
        var under = document.elementFromPoint(t.clientX, t.clientY);
        ghost.style.visibility = 'visible';

        main.querySelectorAll('.drag-over-top, .drag-over-bottom, .drop-target-active, .col-drop-left, .col-drop-right, .card-drop-highlight').forEach(function (n) {
          n.classList.remove('drag-over-top', 'drag-over-bottom', 'drop-target-active', 'col-drop-left', 'col-drop-right', 'card-drop-highlight');
        });

        if (active.kind === 'col') {
          var overCol = under && under.closest ? under.closest('.kanban-col[data-kanban-col]') : null;
          if (overCol && overCol.getAttribute('data-kanban-col') !== active.id) {
            var cr = overCol.getBoundingClientRect();
            var cAfter = t.clientX > cr.left + cr.width / 2;
            overCol.classList.add(cAfter ? 'col-drop-right' : 'col-drop-left');
            dropInfo = { colId: overCol.getAttribute('data-kanban-col'), after: cAfter };
          } else {
            dropInfo = null;
          }
          return;
        }

        var kbCol = under && under.closest ? under.closest('.kanban-col[data-kanban-col]') : null;
        if (kbCol) {
          kbCol.classList.add('card-drop-highlight');
          var overCard = under && under.closest ? under.closest('.kanban-card[data-task-id]') : null;
          if (overCard && overCard.getAttribute('data-task-id') !== active.id) {
            var kr = overCard.getBoundingClientRect();
            var pos = (t.clientY - kr.top) > kr.height / 2 ? 'after' : 'before';
            overCard.classList.add(pos === 'after' ? 'drag-over-bottom' : 'drag-over-top');
            dropInfo = { targetId: overCard.getAttribute('data-task-id'), pos: pos, overrides: { kanbanListId: kbCol.getAttribute('data-kanban-col') } };
          } else {
            dropInfo = { targetId: null, pos: 'after', overrides: { kanbanListId: kbCol.getAttribute('data-kanban-col') } };
          }
          return;
        }

        var overRow = under && under.closest ? under.closest('.task-row[data-task-id]') : null;
        var overSec = under && under.closest ? under.closest('[data-drop-section], [data-drop-date]') : null;
        var overrides = {};
        if (overSec) {
          var st = overSec.getAttribute('data-drop-section');
          var dd = overSec.getAttribute('data-drop-date');
          if (st === 'evening') { overrides.isEvening = true; overrides.whenDate = U.todayISO(); }
          if (st === 'daytime') { overrides.isEvening = false; }
          if (dd) overrides.whenDate = dd;
        }
        if (overRow && overRow.getAttribute('data-task-id') !== active.id) {
          var rr = overRow.getBoundingClientRect();
          var rPos = (t.clientY - rr.top) > rr.height / 2 ? 'after' : 'before';
          overRow.classList.add(rPos === 'after' ? 'drag-over-bottom' : 'drag-over-top');
          dropInfo = { targetId: overRow.getAttribute('data-task-id'), pos: rPos, overrides: overrides };
        } else if (Object.keys(overrides).length) {
          overSec.classList.add('drop-target-active');
          dropInfo = { targetId: null, pos: 'after', overrides: overrides };
        } else {
          dropInfo = null;
        }
      };

      var onEnd = function () {
        clearTimeout(timer);
        if (active) {
          if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
          clearDragIndicators();
          if (dropInfo) {
            if (active.kind === 'col') {
              S.reorderKanbanList(active.id, dropInfo.colId, dropInfo.after);
            } else {
              S.reorderTask(active.id, dropInfo.targetId, dropInfo.pos, dropInfo.overrides);
            }
          }
          setTimeout(function () { isTouchDragging = false; }, 60);
        }
        cleanup();
      };

      var cleanup = function () {
        document.removeEventListener('touchmove', onMove, false);
        document.removeEventListener('touchend', onEnd);
        document.removeEventListener('touchcancel', onEnd);
      };

      document.addEventListener('touchmove', onMove, { passive: false });
      document.addEventListener('touchend', onEnd);
      document.addEventListener('touchcancel', onEnd);
    }, { passive: true });
  }

  /* ---------------- Mobile Edge Swipe & Bottom Sheet Swipe Down ---------------- */
  function bindMobileGestures() {
    var edgeStartX = null;
    var edgeStartY = null;
    document.addEventListener('touchstart', function (e) {
      if (window.innerWidth > 768 || e.touches.length !== 1) return;
      var x = e.touches[0].clientX;
      if (x <= 24) { edgeStartX = x; edgeStartY = e.touches[0].clientY; }
      else { edgeStartX = null; }
    }, { passive: true });

    document.addEventListener('touchend', function (e) {
      if (edgeStartX === null || isTouchDragging) { edgeStartX = null; return; }
      var t = e.changedTouches[0];
      if (t.clientX - edgeStartX > 60 && Math.abs(t.clientY - edgeStartY) < 60) openSidebar();
      edgeStartX = null;
    }, { passive: true });

    var dragZone = document.getElementById('detail-drag-zone');
    var detailPanel = document.getElementById('detail-panel');
    if (dragZone && detailPanel) {
      var sheetStartY = 0;
      dragZone.addEventListener('touchstart', function (e) {
        sheetStartY = e.touches[0].clientY;
        detailPanel.style.transition = 'none';
      }, { passive: true });

      dragZone.addEventListener('touchmove', function (e) {
        var dy = Math.max(0, e.touches[0].clientY - sheetStartY);
        detailPanel.style.transform = 'translateY(' + dy + 'px)';
      }, { passive: true });

      dragZone.addEventListener('touchend', function (e) {
        var dy = e.changedTouches[0].clientY - sheetStartY;
        detailPanel.style.transition = '';
        detailPanel.style.transform = '';
        if (dy > 80) S.selectTask(null);
      }, { passive: true });
    }
  }

  /* ---------------- Keyboard Navigation & Shortcuts ---------------- */
  function getVisibleTaskIds() {
    var nodes = document.querySelectorAll('#main-container .task-row[data-task-id], #main-container .kanban-card[data-task-id]');
    var ids = [];
    nodes.forEach(function (n) { ids.push(n.getAttribute('data-task-id')); });
    return ids;
  }

  function bindKeyboardShortcuts() {
    document.addEventListener('keydown', function (e) {
      var tag = document.activeElement && document.activeElement.tagName;
      var isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' ||
        (document.activeElement && document.activeElement.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openQuickFind();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && !isTyping) {
        e.preventDefault();
        S.undo();
        return;
      }

      if (e.key === 'Escape') {
        if (isAnyModalOpen()) { closeAllModals(); return; }
        if (S.getUI().addingKanbanCol) { S.setAddingKanbanCol(false); return; }
        var sb = document.getElementById('sidebar');
        if (sb && sb.classList.contains('open')) { closeSidebar(); return; }
        if (S.getUI().selectedTaskId) S.selectTask(null);
        return;
      }

      if (isTyping || isAnyModalOpen()) return;
      if (Fanstodo.Security && Fanstodo.Security.getLockStatus().locked) return;

      // '/' -> Quick Search (inline Kanban search if visible, else Quick Find palette)
      if (e.key === '/') {
        e.preventDefault();
        var inlineSearch = document.getElementById('kanban-quick-search-input');
        if (inlineSearch) {
          inlineSearch.focus();
          inlineSearch.select();
        } else {
          openQuickFind();
        }
        return;
      }

      if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        if (window.innerWidth <= 768) {
          openMobileQuickAdd();
        } else {
          var qa = document.getElementById('calendar-day-add-input') ||
            document.getElementById('pinboard-quick-input') ||
            document.getElementById('inline-quick-add-input') ||
            document.querySelector('.kanban-quick-input');
          if (qa) qa.focus();
        }
        return;
      }

      var viewKeys = {
        '1': 'dashboard',
        '2': 'week',
        '3': 'todo',
        '4': 'focus'
      };
      if (viewKeys[e.key]) {
        e.preventDefault();
        S.setActiveView(viewKeys[e.key]);
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        var ids = getVisibleTaskIds();
        if (!ids.length) return;
        e.preventDefault();
        var ui = S.getUI();
        var cur = ids.indexOf(ui.focusedTaskId || ui.selectedTaskId);
        var nextIdx = e.key === 'ArrowDown'
          ? (cur < 0 ? 0 : Math.min(ids.length - 1, cur + 1))
          : (cur <= 0 ? 0 : cur - 1);
        var nextId = ids[nextIdx];
        S.setFocusedTask(nextId);
        document.querySelectorAll('#main-container .task-row, #main-container .kanban-card').forEach(function (r) {
          r.classList.toggle('kbd-focused', r.getAttribute('data-task-id') === nextId && ui.selectedTaskId !== nextId);
        });
        var rowEl = document.querySelector('#main-container [data-task-id="' + nextId + '"]');
        if (rowEl) rowEl.scrollIntoView({ block: 'nearest' });
        return;
      }

      if (e.key === 'Enter') {
        var focusId = S.getUI().focusedTaskId;
        if (focusId) { e.preventDefault(); S.selectTask(focusId); }
        return;
      }

      if (e.key === ' ') {
        var targetId = S.getUI().focusedTaskId || S.getUI().selectedTaskId;
        if (targetId) { e.preventDefault(); S.toggleTaskCompletion(targetId); }
      }
    });
  }

  /* ---------------- Main Event Delegation ---------------- */
  function init() {
    S.setToastHandler(showToast);

    var sidebarNav = document.getElementById('sidebar-nav');
    if (sidebarNav) {
      sidebarNav.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-nav]');
        if (btn) {
          var targetNav = btn.getAttribute('data-nav');
          if (targetNav === 'todo') {
            S.navigate({ activeView: 'todo', due: 'all', projectId: null, areaId: null });
          } else {
            S.navigate({ activeView: targetNav });
          }
          closeSidebar();
          return;
        }
        var jumpTodoSb = e.target.closest('[data-jump-todo]');
        if (jumpTodoSb) {
          S.navigate({
            activeView: 'todo',
            displayMode: jumpTodoSb.getAttribute('data-jump-todo'),
            due: 'all',
            projectId: null,
            areaId: null
          });
          closeSidebar();
          return;
        }
        var smartBtn = e.target.closest('[data-smart-due]');
        if (smartBtn) {
          S.navigate({ activeView: 'todo', displayMode: 'list', due: smartBtn.getAttribute('data-smart-due'), projectId: null, areaId: null });
          closeSidebar();
          return;
        }
        var projBtn = e.target.closest('[data-filter-project]');
        if (projBtn) {
          S.navigate({ activeView: 'todo', displayMode: 'list', due: 'all', projectId: projBtn.getAttribute('data-filter-project'), areaId: null });
          closeSidebar();
          return;
        }
        var areaBtn = e.target.closest('[data-filter-area]');
        if (areaBtn) {
          S.navigate({ activeView: 'todo', displayMode: 'list', due: 'all', projectId: null, areaId: areaBtn.getAttribute('data-filter-area') });
          closeSidebar();
        }
      });
    }

    var menuBtn = document.getElementById('mobile-menu-btn');
    var closeSbBtn = document.getElementById('sidebar-close-btn');
    var sbBackdrop = document.getElementById('sidebar-backdrop');
    var detailBackdrop = document.getElementById('detail-backdrop');
    if (menuBtn) menuBtn.addEventListener('click', openSidebar);
    if (closeSbBtn) closeSbBtn.addEventListener('click', closeSidebar);
    if (sbBackdrop) sbBackdrop.addEventListener('click', closeSidebar);
    if (detailBackdrop) detailBackdrop.addEventListener('click', function () { S.selectTask(null); });

    var qfBtn = document.getElementById('quick-find-trigger');
    var mSearchBtn = document.getElementById('mobile-search-btn');
    var mQuickAddBtn = document.getElementById('mobile-quick-add-btn');
    var mSettingsBtn = document.getElementById('mobile-settings-btn');
    if (qfBtn) qfBtn.addEventListener('click', openQuickFind);
    if (mSearchBtn) mSearchBtn.addEventListener('click', openQuickFind);
    if (mQuickAddBtn) mQuickAddBtn.addEventListener('click', function () { openMobileQuickAdd(); });
    if (mSettingsBtn) mSettingsBtn.addEventListener('click', openSettingsModal);

    var fab = document.getElementById('mobile-fab');
    if (fab) fab.addEventListener('click', function () { openMobileQuickAdd(); });

    var newListBtn = document.getElementById('new-list-btn');
    if (newListBtn) newListBtn.addEventListener('click', openCreateListModal);

    var settingsBtn = document.getElementById('settings-btn');
    if (settingsBtn) settingsBtn.addEventListener('click', openSettingsModal);

    // Mobile Bottom Navigation Bar (< 768px)
    var bottomNav = document.getElementById('mobile-bottom-nav');
    if (bottomNav) {
      bottomNav.addEventListener('click', function (e) {
        var navBtn = e.target.closest('[data-bottom-nav]');
        if (navBtn) {
          S.setActiveView(navBtn.getAttribute('data-bottom-nav'));
          closeSidebar();
          return;
        }
        if (e.target.closest('#mobile-bottom-add')) { openMobileQuickAdd(); return; }
        if (e.target.closest('#mobile-bottom-search')) { openQuickFind(); return; }
        if (e.target.closest('#mobile-bottom-settings')) { openSettingsModal(); }
      });
    }

    // Confirm Delete Kanban Column
    var confirmDelColBtn = document.getElementById('confirm-delete-col-btn');
    if (confirmDelColBtn) {
      confirmDelColBtn.addEventListener('click', function () {
        if (!pendingDeleteColId) return;
        var sel = document.getElementById('move-col-cards-select');
        var action = sel ? sel.value : '__delete__';
        S.deleteKanbanList(pendingDeleteColId, action);
        pendingDeleteColId = null;
        closeModal('delete-col-modal');
      });
    }

    document.addEventListener('click', function (e) {
      var closeTrigger = e.target.closest('[data-close-modal]');
      if (closeTrigger) { closeModal(closeTrigger.getAttribute('data-close-modal')); return; }
      if (e.target.classList && e.target.classList.contains('modal-overlay')) closeModal(e.target.id);
    });

    // Main Canvas Delegated Interactions
    var main = document.getElementById('main-container');
    if (main) {
      main.addEventListener('click', function (e) {
        // Floating Liquid Glass Top Bar Actions
        if (e.target.closest('[data-open-drawer]')) { openSidebar(); return; }
        if (e.target.closest('[data-open-search]')) { openQuickFind(); return; }
        if (e.target.closest('[data-open-settings]')) { openSettingsModal(); return; }
        if (e.target.closest('[data-toggle-theme]') && Fanstodo.App) { Fanstodo.App.toggleQuickTheme(); return; }

        // Top Pinvale Nav Pills & Direct View Links inside main-container
        var topNavBtn = e.target.closest('[data-nav]');
        if (topNavBtn) {
          var tNav = topNavBtn.getAttribute('data-nav');
          if (tNav === 'todo') {
            S.navigate({ activeView: 'todo', due: 'all', projectId: null, areaId: null });
          } else {
            S.navigate({ activeView: tNav });
          }
          return;
        }

        // Calendar Navigation, Sub-Mode (Month / Tear Sheet), & Date Selection
        var calSubBtn = e.target.closest('[data-cal-submode]');
        if (calSubBtn) { S.setCalendarSubMode(calSubBtn.getAttribute('data-cal-submode')); return; }
        var tearStepBtn = e.target.closest('[data-tear-step]');
        if (tearStepBtn) {
          var deltaDay = parseInt(tearStepBtn.getAttribute('data-tear-step'), 10) || 0;
          var curSel = S.getUI().selectedDate || U.todayISO();
          S.selectCalendarDate(U.addDaysISO(curSel, deltaDay));
          return;
        }
        var weekNavBtn = e.target.closest('[data-week-nav]');
        if (weekNavBtn) {
          var wStep = parseInt(weekNavBtn.getAttribute('data-week-nav'), 10);
          if (wStep === 0) S.jumpWeekCurrent();
          else S.shiftWeek(wStep);
          return;
        }

        // Focus Timer Actions & Dial Interaction
        var focusPreset = e.target.closest('[data-focus-mins]');
        if (focusPreset && Fanstodo.Focus) {
          Fanstodo.Focus.setMinutes(parseInt(focusPreset.getAttribute('data-focus-mins'), 10));
          return;
        }
        if (e.target.closest('[data-focus-toggle]') && Fanstodo.Focus) {
          Fanstodo.Focus.toggle();
          return;
        }
        if (e.target.closest('[data-focus-reset]') && Fanstodo.Focus) {
          Fanstodo.Focus.reset();
          return;
        }
        if (e.target.closest('[data-focus-complete-task]') && Fanstodo.Focus) {
          var fTaskId = Fanstodo.Focus.getState().linkedTaskId;
          if (fTaskId) S.toggleTaskCompletion(fTaskId);
          return;
        }
        var dialRing = e.target.closest('#focus-dial-ring');
        if (dialRing && Fanstodo.Focus) {
          var dRect = dialRing.getBoundingClientRect();
          var cx = dRect.left + dRect.width / 2;
          var cy = dRect.top + dRect.height / 2;
          var angle = Math.atan2(e.clientX - cx, -(e.clientY - cy)) * (180 / Math.PI);
          if (angle < 0) angle += 360;
          var mins = Math.max(1, Math.min(60, Math.round((angle / 360) * 60)));
          Fanstodo.Focus.setMinutes(mins);
          return;
        }

        var calNav = e.target.closest('[data-cal-nav]');
        if (calNav) { S.shiftCalendarMonth(parseInt(calNav.getAttribute('data-cal-nav'), 10)); return; }
        if (e.target.closest('[data-cal-today]')) { S.jumpCalendarToday(); return; }
        var calCell = e.target.closest('[data-cal-select]');
        if (calCell) { S.selectCalendarDate(calCell.getAttribute('data-cal-select')); return; }

        // Smart List Tiles direct filter on Dashboard right panel
        var dashFilterBtn = e.target.closest('[data-dashboard-filter]');
        if (dashFilterBtn) {
          S.setDashboardFilter(dashFilterBtn.getAttribute('data-dashboard-filter'));
          return;
        }

        // Quick Date Pills underneath Dashboard quick input (preserves typed draft & context select)
        var qDatePill = e.target.closest('[data-quick-date-pill]');
        if (qDatePill) {
          var presetKey = qDatePill.getAttribute('data-quick-date-pill');
          var draftInp = document.getElementById('calendar-day-add-input');
          var draftVal = draftInp ? draftInp.value : '';
          var ctxSel = document.getElementById('dashboard-quick-context');
          var ctxVal = ctxSel ? ctxSel.value : '';
          S.setDashboardQuickPreset(presetKey);
          var nextInp = document.getElementById('calendar-day-add-input');
          var nextCtx = document.getElementById('dashboard-quick-context');
          if (nextInp) {
            nextInp.value = draftVal;
            var nextForm = document.getElementById('calendar-day-add-form');
            if (nextForm) nextForm.classList.toggle('has-value', draftVal.trim().length > 0);
            nextInp.focus();
          }
          if (nextCtx && ctxVal) nextCtx.value = ctxVal;
          return;
        }

        // Pin priority task toggle
        var pinBtn = e.target.closest('[data-toggle-pin]');
        if (pinBtn) {
          e.stopPropagation();
          S.toggleTaskPin(pinBtn.getAttribute('data-toggle-pin'));
          return;
        }

        // Smart List Tiles & CTA quick navigation
        var jumpTodo = e.target.closest('[data-jump-todo]');
        if (jumpTodo) {
          var mode = jumpTodo.getAttribute('data-jump-todo');
          S.navigate({ activeView: 'todo', displayMode: mode, due: 'all', projectId: null, areaId: null });
          return;
        }
        var jumpDue = e.target.closest('[data-jump-todo-due]');
        if (jumpDue) {
          S.setDisplayMode('list');
          S.setFilter({ due: jumpDue.getAttribute('data-jump-todo-due'), projectId: null, areaId: null, source: 'nav' });
          S.setActiveView('todo');
          return;
        }
        if (e.target.closest('[data-hero-add]')) {
          if (window.innerWidth <= 768) {
            openMobileQuickAdd();
          } else {
            var qaInput = document.getElementById('calendar-day-add-input') ||
              document.getElementById('pinboard-quick-input') ||
              document.getElementById('inline-quick-add-input') ||
              document.querySelector('.kanban-quick-input');
            if (qaInput) { qaInput.focus(); qaInput.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
            else openMobileQuickAdd();
          }
          return;
        }

        // Mode switcher (List / Board)
        var modeBtn = e.target.closest('[data-set-mode]');
        if (modeBtn) { S.setDisplayMode(modeBtn.getAttribute('data-set-mode')); return; }

        // Filter bar toggle & chips
        if (e.target.closest('#view-filter-toggle')) { S.toggleFilterBar(); return; }
        var flLbl = e.target.closest('[data-filter-label]');
        if (flLbl) {
          var lid = flLbl.getAttribute('data-filter-label');
          S.setFilter({ label: S.getUI().filterLabel === lid ? null : lid });
          return;
        }
        var flDue = e.target.closest('[data-filter-due]');
        if (flDue) { S.setFilter({ due: flDue.getAttribute('data-filter-due') }); return; }
        if (e.target.closest('#reset-filters-btn') || e.target.closest('#reset-filters-empty-btn')) { S.resetFilters(); return; }
        if (e.target.closest('#kanban-search-clear')) {
          S.setFilter({ query: '' });
          var ks = document.getElementById('kanban-quick-search-input');
          if (ks) ks.focus();
          return;
        }

        // Kanban column buttons
        if (e.target.closest('#show-add-kanban-col')) { S.setAddingKanbanCol(true); return; }
        if (e.target.closest('#cancel-kanban-col')) { S.setAddingKanbanCol(false); return; }
        var delColBtn = e.target.closest('[data-delete-col]');
        if (delColBtn) { openDeleteColModal(delColBtn.getAttribute('data-delete-col')); return; }

        // Kanban card quick-move arrows & dropdown (mobile-friendly 1-tap column move)
        var stepBtn = e.target.closest('[data-quick-step-col]');
        if (stepBtn) {
          e.stopPropagation();
          var stepTaskId = stepBtn.getAttribute('data-quick-step-col');
          var stepTargetCol = stepBtn.getAttribute('data-step-target');
          if (stepTaskId && stepTargetCol) {
            S.updateTask(stepTaskId, { kanbanListId: stepTargetCol }, { recordUndo: true, undoLabel: 'Perpindahan kolom dibatalkan' });
          }
          return;
        }
        if (e.target.closest('[data-quick-move-col]')) {
          e.stopPropagation();
          return;
        }

        // 1. Toggle task checkbox (List row OR Kanban card)
        var checkBtn = e.target.closest('[data-toggle-task]');
        if (checkBtn) {
          e.stopPropagation();
          S.toggleTaskCompletion(checkBtn.getAttribute('data-toggle-task'));
          return;
        }

        // 2. Quick hover triage actions
        var quickToday = e.target.closest('[data-quick-today]');
        if (quickToday) {
          e.stopPropagation();
          S.updateTask(quickToday.getAttribute('data-quick-today'), { whenDate: U.todayISO(), isEvening: false, bucket: 'scheduled' }, { recordUndo: true, undoLabel: 'Pemindahan dibatalkan' });
          showToast('Dipindahkan ke Today.', { canUndo: true });
          return;
        }

        var quickTomorrow = e.target.closest('[data-quick-tomorrow]');
        if (quickTomorrow) {
          e.stopPropagation();
          S.updateTask(quickTomorrow.getAttribute('data-quick-tomorrow'), { whenDate: U.addDaysISO(U.todayISO(), 1), isEvening: false, bucket: 'scheduled' }, { recordUndo: true, undoLabel: 'Penundaan dibatalkan' });
          showToast('Dijadwalkan untuk Besok.', { canUndo: true });
          return;
        }

        var toggleEvening = e.target.closest('[data-toggle-evening]');
        if (toggleEvening) {
          e.stopPropagation();
          var tid = toggleEvening.getAttribute('data-toggle-evening');
          var t = S.getTask(tid);
          if (t) S.updateTask(tid, { isEvening: !t.isEvening, whenDate: U.todayISO(), bucket: 'scheduled' });
          return;
        }

        // 3. Rollover batch actions
        var rolloverBtn = e.target.closest('[data-rollover-action]');
        if (rolloverBtn) { S.batchRescheduleRollover(rolloverBtn.getAttribute('data-rollover-action')); return; }

        // 4. Add evening shortcut
        if (e.target.closest('[data-add-evening]')) { openMobileQuickAdd(U.todayISO(), true); return; }

        // 5. Upcoming jump & "+ Tambah" for specific date
        var jumpBtn = e.target.closest('[data-jump-date]');
        if (jumpBtn) {
          var targetDate = jumpBtn.getAttribute('data-jump-date');
          var sec = document.getElementById('upcoming-' + targetDate);
          if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
          else openMobileQuickAdd(targetDate, false);
          return;
        }

        var addForDate = e.target.closest('[data-add-for-date]');
        if (addForDate) { openMobileQuickAdd(addForDate.getAttribute('data-add-for-date'), false); return; }

        // 6. Open project from Area view
        var openProj = e.target.closest('[data-open-project]');
        if (openProj) { S.setActiveView('project:' + openProj.getAttribute('data-open-project')); return; }

        // 7. Complete / delete project & delete area
        var completeProj = e.target.closest('[data-complete-project]');
        if (completeProj) { S.completeProject(completeProj.getAttribute('data-complete-project')); return; }

        var deleteProj = e.target.closest('[data-delete-project]');
        if (deleteProj) { S.deleteProject(deleteProj.getAttribute('data-delete-project')); return; }

        var deleteArea = e.target.closest('[data-delete-area]');
        if (deleteArea) { S.deleteArea(deleteArea.getAttribute('data-delete-area')); return; }

        // 8. Select task row, Kanban card, Sticky Note, or Week item -> Open Detail panel
        var cardOrRow = e.target.closest('.task-row[data-task-id], .kanban-card[data-task-id], .sticky-note[data-task-id], .week-task-item[data-task-id]');
        if (cardOrRow) {
          S.selectTask(cardOrRow.getAttribute('data-task-id'));
        }
      });

      main.addEventListener('change', function (e) {
        if (e.target.id === 'focus-task-select' && Fanstodo.Focus) {
          Fanstodo.Focus.setLinkedTask(e.target.value);
          return;
        }
        var moveSel = e.target.closest('[data-quick-move-col]');
        if (moveSel) {
          e.stopPropagation();
          var tid = moveSel.getAttribute('data-quick-move-col');
          var newColId = moveSel.value;
          if (tid && newColId) {
            S.updateTask(tid, { kanbanListId: newColId }, { recordUndo: true, undoLabel: 'Perpindahan kolom dibatalkan' });
          }
        }
      });

      main.addEventListener('input', function (e) {
        if (e.target.id === 'inline-quick-add-input') {
          var form = document.getElementById('inline-quick-add-form');
          if (form) form.classList.toggle('has-value', e.target.value.trim().length > 0);
        } else if (e.target.id === 'calendar-day-add-input') {
          var cForm = document.getElementById('calendar-day-add-form');
          if (cForm) cForm.classList.toggle('has-value', e.target.value.trim().length > 0);
        } else if (e.target.id === 'project-title-edit') {
          var pid = e.target.getAttribute('data-project-id');
          if (e.target.value.trim()) S.updateProject(pid, { title: e.target.value });
        } else if (e.target.id === 'project-notes-edit') {
          var npid = e.target.getAttribute('data-project-id');
          S.updateProject(npid, { notes: e.target.value });
        } else if (e.target.hasAttribute('data-rename-col')) {
          S.renameKanbanList(e.target.getAttribute('data-rename-col'), e.target.value);
        } else if (e.target.id === 'kanban-quick-search-input') {
          S.setFilter({ query: e.target.value, source: 'kanban-search' });
        }
      });

      main.addEventListener('submit', function (e) {
        // Calendar Selected Day Quick-Add (with Quick Date Pills & Project/Area Context)
        if (e.target.id === 'calendar-day-add-form') {
          e.preventDefault();
          var targetDate = e.target.getAttribute('data-target-date') || S.getUI().selectedDate;
          var cInput = document.getElementById('calendar-day-add-input');
          if (!cInput || !cInput.value.trim()) return;
          var ctxEl = document.getElementById('dashboard-quick-context');
          var ctxVal = ctxEl ? ctxEl.value : '';
          var projId = ctxVal.indexOf('project:') === 0 ? ctxVal.slice(8) : null;
          var areaId = ctxVal.indexOf('area:') === 0 ? ctxVal.slice(5) : null;
          S.addTask({
            title: cInput.value.trim(),
            deadline: targetDate,
            whenDate: targetDate,
            projectId: projId,
            areaId: areaId,
            bucket: 'scheduled'
          });
          setTimeout(function () {
            var nextC = document.getElementById('calendar-day-add-input');
            if (nextC) nextC.focus();
          }, 15);
          return;
        }

        // Pinboard Sticky Note Quick-Add
        if (e.target.id === 'pinboard-quick-form') {
          e.preventDefault();
          var pInp = document.getElementById('pinboard-quick-input');
          if (!pInp || !pInp.value.trim()) return;
          S.addTask({
            title: pInp.value.trim(),
            bucket: 'anytime',
            pinned: false
          });
          setTimeout(function () {
            var nextP = document.getElementById('pinboard-quick-input');
            if (nextP) nextP.focus();
          }, 15);
          return;
        }

        // Week Day Row Inline Quick-Add
        var weekForm = e.target.closest('[data-week-add-form]');
        if (weekForm) {
          e.preventDefault();
          var wDate = weekForm.getAttribute('data-week-add-form');
          var wInp = weekForm.querySelector('.week-inline-input');
          if (!wInp || !wInp.value.trim()) return;
          S.addTask({
            title: wInp.value.trim(),
            whenDate: wDate,
            deadline: wDate,
            bucket: 'scheduled'
          });
          setTimeout(function () {
            var nextW = document.querySelector('[data-week-add-form="' + wDate + '"] .week-inline-input');
            if (nextW) nextW.focus();
          }, 15);
          return;
        }

        // Inline List Quick-Add
        if (e.target.id === 'inline-quick-add-form') {
          e.preventDefault();
          var form = e.target;
          var input = document.getElementById('inline-quick-add-input');
          if (!input || !input.value.trim()) return;
          S.addTask({
            title: input.value.trim(),
            whenDate: form.getAttribute('data-default-when') || null,
            bucket: form.getAttribute('data-default-bucket') || undefined,
            projectId: form.getAttribute('data-default-project') || null,
            areaId: form.getAttribute('data-default-area') || null
          });
          setTimeout(function () {
            var next = document.getElementById('inline-quick-add-input');
            if (next) next.focus();
          }, 10);
          return;
        }

        // New Kanban Column Form
        if (e.target.id === 'new-kanban-col-form') {
          e.preventDefault();
          var colInp = document.getElementById('new-kanban-col-input');
          if (!colInp || !colInp.value.trim()) return;
          S.addKanbanList(colInp.value.trim());
          setTimeout(function () {
            var board = document.getElementById('kanban-board');
            if (board) board.scrollLeft = board.scrollWidth;
          }, 20);
          return;
        }

        // Quick-Add Card inside a Kanban Column
        var kbForm = e.target.closest('[data-kanban-add-col]');
        if (kbForm) {
          e.preventDefault();
          var colId = kbForm.getAttribute('data-kanban-add-col');
          var kInp = kbForm.querySelector('.kanban-quick-input');
          if (!kInp || !kInp.value.trim()) return;
          S.addTask({
            title: kInp.value.trim(),
            kanbanListId: colId,
            appendBottom: true,
            whenDate: kbForm.getAttribute('data-default-when') || null,
            bucket: kbForm.getAttribute('data-default-bucket') || undefined,
            projectId: kbForm.getAttribute('data-default-project') || null,
            areaId: kbForm.getAttribute('data-default-area') || null
          });
          setTimeout(function () {
            var nextK = document.querySelector('[data-kanban-add-col="' + colId + '"] .kanban-quick-input');
            if (nextK) nextK.focus();
          }, 15);
        }
      });
    }

    var detailContent = document.getElementById('detail-content');
    if (detailContent) {
      detailContent.addEventListener('click', function (e) {
        var checkBtn = e.target.closest('[data-toggle-task]');
        if (checkBtn) S.toggleTaskCompletion(checkBtn.getAttribute('data-toggle-task'));
      });
    }

    // Mobile Quick-Add Sheet events
    var qaChips = document.getElementById('quick-add-sheet-chips');
    if (qaChips) {
      qaChips.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-sheet-when]');
        if (!btn) return;
        var key = btn.getAttribute('data-sheet-when');
        var today = U.todayISO();
        if (key === 'today') mobileSheetSchedule = { whenDate: today, isEvening: false, bucket: 'scheduled' };
        else if (key === 'evening') mobileSheetSchedule = { whenDate: today, isEvening: true, bucket: 'scheduled' };
        else if (key === 'tomorrow') mobileSheetSchedule = { whenDate: U.addDaysISO(today, 1), isEvening: false, bucket: 'scheduled' };
        else if (key === 'inbox') mobileSheetSchedule = { whenDate: null, isEvening: false, bucket: 'inbox' };
        else if (key === 'someday') mobileSheetSchedule = { whenDate: null, isEvening: false, bucket: 'someday' };
        renderMobileQuickAddChips();
      });
    }

    var qaLabels = document.getElementById('quick-add-sheet-labels');
    if (qaLabels) {
      qaLabels.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-sheet-label]');
        if (!btn) return;
        var lid = btn.getAttribute('data-sheet-label');
        if (lid === '__none__') {
          mobileSheetLabels = [];
        } else {
          var idx = mobileSheetLabels.indexOf(lid);
          if (idx >= 0) mobileSheetLabels.splice(idx, 1);
          else mobileSheetLabels.push(lid);
        }
        renderMobileQuickAddLabels();
      });
    }

    var qaSheetForm = document.getElementById('quick-add-sheet-form');
    if (qaSheetForm) {
      qaSheetForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var title = document.getElementById('quick-add-sheet-input').value.trim();
        if (!title) return;
        var notes = document.getElementById('quick-add-sheet-notes').value.trim();
        var ctx = document.getElementById('quick-add-sheet-project').value;
        var projectId = ctx.indexOf('project:') === 0 ? ctx.slice(8) : null;
        var areaId = ctx.indexOf('area:') === 0 ? ctx.slice(5) : null;

        S.addTask({
          title: title,
          notes: notes,
          whenDate: mobileSheetSchedule.whenDate,
          deadline: mobileSheetSchedule.whenDate || null,
          isEvening: mobileSheetSchedule.isEvening,
          bucket: mobileSheetSchedule.bucket,
          projectId: projectId,
          areaId: areaId,
          labels: mobileSheetLabels.slice()
        });
        closeModal('quick-add-modal');
        showToast('Tugas ditambahkan.');
      });
    }

    // Quick Find events
    var searchInput = document.getElementById('search-input');
    var searchClear = document.getElementById('search-clear-btn');
    var searchResults = document.getElementById('search-results');

    if (searchInput) {
      searchInput.addEventListener('input', function () { renderSearchResults(searchInput.value); });
      searchInput.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (searchFlatItems.length) { searchActiveIdx = (searchActiveIdx + 1) % searchFlatItems.length; updateSearchHighlight(); }
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (searchFlatItems.length) { searchActiveIdx = (searchActiveIdx - 1 + searchFlatItems.length) % searchFlatItems.length; updateSearchHighlight(); }
        } else if (e.key === 'Enter') {
          e.preventDefault();
          executeSearchItem(searchActiveIdx);
        }
      });
    }

    function updateSearchHighlight() {
      if (!searchResults) return;
      searchResults.querySelectorAll('.command-item').forEach(function (el) {
        var idx = parseInt(el.getAttribute('data-search-idx'), 10);
        var active = idx === searchActiveIdx;
        el.classList.toggle('active', active);
        if (active) el.scrollIntoView({ block: 'nearest' });
      });
    }

    if (searchClear) {
      searchClear.addEventListener('click', function () {
        if (searchInput) { searchInput.value = ''; searchInput.focus(); renderSearchResults(''); }
      });
    }

    if (searchResults) {
      searchResults.addEventListener('click', function (e) {
        var item = e.target.closest('[data-search-idx]');
        if (item) executeSearchItem(parseInt(item.getAttribute('data-search-idx'), 10));
      });
    }

    // Create Area / Project Modal events
    document.querySelectorAll('[data-create-type]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        createListType = btn.getAttribute('data-create-type');
        updateCreateListModalUI();
        if (Fanstodo.Motion) Fanstodo.Motion.syncAll();
      });
    });

    var colorRow = document.getElementById('color-picker-row');
    if (colorRow) {
      colorRow.addEventListener('click', function (e) {
        var sw = e.target.closest('[data-pick-color]');
        if (sw) { createListColor = sw.getAttribute('data-pick-color'); updateCreateListModalUI(); }
      });
    }

    var createForm = document.getElementById('create-list-form');
    if (createForm) {
      createForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var name = document.getElementById('create-list-name').value.trim();
        if (!name) return;
        if (createListType === 'project') {
          var areaId = document.getElementById('create-project-area').value || null;
          var notes = document.getElementById('create-project-notes').value.trim();
          var proj = S.addProject(name, areaId, notes, createListColor);
          if (proj) showToast('Project "' + proj.title + '" dibuat dan siap dipilih di Detail Tugas.');
        } else {
          var area = S.addArea(name, createListColor);
          if (area) showToast('Area "' + area.name + '" dibuat dan siap dipilih di Detail Tugas.');
        }
        closeModal('create-list-modal');
        closeSidebar();
      });
    }

    // Settings & Backup events
    var themeSegment = document.getElementById('theme-segment');
    if (themeSegment) {
      themeSegment.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-theme-choice]');
        if (btn) {
          Fanstodo.App.setThemePreference(btn.getAttribute('data-theme-choice'));
          updateSettingsUI();
          if (Fanstodo.Motion) Fanstodo.Motion.syncAll();
        }
      });
    }

    var notifBtn = document.getElementById('enable-notifications-btn');
    if (notifBtn && 'Notification' in global) {
      notifBtn.addEventListener('click', function () { Notification.requestPermission().then(updateSettingsUI); });
    }

    var exportCsvBtn = document.getElementById('export-csv-btn');
    if (exportCsvBtn && Fanstodo.Sheets) {
      exportCsvBtn.addEventListener('click', function () {
        Fanstodo.Sheets.exportCSV();
        if (Fanstodo.Security) {
          Fanstodo.Security.recordBackup();
          updateBackupReminderUI();
        }
      });
    }

    // App Lock (PIN 4-6 Digit · SHA-256) wiring
    if (Fanstodo.Security) {
      Fanstodo.Security.onLockChange(updateAppLockUI);
      updateAppLockUI(Fanstodo.Security.getLockStatus());
      updateBackupReminderUI();

      var lockNowTopBtn = document.getElementById('lock-now-btn');
      if (lockNowTopBtn) lockNowTopBtn.addEventListener('click', function () { Fanstodo.Security.lockNow(); });

      var lockNowModalBtn = document.getElementById('applock-lock-btn');
      if (lockNowModalBtn) {
        lockNowModalBtn.addEventListener('click', function () {
          closeModal('settings-modal');
          Fanstodo.Security.lockNow();
        });
      }

      var idleSel = document.getElementById('applock-idle-select');
      if (idleSel) {
        idleSel.addEventListener('change', function () {
          Fanstodo.Security.setIdleMinutes(parseInt(idleSel.value, 10));
          showToast('Durasi auto-lock diperbarui.');
        });
      }

      var appLockSettingsForm = document.getElementById('applock-form');
      if (appLockSettingsForm) {
        appLockSettingsForm.addEventListener('submit', function (e) {
          e.preventDefault();
          var pinEl = document.getElementById('applock-pin-input');
          var idleEl = document.getElementById('applock-idle-select');
          var pin = pinEl ? pinEl.value.trim() : '';
          var mins = idleEl ? parseInt(idleEl.value, 10) : 5;
          Fanstodo.Security.setPin(pin, mins)
            .then(function () {
              if (pinEl) pinEl.value = '';
              showToast('App Lock PIN berhasil disimpan (SHA-256).');
            })
            .catch(function (err) {
              showToast(err.message || 'PIN harus 4–6 angka.');
            });
        });
      }

      var disablePinBtn = document.getElementById('applock-disable-btn');
      if (disablePinBtn) {
        disablePinBtn.addEventListener('click', function () {
          var pinEl = document.getElementById('applock-pin-input');
          var pin = pinEl ? pinEl.value.trim() : '';
          if (!pin) {
            showToast('Masukkan PIN saat ini di kolom PIN untuk menonaktifkan.');
            if (pinEl) pinEl.focus();
            return;
          }
          Fanstodo.Security.disableLock(pin)
            .then(function () {
              if (pinEl) pinEl.value = '';
              showToast('App Lock dinonaktifkan.');
            })
            .catch(function (err) {
              showToast(err.message || 'PIN tidak cocok.');
            });
        });
      }

      var unlockForm = document.getElementById('app-lock-form');
      if (unlockForm) {
        unlockForm.addEventListener('submit', function (e) {
          e.preventDefault();
          var pinInput = document.getElementById('app-lock-pin-input');
          var errEl = document.getElementById('app-lock-error');
          var card = document.querySelector('.app-lock-card');
          Fanstodo.Security.verifyPin(pinInput ? pinInput.value : '').then(function (ok) {
            if (!ok) {
              if (errEl) errEl.classList.remove('hidden');
              if (card) {
                card.classList.remove('shake');
                void card.offsetWidth;
                card.classList.add('shake');
              }
              if (pinInput) { pinInput.value = ''; pinInput.focus(); }
            }
          });
        });
      }
    }

    var exportBtn = document.getElementById('export-json-btn');
    if (exportBtn) exportBtn.addEventListener('click', triggerExportJSON);

    // Google Sheets Config & Sync Controls
    if (Fanstodo.Sheets) {
      Fanstodo.Sheets.onStatusChange(function (st) { updateSheetsUI(st, false); });
      updateSheetsUI(Fanstodo.Sheets.getStatus(), true);

      var sheetsForm = document.getElementById('sheets-config-form');
      if (sheetsForm) {
        sheetsForm.addEventListener('submit', function (e) {
          e.preventDefault();
          var url = (document.getElementById('sheets-url-input').value || '').trim();
          var token = (document.getElementById('sheets-token-input').value || '').trim();
          var auto = document.getElementById('sheets-autosync-toggle').checked;
          Fanstodo.Sheets.connectAndSync(url, token, auto).catch(function () {});
        });
      }

      var autoToggle = document.getElementById('sheets-autosync-toggle');
      if (autoToggle) {
        autoToggle.addEventListener('change', function () {
          Fanstodo.Sheets.setAutoSync(autoToggle.checked);
        });
      }

      var pullBtn = document.getElementById('sheets-pull-btn');
      if (pullBtn) {
        pullBtn.addEventListener('click', function () {
          Fanstodo.Sheets.pullFromSheet(false).catch(function () {});
        });
      }

      var pushBtn = document.getElementById('sheets-push-btn');
      if (pushBtn) {
        pushBtn.addEventListener('click', function () {
          Fanstodo.Sheets.pushToSheet(false).catch(function () {});
        });
      }

      var discBtn = document.getElementById('sheets-disconnect-btn');
      if (discBtn) {
        discBtn.addEventListener('click', function () {
          Fanstodo.Sheets.disconnect();
          updateSheetsUI(Fanstodo.Sheets.getStatus(), true);
        });
      }
    }

    var importInput = document.getElementById('import-json-input');
    if (importInput) {
      importInput.addEventListener('change', function () {
        if (importInput.files && importInput.files[0]) handleImportFile(importInput.files[0]);
      });
    }

    bindDragAndDrop();
    bindMobileGestures();
    bindKeyboardShortcuts();
  }

  Fanstodo.Interactions = {
    init: init,
    showToast: showToast,
    openQuickFind: openQuickFind
  };
})(window);
