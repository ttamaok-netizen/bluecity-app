'use strict';
/* ============================================================
   블루시티 업무앱 PWA — 잠금 해제 부트로더
   data.enc.json 을 PBKDF2-SHA256(200,000) + AES-256-GCM 으로
   브라우저 안에서만 복호화한 뒤 app.js 를 실행한다.
   서버(평문)로는 어떤 데이터도 보내지 않는다.
   ============================================================ */
(function () {
  var DATA_URL = 'data.enc.json?v=1';
  var KEY_STORE = 'bc_lock_key_v1';
  var lock = document.getElementById('bclock');
  var form = document.getElementById('bclock-form');
  var pw = document.getElementById('bclock-pw');
  var eye = document.getElementById('bclock-eye');
  var btn = document.getElementById('bclock-go');
  var errBox = document.getElementById('bclock-err');
  var rem = document.getElementById('bclock-remember');
  var installBtn = document.getElementById('bclock-install');

  if (!lock || !form) return;

  /* ---------- base64 <-> bytes ---------- */
  function b64d(s) {
    s = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function b64e(buf) {
    var b = new Uint8Array(buf), out = '';
    for (var i = 0; i < b.length; i++) out += String.fromCharCode(b[i]);
    return btoa(out);
  }
  function hasCrypto() {
    return !!(window.crypto && window.crypto.subtle && window.crypto.subtle.deriveKey);
  }

  /* ---------- 데이터 ---------- */
  var envPromise = null;
  function loadEnv() {
    if (!envPromise) {
      envPromise = fetch(DATA_URL, { cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw new Error('데이터를 불러오지 못했습니다 (HTTP ' + r.status + ')');
        return r.json();
      });
      /* 한 번 실패하면 다음 시도에서 다시 받아 오도록 비운다 */
      envPromise.catch(function () { envPromise = null; });
    }
    return envPromise;
  }
  function deriveKey(pass, env) {
    var base;
    return crypto.subtle
      .importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey'])
      .then(function (k) {
        base = k;
        return crypto.subtle.deriveKey(
          { name: 'PBKDF2', salt: b64d(env.salt), iterations: env.iter, hash: 'SHA-256' },
          base,
          { name: 'AES-GCM', length: 256 },
          true,
          ['decrypt']
        );
      });
  }
  function decrypt(key, env) {
    return crypto.subtle
      .decrypt({ name: 'AES-GCM', iv: b64d(env.iv) }, key, b64d(env.ct))
      .then(function (buf) {
        return new TextDecoder('utf-8').decode(buf);
      })
      .catch(function () {
        var e = new Error('비밀번호가 맞지 않습니다.');
        e.code = 'AUTH';
        throw e;
      });
  }

  /* ---------- 상태 표시 ---------- */
  function setBusy(busy, label) {
    btn.disabled = !!busy;
    btn.textContent = busy ? (label || '여는 중…') : '열기';
    lock.classList.toggle('busy', !!busy);
  }
  function showErr(msg) {
    errBox.textContent = msg || '';
    lock.classList.toggle('has-err', !!msg);
    if (msg) {
      pw.classList.add('shake');
      setTimeout(function () { pw.classList.remove('shake'); }, 420);
    }
  }

  /* ---------- 앱 실행 ---------- */
  var opened = false;
  function openApp(jsonText) {
    if (opened) return;
    opened = true;
    var holder = document.getElementById('bcdata');
    if (holder) holder.textContent = jsonText;
    var s = document.createElement('script');
    s.src = 'app.js';
    s.async = false;
    s.onload = function () {
      setTimeout(function () {
        document.body.classList.remove('bc-locked');
        lock.classList.add('out');
        setTimeout(function () {
          if (lock && lock.parentNode) lock.parentNode.removeChild(lock);
        }, 360);
        addLockButton();
      }, 30);
    };
    s.onerror = function () {
      opened = false;
      setBusy(false);
      showErr('앱 코드를 불러오지 못했습니다. 새로고침 해 주세요.');
    };
    document.body.appendChild(s);
  }

  function addLockButton() {
    if (document.getElementById('bc-lockbtn')) return;
    var b = document.createElement('button');
    b.id = 'bc-lockbtn';
    b.type = 'button';
    b.className = 'bc-lockbtn';
    b.title = '앱 잠금';
    b.setAttribute('aria-label', '앱 잠금');
    b.textContent = '🔒';
    b.addEventListener('click', function () {
      if (!confirm('앱을 잠글까요?\n다시 열려면 비밀번호가 필요합니다.')) return;
      try { localStorage.removeItem(KEY_STORE); } catch (e) {}
      location.reload();
    });
    document.body.appendChild(b);
  }

  /* ---------- 잠금 해제 ---------- */
  function unlockWithPassword(pass, remember) {
    showErr('');
    if (!pass) { showErr('비밀번호를 입력해 주세요.'); pw.focus(); return; }
    setBusy(true);
    loadEnv()
      .then(function (env) {
        return deriveKey(pass, env).then(function (key) {
          return decrypt(key, env).then(function (txt) {
            txt = txt.replace(/^\uFEFF/, '');
            if (remember) {
              crypto.subtle.exportKey('raw', key).then(function (raw) {
                try { localStorage.setItem(KEY_STORE, b64e(raw)); } catch (e) {}
              }).catch(function () {});
            }
            openApp(txt);
          });
        });
      })
      .catch(function (e) {
        setBusy(false);
        if (e && e.code === 'AUTH') {
          showErr('비밀번호가 맞지 않습니다. 다시 확인해 주세요.');
          try { pw.select(); } catch (_) {}
        } else {
          showErr((e && e.message) || '열지 못했습니다. 잠시 후 다시 시도해 주세요.');
        }
      });
  }

  function autoUnlock(savedKey) {
    setBusy(true, '여는 중…');
    lock.classList.add('auto');
    loadEnv()
      .then(function (env) {
        return crypto.subtle
          .importKey('raw', b64d(savedKey), { name: 'AES-GCM' }, false, ['decrypt'])
          .then(function (key) { return decrypt(key, env); })
          .then(function (txt) { openApp(txt.replace(/^\uFEFF/, '')); });
      })
      .catch(function () {
        try { localStorage.removeItem(KEY_STORE); } catch (e) {}
        lock.classList.remove('auto');
        setBusy(false);
        showErr('저장된 잠금을 열지 못했습니다. 비밀번호를 다시 입력해 주세요.');
        try { pw.focus(); } catch (e) {}
      });
  }

  /* ---------- 입력 ---------- */
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    unlockWithPassword(pw.value, !!(rem && rem.checked));
  });
  if (eye) {
    eye.addEventListener('click', function () {
      var show = pw.type === 'password';
      pw.type = show ? 'text' : 'password';
      eye.setAttribute('aria-label', show ? '비밀번호 가리기' : '비밀번호 보기');
      eye.classList.toggle('on', show);
      pw.focus();
    });
  }
  pw.addEventListener('input', function () { if (errBox.textContent) showErr(''); });

  /* ---------- 설치 안내 ---------- */
  var deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.hidden = false;
  });
  if (installBtn) {
    installBtn.addEventListener('click', function () {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      deferredPrompt = null;
      installBtn.hidden = true;
    });
  }
  window.addEventListener('appinstalled', function () {
    if (installBtn) installBtn.hidden = true;
  });

  /* ---------- 피클 전용 링크(prompt: / pickle://) 처리 ---------- */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { legacyCopy(text); });
    }
    legacyCopy(text);
    return Promise.resolve();
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) {}
  }
  function closeSheet() {
    var w = document.getElementById('bc-psheet');
    if (w && w.parentNode) w.parentNode.removeChild(w);
  }
  function promptSheet(text) {
    closeSheet();
    var wrap = document.createElement('div');
    wrap.id = 'bc-psheet';
    wrap.className = 'bc-sheet-wrap';
    var sheet = document.createElement('div');
    sheet.className = 'bc-sheet';
    sheet.setAttribute('role', 'dialog');

    var t = document.createElement('div');
    t.className = 'bc-sheet-t';
    t.textContent = '피클 앱에서 열리는 요청입니다';

    var x = document.createElement('div');
    x.className = 'bc-sheet-x';
    x.textContent = text;

    var hint = document.createElement('div');
    hint.className = 'bc-sheet-h';
    hint.textContent = '브라우저에서는 바로 열리지 않습니다. 아래 문구를 복사해 피클 대화창에 붙여넣으면 같은 요청이 실행됩니다.';

    var row = document.createElement('div');
    row.className = 'bc-sheet-r';
    var copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'bc-sheet-b';
    copy.textContent = '문구 복사';
    copy.addEventListener('click', function () {
      copyText(text).then(function () {
        copy.textContent = '복사됨 ✓';
        setTimeout(function () { copy.textContent = '문구 복사'; }, 1600);
      });
    });
    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'bc-sheet-b ghost';
    close.textContent = '닫기';
    close.addEventListener('click', closeSheet);
    row.appendChild(copy);
    row.appendChild(close);

    sheet.appendChild(t);
    sheet.appendChild(x);
    sheet.appendChild(hint);
    sheet.appendChild(row);
    wrap.appendChild(sheet);
    wrap.addEventListener('click', function (e) { if (e.target === wrap) closeSheet(); });
    document.body.appendChild(wrap);
    sheet.classList.add('in');
  }
  document.addEventListener(
    'click',
    function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href^="prompt:"], a[href^="pickle://"]') : null;
      if (!a) return;
      e.preventDefault();
      e.stopPropagation();
      var href = a.getAttribute('href') || '';
      var text = href.indexOf('prompt:') === 0 ? href.slice(7) : (a.textContent || '');
      try { text = decodeURIComponent(text); } catch (_) {}
      promptSheet(text);
    },
    true
  );

  /* ---------- 시작 ---------- */
  if (!hasCrypto()) {
    showErr('이 브라우저에서는 암호화된 앱을 열 수 없습니다. 최신 크롬 또는 삼성 인터넷으로 접속해 주세요.');
    setBusy(true, '열 수 없음');
    return;
  }
  loadEnv().catch(function () {}); // 미리 받아 둔다
  var savedKey = null;
  try { savedKey = localStorage.getItem(KEY_STORE); } catch (e) {}
  if (savedKey) {
    autoUnlock(savedKey);
  } else {
    setTimeout(function () { try { pw.focus(); } catch (e) {} }, 250);
  }
})();
