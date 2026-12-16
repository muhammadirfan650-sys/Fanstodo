/* ==========================================================================
   Fanstodo Unified Store — Things 3 Tasks + Trello Kanban Columns & Labels
   ========================================================================== */
(function (global) {
  'use strict';

  var Fanstodo = (global.Fanstodo = global.Fanstodo || {});
  var U = Fanstodo.Utils;

  var STORAGE_KEY = 'fanstodo_data_v1';
  var SCHEMA_VERSION = 2;
  var MAX_UNDO = 30;

  var DEFAULT_KANBAN_LISTS = [
    { id: 'col_todo', title: 'To Do / Backlog', isDone: false },
    { id: 'col_prog', title: 'In Progress', isDone: false },
    { id: 'col_rev', title: 'Review', isDone: false },
    { id: 'col_done', title: 'Done', isDone: true }
  ];

  var state = {
    areas: [],
    projects: [],
    kanbanLists: [],
    tasks: []
  };

  var nowInit = new Date();
  var ui = {
    activeView: 'dashboard', // 'dashboard' (Calendar) | 'week' | 'todo' (Pinboard/Board/List) | 'focus'
    displayMode: 'pinboard', // 'pinboard' | 'board' | 'list'
    calendarSubMode: 'month', // 'month' | 'sheet'
    weekOffset: 0,
    calendarYear: nowInit.getFullYear(),
    calendarMonth: nowInit.getMonth(), // 0..11
    selectedDate: U.todayISO(),
    dashboardFilter: null,   // null (selected calendar date) | 'today' | 'upcoming' | 'all' | 'overdue'
    dashboardQuickPreset: 'selected', // 'selected' | 'today' | 'tomorrow' | 'nextweek'
    filterOpen: false,
    filterLabel: null,
    filterDue: 'all',        // 'all' | 'overdue' | 'today' | 'upcoming' | 'none'
    filterProjectId: null,
    filterAreaId: null,
    kanbanQuery: '',
    addingKanbanCol: false,
    selectedTaskId: null,
    focusedTaskId: null,
    completingIds: {},
    remindedIds: {}
  };

  var undoStack = [];
  var listeners = [];
  var toastCallback = null;

  function cloneData(data) {
    return JSON.parse(JSON.stringify(data));
  }

  function getFirstActiveKanbanColId() {
    for (var i = 0; i < state.kanbanLists.length; i++) {
      if (!state.kanbanLists[i].isDone) return state.kanbanLists[i].id;
    }
    return state.kanbanLists[0] ? state.kanbanLists[0].id : 'col_todo';
  }

  function getDoneKanbanColId() {
    for (var i = 0; i < state.kanbanLists.length; i++) {
      if (state.kanbanLists[i].isDone) return state.kanbanLists[i].id;
    }
    return null;
  }

  function getKanbanList(id) {
    for (var i = 0; i < state.kanbanLists.length; i++) {
      if (state.kanbanLists[i].id === id) return state.kanbanLists[i];
    }
    return null;
  }

  function createSeedData() {
    var today = U.todayISO();
    var yesterday = U.addDaysISO(today, -1);
    var tomorrow = U.addDaysISO(today, 1);
    var in3Days = U.addDaysISO(today, 3);
    var in5Days = U.addDaysISO(today, 5);
    var in12Days = U.addDaysISO(today, 12);
    var nextMonth = U.addDaysISO(today, 34);
    var nowISO = new Date().toISOString();

    return {
      areas: [
        { id: 'area_kerja', name: 'Kerja', color: 'sky', order: 0 },
        { id: 'area_pribadi', name: 'Pribadi', color: 'sage', order: 1 },
        { id: 'area_kesehatan', name: 'Kesehatan', color: 'terracotta', order: 2 }
      ],
      projects: [
        {
          id: 'proj_redesign',
          areaId: 'area_kerja',
          title: 'Peluncuran Produk Q1',
          notes: 'Pastikan tampilan bersih, responsif di HP, dan bebas gangguan sebelum rilis.',
          color: 'sky',
          status: 'active',
          order: 0,
          createdAt: nowISO,
          completedAt: null
        },
        {
          id: 'proj_rumah',
          areaId: 'area_pribadi',
          title: 'Tata Ulang Ruang Kerja',
          notes: 'Minimalisasi kabel dan pencahayaan hangat untuk fokus harian.',
          color: 'sage',
          status: 'active',
          order: 1,
          createdAt: nowISO,
          completedAt: null
        }
      ],
      kanbanLists: cloneData(DEFAULT_KANBAN_LISTS),
      tasks: [
        {
          id: 'task_1',
          title: 'Finalisasi spesifikasi tampilan & interaksi mobile',
          notes: 'Cek ulang kenyamanan jangkauan ibu jari di Bottom Sheet dan Quick-Add.',
          status: 'active',
          bucket: 'scheduled',
          whenDate: today,
          isEvening: false,
          deadline: in3Days,
          reminderAt: null,
          projectId: 'proj_redesign',
          areaId: 'area_kerja',
          kanbanListId: 'col_prog',
          labels: ['feat', 'design'],
          checklist: [
            { id: 'chk_1', title: 'Periksa kontras Dark Mode', done: true, order: 0 },
            { id: 'chk_2', title: 'Uji drag & drop urutan tugas', done: false, order: 1 },
            { id: 'chk_3', title: 'Pastikan tidak ada scroll horizontal', done: false, order: 2 }
          ],
          order: 0,
          createdAt: nowISO,
          completedAt: null
        },
        {
          id: 'task_2',
          title: 'Kirim ringkasan progres mingguan ke tim',
          notes: 'Fokus pada tiga pencapaian utama dan satu keputusan yang perlu dibahas.',
          status: 'active',
          bucket: 'scheduled',
          whenDate: today,
          isEvening: false,
          deadline: today,
          reminderAt: null,
          projectId: 'proj_redesign',
          areaId: 'area_kerja',
          kanbanListId: 'col_rev',
          labels: ['high'],
          checklist: [],
          order: 1,
          createdAt: nowISO,
          completedAt: null
        },
        {
          id: 'task_3',
          title: 'Lari santai 25 menit setelah jam kerja',
          notes: '',
          status: 'active',
          bucket: 'scheduled',
          whenDate: today,
          isEvening: true,
          deadline: null,
          reminderAt: null,
          projectId: null,
          areaId: 'area_kesehatan',
          kanbanListId: 'col_todo',
          labels: ['ready'],
          checklist: [],
          order: 2,
          createdAt: nowISO,
          completedAt: null
        },
        {
          id: 'task_4',
          title: 'Baca 15 halaman buku sebelum tidur',
          notes: 'Matikan notifikasi ponsel mulai pukul 21.30.',
          status: 'active',
          bucket: 'scheduled',
          whenDate: today,
          isEvening: true,
          deadline: null,
          reminderAt: null,
          projectId: null,
          areaId: 'area_pribadi',
          kanbanListId: 'col_todo',
          labels: ['ready'],
          checklist: [],
          order: 3,
          createdAt: nowISO,
          completedAt: null
        },
        {
          id: 'task_5',
          title: 'Rapikan catatan rapat desain kemarin',
          notes: '',
          status: 'active',
          bucket: 'scheduled',
          whenDate: yesterday,
          isEvening: false,
          deadline: yesterday,
          reminderAt: null,
          projectId: 'proj_redesign',
          areaId: 'area_kerja',
          kanbanListId: 'col_todo',
          labels: ['waiting', 'high'],
          checklist: [],
          order: 4,
          createdAt: nowISO,
          completedAt: null
        },
        {
          id: 'task_6',
          title: 'Pesan lampu meja hangat untuk ruang kerja',
          notes: 'Pilih temperatur 3000K dengan dimmer.',
          status: 'active',
          bucket: 'inbox',
          whenDate: null,
          isEvening: false,
          deadline: null,
          reminderAt: null,
          projectId: null,
          areaId: null,
          kanbanListId: 'col_todo',
          labels: ['ready'],
          checklist: [],
          order: 0,
          createdAt: nowISO,
          completedAt: null
        },
        {
          id: 'task_7',
          title: 'Catat ide artikel tentang alur kerja tenang',
          notes: '',
          status: 'active',
          bucket: 'inbox',
          whenDate: null,
          isEvening: false,
          deadline: null,
          reminderAt: null,
          projectId: null,
          areaId: null,
          kanbanListId: 'col_todo',
          labels: [],
          checklist: [],
          order: 1,
          createdAt: nowISO,
          completedAt: null
        },
        {
          id: 'task_8',
          title: 'Review materi presentasi demo klien',
          notes: 'Siapkan alur demo Today -> Upcoming -> Papan Kanban.',
          status: 'active',
          bucket: 'scheduled',
          whenDate: tomorrow,
          isEvening: false,
          deadline: in3Days,
          reminderAt: null,
          projectId: 'proj_redesign',
          areaId: 'area_kerja',
          kanbanListId: 'col_rev',
          labels: ['feat'],
          checklist: [
            { id: 'chk_4', title: 'Cek demo papan Kanban', done: true, order: 0 },
            { id: 'chk_5', title: 'Latihan alur presentasi', done: true, order: 1 }
          ],
          order: 0,
          createdAt: nowISO,
          completedAt: null
        },
        {
          id: 'task_9',
          title: 'Periksa jadwal check-up kesehatan tahunan',
          notes: '',
          status: 'active',
          bucket: 'scheduled',
          whenDate: in3Days,
          isEvening: false,
          deadline: null,
          reminderAt: null,
          projectId: null,
          areaId: 'area_kesehatan',
          kanbanListId: 'col_todo',
          labels: ['ready'],
          checklist: [],
          order: 0,
          createdAt: nowISO,
          completedAt: null
        },
        {
          id: 'task_10',
          title: 'Rapikan kabel monitor & docking station',
          notes: '',
          status: 'active',
          bucket: 'scheduled',
          whenDate: in5Days,
          isEvening: false,
          deadline: null,
          reminderAt: null,
          projectId: 'proj_rumah',
          areaId: 'area_pribadi',
          kanbanListId: 'col_prog',
          labels: ['ready'],
          checklist: [],
          order: 0,
          createdAt: nowISO,
          completedAt: null
        },
        {
          id: 'task_11',
          title: 'Evaluasi langganan layanan digital bulanan',
          notes: '',
          status: 'active',
          bucket: 'scheduled',
          whenDate: in12Days,
          isEvening: false,
          deadline: in12Days,
          reminderAt: null,
          projectId: null,
          areaId: 'area_pribadi',
          kanbanListId: 'col_todo',
          labels: [],
          checklist: [],
          order: 0,
          createdAt: nowISO,
          completedAt: null
        },
        {
          id: 'task_12',
          title: 'Rencanakan retrospektif kuartal berikutnya',
          notes: '',
          status: 'active',
          bucket: 'scheduled',
          whenDate: nextMonth,
          isEvening: false,
          deadline: null,
          reminderAt: null,
          projectId: null,
          areaId: 'area_kerja',
          kanbanListId: 'col_todo',
          labels: [],
          checklist: [],
          order: 0,
          createdAt: nowISO,
          completedAt: null
        },
        {
          id: 'task_13',
          title: 'Dokumentasikan komponen tipografi & warna',
          notes: '',
          status: 'active',
          bucket: 'anytime',
          whenDate: null,
          isEvening: false,
          deadline: null,
          reminderAt: null,
          projectId: 'proj_redesign',
          areaId: 'area_kerja',
          kanbanListId: 'col_prog',
          labels: ['design'],
          checklist: [],
          order: 0,
          createdAt: nowISO,
          completedAt: null
        },
        {
          id: 'task_14',
          title: 'Beli tanaman kecil untuk sudut meja',
          notes: 'Cari yang minim perawatan seperti sansevieria mini.',
          status: 'active',
          bucket: 'anytime',
          whenDate: null,
          isEvening: false,
          deadline: null,
          reminderAt: null,
          projectId: 'proj_rumah',
          areaId: 'area_pribadi',
          kanbanListId: 'col_todo',
          labels: ['ready'],
          checklist: [],
          order: 1,
          createdAt: nowISO,
          completedAt: null
        },
        {
          id: 'task_15',
          title: 'Belajar dasar fotografi analog saat liburan',
          notes: '',
          status: 'active',
          bucket: 'someday',
          whenDate: null,
          isEvening: false,
          deadline: null,
          reminderAt: null,
          projectId: null,
          areaId: 'area_pribadi',
          kanbanListId: 'col_todo',
          labels: ['ready'],
          checklist: [],
          order: 0,
          createdAt: nowISO,
          completedAt: null
        },
        {
          id: 'task_16',
          title: 'Susun daftar buku bacaan tahun depan',
          notes: '',
          status: 'active',
          bucket: 'someday',
          whenDate: null,
          isEvening: false,
          deadline: null,
          reminderAt: null,
          projectId: null,
          areaId: null,
          kanbanListId: 'col_todo',
          labels: [],
          checklist: [],
          order: 1,
          createdAt: nowISO,
          completedAt: null
        },
        {
          id: 'task_done_1',
          title: 'Tentukan palet warna tenang Light & Dark Mode',
          notes: '',
          status: 'completed',
          bucket: 'scheduled',
          whenDate: today,
          isEvening: false,
          deadline: null,
          reminderAt: null,
          projectId: 'proj_redesign',
          areaId: 'area_kerja',
          kanbanListId: 'col_done',
          labels: ['design'],
          checklist: [],
          order: 0,
          createdAt: nowISO,
          completedAt: nowISO
        }
      ]
    };
  }

  function normalizeData(raw) {
    var areas = Array.isArray(raw && raw.areas) ? raw.areas : [];
    var projects = Array.isArray(raw && raw.projects) ? raw.projects : [];
    var rawLists = Array.isArray(raw && raw.kanbanLists) && raw.kanbanLists.length
      ? raw.kanbanLists
      : cloneData(DEFAULT_KANBAN_LISTS);
    var kanbanLists = rawLists.map(function (l) {
      return {
        id: U.sanitizeId(l.id, 'col'),
        title: String(l.title || 'List'),
        isDone: Boolean(l.isDone)
      };
    });

    var validColIds = {};
    kanbanLists.forEach(function (l) { validColIds[l.id] = true; });
    var fallbackTodo = kanbanLists.find(function (l) { return !l.isDone; }) || kanbanLists[0];
    var fallbackDone = kanbanLists.find(function (l) { return l.isDone; }) || kanbanLists[kanbanLists.length - 1];

    var tasks = Array.isArray(raw && raw.tasks) ? raw.tasks : [];

    var safeRecurrence = function (r) {
      return (r === 'daily' || r === 'weekly' || r === 'monthly') ? r : 'none';
    };

    return {
      areas: areas.map(function (a, i) {
        return {
          id: U.sanitizeId(a.id, 'area'),
          name: String(a.name || 'Area'),
          color: String(a.color || 'sky'),
          order: typeof a.order === 'number' ? a.order : i
        };
      }),
      projects: projects.map(function (p, i) {
        return {
          id: U.sanitizeId(p.id, 'proj'),
          areaId: p.areaId ? U.sanitizeId(p.areaId, 'area') : null,
          title: String(p.title || 'Project'),
          notes: String(p.notes || ''),
          color: String(p.color || 'sky'),
          status: p.status === 'completed' ? 'completed' : 'active',
          order: typeof p.order === 'number' ? p.order : i,
          createdAt: p.createdAt || new Date().toISOString(),
          completedAt: p.completedAt || null
        };
      }),
      kanbanLists: kanbanLists,
      tasks: tasks.map(function (t, i) {
        var checklist = Array.isArray(t.checklist)
          ? t.checklist.map(function (c, idx) {
              return {
                id: U.sanitizeId(c.id, 'chk'),
                title: String(c.title || c.text || ''),
                done: Boolean(c.done),
                order: typeof c.order === 'number' ? c.order : idx
              };
            })
          : [];
        var isCompleted = t.status === 'completed';
        var safeColId = t.kanbanListId ? U.sanitizeId(t.kanbanListId, 'col') : null;
        var colId = safeColId && validColIds[safeColId]
          ? safeColId
          : (isCompleted ? fallbackDone.id : fallbackTodo.id);
        return {
          id: U.sanitizeId(t.id, 'task'),
          title: String(t.title || ''),
          notes: String(t.notes || ''),
          status: isCompleted ? 'completed' : 'active',
          bucket: t.bucket || (t.whenDate ? 'scheduled' : 'inbox'),
          whenDate: t.whenDate ? String(t.whenDate) : null,
          isEvening: Boolean(t.isEvening),
          deadline: t.deadline ? String(t.deadline) : null,
          reminderAt: t.reminderAt ? String(t.reminderAt) : null,
          recurrence: safeRecurrence(t.recurrence),
          projectId: t.projectId ? U.sanitizeId(t.projectId, 'proj') : null,
          areaId: t.areaId ? U.sanitizeId(t.areaId, 'area') : null,
          kanbanListId: colId,
          labels: Array.isArray(t.labels) ? t.labels.map(function (lid) { return U.sanitizeId(lid, 'lbl'); }) : [],
          checklist: checklist,
          pinned: Boolean(t.pinned),
          order: typeof t.order === 'number' ? t.order : i,
          createdAt: t.createdAt || new Date().toISOString(),
          completedAt: t.completedAt || null
        };
      })
    };
  }

  function load() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        state = normalizeData(JSON.parse(saved));
        return;
      }
    } catch (e) {}
    state = createSeedData();
    save();
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function subscribe(fn) {
    listeners.push(fn);
    return function () {
      listeners = listeners.filter(function (l) { return l !== fn; });
    };
  }

  function notify(meta) {
    save();
    for (var i = 0; i < listeners.length; i++) {
      listeners[i](meta || {});
    }
  }

  function setToastHandler(fn) {
    toastCallback = fn;
  }

  function showToast(message, options) {
    if (toastCallback) toastCallback(message, options || {});
  }

  function pushUndo(label) {
    undoStack.push({
      label: label || 'Perubahan dibatalkan',
      snapshot: cloneData(state),
      selectedTaskId: ui.selectedTaskId,
      activeView: ui.activeView
    });
    if (undoStack.length > MAX_UNDO) undoStack.shift();
  }

  function undo() {
    if (!undoStack.length) {
      showToast('Tidak ada aksi untuk dibatalkan.');
      return false;
    }
    var entry = undoStack.pop();
    state = entry.snapshot;
    if (ui.selectedTaskId && !getTask(ui.selectedTaskId)) {
      ui.selectedTaskId = null;
    }
    notify({ source: 'undo' });
    showToast(entry.label);
    return true;
  }

  /* ---------------- Query Helpers ---------------- */
  function getArea(id) {
    for (var i = 0; i < state.areas.length; i++) if (state.areas[i].id === id) return state.areas[i];
    return null;
  }

  function getProject(id) {
    for (var i = 0; i < state.projects.length; i++) if (state.projects[i].id === id) return state.projects[i];
    return null;
  }

  function getTask(id) {
    for (var i = 0; i < state.tasks.length; i++) if (state.tasks[i].id === id) return state.tasks[i];
    return null;
  }

  function getTaskDueCategory(task) {
    var today = U.todayISO();
    if (task.deadline && task.deadline < today) return 'overdue';
    if (task.deadline === today || (!task.deadline && task.whenDate === today)) return 'today';
    if (isTaskUpcoming(task, today)) return 'upcoming';
    if (!task.deadline) return 'none';
    return 'none';
  }

  function taskMatchesQuery(task, rawQuery) {
    var q = String(rawQuery || '').trim().toLowerCase();
    if (!q) return true;
    if (task.title.toLowerCase().indexOf(q) !== -1) return true;
    if (task.notes && task.notes.toLowerCase().indexOf(q) !== -1) return true;
    for (var i = 0; i < (task.checklist || []).length; i++) {
      if (task.checklist[i].title.toLowerCase().indexOf(q) !== -1) return true;
    }
    for (var j = 0; j < (task.labels || []).length; j++) {
      var l = U.getLabel(task.labels[j]);
      if (l && (l.name.toLowerCase().indexOf(q) !== -1 || (l.colorName && l.colorName.indexOf(q) !== -1))) {
        return true;
      }
    }
    return false;
  }

  function taskMatchesFilters(task) {
    if (ui.filterProjectId && task.projectId !== ui.filterProjectId) {
      return false;
    }
    if (ui.filterAreaId && task.areaId !== ui.filterAreaId) {
      return false;
    }
    if (ui.filterLabel === '__none__') {
      if ((task.labels || []).length > 0) return false;
    } else if (ui.filterLabel && (task.labels || []).indexOf(ui.filterLabel) === -1) {
      return false;
    }
    if (ui.filterDue !== 'all') {
      var today = U.todayISO();
      if (ui.filterDue === 'overdue') {
        if (task.status !== 'active' || !task.deadline || task.deadline >= today) return false;
      } else if (ui.filterDue === 'today') {
        if (task.status !== 'active' || !(task.deadline === today || (!task.deadline && task.whenDate === today))) return false;
      } else if (ui.filterDue === 'upcoming') {
        if (!isTaskUpcoming(task, today)) return false;
      } else if (ui.filterDue === 'none') {
        if (task.deadline) return false;
      }
    }
    if (ui.kanbanQuery && !taskMatchesQuery(task, ui.kanbanQuery)) {
      return false;
    }
    return true;
  }

  function hasActiveFilters() {
    return Boolean(ui.filterLabel || ui.filterDue !== 'all' || ui.filterProjectId || ui.filterAreaId || (ui.kanbanQuery && ui.kanbanQuery.trim()));
  }

  function getDueFilterCounts(tasks) {
    var today = U.todayISO();
    var counts = { all: 0, overdue: 0, today: 0, upcoming: 0, none: 0 };
    (tasks || []).forEach(function (t) {
      if (ui.filterProjectId && t.projectId !== ui.filterProjectId) return;
      if (ui.filterAreaId && t.areaId !== ui.filterAreaId) return;
      if (ui.filterLabel === '__none__' && (t.labels || []).length > 0) return;
      if (ui.filterLabel && ui.filterLabel !== '__none__' && (t.labels || []).indexOf(ui.filterLabel) === -1) return;
      if (ui.kanbanQuery && !taskMatchesQuery(t, ui.kanbanQuery)) return;
      counts.all += 1;
      if (t.status === 'active' && t.deadline && t.deadline < today) counts.overdue += 1;
      if (t.status === 'active' && (t.deadline === today || (!t.deadline && t.whenDate === today))) counts.today += 1;
      if (isTaskUpcoming(t, today)) counts.upcoming += 1;
      if (!t.deadline) counts.none += 1;
    });
    return counts;
  }

  function isTaskInToday(task, today) {
    if (task.status !== 'active') return false;
    var t = today || U.todayISO();
    if (task.whenDate && task.whenDate <= t) return true;
    if (!task.whenDate && task.bucket !== 'someday' && task.deadline && task.deadline <= t) return true;
    return false;
  }

  function isTaskRollover(task, today) {
    if (task.status !== 'active') return false;
    var t = today || U.todayISO();
    return Boolean(task.whenDate && task.whenDate < t);
  }

  function isTaskUpcoming(task, today) {
    if (task.status !== 'active') return false;
    var t = today || U.todayISO();
    if (task.whenDate && task.whenDate > t) return true;
    if (!task.whenDate && task.bucket !== 'someday' && task.deadline && task.deadline > t) return true;
    return false;
  }

  function getUpcomingDateForTask(task, today) {
    var t = today || U.todayISO();
    if (task.whenDate && task.whenDate > t) return task.whenDate;
    if (!task.whenDate && task.deadline && task.deadline > t) return task.deadline;
    return null;
  }

  function isTaskInbox(task) {
    return task.status === 'active' &&
      task.bucket === 'inbox' &&
      !task.whenDate &&
      !task.projectId &&
      !task.areaId;
  }

  function isTaskSomeday(task) {
    return task.status === 'active' && task.bucket === 'someday' && !task.whenDate;
  }

  function sortTasks(list) {
    return list.slice().sort(function (a, b) {
      var ap = a.status === 'active' && Boolean(a.pinned);
      var bp = b.status === 'active' && Boolean(b.pinned);
      if (ap !== bp) return ap ? -1 : 1;
      if (a.order !== b.order) return a.order - b.order;
      return String(a.createdAt).localeCompare(String(b.createdAt));
    });
  }

  function getTodayTasks() {
    var today = U.todayISO();
    var all = sortTasks(state.tasks.filter(function (t) { return isTaskInToday(t, today) && taskMatchesFilters(t); }));
    return {
      daytime: all.filter(function (t) { return !t.isEvening; }),
      evening: all.filter(function (t) { return t.isEvening; }),
      rollover: all.filter(function (t) { return isTaskRollover(t, today); }),
      all: all
    };
  }

  function getInboxTasks() {
    return sortTasks(state.tasks.filter(function (t) { return isTaskInbox(t) && taskMatchesFilters(t); }));
  }

  function getUpcomingTasks() {
    var today = U.todayISO();
    return state.tasks
      .filter(function (t) { return isTaskUpcoming(t, today) && taskMatchesFilters(t); })
      .sort(function (a, b) {
        var da = getUpcomingDateForTask(a, today) || '';
        var db = getUpcomingDateForTask(b, today) || '';
        if (da !== db) return da.localeCompare(db);
        return a.order - b.order;
      });
  }

  function getAnytimeTasks() {
    return sortTasks(state.tasks.filter(function (t) {
      return t.status === 'active' &&
        !isTaskInbox(t) &&
        !isTaskSomeday(t) &&
        !t.whenDate &&
        taskMatchesFilters(t);
    }));
  }

  function getSomedayTasks() {
    return sortTasks(state.tasks.filter(function (t) { return isTaskSomeday(t) && taskMatchesFilters(t); }));
  }

  function getLogbookTasks() {
    return state.tasks
      .filter(function (t) { return t.status === 'completed' && taskMatchesFilters(t); })
      .sort(function (a, b) {
        return String(b.completedAt || '').localeCompare(String(a.completedAt || ''));
      });
  }

  function getProjectTasks(projectId, includeCompleted) {
    return sortTasks(state.tasks.filter(function (t) {
      if (t.projectId !== projectId) return false;
      if (!includeCompleted && t.status !== 'active') return false;
      return taskMatchesFilters(t);
    }));
  }

  function getProjectProgress(projectId) {
    var all = state.tasks.filter(function (t) { return t.projectId === projectId; });
    var done = all.filter(function (t) { return t.status === 'completed'; }).length;
    return { done: done, total: all.length, active: all.length - done };
  }

  function getAreaLooseTasks(areaId) {
    return sortTasks(state.tasks.filter(function (t) {
      return t.status === 'active' && t.areaId === areaId && !t.projectId && taskMatchesFilters(t);
    }));
  }

  function getAreaProjects(areaId) {
    return state.projects
      .filter(function (p) { return p.status === 'active' && p.areaId === areaId; })
      .sort(function (a, b) { return a.order - b.order; });
  }

  function getStandaloneProjects() {
    return state.projects
      .filter(function (p) { return p.status === 'active' && !p.areaId; })
      .sort(function (a, b) { return a.order - b.order; });
  }

  /* Unfiltered Scoped Tasks (for accurate due counts, column totals, and To Do view) */
  function getRawTasksForView(viewKey) {
    var view = viewKey || ui.activeView;
    if (view === 'todo') {
      return sortTasks(state.tasks);
    }
    return sortTasks(state.tasks);
  }

  /* Tasks mapped to a calendar date (prioritizes due date / deadline, falls back to whenDate if no deadline) */
  function getTaskCalendarDate(task) {
    if (task.deadline) return task.deadline;
    if (task.whenDate) return task.whenDate;
    return null;
  }

  function getTasksForCalendarDate(dateISO) {
    if (!dateISO) return [];
    return sortTasks(state.tasks.filter(function (t) {
      if (t.deadline === dateISO) return true;
      if (!t.deadline && t.whenDate === dateISO) return true;
      return false;
    }));
  }

  function getTasksMapForMonth(year, month) {
    var prefix = year + '-' + (month + 1 < 10 ? '0' + (month + 1) : String(month + 1)) + '-';
    var map = {};
    sortTasks(state.tasks).forEach(function (t) {
      var d = getTaskCalendarDate(t);
      if (!d || d.indexOf(prefix) !== 0) return;
      if (!map[d]) map[d] = [];
      map[d].push(t);
    });
    return map;
  }

  /* Scoped Tasks for Unified To Do (List & Kanban Board Mode, filtered) */
  function getTasksForTodo(filtered) {
    var list = sortTasks(state.tasks);
    return filtered === false ? list : list.filter(taskMatchesFilters);
  }

  function getTasksForBoardScope(viewKey) {
    return getRawTasksForView(viewKey || 'todo').filter(taskMatchesFilters);
  }

  function canToggleBoardMode(viewKey) {
    return (viewKey || ui.activeView) === 'todo';
  }

  function isBoardModeActive() {
    return ui.activeView === 'todo' && ui.displayMode === 'board';
  }

  function getTasksForDashboardPanel() {
    var today = U.todayISO();
    if (!ui.dashboardFilter) {
      return getTasksForCalendarDate(ui.selectedDate);
    }
    if (ui.dashboardFilter === 'today') {
      return sortTasks(state.tasks.filter(function (t) {
        return t.status === 'active' && (t.deadline === today || (!t.deadline && t.whenDate === today));
      }));
    }
    if (ui.dashboardFilter === 'upcoming') {
      return sortTasks(state.tasks.filter(function (t) { return isTaskUpcoming(t, today); }));
    }
    if (ui.dashboardFilter === 'overdue') {
      return sortTasks(state.tasks.filter(function (t) {
        return t.status === 'active' && Boolean(t.deadline && t.deadline < today);
      }));
    }
    return sortTasks(state.tasks.filter(function (t) { return t.status === 'active'; }));
  }

  function getTodayCompletionStats() {
    var today = U.todayISO();
    var todayActive = 0;
    var todayDone = 0;
    state.tasks.forEach(function (t) {
      var isScheduledToday = t.deadline === today || (!t.deadline && t.whenDate === today);
      if (t.status === 'active' && isScheduledToday) {
        todayActive += 1;
      } else if (t.status === 'completed') {
        var doneDate = t.completedAt ? U.toISODate(new Date(t.completedAt)) : null;
        if (isScheduledToday || doneDate === today) {
          todayDone += 1;
        }
      }
    });
    var total = todayActive + todayDone;
    var pct = total > 0 ? Math.round((todayDone / total) * 100) : 0;
    return { done: todayDone, total: total, pct: pct };
  }

  function getCounts() {
    var today = U.todayISO();
    var active = state.tasks.filter(function (t) { return t.status === 'active'; });
    var completed = state.tasks.filter(function (t) { return t.status === 'completed'; });
    var overdue = active.filter(function (t) { return t.deadline && t.deadline < today; });
    var dueToday = active.filter(function (t) { return t.deadline === today || (!t.deadline && t.whenDate === today); });
    return {
      totalActive: active.length,
      completed: completed.length,
      overdue: overdue.length,
      today: dueToday.length,
      todo: active.length,
      upcoming: state.tasks.filter(function (t) { return isTaskUpcoming(t, today); }).length,
      board: active.length
    };
  }

  /* ---------------- Navigation, Calendar, & Filter UI Setters ---------------- */
  var VALID_VIEWS = ['dashboard', 'week', 'todo', 'focus'];
  function sanitizeViewKey(viewKey) {
    return VALID_VIEWS.indexOf(viewKey) !== -1 ? viewKey : 'dashboard';
  }

  function sanitizeDisplayMode(mode) {
    if (mode === 'board') return 'board';
    if (mode === 'list') return 'list';
    return 'pinboard';
  }

  function setActiveView(viewKey) {
    ui.activeView = sanitizeViewKey(viewKey);
    ui.focusedTaskId = null;
    ui.addingKanbanCol = false;
    notify({ source: 'nav' });
  }

  function navigate(opts) {
    var o = opts || {};
    if (o.displayMode !== undefined) {
      ui.displayMode = sanitizeDisplayMode(o.displayMode);
    }
    if (o.due !== undefined) ui.filterDue = o.due;
    if (o.projectId !== undefined) ui.filterProjectId = o.projectId;
    if (o.areaId !== undefined) ui.filterAreaId = o.areaId;
    if (o.label !== undefined) ui.filterLabel = o.label;
    if (o.calendarSubMode !== undefined) {
      ui.calendarSubMode = o.calendarSubMode === 'sheet' ? 'sheet' : 'month';
    }
    if (o.activeView !== undefined) {
      ui.activeView = sanitizeViewKey(o.activeView);
    }
    ui.focusedTaskId = null;
    ui.addingKanbanCol = false;
    notify({ source: 'nav' });
  }

  function setDisplayMode(mode) {
    ui.displayMode = sanitizeDisplayMode(mode);
    ui.addingKanbanCol = false;
    notify({ source: 'mode' });
  }

  function setCalendarSubMode(subMode) {
    ui.calendarSubMode = subMode === 'sheet' ? 'sheet' : 'month';
    notify({ source: 'calendar' });
  }

  function shiftWeek(delta) {
    ui.weekOffset += (parseInt(delta, 10) || 0);
    notify({ source: 'week' });
  }

  function jumpWeekCurrent() {
    ui.weekOffset = 0;
    notify({ source: 'week' });
  }

  function setCalendarMonth(year, month) {
    var d = new Date(year, month, 1);
    ui.calendarYear = d.getFullYear();
    ui.calendarMonth = d.getMonth();
    notify({ source: 'calendar' });
  }

  function shiftCalendarMonth(delta) {
    setCalendarMonth(ui.calendarYear, ui.calendarMonth + delta);
  }

  function jumpCalendarToday() {
    var now = new Date();
    ui.calendarYear = now.getFullYear();
    ui.calendarMonth = now.getMonth();
    ui.selectedDate = U.todayISO();
    ui.dashboardFilter = null;
    ui.dashboardQuickPreset = 'selected';
    notify({ source: 'calendar' });
  }

  function selectCalendarDate(dateISO) {
    if (!dateISO) return;
    ui.selectedDate = dateISO;
    ui.dashboardFilter = null;
    ui.dashboardQuickPreset = 'selected';
    var parsed = U.parseISODate(dateISO);
    if (parsed) {
      ui.calendarYear = parsed.getFullYear();
      ui.calendarMonth = parsed.getMonth();
    }
    notify({ source: 'calendar' });
  }

  function setDashboardFilter(filterKey) {
    var key = filterKey || null;
    ui.dashboardFilter = ui.dashboardFilter === key ? null : key;
    if (ui.dashboardFilter === 'upcoming') ui.dashboardQuickPreset = 'tomorrow';
    else if (ui.dashboardFilter === 'today') ui.dashboardQuickPreset = 'today';
    else if (!ui.dashboardFilter) ui.dashboardQuickPreset = 'selected';
    notify({ source: 'dashboard-filter' });
  }

  function setDashboardQuickPreset(preset) {
    ui.dashboardQuickPreset = preset || 'selected';
    notify({ source: 'dashboard-quick-preset' });
  }

  function toggleTaskPin(taskId) {
    var task = getTask(taskId);
    if (!task) return;
    task.pinned = !task.pinned;
    notify({ source: 'pin-task', taskId: taskId });
    showToast(task.pinned ? 'Tugas disematkan di posisi teratas.' : 'Semat tugas dilepas.');
  }

  function toggleFilterBar() {
    ui.filterOpen = !ui.filterOpen;
    notify({ source: 'filter' });
  }

  function setFilter(patch) {
    if (patch.label !== undefined) ui.filterLabel = patch.label;
    if (patch.due !== undefined) ui.filterDue = patch.due;
    if (patch.projectId !== undefined) ui.filterProjectId = patch.projectId;
    if (patch.areaId !== undefined) ui.filterAreaId = patch.areaId;
    if (patch.query !== undefined) ui.kanbanQuery = String(patch.query);
    notify({ source: patch.source || 'filter' });
  }

  function resetFilters() {
    ui.filterLabel = null;
    ui.filterDue = 'all';
    ui.filterProjectId = null;
    ui.filterAreaId = null;
    ui.kanbanQuery = '';
    notify({ source: 'filter' });
  }

  function clearTaskLabels(taskId) {
    var task = getTask(taskId);
    if (!task) return;
    task.labels = [];
    notify({ source: 'detail-update', taskId: taskId });
  }

  function setAddingKanbanCol(val) {
    ui.addingKanbanCol = Boolean(val);
    notify({ source: 'board-ui' });
  }

  function selectTask(taskId) {
    ui.selectedTaskId = taskId || null;
    if (taskId) ui.focusedTaskId = taskId;
    notify({ source: 'select' });
  }

  function setFocusedTask(taskId) {
    ui.focusedTaskId = taskId || null;
  }

  /* ---------------- Task & Kanban Mutations ---------------- */
  function addTask(payload) {
    var title = String((payload && payload.title) || '').trim();
    if (!title) return null;

    var minOrder = state.tasks.reduce(function (m, t) {
      return Math.min(m, typeof t.order === 'number' ? t.order : 0);
    }, 0);

    var projectId = payload.projectId || null;
    var areaId = payload.areaId || null;
    if (projectId && !areaId) {
      var proj = getProject(projectId);
      if (proj && proj.areaId) areaId = proj.areaId;
    }

    var whenDate = payload.whenDate || null;
    var bucket = payload.bucket || (whenDate ? 'scheduled' : (projectId || areaId ? 'anytime' : 'inbox'));
    var kanbanListId = payload.kanbanListId || getFirstActiveKanbanColId();
    var targetCol = getKanbanList(kanbanListId);
    var isDone = Boolean(targetCol && targetCol.isDone);

    var task = {
      id: U.generateId('task'),
      title: title,
      notes: String(payload.notes || ''),
      status: isDone ? 'completed' : 'active',
      bucket: bucket,
      whenDate: whenDate,
      isEvening: Boolean(payload.isEvening && whenDate === U.todayISO()),
      deadline: payload.deadline || null,
      reminderAt: payload.reminderAt || null,
      recurrence: (payload.recurrence === 'daily' || payload.recurrence === 'weekly' || payload.recurrence === 'monthly') ? payload.recurrence : 'none',
      projectId: projectId,
      areaId: areaId,
      kanbanListId: kanbanListId,
      labels: Array.isArray(payload.labels) ? payload.labels.slice() : [],
      checklist: [],
      pinned: Boolean(payload.pinned),
      order: payload.appendBottom ? state.tasks.length : minOrder - 1,
      createdAt: new Date().toISOString(),
      completedAt: isDone ? new Date().toISOString() : null
    };

    if (payload.appendBottom) state.tasks.push(task);
    else state.tasks.unshift(task);

    notify({ source: 'add-task', taskId: task.id });
    return task;
  }

  /* Spawn Next Occurrence when a Recurring Task is Completed */
  function spawnNextRecurrence(task) {
    if (!task || !task.recurrence || task.recurrence === 'none') return null;
    var nextWhen = task.whenDate ? U.nextRecurrenceDate(task.whenDate, task.recurrence) : null;
    var nextDue = task.deadline ? U.nextRecurrenceDate(task.deadline, task.recurrence) : null;
    if (!nextWhen && !nextDue) {
      nextDue = U.nextRecurrenceDate(U.todayISO(), task.recurrence);
      nextWhen = nextDue;
    }

    var nextTask = {
      id: U.generateId('task'),
      title: task.title,
      notes: task.notes || '',
      status: 'active',
      bucket: 'scheduled',
      whenDate: nextWhen,
      isEvening: Boolean(task.isEvening),
      deadline: nextDue,
      reminderAt: task.reminderAt || null,
      recurrence: task.recurrence,
      projectId: task.projectId || null,
      areaId: task.areaId || null,
      kanbanListId: getFirstActiveKanbanColId(),
      labels: (task.labels || []).slice(),
      checklist: (task.checklist || []).map(function (c, i) {
        return { id: U.generateId('chk'), title: c.title, done: false, order: i };
      }),
      order: task.order,
      createdAt: new Date().toISOString(),
      completedAt: null
    };
    // Clear recurrence on the archived completed instance so restoring it doesn't double-spawn
    task.recurrence = 'none';
    state.tasks.unshift(nextTask);
    return nextTask;
  }

  function updateTask(taskId, patch, options) {
    var task = getTask(taskId);
    if (!task) return null;
    var opts = options || {};
    if (opts.recordUndo) pushUndo(opts.undoLabel || 'Perubahan tugas dibatalkan');

    Object.keys(patch).forEach(function (k) {
      task[k] = patch[k];
    });

    // Sync Kanban column <-> completion status
    if (patch.kanbanListId !== undefined) {
      var col = getKanbanList(task.kanbanListId);
      if (col && col.isDone && task.status !== 'completed') {
        if (!opts.recordUndo) pushUndo('Perpindahan status dibatalkan');
        task.status = 'completed';
        task.completedAt = new Date().toISOString();
        var spawnedUpd = spawnNextRecurrence(task);
        if (spawnedUpd) {
          showToast('Tugas berulang selesai · jadwal berikutnya: ' + U.formatShortDate(spawnedUpd.deadline || spawnedUpd.whenDate), { canUndo: true });
        }
      } else if (col && !col.isDone && task.status === 'completed') {
        if (!opts.recordUndo) pushUndo('Perpindahan status dibatalkan');
        task.status = 'active';
        task.completedAt = null;
      }
    }

    if (patch.whenDate !== undefined) {
      if (task.whenDate) {
        task.bucket = 'scheduled';
        if (task.whenDate > U.todayISO()) task.isEvening = false;
      } else {
        task.isEvening = false;
        if (task.bucket === 'scheduled') {
          task.bucket = (task.projectId || task.areaId) ? 'anytime' : 'inbox';
        }
      }
    }

    if (patch.bucket === 'someday' || patch.bucket === 'anytime') {
      task.whenDate = null;
      task.isEvening = false;
    }

    if (patch.projectId !== undefined && task.projectId) {
      var p = getProject(task.projectId);
      if (p && p.areaId) task.areaId = p.areaId;
      if (task.bucket === 'inbox') task.bucket = 'anytime';
    }

    if (patch.areaId !== undefined && task.areaId && task.bucket === 'inbox') {
      task.bucket = 'anytime';
    }

    notify({ source: opts.source || 'update-task', taskId: taskId });
    return task;
  }

  function toggleTaskLabel(taskId, labelId) {
    var task = getTask(taskId);
    if (!task) return;
    if (!Array.isArray(task.labels)) task.labels = [];
    var idx = task.labels.indexOf(labelId);
    if (idx >= 0) task.labels.splice(idx, 1);
    else task.labels.push(labelId);
    notify({ source: 'detail-update', taskId: taskId });
  }

  function toggleTaskCompletion(taskId) {
    var task = getTask(taskId);
    if (!task) return;

    if (ui.completingIds[taskId]) {
      clearTimeout(ui.completingIds[taskId]);
      delete ui.completingIds[taskId];
      notify({ source: 'cancel-complete', taskId: taskId });
      return;
    }

    if (task.status === 'completed') {
      pushUndo('Pengembalian tugas dibatalkan');
      task.status = 'active';
      task.completedAt = null;
      var curCol = getKanbanList(task.kanbanListId);
      if (!curCol || curCol.isDone) {
        task.kanbanListId = getFirstActiveKanbanColId();
      }
      notify({ source: 'restore-task', taskId: taskId });
      showToast('Tugas dikembalikan ke daftar aktif.', { canUndo: true });
      return;
    }

    ui.completingIds[taskId] = setTimeout(function () {
      delete ui.completingIds[taskId];
      var liveTask = getTask(taskId);
      if (!liveTask || liveTask.status === 'completed') return;
      pushUndo('Tugas dikembalikan ke daftar aktif');
      liveTask.status = 'completed';
      liveTask.completedAt = new Date().toISOString();
      var doneCol = getDoneKanbanColId();
      if (doneCol) liveTask.kanbanListId = doneCol;
      var spawned = spawnNextRecurrence(liveTask);
      if (ui.selectedTaskId === taskId && !isBoardModeActive()) {
        ui.selectedTaskId = null;
      }
      notify({ source: 'complete-task', taskId: taskId });
      if (spawned) {
        var nextDateLabel = U.formatShortDate(spawned.deadline || spawned.whenDate);
        showToast('Tugas berulang selesai · jadwal berikutnya: ' + nextDateLabel, { canUndo: true });
      } else {
        showToast('Tugas diselesaikan.', { canUndo: true });
      }
    }, 400);

    notify({ source: 'completing-start', taskId: taskId });
  }

  function deleteTask(taskId) {
    var task = getTask(taskId);
    if (!task) return;
    pushUndo('Tugas dipulihkan');
    state.tasks = state.tasks.filter(function (t) { return t.id !== taskId; });
    if (ui.selectedTaskId === taskId) ui.selectedTaskId = null;
    if (ui.focusedTaskId === taskId) ui.focusedTaskId = null;
    notify({ source: 'delete-task' });
    showToast('Tugas dihapus.', { canUndo: true });
  }

  /* Checklist CRUD */
  function addChecklistItem(taskId, title) {
    var task = getTask(taskId);
    var clean = String(title || '').trim();
    if (!task || !clean) return null;
    var item = { id: U.generateId('chk'), title: clean, done: false, order: task.checklist.length };
    task.checklist.push(item);
    notify({ source: 'checklist', taskId: taskId });
    return item;
  }

  function toggleChecklistItem(taskId, itemId) {
    var task = getTask(taskId);
    if (!task) return;
    for (var i = 0; i < task.checklist.length; i++) {
      if (task.checklist[i].id === itemId) { task.checklist[i].done = !task.checklist[i].done; break; }
    }
    notify({ source: 'checklist', taskId: taskId });
  }

  function updateChecklistItem(taskId, itemId, title) {
    var task = getTask(taskId);
    if (!task) return;
    for (var i = 0; i < task.checklist.length; i++) {
      if (task.checklist[i].id === itemId) { task.checklist[i].title = String(title || ''); break; }
    }
    notify({ source: 'checklist-text', taskId: taskId });
  }

  function deleteChecklistItem(taskId, itemId) {
    var task = getTask(taskId);
    if (!task) return;
    task.checklist = task.checklist.filter(function (c) { return c.id !== itemId; });
    notify({ source: 'checklist', taskId: taskId });
  }

  function reorderChecklist(taskId, fromId, toId) {
    var task = getTask(taskId);
    if (!task || fromId === toId) return;
    var fromIdx = task.checklist.findIndex(function (c) { return c.id === fromId; });
    var toIdx = task.checklist.findIndex(function (c) { return c.id === toId; });
    if (fromIdx < 0 || toIdx < 0) return;
    var moved = task.checklist.splice(fromIdx, 1)[0];
    task.checklist.splice(toIdx, 0, moved);
    task.checklist.forEach(function (c, i) { c.order = i; });
    notify({ source: 'checklist', taskId: taskId });
  }

  /* Drag-and-Drop Reordering (List View + Kanban Cards + Kanban Columns) */
  function reorderTask(draggedId, targetId, position, contextOverrides) {
    var dragged = getTask(draggedId);
    if (!dragged) return;

    var changedContext = false;
    if (contextOverrides) {
      if (contextOverrides.isEvening !== undefined && dragged.isEvening !== contextOverrides.isEvening) changedContext = true;
      if (contextOverrides.whenDate !== undefined && dragged.whenDate !== contextOverrides.whenDate) changedContext = true;
      if (contextOverrides.kanbanListId !== undefined && dragged.kanbanListId !== contextOverrides.kanbanListId) changedContext = true;
    }
    if (changedContext) {
      pushUndo('Perpindahan kartu dibatalkan');
    }

    if (contextOverrides) {
      if (contextOverrides.isEvening !== undefined) dragged.isEvening = contextOverrides.isEvening;
      if (contextOverrides.whenDate !== undefined) {
        dragged.whenDate = contextOverrides.whenDate;
        dragged.bucket = contextOverrides.whenDate ? 'scheduled' : dragged.bucket;
        if (contextOverrides.whenDate > U.todayISO()) dragged.isEvening = false;
      }
      if (contextOverrides.kanbanListId !== undefined) {
        dragged.kanbanListId = contextOverrides.kanbanListId;
        var col = getKanbanList(dragged.kanbanListId);
        if (col && col.isDone && dragged.status !== 'completed') {
          dragged.status = 'completed';
          dragged.completedAt = new Date().toISOString();
          var spawnedDrag = spawnNextRecurrence(dragged);
          if (spawnedDrag) {
            showToast('Tugas berulang selesai · jadwal berikutnya: ' + U.formatShortDate(spawnedDrag.deadline || spawnedDrag.whenDate), { canUndo: true });
          }
        } else if (col && !col.isDone && dragged.status === 'completed') {
          dragged.status = 'active';
          dragged.completedAt = null;
        }
      }
    }

    var sorted = sortTasks(state.tasks);
    var without = sorted.filter(function (t) { return t.id !== draggedId; });
    if (targetId && draggedId !== targetId) {
      var targetIdx = without.findIndex(function (t) { return t.id === targetId; });
      if (targetIdx >= 0) {
        var insertAt = position === 'after' ? targetIdx + 1 : targetIdx;
        without.splice(insertAt, 0, dragged);
      } else {
        without.push(dragged);
      }
    } else {
      without.push(dragged);
    }
    without.forEach(function (t, i) { t.order = i; });

    notify({ source: 'reorder' });
  }

  /* Kanban Column CRUD */
  function addKanbanList(title) {
    var clean = String(title || '').trim();
    if (!clean) return null;
    var list = { id: U.generateId('col'), title: clean, isDone: false };
    state.kanbanLists.push(list);
    ui.addingKanbanCol = false;
    notify({ source: 'kanban-col' });
    return list;
  }

  function renameKanbanList(colId, title) {
    var col = getKanbanList(colId);
    if (!col || !String(title || '').trim()) return;
    col.title = String(title);
    notify({ source: 'kanban-col-rename' });
  }

  function reorderKanbanList(dragColId, targetColId, placeAfter) {
    if (!dragColId || !targetColId || dragColId === targetColId) return;
    var fromIdx = state.kanbanLists.findIndex(function (l) { return l.id === dragColId; });
    if (fromIdx < 0) return;
    var moved = state.kanbanLists.splice(fromIdx, 1)[0];
    var toIdx = state.kanbanLists.findIndex(function (l) { return l.id === targetColId; });
    if (toIdx < 0) state.kanbanLists.push(moved);
    else state.kanbanLists.splice(placeAfter ? toIdx + 1 : toIdx, 0, moved);
    notify({ source: 'kanban-col' });
  }

  function deleteKanbanList(colId, moveToColId) {
    var col = getKanbanList(colId);
    if (!col) return;
    if (state.kanbanLists.length <= 1) {
      showToast('Minimal harus ada 1 kolom di papan Kanban.');
      return;
    }
    pushUndo('Penghapusan kolom dibatalkan');
    if (moveToColId && moveToColId !== '__delete__' && getKanbanList(moveToColId)) {
      var targetCol = getKanbanList(moveToColId);
      state.tasks.forEach(function (t) {
        if (t.kanbanListId === colId) {
          t.kanbanListId = moveToColId;
          if (targetCol.isDone && t.status !== 'completed') {
            t.status = 'completed';
            t.completedAt = new Date().toISOString();
          } else if (!targetCol.isDone && t.status === 'completed') {
            t.status = 'active';
            t.completedAt = null;
          }
        }
      });
    } else {
      state.tasks = state.tasks.filter(function (t) { return t.kanbanListId !== colId; });
      if (ui.selectedTaskId && !getTask(ui.selectedTaskId)) ui.selectedTaskId = null;
    }
    state.kanbanLists = state.kanbanLists.filter(function (l) { return l.id !== colId; });
    notify({ source: 'kanban-col' });
    showToast('Kolom "' + col.title + '" dihapus.', { canUndo: true });
  }

  function batchRescheduleRollover(target) {
    var today = U.todayISO();
    var rollover = state.tasks.filter(function (t) { return isTaskRollover(t, today); });
    if (!rollover.length) return;
    pushUndo('Penjadwalan ulang dibatalkan');
    var nextDate = target === 'tomorrow' ? U.addDaysISO(today, 1) : today;
    rollover.forEach(function (t) {
      t.whenDate = nextDate;
      t.bucket = 'scheduled';
      if (nextDate > today) t.isEvening = false;
    });
    notify({ source: 'rollover' });
    showToast(
      target === 'tomorrow'
        ? rollover.length + ' tugas dipindahkan ke Besok.'
        : rollover.length + ' tugas ditetapkan untuk Hari Ini.',
      { canUndo: true }
    );
  }

  /* Areas & Projects CRUD */
  function addArea(name, color) {
    var clean = String(name || '').trim();
    if (!clean) return null;
    var area = { id: U.generateId('area'), name: clean, color: color || 'sky', order: state.areas.length };
    state.areas.push(area);
    notify({ source: 'add-area' });
    return area;
  }

  function deleteArea(areaId) {
    var area = getArea(areaId);
    if (!area) return;
    pushUndo('Area dipulihkan');
    state.areas = state.areas.filter(function (a) { return a.id !== areaId; });
    state.projects.forEach(function (p) { if (p.areaId === areaId) p.areaId = null; });
    state.tasks.forEach(function (t) { if (t.areaId === areaId) t.areaId = null; });
    if (ui.activeView === 'area:' + areaId) ui.activeView = 'today';
    notify({ source: 'delete-area' });
    showToast('Area "' + area.name + '" dihapus.', { canUndo: true });
  }

  function addProject(title, areaId, notes, color) {
    var clean = String(title || '').trim();
    if (!clean) return null;
    var area = areaId ? getArea(areaId) : null;
    var project = {
      id: U.generateId('proj'),
      areaId: area ? area.id : null,
      title: clean,
      notes: String(notes || ''),
      color: color || (area ? area.color : 'sky'),
      status: 'active',
      order: state.projects.length,
      createdAt: new Date().toISOString(),
      completedAt: null
    };
    state.projects.push(project);
    notify({ source: 'add-project' });
    return project;
  }

  function updateProject(projectId, patch) {
    var proj = getProject(projectId);
    if (!proj) return null;
    Object.keys(patch).forEach(function (k) { proj[k] = patch[k]; });
    notify({ source: 'update-project' });
    return proj;
  }

  function completeProject(projectId) {
    var proj = getProject(projectId);
    if (!proj) return;
    pushUndo('Status proyek dibatalkan');
    proj.status = 'completed';
    proj.completedAt = new Date().toISOString();
    var now = new Date().toISOString();
    var doneColId = getDoneKanbanColId();
    state.tasks.forEach(function (t) {
      if (t.projectId === projectId && t.status === 'active') {
        t.status = 'completed';
        t.completedAt = now;
        if (doneColId) t.kanbanListId = doneColId;
      }
    });
    if (ui.activeView === 'project:' + projectId) ui.activeView = 'logbook';
    notify({ source: 'complete-project' });
    showToast('Proyek "' + proj.title + '" selesai dan masuk Logbook.', { canUndo: true });
  }

  function deleteProject(projectId) {
    var proj = getProject(projectId);
    if (!proj) return;
    pushUndo('Proyek dipulihkan');
    state.projects = state.projects.filter(function (p) { return p.id !== projectId; });
    state.tasks = state.tasks.filter(function (t) { return t.projectId !== projectId; });
    if (ui.activeView === 'project:' + projectId) ui.activeView = 'today';
    notify({ source: 'delete-project' });
    showToast('Proyek "' + proj.title + '" dihapus.', { canUndo: true });
  }

  /* JSON Export & Import */
  function buildExportPayload() {
    return {
      app: 'Fanstodo',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      areas: state.areas,
      projects: state.projects,
      kanbanLists: state.kanbanLists,
      tasks: state.tasks
    };
  }

  function validateImportJSON(text) {
    var parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      return { ok: false, error: 'Berkas bukan JSON yang valid.' };
    }
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Struktur berkas tidak dikenali.' };
    }
    if (!Array.isArray(parsed.tasks)) {
      return { ok: false, error: 'Kolom "tasks" tidak ditemukan dalam berkas backup.' };
    }
    var normalized = normalizeData(parsed);
    return {
      ok: true,
      data: normalized,
      counts: {
        areas: normalized.areas.length,
        projects: normalized.projects.length,
        kanbanLists: normalized.kanbanLists.length,
        tasks: normalized.tasks.length
      }
    };
  }

  function applyImport(normalized, mode) {
    pushUndo('Impor data dibatalkan');
    if (mode === 'replace') {
      state = cloneData(normalized);
      ui.selectedTaskId = null;
      ui.activeView = 'dashboard';
    } else {
      var mergeById = function (existing, incoming) {
        var map = {};
        existing.forEach(function (item) { map[item.id] = item; });
        incoming.forEach(function (item) { map[item.id] = item; });
        return Object.keys(map).map(function (k) { return map[k]; });
      };
      state = {
        areas: mergeById(state.areas, normalized.areas),
        projects: mergeById(state.projects, normalized.projects),
        kanbanLists: mergeById(state.kanbanLists, normalized.kanbanLists),
        tasks: mergeById(state.tasks, normalized.tasks)
      };
    }
    notify({ source: 'import' });
    showToast(
      mode === 'replace' ? 'Data berhasil diganti dari backup JSON.' : 'Data backup berhasil digabungkan.',
      { canUndo: true }
    );
  }

  function replaceFromRemote(rawData) {
    var prevPins = {};
    state.tasks.forEach(function (t) {
      if (t.pinned) prevPins[t.id] = true;
    });
    state = normalizeData(rawData);
    state.tasks.forEach(function (t, idx) {
      var rawT = rawData && Array.isArray(rawData.tasks) ? rawData.tasks[idx] : null;
      if ((!rawT || rawT.pinned === undefined) && prevPins[t.id]) {
        t.pinned = true;
      }
    });
    if (ui.selectedTaskId && !getTask(ui.selectedTaskId)) {
      ui.selectedTaskId = null;
    }
    notify({ source: 'remote-sync' });
  }

  /* Search across tasks, notes, checklists, labels, projects, areas, logbook */
  function searchAll(query) {
    var q = String(query || '').trim().toLowerCase();
    if (!q) {
      return {
        areas: state.areas.slice(0, 4),
        projects: state.projects.filter(function (p) { return p.status === 'active'; }).slice(0, 4),
        activeTasks: getTodayTasks().all.slice(0, 5),
        completedTasks: []
      };
    }

    var matchAreas = state.areas.filter(function (a) { return a.name.toLowerCase().indexOf(q) !== -1; });
    var matchProjects = state.projects.filter(function (p) {
      return p.title.toLowerCase().indexOf(q) !== -1 || p.notes.toLowerCase().indexOf(q) !== -1;
    });

    var matchTask = function (t) {
      return taskMatchesQuery(t, q);
    };

    return {
      areas: matchAreas,
      projects: matchProjects,
      activeTasks: state.tasks.filter(function (t) { return t.status === 'active' && matchTask(t); }),
      completedTasks: state.tasks.filter(function (t) { return t.status === 'completed' && matchTask(t); })
    };
  }

  function checkReminders() {
    var now = new Date();
    var today = U.todayISO();
    var hhmm = (now.getHours() < 10 ? '0' : '') + now.getHours() + ':' + (now.getMinutes() < 10 ? '0' : '') + now.getMinutes();

    state.tasks.forEach(function (t) {
      if (t.status !== 'active' || !t.reminderAt) return;
      var taskDate = t.whenDate || t.deadline || today;
      var key = t.id + '@' + taskDate + 'T' + t.reminderAt;
      if (taskDate === today && t.reminderAt === hhmm && !ui.remindedIds[key]) {
        ui.remindedIds[key] = true;
        showToast('Pengingat: ' + t.title);
        if ('Notification' in global && Notification.permission === 'granted') {
          try { new Notification('Fanstodo — Pengingat', { body: t.title }); } catch (e) {}
        }
      }
    });
  }

  Fanstodo.Store = {
    load: load,
    subscribe: subscribe,
    setToastHandler: setToastHandler,
    showToast: showToast,
    undo: undo,
    getState: function () { return state; },
    getUI: function () { return ui; },
    getArea: getArea,
    getProject: getProject,
    getTask: getTask,
    getKanbanList: getKanbanList,
    getFirstActiveKanbanColId: getFirstActiveKanbanColId,
    getDoneKanbanColId: getDoneKanbanColId,
    hasActiveFilters: hasActiveFilters,
    getDueFilterCounts: getDueFilterCounts,
    getRawTasksForView: getRawTasksForView,
    isTaskRollover: isTaskRollover,
    getUpcomingDateForTask: getUpcomingDateForTask,
    getTodayTasks: getTodayTasks,
    getInboxTasks: getInboxTasks,
    getUpcomingTasks: getUpcomingTasks,
    getAnytimeTasks: getAnytimeTasks,
    getSomedayTasks: getSomedayTasks,
    getLogbookTasks: getLogbookTasks,
    getProjectTasks: getProjectTasks,
    getProjectProgress: getProjectProgress,
    getAreaLooseTasks: getAreaLooseTasks,
    getAreaProjects: getAreaProjects,
    getStandaloneProjects: getStandaloneProjects,
    getTasksForTodo: getTasksForTodo,
    getTasksForDashboardPanel: getTasksForDashboardPanel,
    getTodayCompletionStats: getTodayCompletionStats,
    getTaskCalendarDate: getTaskCalendarDate,
    getTasksForCalendarDate: getTasksForCalendarDate,
    getTasksMapForMonth: getTasksMapForMonth,
    getTasksForBoardScope: getTasksForBoardScope,
    canToggleBoardMode: canToggleBoardMode,
    isBoardModeActive: isBoardModeActive,
    getCounts: getCounts,
    setActiveView: setActiveView,
    navigate: navigate,
    setDisplayMode: setDisplayMode,
    setCalendarSubMode: setCalendarSubMode,
    shiftWeek: shiftWeek,
    jumpWeekCurrent: jumpWeekCurrent,
    setCalendarMonth: setCalendarMonth,
    shiftCalendarMonth: shiftCalendarMonth,
    jumpCalendarToday: jumpCalendarToday,
    selectCalendarDate: selectCalendarDate,
    setDashboardFilter: setDashboardFilter,
    setDashboardQuickPreset: setDashboardQuickPreset,
    toggleTaskPin: toggleTaskPin,
    toggleFilterBar: toggleFilterBar,
    setFilter: setFilter,
    resetFilters: resetFilters,
    setAddingKanbanCol: setAddingKanbanCol,
    selectTask: selectTask,
    setFocusedTask: setFocusedTask,
    addTask: addTask,
    updateTask: updateTask,
    toggleTaskLabel: toggleTaskLabel,
    clearTaskLabels: clearTaskLabels,
    toggleTaskCompletion: toggleTaskCompletion,
    deleteTask: deleteTask,
    addChecklistItem: addChecklistItem,
    toggleChecklistItem: toggleChecklistItem,
    updateChecklistItem: updateChecklistItem,
    deleteChecklistItem: deleteChecklistItem,
    reorderChecklist: reorderChecklist,
    reorderTask: reorderTask,
    addKanbanList: addKanbanList,
    renameKanbanList: renameKanbanList,
    reorderKanbanList: reorderKanbanList,
    deleteKanbanList: deleteKanbanList,
    batchRescheduleRollover: batchRescheduleRollover,
    addArea: addArea,
    deleteArea: deleteArea,
    addProject: addProject,
    updateProject: updateProject,
    completeProject: completeProject,
    deleteProject: deleteProject,
    buildExportPayload: buildExportPayload,
    validateImportJSON: validateImportJSON,
    applyImport: applyImport,
    replaceFromRemote: replaceFromRemote,
    searchAll: searchAll,
    checkReminders: checkReminders
  };
})(window);
