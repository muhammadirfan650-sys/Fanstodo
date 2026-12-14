/* ==========================================================================
   Fanstodo Security Module — App Lock (SHA-256 + Idle), AES-GCM Backup, Reminder
   ========================================================================== */
(function (global) {
  'use strict';

  var Fanstodo = (global.Fanstodo = global.Fanstodo || {});

  var LOCK_KEY = 'fanstodo_lock_v1';
  var BACKUP_TS_KEY = 'fanstodo_last_backup_at';
  var REMINDER_DAYS = 7;

  var lockConfig = {
    enabled: false,
    salt: '',
    hash: '',
    idleMinutes: 5 // 0 = off, 1 | 5 | 15 | 30
  };

  var locked = false;
  var idleTimer = null;
  var lockChangeListeners = [];

  /* ---------------- Safe Storage Helpers ---------------- */
  function readLS(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function writeLS(key, val) {
    try { localStorage.setItem(key, val); } catch (e) {}
  }

  function hasSubtleCrypto() {
    return Boolean(global.crypto && global.crypto.subtle);
  }

  function randomBytes(len) {
    var arr = new Uint8Array(len);
    if (global.crypto && global.crypto.getRandomValues) {
      global.crypto.getRandomValues(arr);
    } else {
      for (var i = 0; i < len; i++) arr[i] = Math.floor(Math.random() * 256);
    }
    return arr;
  }

  function bytesToBase64(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function bytesToHex(bytes) {
    var hex = '';
    for (var i = 0; i < bytes.length; i++) {
      var h = bytes[i].toString(16);
      hex += h.length === 1 ? '0' + h : h;
    }
    return hex;
  }

  /* Pure-JS SHA-256 fallback ONLY when crypto.subtle is unavailable (e.g. file://) */
  function sha256Fallback(ascii) {
    function rightRotate(v, amount) { return (v >>> amount) | (v << (32 - amount)); }
    var maxWord = Math.pow(2, 32);
    var result = '';
    var words = [];
    var asciiBitLength = ascii.length * 8;
    var hash = [];
    var k = [];
    var primeCounter = 0;
    var isComposite = {};
    for (var candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (var i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    ascii += '\x80';
    while ((ascii.length % 64) - 56) ascii += '\x00';
    for (var idx = 0; idx < ascii.length; idx++) {
      var code = ascii.charCodeAt(idx);
      words[idx >> 2] |= code << (((3 - idx) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;
    for (var j = 0; j < words.length;) {
      var w = words.slice(j, (j += 16));
      var oldHash = hash.slice(0);
      hash = hash.slice(0, 8);
      for (var r = 0; r < 64; r++) {
        var w15 = w[r - 15], w2 = w[r - 2];
        var a = hash[0], e = hash[4];
        var temp1 = hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[r] +
          (w[r] = r < 16 ? w[r] : (
            w[r - 16] +
            (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
            w[r - 7] +
            (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
          ) | 0);
        var temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
      }
      for (var m = 0; m < 8; m++) hash[m] = (hash[m] + oldHash[m]) | 0;
    }
    for (var n = 0; n < 8; n++) {
      for (var s = 3; s + 1; s--) {
        var b = (hash[n] >> (s * 8)) & 255;
        result += (b < 16 ? '0' : '') + b.toString(16);
      }
    }
    return result;
  }

  function sha256Hex(text) {
    if (hasSubtleCrypto() && typeof TextEncoder !== 'undefined') {
      var data = new TextEncoder().encode(text);
      return global.crypto.subtle.digest('SHA-256', data).then(function (buf) {
        return bytesToHex(new Uint8Array(buf));
      });
    }
    return Promise.resolve(sha256Fallback(unescape(encodeURIComponent(text))));
  }

  /* ---------------- App Lock (4-6 Digit PIN + Auto-Lock on Idle) ---------------- */
  function isValidPin(pin) {
    return /^\d{4,6}$/.test(String(pin || '').trim());
  }

  function loadLockConfig() {
    var raw = readLS(LOCK_KEY);
    if (raw) {
      try {
        var parsed = JSON.parse(raw);
        lockConfig.enabled = Boolean(parsed.enabled && parsed.hash && parsed.salt);
        lockConfig.salt = String(parsed.salt || '');
        lockConfig.hash = String(parsed.hash || '');
        lockConfig.idleMinutes = typeof parsed.idleMinutes === 'number' ? parsed.idleMinutes : 5;
      } catch (e) {}
    }
    locked = lockConfig.enabled;
  }

  function saveLockConfig() {
    writeLS(LOCK_KEY, JSON.stringify(lockConfig));
  }

  function emitLockChange() {
    var st = getLockStatus();
    for (var i = 0; i < lockChangeListeners.length; i++) {
      lockChangeListeners[i](st);
    }
  }

  function onLockChange(fn) {
    lockChangeListeners.push(fn);
  }

  function getLockStatus() {
    return {
      enabled: lockConfig.enabled,
      locked: locked,
      idleMinutes: lockConfig.idleMinutes
    };
  }

  function hashPin(pin, salt) {
    return sha256Hex('fanstodo_pin_v1:' + salt + ':' + String(pin).trim());
  }

  function setPin(pin, idleMinutes) {
    var clean = String(pin || '').trim();
    if (!isValidPin(clean)) {
      return Promise.reject(new Error('PIN harus terdiri dari 4 hingga 6 angka.'));
    }
    var salt = bytesToBase64(randomBytes(16));
    return hashPin(clean, salt).then(function (hash) {
      lockConfig.enabled = true;
      lockConfig.salt = salt;
      lockConfig.hash = hash;
      if (typeof idleMinutes === 'number' && idleMinutes >= 0) {
        lockConfig.idleMinutes = idleMinutes;
      }
      locked = false;
      saveLockConfig();
      resetIdleTimer();
      emitLockChange();
      return true;
    });
  }

  function verifyPin(pin) {
    if (!lockConfig.enabled) return Promise.resolve(true);
    var clean = String(pin || '').trim();
    if (!clean) return Promise.resolve(false);
    return hashPin(clean, lockConfig.salt).then(function (h) {
      if (h === lockConfig.hash) {
        locked = false;
        resetIdleTimer();
        emitLockChange();
        return true;
      }
      return false;
    });
  }

  function disableLock(currentPin) {
    if (!lockConfig.enabled) return Promise.resolve(true);
    return verifyPin(currentPin).then(function (ok) {
      if (!ok) throw new Error('PIN saat ini tidak cocok.');
      lockConfig = { enabled: false, salt: '', hash: '', idleMinutes: lockConfig.idleMinutes };
      locked = false;
      if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
      saveLockConfig();
      emitLockChange();
      return true;
    });
  }

  function setIdleMinutes(mins) {
    var num = parseInt(mins, 10);
    lockConfig.idleMinutes = isNaN(num) || num < 0 ? 0 : num;
    saveLockConfig();
    resetIdleTimer();
    emitLockChange();
  }

  function lockNow() {
    if (!lockConfig.enabled) return;
    locked = true;
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
    emitLockChange();
  }

  function resetIdleTimer() {
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
    if (!lockConfig.enabled || locked || lockConfig.idleMinutes <= 0) return;
    idleTimer = setTimeout(function () {
      lockNow();
    }, lockConfig.idleMinutes * 60 * 1000);
  }

  function startIdleWatcher() {
    var bump = function () {
      if (lockConfig.enabled && !locked && lockConfig.idleMinutes > 0) {
        resetIdleTimer();
      }
    };
    ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(function (ev) {
      document.addEventListener(ev, bump, { passive: true });
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') bump();
    });
    resetIdleTimer();
  }

  /* ---------------- Encrypted JSON Backup (Web Crypto AES-GCM + PBKDF2) ---------------- */
  function deriveAesKey(password, saltBytes, usages) {
    var enc = new TextEncoder();
    return global.crypto.subtle.importKey(
      'raw',
      enc.encode(password),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    ).then(function (baseKey) {
      return global.crypto.subtle.deriveKey(
        {
          name: 'PBKDF2',
          salt: saltBytes,
          iterations: 100000,
          hash: 'SHA-256'
        },
        baseKey,
        { name: 'AES-GCM', length: 256 },
        false,
        usages
      );
    });
  }

  function encryptBackup(payloadObj, password) {
    if (!hasSubtleCrypto() || typeof TextEncoder === 'undefined') {
      return Promise.reject(new Error('Enkripsi Web Crypto memerlukan HTTPS (Vercel) atau localhost.'));
    }
    var pass = String(password || '');
    if (pass.length < 4) {
      return Promise.reject(new Error('Password enkripsi minimal 4 karakter.'));
    }
    var salt = randomBytes(16);
    var iv = randomBytes(12);
    var plainBytes = new TextEncoder().encode(JSON.stringify(payloadObj));
    return deriveAesKey(pass, salt, ['encrypt']).then(function (key) {
      return global.crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, plainBytes);
    }).then(function (cipherBuf) {
      return {
        app: 'Fanstodo',
        encrypted: true,
        version: 1,
        algorithm: 'AES-GCM',
        kdf: 'PBKDF2-SHA256',
        iterations: 100000,
        exportedAt: new Date().toISOString(),
        salt: bytesToBase64(salt),
        iv: bytesToBase64(iv),
        ciphertext: bytesToBase64(new Uint8Array(cipherBuf))
      };
    });
  }

  function isEncryptedBackup(obj) {
    return Boolean(obj && obj.encrypted === true && typeof obj.ciphertext === 'string' && typeof obj.salt === 'string' && typeof obj.iv === 'string');
  }

  function decryptBackup(encryptedObj, password) {
    if (!hasSubtleCrypto() || typeof TextDecoder === 'undefined') {
      return Promise.reject(new Error('Dekripsi Web Crypto memerlukan HTTPS atau localhost.'));
    }
    var pass = String(password || '');
    if (!pass) return Promise.reject(new Error('Masukkan password dekripsi.'));
    var salt = base64ToBytes(encryptedObj.salt);
    var iv = base64ToBytes(encryptedObj.iv);
    var cipher = base64ToBytes(encryptedObj.ciphertext);
    return deriveAesKey(pass, salt, ['decrypt']).then(function (key) {
      return global.crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, cipher);
    }).then(function (plainBuf) {
      return new TextDecoder().decode(plainBuf);
    }).catch(function () {
      throw new Error('Password salah atau berkas backup terenkripsi rusak.');
    });
  }

  /* ---------------- Backup Reminder Indicator ---------------- */
  function recordBackup() {
    writeLS(BACKUP_TS_KEY, new Date().toISOString());
  }

  function getBackupReminder() {
    var ts = readLS(BACKUP_TS_KEY);
    if (!ts) {
      return {
        lastBackupAt: null,
        daysSince: null,
        needsReminder: true,
        label: 'Belum pernah ekspor backup lokal — disarankan ekspor JSON berkala.'
      };
    }
    var d = new Date(ts);
    if (isNaN(d.getTime())) {
      return { lastBackupAt: null, daysSince: null, needsReminder: true, label: 'Disarankan ekspor backup JSON.' };
    }
    var days = Math.floor((Date.now() - d.getTime()) / 86400000);
    if (days >= REMINDER_DAYS) {
      return {
        lastBackupAt: ts,
        daysSince: days,
        needsReminder: true,
        label: 'Backup terakhir ' + days + ' hari lalu — waktunya cadangkan data Anda.'
      };
    }
    var whenText = days === 0 ? 'hari ini' : (days === 1 ? 'kemarin' : days + ' hari lalu');
    return {
      lastBackupAt: ts,
      daysSince: days,
      needsReminder: false,
      label: 'Backup lokal terakhir: ' + whenText + '.'
    };
  }

  function init() {
    loadLockConfig();
    startIdleWatcher();
    emitLockChange();
  }

  Fanstodo.Security = {
    init: init,
    isValidPin: isValidPin,
    getLockStatus: getLockStatus,
    onLockChange: onLockChange,
    setPin: setPin,
    verifyPin: verifyPin,
    disableLock: disableLock,
    setIdleMinutes: setIdleMinutes,
    lockNow: lockNow,
    encryptBackup: encryptBackup,
    isEncryptedBackup: isEncryptedBackup,
    decryptBackup: decryptBackup,
    recordBackup: recordBackup,
    getBackupReminder: getBackupReminder
  };
})(window);
