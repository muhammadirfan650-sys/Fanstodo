/* ==========================================================================
   Fanstodo Focus Timer — Mechanical Dial & Session History (Pinvale-inspired)
   ========================================================================== */
(function (global) {
  'use strict';

  var Fanstodo = (global.Fanstodo = global.Fanstodo || {});
  var SESSIONS_KEY = 'fanstodo_focus_sessions_v1';
  var MAX_SESSIONS = 12;

  var state = {
    durationSec: 25 * 60,
    remainingSec: 25 * 60,
    running: false,
    linkedTaskId: '',
    sessions: []
  };

  var timerId = null;
  var listeners = [];

  function loadSessions() {
    try {
      var raw = localStorage.getItem(SESSIONS_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) state.sessions = parsed.slice(0, MAX_SESSIONS);
    } catch (e) {}
  }

  function saveSessions() {
    try {
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(state.sessions.slice(0, MAX_SESSIONS)));
    } catch (e) {}
  }

  function notify() {
    listeners.forEach(function (fn) {
      try { fn(getState()); } catch (e) {}
    });
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatClock(sec) {
    var safe = Math.max(0, Math.round(sec));
    var m = Math.floor(safe / 60);
    var s = safe % 60;
    return pad2(m) + ':' + pad2(s);
  }

  function playChime() {
    try {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return;
      var ctx = new AC();
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(783.99, ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.7);
    } catch (e) {}
  }

  function syncLiveElements() {
    var clockStr = formatClock(state.remainingSec);
    var deg = Math.max(0, Math.min(360, (state.remainingSec / 3600) * 360));

    var readout = document.getElementById('focus-readout');
    if (readout) readout.textContent = clockStr;

    var dialWedge = document.getElementById('focus-dial-wedge');
    if (dialWedge) {
      dialWedge.style.background =
        'conic-gradient(var(--accent-today) 0deg ' + deg.toFixed(1) + 'deg, transparent ' + deg.toFixed(1) + 'deg 360deg)';
    }

    var dialKnob = document.getElementById('focus-dial-knob');
    if (dialKnob) {
      dialKnob.style.transform = 'rotate(' + deg.toFixed(1) + 'deg)';
    }

    var miniTime = document.getElementById('mini-focus-time');
    if (miniTime) miniTime.textContent = clockStr;

    var miniStatus = document.getElementById('mini-focus-status');
    if (miniStatus) {
      miniStatus.textContent = state.running
        ? 'Sesi berjalan'
        : (state.remainingSec < state.durationSec ? 'Dijeda' : 'Sesi fokus');
    }
  }

  function completeSession() {
    stopInterval();
    state.running = false;
    state.remainingSec = 0;

    var mins = Math.max(1, Math.round(state.durationSec / 60));
    var taskTitle = 'Sesi Bebas';
    if (state.linkedTaskId && Fanstodo.Store) {
      var task = Fanstodo.Store.getTask(state.linkedTaskId);
      if (task) taskTitle = task.title;
    }

    state.sessions.unshift({
      id: 'fs_' + Date.now(),
      minutes: mins,
      taskTitle: taskTitle,
      completedAt: new Date().toISOString()
    });
    state.sessions = state.sessions.slice(0, MAX_SESSIONS);
    saveSessions();
    playChime();

    if (Fanstodo.Interactions && Fanstodo.Interactions.showToast) {
      Fanstodo.Interactions.showToast('Sesi fokus ' + mins + ' menit selesai!');
    }
    state.remainingSec = state.durationSec;
    syncLiveElements();
    notify();
  }

  function stopInterval() {
    if (timerId) {
      global.clearInterval(timerId);
      timerId = null;
    }
  }

  function start() {
    if (state.running) return;
    if (state.remainingSec <= 0) state.remainingSec = state.durationSec;
    state.running = true;
    stopInterval();
    timerId = global.setInterval(function () {
      if (!state.running) return;
      state.remainingSec = Math.max(0, state.remainingSec - 1);
      if (state.remainingSec <= 0) {
        completeSession();
      } else {
        syncLiveElements();
      }
    }, 1000);
    syncLiveElements();
    notify();
  }

  function pause() {
    if (!state.running) return;
    state.running = false;
    stopInterval();
    syncLiveElements();
    notify();
  }

  function toggle() {
    if (state.running) pause();
    else start();
  }

  function reset() {
    stopInterval();
    state.running = false;
    state.remainingSec = state.durationSec;
    syncLiveElements();
    notify();
  }

  function setMinutes(mins) {
    var safeMins = Math.max(1, Math.min(60, Math.round(Number(mins) || 25)));
    stopInterval();
    state.running = false;
    state.durationSec = safeMins * 60;
    state.remainingSec = safeMins * 60;
    syncLiveElements();
    notify();
  }

  function setLinkedTask(taskId) {
    state.linkedTaskId = taskId || '';
    notify();
  }

  function getState() {
    return {
      durationSec: state.durationSec,
      remainingSec: state.remainingSec,
      running: state.running,
      linkedTaskId: state.linkedTaskId,
      sessions: state.sessions.slice()
    };
  }

  function subscribe(fn) {
    if (typeof fn === 'function') listeners.push(fn);
  }

  loadSessions();

  Fanstodo.Focus = {
    start: start,
    pause: pause,
    toggle: toggle,
    reset: reset,
    setMinutes: setMinutes,
    setLinkedTask: setLinkedTask,
    getState: getState,
    subscribe: subscribe,
    formatClock: formatClock,
    syncLiveElements: syncLiveElements
  };
})(window);
