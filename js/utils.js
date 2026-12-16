/* ==========================================================================
   Fanstodo Utilities — Local Dates, Labels, Formatting, Icons, & Helpers
   ========================================================================== */
(function (global) {
  'use strict';

  var Fanstodo = (global.Fanstodo = global.Fanstodo || {});

  var DAY_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  var DAY_FULL_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  var MONTH_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var MONTH_FULL_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  var SWATCH_COLORS = [
    { key: 'sky', label: 'Biru Lembut', css: 'var(--swatch-sky)' },
    { key: 'sage', label: 'Hijau Tenang', css: 'var(--swatch-sage)' },
    { key: 'amber', label: 'Kuning Hangat', css: 'var(--swatch-amber)' },
    { key: 'terracotta', label: 'Coral', css: 'var(--swatch-terracotta)' },
    { key: 'lavender', label: 'Lavender', css: 'var(--swatch-lavender)' },
    { key: 'rose', label: 'Mawar', css: 'var(--swatch-rose)' },
    { key: 'slate', label: 'Abu Tenang', css: 'var(--swatch-slate)' }
  ];

  var LABELS = [
    { id: 'high', name: 'Urgent', colorName: 'merah', bg: 'var(--lbl-high-bg)', fg: 'var(--lbl-high-fg)' },
    { id: 'waiting', name: 'Menunggu', colorName: 'amber kuning', bg: 'var(--lbl-amber-bg)', fg: 'var(--lbl-amber-fg)' },
    { id: 'ready', name: 'Siap', colorName: 'hijau', bg: 'var(--lbl-personal-bg)', fg: 'var(--lbl-personal-fg)' },
    { id: 'feat', name: 'Fitur', colorName: 'biru', bg: 'var(--lbl-feat-bg)', fg: 'var(--lbl-feat-fg)' },
    { id: 'design', name: 'Desain', colorName: 'ungu', bg: 'var(--lbl-design-bg)', fg: 'var(--lbl-design-fg)' }
  ];

  // Backward-compatible aliases for legacy saved data
  var LEGACY_LABELS = {
    bug: { id: 'bug', name: 'Bug', colorName: 'jingga coral', bg: 'var(--lbl-bug-bg)', fg: 'var(--lbl-bug-fg)' },
    personal: { id: 'personal', name: 'Pribadi', colorName: 'hijau', bg: 'var(--lbl-personal-bg)', fg: 'var(--lbl-personal-fg)' }
  };

  function getLabel(id) {
    for (var i = 0; i < LABELS.length; i++) {
      if (LABELS[i].id === id) return LABELS[i];
    }
    return LEGACY_LABELS[id] || null;
  }

  var RECURRENCE_LABELS = {
    none: 'Tidak berulang',
    daily: 'Harian',
    weekly: 'Mingguan',
    monthly: 'Bulanan'
  };

  function getRecurrenceLabel(key) {
    return RECURRENCE_LABELS[key] || '';
  }

  function sanitizeId(raw, prefix) {
    var s = String(raw == null ? '' : raw).trim().replace(/[^a-zA-Z0-9_-]/g, '');
    return s || generateId(prefix || 'id');
  }

  function addMonthsISO(iso, deltaMonths) {
    var base = parseISODate(iso) || new Date();
    var targetYear = base.getFullYear();
    var targetMonth = base.getMonth() + deltaMonths;
    var origDay = base.getDate();
    var firstOfTarget = new Date(targetYear, targetMonth, 1);
    var daysInTargetMonth = new Date(firstOfTarget.getFullYear(), firstOfTarget.getMonth() + 1, 0).getDate();
    var clampedDay = Math.min(origDay, daysInTargetMonth);
    return toISODate(new Date(firstOfTarget.getFullYear(), firstOfTarget.getMonth(), clampedDay));
  }

  function nextRecurrenceDate(iso, recurrence) {
    var base = iso || todayISO();
    if (recurrence === 'daily') return addDaysISO(base, 1);
    if (recurrence === 'weekly') return addDaysISO(base, 7);
    if (recurrence === 'monthly') return addMonthsISO(base, 1);
    return null;
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function toISODate(date) {
    var d = date instanceof Date ? date : new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function parseISODate(str) {
    if (!str || typeof str !== 'string') return null;
    var parts = str.split('-');
    if (parts.length !== 3) return null;
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10) - 1;
    var d = parseInt(parts[2], 10);
    if (isNaN(y) || isNaN(m) || isNaN(d)) return null;
    return new Date(y, m, d, 0, 0, 0, 0);
  }

  function todayISO() {
    return toISODate(new Date());
  }

  function addDaysISO(iso, delta) {
    var base = parseISODate(iso) || new Date();
    base.setDate(base.getDate() + delta);
    return toISODate(base);
  }

  function diffDays(fromISO, toISO) {
    var a = parseISODate(fromISO);
    var b = parseISODate(toISO);
    if (!a || !b) return 0;
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  function getWeekendISO() {
    var now = new Date();
    var day = now.getDay();
    var delta = day === 6 ? 7 : (6 - day);
    if (delta === 0) delta = 7;
    return addDaysISO(todayISO(), delta);
  }

  function getNextMondayISO() {
    var now = new Date();
    var day = now.getDay();
    var delta = (8 - day) % 7;
    if (delta === 0) delta = 7;
    return addDaysISO(todayISO(), delta);
  }

  function getWeekRangeDates(weekOffset) {
    var off = typeof weekOffset === 'number' ? weekOffset : 0;
    var now = new Date();
    var mondayOffset = (now.getDay() + 6) % 7;
    var monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset + off * 7);
    var days = [];
    for (var i = 0; i < 7; i++) {
      var d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      days.push({
        iso: toISODate(d),
        dayShort: DAY_SHORT_ID[d.getDay()],
        dayFull: DAY_FULL_ID[d.getDay()],
        dateNum: d.getDate(),
        monthShort: MONTH_SHORT_ID[d.getMonth()],
        monthFull: MONTH_FULL_ID[d.getMonth()],
        year: d.getFullYear()
      });
    }
    return days;
  }

  function formatLiveHeaderClock(d) {
    var now = d instanceof Date ? d : new Date();
    var p2 = function (n) { return n < 10 ? '0' + n : String(n); };
    return DAY_FULL_ID[now.getDay()] + ', ' +
      now.getDate() + ' ' +
      MONTH_FULL_ID[now.getMonth()] + ' ' +
      now.getFullYear() + ' \u00B7 ' +
      p2(now.getHours()) + ':' + p2(now.getMinutes()) + ':' + p2(now.getSeconds());
  }

  function formatTodayHeader(iso) {
    var d = parseISODate(iso || todayISO());
    if (!d) return '';
    return DAY_FULL_ID[d.getDay()] + ', ' + d.getDate() + ' ' + MONTH_FULL_ID[d.getMonth()];
  }

  function formatShortDate(iso) {
    var d = parseISODate(iso);
    if (!d) return '';
    var today = todayISO();
    var delta = diffDays(today, iso);
    if (delta === 0) return 'Hari Ini';
    if (delta === 1) return 'Besok';
    if (delta === -1) return 'Kemarin';
    var sameYear = d.getFullYear() === new Date().getFullYear();
    return d.getDate() + ' ' + MONTH_SHORT_ID[d.getMonth()] + (sameYear ? '' : ' ' + d.getFullYear());
  }

  function formatUpcomingDayHeader(iso) {
    var d = parseISODate(iso);
    if (!d) return { primary: iso, secondary: '' };
    var delta = diffDays(todayISO(), iso);
    var datePart = DAY_SHORT_ID[d.getDay()] + ', ' + d.getDate() + ' ' + MONTH_SHORT_ID[d.getMonth()];
    if (delta === 1) {
      return { primary: 'Besok', secondary: datePart };
    }
    return {
      primary: DAY_FULL_ID[d.getDay()],
      secondary: d.getDate() + ' ' + MONTH_SHORT_ID[d.getMonth()]
    };
  }

  function formatMonthHeader(yearMonth) {
    var parts = yearMonth.split('-');
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10) - 1;
    var currentYear = new Date().getFullYear();
    return MONTH_FULL_ID[m] + (y !== currentYear ? ' ' + y : '');
  }

  function formatDeadlineBadge(deadlineISO) {
    if (!deadlineISO) return null;
    var delta = diffDays(todayISO(), deadlineISO);
    if (delta < 0) {
      return { status: 'overdue', label: 'Terlewat ' + Math.abs(delta) + ' hari', urgent: true };
    }
    if (delta === 0) {
      return { status: 'today', label: 'Tenggat hari ini', urgent: true };
    }
    if (delta === 1) {
      return { status: 'upcoming', label: 'Besok', urgent: false };
    }
    if (delta <= 7) {
      return { status: 'upcoming', label: delta + ' hari lagi', urgent: false };
    }
    return { status: 'upcoming', label: formatShortDate(deadlineISO), urgent: false };
  }

  function formatCompletedTimestamp(isoString) {
    if (!isoString) return '';
    var d = new Date(isoString);
    if (isNaN(d.getTime())) return '';
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function formatLogbookDateGroup(isoString) {
    if (!isoString) return 'Riwayat';
    var dateISO = toISODate(new Date(isoString));
    var delta = diffDays(todayISO(), dateISO);
    if (delta === 0) return 'Hari Ini';
    if (delta === -1) return 'Kemarin';
    var d = parseISODate(dateISO);
    return DAY_FULL_ID[d.getDay()] + ', ' + d.getDate() + ' ' + MONTH_FULL_ID[d.getMonth()];
  }

  function generateId(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function escapeHTML(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function highlightMatch(text, query) {
    var safe = escapeHTML(text || '');
    var q = (query || '').trim();
    if (!q) return safe;
    var escapedQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try {
      var re = new RegExp('(' + escapedQ + ')', 'gi');
      return safe.replace(re, '<mark>$1</mark>');
    } catch (e) {
      return safe;
    }
  }

  function swatchCSS(colorKey) {
    for (var i = 0; i < SWATCH_COLORS.length; i++) {
      if (SWATCH_COLORS[i].key === colorKey) return SWATCH_COLORS[i].css;
    }
    return 'var(--swatch-sky)';
  }

  function progressRingSVG(done, total, colorCSS, size) {
    var s = size || 15;
    var r = 6;
    var c = 2 * Math.PI * r;
    var ratio = total > 0 ? Math.max(0, Math.min(1, done / total)) : 0;
    var offset = c * (1 - ratio);
    return (
      '<svg class="progress-ring" width="' + s + '" height="' + s + '" viewBox="0 0 16 16" aria-hidden="true">' +
      '<circle class="progress-ring-track" cx="8" cy="8" r="' + r + '"></circle>' +
      (ratio > 0
        ? '<circle class="progress-ring-fill" cx="8" cy="8" r="' + r + '" stroke="' + colorCSS + '" stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + offset.toFixed(2) + '"></circle>'
        : '') +
      '</svg>'
    );
  }

  /* Crisp 1.75px Minimalist SVG Icons */
  var ICONS = {
    dashboard: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
    chevronLeft: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
    chevronRight: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>',
    inbox: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>',
    today: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    upcoming: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2.5"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    anytime: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
    someday: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>',
    board: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M9 3v18"/><path d="M15 3v12"/></svg>',
    listMode: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>',
    boardMode: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M9 3v18"/><path d="M15 3v12"/></svg>',
    filter: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>',
    search: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    logbook: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
    evening: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
    area: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></svg>',
    project: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>',
    note: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>',
    checklist: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/></svg>',
    flag: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>',
    bell: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    check: '<svg viewBox="0 0 14 14"><polyline points="2.5 7.5 5.6 10.6 11.5 3.6"/></svg>',
    plus: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>',
    trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
    close: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
    grip: '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.7"/><circle cx="15" cy="6" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="18" r="1.7"/><circle cx="15" cy="18" r="1.7"/></svg>',
    sun: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>',
    moon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
    repeat: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
    lock: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
    pin: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>',
    week: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6h6a4 4 0 0 1 4 4v10a3 3 0 0 0-3-3H2z"/><path d="M22 6h-6a4 4 0 0 0-4 4v10a3 3 0 0 1 3-3h7z"/></svg>',
    pinboard: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 9h.01"/><path d="M15 9h.01"/><path d="M8 14h8"/></svg>',
    focus: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/><path d="M10 2h4"/></svg>',
    play: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
    pause: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
    reset: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>',
    tearSheet: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 3h16v17l-2.5-1.5L15 20l-3-1.5L9 20l-2.5-1.5L4 20Z"/><path d="M8 8h8"/><path d="M8 12h5"/></svg>',
    menu: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="14" y2="17"/></svg>',
    settings: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    arrowRight: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>'
  };

  Fanstodo.Utils = {
    DAY_SHORT_ID: DAY_SHORT_ID,
    DAY_FULL_ID: DAY_FULL_ID,
    MONTH_SHORT_ID: MONTH_SHORT_ID,
    MONTH_FULL_ID: MONTH_FULL_ID,
    SWATCH_COLORS: SWATCH_COLORS,
    LABELS: LABELS,
    getLabel: getLabel,
    RECURRENCE_LABELS: RECURRENCE_LABELS,
    getRecurrenceLabel: getRecurrenceLabel,
    sanitizeId: sanitizeId,
    addMonthsISO: addMonthsISO,
    nextRecurrenceDate: nextRecurrenceDate,
    ICONS: ICONS,
    toISODate: toISODate,
    parseISODate: parseISODate,
    todayISO: todayISO,
    addDaysISO: addDaysISO,
    diffDays: diffDays,
    getWeekendISO: getWeekendISO,
    getNextMondayISO: getNextMondayISO,
    getWeekRangeDates: getWeekRangeDates,
    formatTodayHeader: formatTodayHeader,
    formatLiveHeaderClock: formatLiveHeaderClock,
    formatShortDate: formatShortDate,
    formatUpcomingDayHeader: formatUpcomingDayHeader,
    formatMonthHeader: formatMonthHeader,
    formatDeadlineBadge: formatDeadlineBadge,
    formatCompletedTimestamp: formatCompletedTimestamp,
    formatLogbookDateGroup: formatLogbookDateGroup,
    generateId: generateId,
    escapeHTML: escapeHTML,
    highlightMatch: highlightMatch,
    swatchCSS: swatchCSS,
    progressRingSVG: progressRingSVG
  };
})(window);
