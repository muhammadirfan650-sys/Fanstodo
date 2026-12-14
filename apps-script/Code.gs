/**
 * ============================================================================
 * Fanstodo — Google Sheets Database Backend (Google Apps Script)
 * ============================================================================
 * Cara Deploy (1 Menit):
 * 1. Buat Google Spreadsheet baru di https://sheets.new
 * 2. Klik menu: Ekstensi (Extensions) -> Apps Script
 * 3. Hapus isi editor, lalu tempel seluruh kode ini dan simpan (Ctrl+S)
 * 4. (Opsional) Isi SECRET_TOKEN di bawah jika ingin melindungi endpoint
 * 5. Klik: Terapkan (Deploy) -> Deployment baru (New deployment)
 *    - Jenis: Aplikasi web (Web app)
 *    - Jalankan sebagai: Saya (Me)
 *    - Yang memiliki akses: Siapa saja (Anyone)
 * 6. Salin URL Aplikasi Web (berakhiran /exec) lalu tempel di Pengaturan Fanstodo.
 */

var SECRET_TOKEN = ''; // Opsional: isi mis. 'rahasia123' dan samakan di Pengaturan Fanstodo

var SHEET_DEFS = {
  Tasks: [
    'id', 'title', 'notes', 'status', 'bucket', 'whenDate', 'isEvening',
    'deadline', 'reminderAt', 'projectId', 'areaId', 'kanbanListId',
    'labels_json', 'checklist_json', 'order', 'createdAt', 'completedAt'
  ],
  KanbanLists: ['id', 'title', 'isDone'],
  Projects: ['id', 'areaId', 'title', 'notes', 'color', 'status', 'order', 'createdAt', 'completedAt'],
  Areas: ['id', 'name', 'color', 'order']
};

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function checkToken(token) {
  if (!SECRET_TOKEN) return true;
  return String(token || '') === String(SECRET_TOKEN);
}

function ensureSheet(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#ede9fe');
  }
  return sheet;
}

function formatDateCell(val, tz) {
  if (!val) return null;
  if (val instanceof Date) {
    return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
  }
  var s = String(val).trim();
  return s || null;
}

function formatIsoCell(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  var s = String(val).trim();
  return s || null;
}

function parseJsonArray(val) {
  if (Array.isArray(val)) return val;
  var s = String(val || '').trim();
  if (!s) return [];
  try {
    var parsed = JSON.parse(s);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    // Support manual comma-separated labels typed directly in Google Sheets
    return s.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  }
}

function readAllData() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone();

  var readRows = function (sheetName) {
    var headers = SHEET_DEFS[sheetName];
    var sheet = ensureSheet(ss, sheetName, headers);
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return [];
    var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
    var out = [];
    for (var i = 0; i < values.length; i++) {
      var row = values[i];
      if (!row[0] && !row[1]) continue;
      var obj = {};
      for (var c = 0; c < headers.length; c++) {
        obj[headers[c]] = row[c];
      }
      out.push(obj);
    }
    return out;
  };

  var areas = readRows('Areas').map(function (r, idx) {
    return {
      id: String(r.id || 'area_' + idx),
      name: String(r.name || 'Area'),
      color: String(r.color || 'sky'),
      order: Number(r.order) || idx
    };
  });

  var projects = readRows('Projects').map(function (r, idx) {
    return {
      id: String(r.id || 'proj_' + idx),
      areaId: r.areaId ? String(r.areaId) : null,
      title: String(r.title || 'Project'),
      notes: String(r.notes || ''),
      color: String(r.color || 'sky'),
      status: r.status === 'completed' ? 'completed' : 'active',
      order: Number(r.order) || idx,
      createdAt: formatIsoCell(r.createdAt) || new Date().toISOString(),
      completedAt: formatIsoCell(r.completedAt)
    };
  });

  var kanbanLists = readRows('KanbanLists').map(function (r, idx) {
    return {
      id: String(r.id || 'col_' + idx),
      title: String(r.title || 'List'),
      isDone: r.isDone === true || String(r.isDone).toLowerCase() === 'true'
    };
  });

  var tasks = readRows('Tasks').map(function (r, idx) {
    return {
      id: String(r.id || 'task_' + idx),
      title: String(r.title || ''),
      notes: String(r.notes || ''),
      status: r.status === 'completed' ? 'completed' : 'active',
      bucket: String(r.bucket || 'anytime'),
      whenDate: formatDateCell(r.whenDate, tz),
      isEvening: r.isEvening === true || String(r.isEvening).toLowerCase() === 'true',
      deadline: formatDateCell(r.deadline, tz),
      reminderAt: r.reminderAt ? String(r.reminderAt).trim() : null,
      projectId: r.projectId ? String(r.projectId) : null,
      areaId: r.areaId ? String(r.areaId) : null,
      kanbanListId: r.kanbanListId ? String(r.kanbanListId) : 'col_todo',
      labels: parseJsonArray(r.labels_json),
      checklist: parseJsonArray(r.checklist_json),
      order: Number(r.order) || idx,
      createdAt: formatIsoCell(r.createdAt) || new Date().toISOString(),
      completedAt: formatIsoCell(r.completedAt)
    };
  });

  return {
    schemaVersion: 2,
    spreadsheetName: ss.getName(),
    updatedAt: new Date().toISOString(),
    areas: areas,
    projects: projects,
    kanbanLists: kanbanLists,
    tasks: tasks
  };
}

function writeAllData(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    var writeSheet = function (name, rows) {
      var headers = SHEET_DEFS[name];
      var sheet = ensureSheet(ss, name, headers);
      var maxRows = sheet.getLastRow();
      if (maxRows > 1) {
        sheet.getRange(2, 1, maxRows - 1, headers.length).clearContent();
      }
      if (rows.length > 0) {
        var range = sheet.getRange(2, 1, rows.length, headers.length);
        // Set plain text format on date/id columns so Sheets doesn't distort strings
        if (name === 'Tasks') {
          sheet.getRange(2, 6, rows.length, 1).setNumberFormat('@');  // whenDate
          sheet.getRange(2, 8, rows.length, 1).setNumberFormat('@');  // deadline
          sheet.getRange(2, 9, rows.length, 1).setNumberFormat('@');  // reminderAt
        }
        range.setValues(rows);
      }
    };

    var areas = (payload.areas || []).map(function (a, i) {
      return [a.id || '', a.name || '', a.color || 'sky', typeof a.order === 'number' ? a.order : i];
    });

    var projects = (payload.projects || []).map(function (p, i) {
      return [
        p.id || '', p.areaId || '', p.title || '', p.notes || '',
        p.color || 'sky', p.status || 'active',
        typeof p.order === 'number' ? p.order : i,
        p.createdAt || '', p.completedAt || ''
      ];
    });

    var kanbanLists = (payload.kanbanLists || []).map(function (l) {
      return [l.id || '', l.title || '', Boolean(l.isDone)];
    });

    var tasks = (payload.tasks || []).map(function (t, i) {
      return [
        t.id || '',
        t.title || '',
        t.notes || '',
        t.status || 'active',
        t.bucket || 'anytime',
        t.whenDate || '',
        Boolean(t.isEvening),
        t.deadline || '',
        t.reminderAt || '',
        t.projectId || '',
        t.areaId || '',
        t.kanbanListId || '',
        JSON.stringify(t.labels || []),
        JSON.stringify(t.checklist || []),
        typeof t.order === 'number' ? t.order : i,
        t.createdAt || '',
        t.completedAt || ''
      ];
    });

    writeSheet('Areas', areas);
    writeSheet('Projects', projects);
    writeSheet('KanbanLists', kanbanLists);
    writeSheet('Tasks', tasks);

    return {
      ok: true,
      spreadsheetName: ss.getName(),
      syncedAt: new Date().toISOString(),
      counts: {
        tasks: tasks.length,
        kanbanLists: kanbanLists.length,
        projects: projects.length,
        areas: areas.length
      }
    };
  } finally {
    lock.releaseLock();
  }
}

function apiGetData() {
  try {
    return { ok: true, data: readAllData() };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

function apiSyncData(payload) {
  try {
    return writeAllData(payload || {});
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    // JSON API mode (dipakai oleh index.html lokal atau pemanggilan ?action=get)
    if (params.action === 'get' || params.format === 'json') {
      if (!checkToken(params.token)) {
        return jsonResponse({ ok: false, error: 'Token keamanan tidak cocok.' });
      }
      var data = readAllData();
      return jsonResponse({ ok: true, data: data });
    }

    // Default Web App UI mode (membuka /exec langsung menampilkan aplikasi Fanstodo)
    return HtmlService.createHtmlOutputFromFile('Index')
      .setTitle('Fanstodo — Manajemen Tugas Minimalis')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1.0, viewport-fit=cover')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var body = JSON.parse(raw);
    if (!checkToken(body.token)) {
      return jsonResponse({ ok: false, error: 'Token keamanan tidak cocok.' });
    }
    if (body.action === 'ping') {
      return jsonResponse({ ok: true, data: readAllData() });
    }
    if (body.action === 'sync' && body.data) {
      return jsonResponse(writeAllData(body.data));
    }
    return jsonResponse({ ok: false, error: 'Aksi tidak dikenal.' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}
