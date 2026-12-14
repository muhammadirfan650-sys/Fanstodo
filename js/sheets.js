/* ==========================================================================
   Fanstodo Sheets Sync Engine — Google Sheets (Apps Script) + CSV Export
   ========================================================================== */
(function (global) {
  'use strict';

  var Fanstodo = (global.Fanstodo = global.Fanstodo || {});
  var U = Fanstodo.Utils;
  var S = Fanstodo.Store;

  var CONFIG_KEY = 'fanstodo_sheets_config_v1';
  var DEFAULT_SHEETS_URL = 'https://script.google.com/macros/s/AKfycbx76QsSM0duc4wREiM5W1nCk1vU1PVqnDwprs5ZyJwMTkUXhmYrLGtlamoATIcDi8h4/exec';
  var SYNC_DEBOUNCE_MS = 1200;

  var config = {
    url: DEFAULT_SHEETS_URL,
    token: '',
    autoSync: true,
    disconnected: false,
    spreadsheetName: '',
    lastSyncedAt: null
  };

  var status = {
    state: 'disconnected', // 'disconnected' | 'syncing' | 'synced' | 'offline' | 'error'
    message: 'Penyimpanan lokal (belum terhubung ke Spreadsheet)',
    pendingPush: false
  };

  var syncTimer = null;
  var suppressNextAutoSync = false;
  var statusListeners = [];

  function isAppsScriptHost() {
    return Boolean(
      typeof global.google !== 'undefined' &&
      global.google &&
      global.google.script &&
      global.google.script.run
    );
  }

  function loadConfig() {
    try {
      var raw = localStorage.getItem(CONFIG_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        config.disconnected = Boolean(parsed.disconnected);
        config.url = config.disconnected ? '' : String(parsed.url || DEFAULT_SHEETS_URL).trim();
        config.token = String(parsed.token || '').trim();
        config.autoSync = parsed.autoSync !== false;
        config.spreadsheetName = String(parsed.spreadsheetName || '');
        config.lastSyncedAt = parsed.lastSyncedAt || null;
      } else {
        config.url = DEFAULT_SHEETS_URL;
        config.disconnected = false;
        saveConfig();
      }
    } catch (e) {}

    if (isAppsScriptHost()) {
      config.disconnected = false;
      status.state = 'syncing';
      status.message = 'Memuat data langsung dari Google Sheets...';
    } else if (config.url) {
      status.state = navigator.onLine === false ? 'offline' : 'synced';
      status.message = config.spreadsheetName
        ? 'Terhubung ke "' + config.spreadsheetName + '"'
        : 'Terhubung ke Google Sheets';
    } else {
      status.state = 'disconnected';
      status.message = 'Penyimpanan lokal (belum terhubung ke Spreadsheet)';
    }
  }

  function saveConfig() {
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    } catch (e) {}
  }

  function onStatusChange(fn) {
    statusListeners.push(fn);
    return function () {
      statusListeners = statusListeners.filter(function (l) { return l !== fn; });
    };
  }

  function emitStatus(newState, message) {
    status.state = newState;
    if (message !== undefined) status.message = message;
    for (var i = 0; i < statusListeners.length; i++) {
      statusListeners[i](getStatus());
    }
  }

  function getStatus() {
    var nativeHost = isAppsScriptHost();
    return {
      state: status.state,
      message: status.message,
      pendingPush: status.pendingPush,
      connected: nativeHost || Boolean(config.url),
      nativeHost: nativeHost,
      url: config.url,
      token: config.token,
      autoSync: config.autoSync,
      spreadsheetName: config.spreadsheetName,
      lastSyncedAt: config.lastSyncedAt
    };
  }

  function formatTimeShort(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var hh = d.getHours() < 10 ? '0' + d.getHours() : String(d.getHours());
    var mm = d.getMinutes() < 10 ? '0' + d.getMinutes() : String(d.getMinutes());
    return hh + ':' + mm;
  }

  function isValidEndpoint(url) {
    return /^https?:\/\/.+/i.test(String(url || '').trim());
  }

  /* ---------------- Transport Helpers (Native Apps Script RPC or Fetch) ---------------- */
  function fetchRemoteGet(endpoint, token) {
    if (isAppsScriptHost()) {
      return new Promise(function (resolve, reject) {
        global.google.script.run
          .withSuccessHandler(resolve)
          .withFailureHandler(function (err) { reject(new Error((err && err.message) || String(err))); })
          .apiGetData();
      });
    }
    var sep = endpoint.indexOf('?') === -1 ? '?' : '&';
    var fullUrl = endpoint + sep + 'action=get' + (token ? '&token=' + encodeURIComponent(token) : '') + '&_ts=' + Date.now();
    return fetch(fullUrl, {
      method: 'GET',
      redirect: 'follow'
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    });
  }

  function fetchRemotePost(endpoint, payloadObj) {
    if (isAppsScriptHost()) {
      return new Promise(function (resolve, reject) {
        global.google.script.run
          .withSuccessHandler(resolve)
          .withFailureHandler(function (err) { reject(new Error((err && err.message) || String(err))); })
          .apiSyncData(payloadObj.data || {});
      });
    }
    // Use text/plain to stay a CORS simple request (no OPTIONS preflight required by Apps Script)
    return fetch(endpoint, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payloadObj)
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    });
  }

  /* ---------------- Connect, Pull, Push, Disconnect ---------------- */
  function connectAndSync(url, token, autoSync) {
    var cleanUrl = String(url || '').trim();
    var cleanToken = String(token || '').trim();
    if (!isValidEndpoint(cleanUrl)) {
      var errMsg = 'URL Web App tidak valid. Pastikan diawali https://script.google.com/...';
      emitStatus('error', errMsg);
      return Promise.reject(new Error(errMsg));
    }

    emitStatus('syncing', 'Menghubungkan ke Google Sheets...');

    return fetchRemoteGet(cleanUrl, cleanToken)
      .then(function (res) {
        if (!res || !res.ok) {
          throw new Error((res && res.error) || 'Respons Apps Script tidak valid.');
        }

        config.url = cleanUrl;
        config.token = cleanToken;
        config.autoSync = autoSync !== false;
        config.disconnected = false;
        config.spreadsheetName = (res.data && res.data.spreadsheetName) || 'Google Sheets';
        saveConfig();

        var remote = res.data || {};
        var remoteHasData = Array.isArray(remote.tasks) && remote.tasks.length > 0;

        if (remoteHasData) {
          suppressNextAutoSync = true;
          S.replaceFromRemote(remote);
          suppressNextAutoSync = false;
          config.lastSyncedAt = new Date().toISOString();
          saveConfig();
          status.pendingPush = false;
          emitStatus('synced', 'Tersinkron dengan "' + config.spreadsheetName + '" (' + formatTimeShort(config.lastSyncedAt) + ')');
          S.showToast('Terhubung! ' + remote.tasks.length + ' tugas dimuat dari Spreadsheet.');
          return { mode: 'pulled', counts: { tasks: remote.tasks.length } };
        }

        // Remote spreadsheet is empty -> initialize it with current local data
        return pushToSheet(true).then(function (pushRes) {
          S.showToast('Spreadsheet baru diinisialisasi dengan data lokal Anda.');
          return { mode: 'initialized', result: pushRes };
        });
      })
      .catch(function (err) {
        emitStatus('error', 'Gagal terhubung: ' + (err.message || 'Periksa URL & izin deployment'));
        throw err;
      });
  }

  function pullFromSheet(silent, pushIfEmpty) {
    if (!isAppsScriptHost() && !config.url) return Promise.resolve(null);
    if (navigator.onLine === false) {
      emitStatus('offline', 'Offline — memakai cache lokal');
      return Promise.resolve(null);
    }

    emitStatus('syncing', 'Menarik data dari Spreadsheet...');
    return fetchRemoteGet(config.url, config.token)
      .then(function (res) {
        if (!res || !res.ok || !res.data) {
          throw new Error((res && res.error) || 'Gagal membaca data Spreadsheet.');
        }
        if (res.data.spreadsheetName) config.spreadsheetName = res.data.spreadsheetName;
        var hasTasks = Array.isArray(res.data.tasks) && res.data.tasks.length > 0;
        var hasLists = Array.isArray(res.data.kanbanLists) && res.data.kanbanLists.length > 0;
        if (hasTasks || hasLists) {
          suppressNextAutoSync = true;
          S.replaceFromRemote(res.data);
          suppressNextAutoSync = false;
          config.lastSyncedAt = new Date().toISOString();
          saveConfig();
          status.pendingPush = false;
          emitStatus('synced', 'Tersinkron (' + formatTimeShort(config.lastSyncedAt) + ')');
          if (!silent) S.showToast('Data terbaru ditarik dari Google Sheets.');
          return res.data;
        }
        if (pushIfEmpty) {
          return pushToSheet(true).then(function () { return res.data; });
        }
        config.lastSyncedAt = new Date().toISOString();
        saveConfig();
        emitStatus('synced', 'Tersinkron (' + formatTimeShort(config.lastSyncedAt) + ')');
        return res.data;
      })
      .catch(function (err) {
        emitStatus('error', 'Gagal menarik: ' + (err.message || 'Kesalahan jaringan'));
        if (!silent) S.showToast('Gagal menarik dari Spreadsheet.');
        throw err;
      });
  }

  function pushToSheet(silent) {
    if (!isAppsScriptHost() && !config.url) return Promise.resolve(null);
    if (navigator.onLine === false) {
      status.pendingPush = true;
      emitStatus('offline', 'Offline — perubahan menunggu sinkron');
      return Promise.resolve(null);
    }

    emitStatus('syncing', 'Menyimpan ke Spreadsheet...');
    var payload = {
      action: 'sync',
      token: config.token,
      data: S.buildExportPayload()
    };

    return fetchRemotePost(config.url, payload)
      .then(function (res) {
        if (!res || !res.ok) {
          throw new Error((res && res.error) || 'Gagal menulis ke Spreadsheet.');
        }
        if (res.spreadsheetName) config.spreadsheetName = res.spreadsheetName;
        config.lastSyncedAt = res.syncedAt || new Date().toISOString();
        saveConfig();
        status.pendingPush = false;
        emitStatus('synced', 'Tersinkron (' + formatTimeShort(config.lastSyncedAt) + ')');
        if (!silent) S.showToast('Data berhasil dikirim ke Google Sheets.');
        return res;
      })
      .catch(function (err) {
        status.pendingPush = true;
        emitStatus('error', 'Gagal menyimpan: ' + (err.message || 'Kesalahan jaringan'));
        if (!silent) S.showToast('Gagal mengirim ke Spreadsheet.');
        throw err;
      });
  }

  function scheduleAutoPush(meta) {
    if ((!isAppsScriptHost() && !config.url) || !config.autoSync || suppressNextAutoSync) return;
    var src = (meta && meta.source) || '';
    // Ignore pure UI navigation / filter / selection changes
    if (src === 'nav' || src === 'mode' || src === 'filter' || src === 'kanban-search' || src === 'select' || src === 'calendar' || src === 'board-ui' || src === 'completing-start' || src === 'cancel-complete' || src === 'remote-sync') {
      return;
    }

    if (syncTimer) clearTimeout(syncTimer);
    status.pendingPush = true;
    emitStatus('syncing', 'Menjadwalkan sinkronisasi...');
    syncTimer = setTimeout(function () {
      syncTimer = null;
      pushToSheet(true).catch(function () {});
    }, SYNC_DEBOUNCE_MS);
  }

  function disconnect() {
    if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
    config = { url: '', token: '', autoSync: true, disconnected: true, spreadsheetName: '', lastSyncedAt: null };
    saveConfig();
    status.pendingPush = false;
    emitStatus('disconnected', 'Penyimpanan lokal (belum terhubung ke Spreadsheet)');
    S.showToast('Koneksi Google Sheets diputus. Data lokal tetap aman.');
  }

  function setAutoSync(enabled) {
    config.autoSync = Boolean(enabled);
    saveConfig();
    emitStatus(status.state, status.message);
  }

  /* ---------------- CSV Spreadsheet Export (Excel / Google Sheets Offline) ---------------- */
  function csvEscape(val) {
    var s = String(val == null ? '' : val);
    if (/[",\r\n]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function exportCSV() {
    var data = S.getState();
    var headers = [
      'ID', 'Judul', 'Status', 'Kolom Kanban', 'Tenggat (Deadline)', 'Jadwal (When)',
      'Label', 'Proyek', 'Area', 'Progres Checklist', 'Catatan', 'Dibuat', 'Selesai'
    ];

    var rows = [headers.map(csvEscape).join(',')];
    data.tasks.forEach(function (t) {
      var col = S.getKanbanList(t.kanbanListId);
      var proj = t.projectId ? S.getProject(t.projectId) : null;
      var area = t.areaId ? S.getArea(t.areaId) : null;
      var labelNames = (t.labels || []).map(function (lid) {
        var l = U.getLabel(lid);
        return l ? l.name : lid;
      }).join('; ');
      var chkTotal = (t.checklist || []).length;
      var chkDone = (t.checklist || []).filter(function (c) { return c.done; }).length;
      var chkStr = chkTotal > 0 ? chkDone + '/' + chkTotal : '';

      rows.push([
        t.id,
        t.title,
        t.status === 'completed' ? 'Selesai' : 'Aktif',
        col ? col.title : '',
        t.deadline || '',
        t.whenDate || '',
        labelNames,
        proj ? proj.title : '',
        area ? area.name : '',
        chkStr,
        t.notes || '',
        t.createdAt || '',
        t.completedAt || ''
      ].map(csvEscape).join(','));
    });

    // UTF-8 BOM so Excel displays Indonesian characters cleanly
    var csvContent = '\uFEFF' + rows.join('\r\n');
    var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'fanstodo-spreadsheet-' + U.todayISO() + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    S.showToast('Berkas Spreadsheet CSV berhasil diunduh.');
  }

  function init() {
    loadConfig();
    S.subscribe(scheduleAutoPush);

    // Flush queued changes when browser comes back online
    window.addEventListener('online', function () {
      if (!config.url) return;
      if (status.pendingPush) {
        pushToSheet(true).catch(function () {});
      } else {
        pullFromSheet(true).catch(function () {});
      }
    });

    window.addEventListener('offline', function () {
      if (config.url) emitStatus('offline', 'Offline — perubahan disimpan lokal');
    });

    // Pull latest remote data on startup (and initialize empty sheet automatically)
    if ((isAppsScriptHost() || config.url) && navigator.onLine !== false) {
      pullFromSheet(true, true).catch(function () {});
    }
  }

  Fanstodo.Sheets = {
    init: init,
    getStatus: getStatus,
    onStatusChange: onStatusChange,
    connectAndSync: connectAndSync,
    pullFromSheet: pullFromSheet,
    pushToSheet: pushToSheet,
    disconnect: disconnect,
    setAutoSync: setAutoSync,
    exportCSV: exportCSV
  };
})(window);
