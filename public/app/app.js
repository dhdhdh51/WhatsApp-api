/* BC Daily Report – mobile app UI (runs inside the Android WebView and in any browser). */
(function () {
  'use strict';
  var API = '/api/app.php';
  var $app = document.getElementById('app');
  var native = window.BCNative || null; // bridge provided by the Android app
  var state = { tab: 'home', today: null, chatTimer: null, lastChatId: 0 };

  function token() { return localStorage.getItem('bc_token') || ''; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(s) { return esc(s).replace(/\*([^*\n]+)\*/g, '<b>$1</b>'); }
  function pad(n) { n = parseInt(n || 0, 10); return (n < 10 ? '0' : '') + n; }
  function toast(t) { var el = document.getElementById('toast'); el.textContent = t; el.className = 'toast show'; setTimeout(function () { el.className = 'toast'; }, 2600); }
  // Line icons (24x24, stroke). Kept inline because the CSP blocks icon CDNs.
  var ICONS = {
    phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    call: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    login: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    shieldLock: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><rect x="9" y="11" width="6" height="5" rx="1"/><path d="M10 11V9.5a2 2 0 0 1 4 0V11"/>',
    alarm: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6M22 6l-3-3M6 19l-2 2M18 19l2 2"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/>',
    clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M8 17v-3M12 17v-6M16 17v-4"/>',
    upload: '<path d="M4 15.5A4.5 4.5 0 0 1 6.5 7.3a6 6 0 0 1 11.3 1.9A4 4 0 0 1 18 17H17"/><path d="M12 12v9M8.5 15.5 12 12l3.5 3.5"/>',
    report: '<path d="M3 3v18h18"/><path d="M7 16v-4M11 16V8M15 16v-6M19 16V5"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
    chat: '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-4-.9L3 20l1.1-4.3a8.4 8.4 0 0 1-1-4.2A8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V10"/><path d="M9 21v-6h6v6"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2a5 5 0 0 1 5 5.8"/>',
    shieldUsers: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><circle cx="12" cy="10" r="2.2"/><path d="M8.5 16a3.5 3.5 0 0 1 7 0"/>',
    handShield: '<path d="M12 13s5-2.4 5-6V4l-5-2-5 2v3c0 3.6 5 6 5 6z"/><path d="M2 17h3l4 3h6l6-4-1.5-1.5L15 17h-4"/>',
    family: '<circle cx="7" cy="6" r="2.4"/><circle cx="17" cy="6" r="2.4"/><circle cx="12" cy="12" r="2"/><path d="M3 21v-5a4 4 0 0 1 8 0M13 16a4 4 0 0 1 8 0v5M9.5 21v-2.5a2.5 2.5 0 0 1 5 0V21"/>',
    docClock: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h4"/><path d="M14 2v6h6"/><path d="M8 13h4M8 17h2"/><circle cx="17" cy="17" r="4.5"/><path d="M17 15v2l1.4 1"/>',
    piggy: '<path d="M19 9.5c.7-.9 1.5-1.4 2-1.5-.2 1-.4 2-1 3a7 7 0 0 1 .5 2.5c0 3.5-3.6 6.5-8 6.5H9l-2 2v-3a6.6 6.6 0 0 1-3-5.5C4 9.6 7.6 7 12 7c2.8 0 5.3 1 7 2.5z"/><path d="M10 7V5.5a2 2 0 0 1 4 0V7"/><path d="M16 12h.01"/>',
    girl: '<circle cx="12" cy="9" r="4.5"/><path d="M7.5 9C7 5 9 3 12 3s5 2 4.5 6"/><path d="M5 21a7 7 0 0 1 14 0"/><path d="M10.5 9.5h.01M13.5 9.5h.01"/>',
    chart: '<path d="M3 21h18"/><path d="M6 17v-3M10 17v-6M14 17v-4M18 17V8"/><path d="m4 11 5-4 4 3 7-6"/><path d="M17 4h3v3"/>',
    user: '<circle cx="12" cy="7" r="4.5"/><path d="M3 23c0-5 4-8.5 9-8.5s9 3.5 9 8.5z"/>',
    rupee: '<path d="M6 3h12M6 8h12M6 3h5a5 5 0 0 1 0 10H6l9 8"/>',
    headset: '<path d="M3 14v-2a9 9 0 0 1 18 0v2"/><rect x="2" y="14" width="5" height="7" rx="2"/><rect x="17" y="14" width="5" height="7" rx="2"/><path d="M19 21a4 4 0 0 1-4 2h-2"/>'
  };
  function ic(name, size) {
    var z = size || 20;
    return '<svg class="ic" width="' + z + '" height="' + z + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  }
  var FIELD_ICONS = { apy: 'users', pmjjby: 'shieldUsers', pmsby: 'handShield', pmjdy: 'family', ppf: 'piggy', ssy: 'girl', sip: 'chart', krm_ots: 'shield', ckcc_renewal: 'history', re_kyc: 'user' };
  var NEW_FIELDS = {};
  var THIRDS = { ppf: true, ssy: true, sip: true, krm_ots: true, ckcc_renewal: true, re_kyc: true };
  function fieldIcon(f) { return FIELD_ICONS[f.key] || (f.offline ? 'docClock' : 'clipboard'); }

  function brand(size) {
    return '<div class="brand nb' + (size ? ' ' + size : '') + '"><img class="nb-logo" src="ndb-emblem.png?v=1" alt="NDB BHARAT">' +
      '<span class="nb-text"><span class="nb-name">NDB <i>BHARAT</i></span><span class="tag">A Product by NDB Fintech and Recovery Services Pvt. Ltd.</span></span></div>';
  }
  function building() {
    return '<svg class="bldg" viewBox="0 0 160 90" aria-hidden="true"><g fill="currentColor">' +
      '<rect x="30" y="20" width="70" height="70" rx="3"/><rect x="100" y="38" width="40" height="52" rx="3" opacity=".75"/>' +
      '<rect x="8" y="46" width="24" height="44" rx="3" opacity=".6"/></g><g fill="#fff" opacity=".55">' +
      '<rect x="38" y="30" width="54" height="9" rx="2"/>' +
      [48, 60, 72].map(function (y) { return '<rect x="38" y="' + y + '" width="10" height="7"/><rect x="54" y="' + y + '" width="10" height="7"/><rect x="70" y="' + y + '" width="10" height="7"/><rect x="86" y="' + y + '" width="6" height="7"/>'; }).join('') +
      '</g><text x="65" y="37" text-anchor="middle" font-size="8" font-weight="800" fill="#0a2f8f">NDB</text></svg>';
  }
  function slogan() { return '<div class="slogan">' + ic('shieldLock', 18) + '<span>Secure • Reliable • Always With You</span></div>'; }
  // "23:59" -> "11:59 PM"
  function ampm(t) {
    var m = /^(\d{1,2}):(\d{2})/.exec(t || '');
    if (!m) return t || '';
    var h = parseInt(m[1], 10);
    return (h % 12 || 12) + ':' + m[2] + ' ' + (h < 12 ? 'AM' : 'PM');
  }

  function meetBanner(m) {
    if (!m || !m.url) return '';
    var bc = !!m.is_broadcast;
    var icon = bc ? '📢' : (m.mode === 'voice' ? '🎙️' : '📹');
    var sub = (m.region ? m.region + ' · ' : '') + (bc ? 'LIVE Broadcast – tap karke judein' : ((m.mode === 'voice' ? 'Voice' : 'Video') + ' meeting live hai – tap karke judein'));
    return '<a class="meet-banner' + (bc ? ' broadcast' : '') + '" target="_blank" rel="noopener" href="' + esc(m.url) + '">' +
      '<div class="mb-info"><div class="mb-title">' + icon + ' ' + esc(m.title || 'Meeting') + '</div>' +
      '<div class="mb-sub">' + sub + '</div></div><span class="mb-join">Join</span></a>';
  }
  function openExt(url) {
    var a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
  }
  function cbcStartMeeting(mode, scope, bcId, bcIds) {
    toast('Meeting shuru ho rahi hai…');
    api('start_meeting', { body: { mode: mode, scope: scope, bc_id: bcId || 0, bc_ids: bcIds || [] } }).then(function (j) {
      if (!j.ok) { toast(j.error || 'Error'); return; }
      toast(j.invited ? (j.invited + ' BC ko bulaya gaya') : 'Meeting shuru');
      openExt(j.url);
      setTimeout(function () { renderCbc('status'); }, 1200);
    });
  }

  /** Pick which BCs to invite, then start the meeting. */
  function renderInvite(mode) {
    stopChat();
    state.tab = ''; state.cbcTab = 'status';
    $app.innerHTML = top('Kise bulayein?', (mode === 'voice' ? 'Voice' : 'Video') + ' meeting') +
      '<div class="page"><div class="card muted">Load ho raha hai…</div></div>';
    api('status').then(function (d) {
      if (!d.ok) { $app.querySelector('.page').innerHTML = '<div class="err">' + esc(d.error || 'Error') + '</div>'; return; }
      var list = d.bcs || [];
      var h = '<div class="card"><div class="inv-head"><span><b id="invCount">' + list.length + '</b> BC chune gaye</span>' +
        '<button class="inv-toggle" id="invAll">Sabhi hatayein</button></div>';
      if (!list.length) h += '<p class="muted">Aapke paas koi active BC nahi hai.</p>';
      list.forEach(function (b) {
        h += '<label class="inv-row"><input type="checkbox" class="inv-cb" value="' + (b.id || 0) + '" checked>' +
          '<span class="inv-name">' + esc(b.name) + ' <span class="muted">' + esc(b.bc_code || '') + '</span>' +
          (b.branch ? '<br><span class="muted sm">' + esc(b.branch) + '</span>' : '') + '</span>' + statusChip(b.status) + '</label>';
      });
      h += '</div>';
      $app.querySelector('.page').innerHTML = h;
      var pg = $app.querySelector('.page');
      pg.classList.add('chatpage');
      var dock = document.createElement('div');
      dock.className = 'dock';
      dock.innerHTML = '<div class="inv-bar"><button class="btn light" id="invBack" style="margin:0">Wapas</button>' +
        '<button class="btn" id="invGo" style="margin:0">' + (mode === 'voice' ? '🎙️' : '📹') + ' Meeting shuru</button></div>';
      $app.appendChild(dock);

      function ids() { return Array.prototype.slice.call(pg.querySelectorAll('.inv-cb')).filter(function (c) { return c.checked; }).map(function (c) { return parseInt(c.value, 10); }); }
      function sync() { document.getElementById('invCount').textContent = ids().length; }
      Array.prototype.forEach.call(pg.querySelectorAll('.inv-cb'), function (c) { c.onchange = sync; });
      document.getElementById('invAll').onclick = function () {
        var anyOn = ids().length > 0;
        Array.prototype.forEach.call(pg.querySelectorAll('.inv-cb'), function (c) { c.checked = !anyOn; });
        this.textContent = anyOn ? 'Sabhi chunein' : 'Sabhi hatayein';
        sync();
      };
      document.getElementById('invBack').onclick = function () { dock.remove(); renderCbc('status'); };
      document.getElementById('invGo').onclick = function () {
        var sel = ids();
        if (!sel.length) { toast('Kam se kam ek BC chunein'); return; }
        dock.remove();
        cbcStartMeeting(mode, 'all', 0, sel.length === (d.bcs || []).length ? [] : sel);
      };
    });
  }
  function cbcEndMeeting() {
    api('end_meeting', { body: {} }).then(function () { toast('Meeting end ho gayi'); renderCbc('status'); });
  }
  var callWatch = null, meetWatch = null, meetSeen = null, meetTick = 0;
  function startCallWatch() {
    if (callWatch) return;
    callWatch = setInterval(function () {
      if (!token()) { clearInterval(callWatch); callWatch = null; return; }
      if (window.BCall && window.BCall.active()) return;
      api('call_incoming').then(function (r) {
        if (r && r.ok && r.call && window.BCall && !window.BCall.active()) window.BCall.incoming(r.call);
      });
      // every ~5th tick (20s): is a meeting live? ring once per meeting
      if (++meetTick % 5 === 0) checkMeeting();
    }, 4000);
    checkMeeting();
  }
  function checkMeeting() {
    if (document.querySelector('.meet-ring')) return;
    if (window.BCall && window.BCall.active()) return;
    api('meet_status').then(function (r) {
      var m = r && r.ok ? r.meeting : null;
      if (!m || !m.room) { meetSeen = null; return; }
      if (meetSeen === m.room) return;        // already offered this one
      meetSeen = m.room;
      ringMeeting(m);
    });
  }
  /** Full screen "meeting shuru hui" prompt with ringtone. */
  function ringMeeting(m) {
    var d = document.createElement('div');
    d.className = 'meet-ring';
    var bc = !!m.is_broadcast;
    d.innerHTML = '<div class="mr-box"><div class="mr-ic">' + (bc ? '📢' : (m.mode === 'voice' ? '🎙️' : '📹')) + '</div>' +
      '<div class="mr-t">' + esc(m.title || (bc ? 'Broadcast' : 'Meeting')) + '</div>' +
      (m.region ? '<div class="mr-s"><b>' + esc(m.region) + '</b></div>' : '') +
      '<div class="mr-s">' + (bc ? 'LIVE Broadcast shuru ho gaya hai – camera ke saath judein' : ((m.mode === 'voice' ? 'Voice' : 'Video') + ' meeting shuru ho gayi hai – judein')) + '</div>' +
      '<a class="btn" id="mrJoin" target="_blank" rel="noopener" href="' + esc(m.url) + '">Join karein</a>' +
      '<button class="btn light" id="mrLater">Baad mein</button></div>';
    document.body.appendChild(d);
    if (window.BCRing) window.BCRing.start();
    var close = function () { if (window.BCRing) window.BCRing.stop(); d.remove(); };
    document.getElementById('mrJoin').onclick = function () { close(); };
    document.getElementById('mrLater').onclick = close;
    setTimeout(function () { if (window.BCRing) window.BCRing.stop(); }, 30000);
  }

  function api(action, opts) {
    opts = opts || {};
    var url = API + '?a=' + action + (opts.qs || '');
    var init = { method: opts.body ? 'POST' : 'GET', headers: { 'Accept': 'application/json' } };
    if (token()) init.headers['Authorization'] = 'Bearer ' + token();
    if (opts.body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    return fetch(url, init).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: 'Server error (' + r.status + ')' }; }).then(function (j) {
        if (r.status === 401 && action !== 'login') { logout(true); throw new Error(j.error || 'Login expired'); }
        return j;
      });
    }, function () { return { ok: false, error: 'Internet nahi hai. Dobara koshish karein.' }; });
  }

  function saveSession(tok, last) {
    localStorage.setItem('bc_token', tok);
    if (native && native.setSession) native.setSession(tok, location.origin, String(last || 0));
  }
  function logout(silent) {
    if (!silent && token()) api('logout', { body: {} });
    localStorage.removeItem('bc_token');
    if (native && native.clearSession) native.clearSession();
    stopChat();
    renderLogin(silent ? 'Login expired. Dobara login karein.' : '');
  }

  // ------------------------------------------------------------------ login
  function renderLogin(msg) {
    $app.innerHTML =
      '<div class="lg">' +
      '<div class="lg-hero">' + building() + brand('big') + '<div class="lg-pill">BC Daily Report</div></div>' +
      '<form class="lg-form" id="lf" autocomplete="on">' +
      (msg ? '<div class="err">' + esc(msg) + '</div>' : '') +
      '<label class="lg-label" for="ph"><span class="lg-bub">' + ic('phone', 18) + '</span>Mobile number</label>' +
      '<div class="lg-box"><span class="lg-in-ic">' + ic('call', 20) + '</span>' +
      '<input id="ph" type="tel" inputmode="numeric" maxlength="13" placeholder="98765 43210" autocomplete="username"></div>' +
      '<label class="lg-label" for="pw"><span class="lg-bub">' + ic('lock', 18) + '</span>Password</label>' +
      '<div class="lg-box"><span class="lg-in-ic">' + ic('lock', 20) + '</span>' +
      '<input id="pw" type="password" placeholder="Enter Password" autocomplete="current-password">' +
      '<button type="button" class="lg-eye" id="eye" aria-label="Password dikhayein">' + ic('eyeOff', 22) + '</button></div>' +
      '<button class="btn lg-btn" id="go" type="submit">' + ic('login', 24) + '<span>Login</span></button>' +
      '<div class="lg-help"><b>Password nahi pata?</b><span>Apne CBC / Admin se poochhein.</span></div>' +
      '</form>' +
      '<div class="lg-foot">' + building() + slogan() + '</div></div>';
    var pw = document.getElementById('pw'), eye = document.getElementById('eye');
    eye.onclick = function () {
      var show = pw.type === 'password';
      pw.type = show ? 'text' : 'password';
      eye.innerHTML = ic(show ? 'eye' : 'eyeOff', 22);
      eye.setAttribute('aria-label', show ? 'Password chhupayein' : 'Password dikhayein');
    };
    var go = document.getElementById('go');
    document.getElementById('lf').onsubmit = function (e) {
      e.preventDefault();
      if (go.disabled) return;
      go.disabled = true;
      api('login', { body: { phone: document.getElementById('ph').value, password: pw.value, device: navigator.userAgent.slice(0, 255) } })
        .then(function (j) {
          go.disabled = false;
          if (!j.ok) { renderLogin(j.error); return; }
          saveSession(j.token, j.last_notification);
          startCallWatch();
          if (j.type === 'cbc') { staffHome(j.role_key); return; }
          if (j.must_change) renderPassword(true); else show('home');
        });
    };
  }

  function renderPassword(forced) {
    stopChat();
    $app.innerHTML = top(forced ? 'Naya password banayein' : 'Password badlein') + '<div class="page"><div class="card">' +
      (forced ? '<div class="warn">Suraksha ke liye pehli baar apna naya password banayein.</div>' : '') +
      '<div id="pm"></div>' +
      '<div class="field mb"><label>Purana password</label><input id="c" type="password"></div>' +
      '<div class="field mb"><label>Naya password (kam se kam 6 akshar)</label><input id="n" type="password"></div>' +
      '<div class="field mb"><label>Naya password dobara</label><input id="n2" type="password"></div>' +
      '<button class="btn" id="sv">Save</button>' + (forced ? '' : '<button class="btn light" id="bk">Wapas</button>') + '</div></div>';
    if (!forced) document.getElementById('bk').onclick = function () { show('dash'); };
    document.getElementById('sv').onclick = function () {
      var n = document.getElementById('n').value;
      if (n !== document.getElementById('n2').value) { document.getElementById('pm').innerHTML = '<div class="err">Dono naye password ek jaise nahi hain.</div>'; return; }
      api('password', { body: { current: document.getElementById('c').value, new: n } }).then(function (j) {
        if (!j.ok) { document.getElementById('pm').innerHTML = '<div class="err">' + esc(j.error) + '</div>'; return; }
        toast('Password badal gaya ✅'); show('home');
      });
    };
  }

  // ------------------------------------------------------------------ layout
  function top(title, sub) { return '<div class="top"><div style="flex:1"><h1>' + esc(title) + '</h1>' + (sub ? '<div class="sub">' + esc(sub) + '</div>' : '') + '</div></div>'; }
  function tabs() {
    var t = state.tab, u = state.today && state.today.chat_unread ? '<span class="dot">' + state.today.chat_unread + '</span>' : '';
    function b(k, i, l, extra) { return '<button data-tab="' + k + '" class="' + (t === k ? 'on' : '') + '"><b>' + ic(i, 22) + '</b>' + l + (extra || '') + '</button>'; }
    return '<div class="tabs">' + b('dash', 'home', 'Home') + b('home', 'report', 'Report') + b('history', 'history', 'History') + b('chat', 'chat', 'Chat', u) + b('notices', 'search', 'Suchna') + '</div>';
  }
  function bindTabs() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (el) { el.onclick = function () { show(el.getAttribute('data-tab')); }; });
  }
  function show(tab) {
    state.tab = tab; stopChat();
    ({ dash: renderMore, home: renderHome, history: renderHistory, chat: renderChat, notices: renderNotices })[tab]();
  }

  // ------------------------------------------------------------------ home / report
  function renderHome() {
    $app.innerHTML = '<div class="top brand-top">' + brand() + '<span class="bt-sep"></span><div class="bt-title">' + ic('clipboard', 26) + '<span>Aaj ki report</span></div>' + building() + '</div>' +
      '<div class="page"><div class="card muted">Load ho raha hai…</div></div>' + tabs(); bindTabs();
    api('today').then(function (d) {
      if (!d.ok) { $app.querySelector('.page').innerHTML = '<div class="err">' + esc(d.error) + '</div>'; return; }
      state.today = d;
      if (d.report && native && native.setReportDone) native.setReportDone(d.date);
      var h = '';
      h += meetBanner(d.meeting);
      var st, line;
      if (!d.open) { st = 'closed'; line = 'अब बदलाव सिर्फ Admin कर सकते हैं'; }
      else if (d.report) { st = 'done'; line = 'जमा: ' + esc(d.updated_at) + ' · बदलाव के लिए नंबर बदलकर Update करें'; }
      else { st = 'pending'; line = 'अंतिम समय: <span class="dl">' + esc(ampm(d.cutoff)) + '</span>'; }
      var head = { pending: 'आज की रिपोर्ट बाकी है', done: 'आज की रिपोर्ट जमा है ✅', closed: 'आज का समय खत्म हो गया' }[st];
      h += '<div class="status-pill ' + st + '"><span class="sp-ic">' + ic('alarm', 34) + '</span><div class="sp-text"><b>' + head + '</b><span>' + line + '</span></div></div>';
      h += '<div class="card rep"><h2>' + ic('calendar', 26) + '<span>Report – ' + esc(d.date_text) + '</span></h2><div id="rm"></div><div class="tiles">';
      d.fields.forEach(function (f, idx) {
        var v = d.report ? d.report[f.key] : '';
        h += '<label class="tile' + (f.offline ? ' off' : '') + (THIRDS[f.key] ? ' third' : '') + (THIRDS[f.key] && !(idx > 0 && THIRDS[d.fields[idx - 1].key]) ? ' rowstart' : '') + '">' +
          (NEW_FIELDS[f.key] ? '<span class="new">New</span>' : '') +
          '<span class="t-head">' + ic(fieldIcon(f), 24) + '<span>' + esc(f.label) + '</span></span>' +
          '<input type="number" inputmode="numeric" min="0" step="1" data-k="' + f.key + '" value="' + esc(v) + '" placeholder="0" aria-label="' + esc(f.label) + '"' + (d.open ? '' : ' disabled') + '></label>';
      });
      h += '</div><p class="muted tip">Kuch nahi kiya to khali chhod dein ya 0 likhein.</p></div>' +
        (d.open ? '<button class="btn submit" id="save">' + ic('upload', 28) + '<span>' + (d.report ? 'Update Report' : 'Submit Report') + '</span></button>' : '');

      var dt = d.daily_target;
      h += '<div class="card"><h2>🎯 Aaj ka lakshya</h2><table><tr><th>APY</th><th>PMJJBY</th><th>PMSBY</th><th>PMJDY</th></tr><tr>' +
        ['apy', 'pmjjby', 'pmsby', 'pmjdy'].map(function (k) { return '<td><b>' + pad(dt[k]) + '</b></td>'; }).join('') + '</tr></table>';
      if (d.yesterday.report) {
        h += '<p class="muted" style="margin:10px 0 4px">Kal (' + esc(d.yesterday.date_text) + ') ka pradarshan:</p><table><tr><th>APY</th><th>PMJJBY</th><th>PMSBY</th><th>PMJDY</th></tr><tr>' +
          ['apy', 'pmjjby', 'pmsby', 'pmjdy'].map(function (k) { return '<td>' + pad(d.yesterday.report[k]) + '</td>'; }).join('') + '</tr></table>';
      } else {
        h += '<p class="muted" style="margin-top:10px">Kal (' + esc(d.yesterday.date_text) + ') ki report nahi aayi thi.</p>';
      }
      h += '</div>';
      if (d.monthly.length) {
        h += '<div class="card"><h2>📈 ' + esc(d.month_text) + ' ka target</h2><table>';
        d.monthly.forEach(function (m) {
          var p = Math.min(100, Math.round(100 * m.done / m.target));
          h += '<tr><td>' + esc(m.label) + '<div class="bar"><i style="width:' + p + '%"></i></div></td><td class="n">' + m.done + ' / ' + m.target + '<br><span class="muted">' + p + '%</span></td></tr>';
        });
        h += '</table></div>';
      }
      $app.querySelector('.page').innerHTML = h + slogan();
      $app.querySelector('.tabs').outerHTML = tabs(); bindTabs();
      var sb = document.getElementById('save');
      if (sb) sb.onclick = function () { submit(false); };
    });
  }

  function submit(confirmed) {
    var vals = {}, bad = '';
    Array.prototype.forEach.call(document.querySelectorAll('input[data-k]'), function (i) {
      var v = i.value.trim();
      if (v !== '' && !/^\d+$/.test(v)) bad = 'Sirf poore number likhein (0, 1, 2 …)';
      vals[i.getAttribute('data-k')] = v === '' ? 0 : parseInt(v, 10);
    });
    var rm = document.getElementById('rm');
    if (bad) { rm.innerHTML = '<div class="err">' + bad + '</div>'; return; }
    var sb = document.getElementById('save'); sb.disabled = true;
    api('report', { body: { values: vals, confirm: confirmed ? 1 : 0 } }).then(function (j) {
      sb.disabled = false;
      if (j.need_confirm) {
        if (confirm(j.error + '\n\nHaan, sahi hai to OK dabayein.')) submit(true);
        return;
      }
      if (!j.ok) { rm.innerHTML = '<div class="err">' + esc(j.error) + '</div>'; return; }
      if (native && native.setReportDone && state.today) native.setReportDone(state.today.date);
      toast(j.message); renderHome();
    });
  }

  // ------------------------------------------------------------------ history
  function renderHistory() {
    $app.innerHTML = top('Meri reports') + '<div class="page"><div class="card muted">Load ho raha hai…</div></div>' + tabs(); bindTabs();
    api('history').then(function (d) {
      if (!d.ok) return;
      if (!d.rows.length) { $app.querySelector('.page').innerHTML = '<div class="card muted">Abhi koi report nahi.</div>'; return; }
      var h = '<div class="card" style="overflow-x:auto"><table><tr><th>Tarikh</th><th class="n">APY</th><th class="n">JJBY</th><th class="n">SBY</th><th class="n">JDY</th><th class="n">Off</th></tr>';
      d.rows.forEach(function (r) {
        h += '<tr><td>' + esc(r.date_text) + '</td><td class="n">' + r.apy + '</td><td class="n">' + r.pmjjby + '</td><td class="n">' + r.pmsby + '</td><td class="n">' + r.pmjdy + '</td><td class="n">' + (r.apy_off + r.pmjjby_off + r.pmsby_off) + '</td></tr>';
      });
      $app.querySelector('.page').innerHTML = h + '</table><p class="muted">Off = APY + JJBY + SBY offline</p></div>';
    });
  }

  // ------------------------------------------------------------------ chat
  // keep the chat list clear of the bottom dock (composer + navigation), also when the keyboard opens
  function fitDock() {
    var d = document.querySelector('.dock'), p = document.querySelector('.chatpage');
    if (d && p) { p.style.paddingBottom = (d.offsetHeight + 12) + 'px'; }
  }
  window.addEventListener('resize', function () { fitDock(); if (state.tab === 'chat') window.scrollTo(0, document.body.scrollHeight); });
  function stopChat() { if (state.chatTimer) { clearInterval(state.chatTimer); state.chatTimer = null; } }
  function renderChat() {
    state.lastChatId = 0;
    $app.innerHTML = top('Chat', 'Apne CBC / Admin se baat karein') + '<div class="page chatpage"><div class="chat" id="msgs"><div class="muted">Load ho raha hai…</div></div></div>' +
      '<div class="dock"><div class="composer"><textarea id="tx" placeholder="Message likhein…" maxlength="2000" rows="1"></textarea><button id="send" aria-label="Send">Send</button></div>' + tabs() + '</div>';
    fitDock();
    bindTabs();
    loadChat(true);
    state.chatTimer = setInterval(function () { loadChat(false); }, 8000);
    document.getElementById('send').onclick = function () {
      var t = document.getElementById('tx'), v = t.value.trim();
      if (!v) return;
      t.value = '';
      api('chat', { body: { body: v }, qs: '&after=' + state.lastChatId }).then(function (j) { if (j.ok) addMsgs(j.rows); else toast(j.error); });
    };
  }
  function loadChat(first) {
    api('chat', { qs: '&after=' + state.lastChatId }).then(function (j) {
      if (!j.ok) return;
      if (first) { document.getElementById('msgs').innerHTML = j.rows.length ? '' : '<div class="muted" id="empty">Abhi koi message nahi. Kuch bhi poochhna ho to yahan likhein.</div>'; }
      addMsgs(j.rows);
      if (state.today) state.today.chat_unread = 0;
    });
  }
  function addMsgs(rows) {
    var box = document.getElementById('msgs'); if (!box || !rows.length) return;
    var e = document.getElementById('empty'); if (e) e.remove();
    rows.forEach(function (m) {
      if (m.id <= state.lastChatId) return;
      state.lastChatId = m.id;
      var d = document.createElement('div');
      d.className = 'msg ' + (m.mine ? 'me' : 'them');
      d.innerHTML = (m.mine ? '' : '<div class="who">' + esc(m.name) + '</div>') + fmt(m.body) + '<div class="meta">' + esc(m.time) + (m.mine ? (m.read ? ' ✓✓' : ' ✓') : '') + '</div>';
      box.appendChild(d);
    });
    fitDock();
    window.scrollTo(0, document.body.scrollHeight);
  }

  // ------------------------------------------------------------------ notices
  function renderNotices() {
    $app.innerHTML = top('Suchna / Notifications') + '<div class="page"><div class="card muted">Load ho raha hai…</div></div>' + tabs(); bindTabs();
    api('notices').then(function (d) {
      if (!d.ok) return;
      $app.querySelector('.page').innerHTML = d.rows.length ? d.rows.map(function (n) {
        return '<div class="card"><h2>' + esc(n.title) + '</h2><div class="notice">' + esc(n.body) + '</div><p class="muted">' + esc(n.time) + '</p></div>';
      }).join('') : '<div class="card muted">Abhi koi suchna nahi.</div>';
    });
  }

  // ------------------------------------------------------------------ more
  function renderMore() {
    $app.innerHTML = '<div class="top brand-top">' + brand() + '<span class="bt-sep"></span><div class="bt-title">' + ic('home', 26) + '<span>Home</span></div>' + building() + '</div>' +
      '<div class="page"><div class="card muted">Load ho raha hai…</div></div>' + tabs(); bindTabs();
    api('me').then(function (d) {
      if (!d.ok) { $app.querySelector('.page').innerHTML = '<div class="err">' + esc(d.error || 'Error') + '</div>'; return; }
      function row(k, v) { return v ? '<div class="pf-row"><span>' + k + ' :</span> <b>' + esc(v) + '</b></div>' : ''; }
      function tile(id, cls, icon, label) { return '<button class="pf-tile ' + cls + '" id="' + id + '">' + ic(icon, 40) + '<span>' + label + '</span></button>'; }
      var h = '<div class="pf-card"><div class="pf-avatar">' + ic('user', 54) + '</div><div class="pf-info">' +
        '<div class="pf-welcome">Welcome</div><div class="pf-name">' + esc(d.name) + '</div>' +
        row('BC Code', d.bc_code) + row('Location', d.location) + row('Mobile No.', d.phone) + '</div></div>' +
        '<div class="pf-grid">' +
          tile('pfRec', 'green', 'shield', 'Recovery') +
          tile('pfRep', 'orange', 'calendar', 'BC Report') +
          tile('pfUpi', 'cyan', 'rupee', 'UPI<br>Cash Withdrawal') +
          tile('pfHelp', 'pink', 'headset', 'Help &amp;<br>Support') +
        '</div>' +
        (d.cbc ? '<div class="card"><h2>📞 CBC se baat karein</h2><p class="muted">' + esc(d.cbc) + '</p><button class="btn" id="cv">📹 Video call</button><button class="btn light" id="cvo">🎙 Voice call</button></div>' : '') +
        '<div class="card"><p class="muted">Har 15 minute mein app nayi suchna check karta hai (internet chahiye).</p>' +
        '<button class="btn light" id="pw">Password badlein</button></div>' +
        '<div class="pf-slogan">मुस्कराता भारत,<br>डिजिटल भारत,<br>सशक्त भारत!</div>';
      $app.querySelector('.page').innerHTML = h;
      var soon = function () { toast('Ye suvidha jald aa rahi hai'); };
      document.getElementById('pfRec').onclick = soon;
      document.getElementById('pfUpi').onclick = soon;
      document.getElementById('pfRep').onclick = function () { show('home'); };
      document.getElementById('pfHelp').onclick = function () { show('chat'); };
      document.getElementById('pw').onclick = function () { renderPassword(false); };
      if (d.cbc) {
        var cv = document.getElementById('cv'), cvo = document.getElementById('cvo');
        if (cv) cv.onclick = function () { if (window.BCall) window.BCall.start('cbc', 0, 'video', d.cbc); };
        if (cvo) cvo.onclick = function () { if (window.BCall) window.BCall.start('cbc', 0, 'voice', d.cbc); };
      }
    });
  }

  // ------------------------------------------------------------------ update popup
  // Installed app version comes from the WebView user agent ("BCReportApp/1.0.N" -> N).
  function checkUpdate() {
    var m = navigator.userAgent.match(/BCReportApp\/(\d+)\.(\d+)\.(\d+)/);
    if (!m) return; // plain browser – nothing to update
    var mine = parseInt(m[3], 10);
    fetch('/downloads/version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (v) {
      if (!v || !v.code || mine >= v.code) return;
      var note = v.note
        ? esc(v.note)
        : 'Download hone par file kholkar <b>Install / Update</b> dabayein. Aapka login aur data waise hi rahega.';
      var d = document.createElement('div');
      d.className = 'upd';
      d.innerHTML = '<div class="updbox"><div class="update-mark">UP</div><h2>Naya update aaya hai</h2>' +
        '<p>Aapke phone mein app ka purana version (1.0.' + mine + ') hai. Naya version <b>' + esc(v.name) + '</b> install karein – ' +
        'call, alarm aur turant notification ke liye zaroori hai.</p>' +
        '<a class="btn" id="updgo" href="/app-download.php">Update karein</a>' +
        '<button class="btn light" id="updlater">Baad mein</button>' +
        '<p class="muted" style="margin-top:10px">' + note + '</p></div>';
      document.body.appendChild(d);
      document.getElementById('updlater').onclick = function () { d.remove(); };
    }).catch(function () {});
  }
  checkUpdate();

  // ------------------------------------------------------------------ CBC (supervisor) view
  function statusChip(s) {
    var m = { submitted: ['Jama ✅', 'g'], pending: ['Baaki ⏳', 'r'], leave: ['Chhutti', 'b'], holiday: ['Avkash', 'b'], weekly_off: ['Weekly off', 'b'] };
    var x = m[s] || [s, 'b'];
    return '<span class="chip ' + x[1] + '">' + esc(x[0]) + '</span>';
  }
  function cbcTabs() {
    var t = state.cbcTab;
    function b(k, i, l) { return '<button data-ctab="' + k + '" class="' + (t === k ? 'on' : '') + '"><b>' + i + '</b>' + l + '</button>'; }
    return '<div class="tabs">' + b('status', 'B', 'BC Status') + b('more', 'M', 'More') + '</div>';
  }
  function bindCbcTabs() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-ctab]'), function (el) { el.onclick = function () { renderCbc(el.getAttribute('data-ctab')); }; });
  }
  function renderCbc(sub) {
    stopChat();
    state.tab = ''; state.cbcTab = sub || 'status';
    $app.innerHTML = top('BC Status', 'Aapke BC ki aaj ki report') + '<div class="page"><div class="card muted">Load ho raha hai…</div></div>' + cbcTabs();
    bindCbcTabs();
    if (state.cbcTab === 'more') { renderCbcMore(); return; }
    api('status').then(function (d) {
      if (!d.ok) { $app.querySelector('.page').innerHTML = '<div class="err">' + esc(d.error || 'Error') + '</div>'; return; }
      var c = d.counts, h = '';
      if (d.meeting && d.meeting.is_host) {
        h += '<div class="host-card"><div class="host-live">🟢 Aapki ' + (d.meeting.mode === 'voice' ? 'voice' : 'video') + ' meeting live hai</div>' +
          '<div class="host-btns"><button class="btn" data-join="1">Join</button><button class="btn red" data-end="1">End meeting</button></div></div>';
      } else {
        h += meetBanner(d.meeting);
        h += '<div class="host-card"><div class="host-title">📹 Meeting – apne BC chunkar bulayein</div>' +
          '<div class="host-btns"><button class="btn" data-start="video">📹 Video</button><button class="btn light" data-start="voice">🎙️ Voice</button></div></div>';
      }
      h += '<div class="cbc-sum">' +
        '<div class="cbc-stat r"><b>' + c.pending + '</b><span>Baaki</span></div>' +
        '<div class="cbc-stat g"><b>' + c.submitted + '</b><span>Jama</span></div>' +
        '<div class="cbc-stat n"><b>' + c.off + '</b><span>Chhutti/Off</span></div></div>';
      if (!d.open) h += '<div class="warn">Aaj report ka samay khatam ho gaya hai.</div>';
      else if (c.pending > 0) h += '<div class="warn">⏳ ' + c.pending + ' BC ne abhi report nahi ki. Unhe call/WhatsApp karke yaad dilayein.</div>';
      else h += '<div class="ok">✅ Aapke sabhi BC ne aaj report kar di hai. Shabash!</div>';
      h += '<div class="card"><h2>📋 BC list – ' + esc(d.date_text) + '</h2>';
      if (!d.bcs.length) h += '<p class="muted">Aapke paas koi active BC nahi hai.</p>';
      d.bcs.forEach(function (b) {
        var ph = String(b.phone || '').replace(/\D/g, '');
        var nm = esc(b.name);
        var act = '<button class="rbtn meet" data-call="' + (b.id || 0) + '" data-mode="video" data-nm="' + nm + '">📹 Video</button>' +
          '<button class="rbtn meetv" data-call="' + (b.id || 0) + '" data-mode="voice" data-nm="' + nm + '">🎙️ Voice</button>';
        if (b.status === 'pending' && ph) {
          act += '<a class="rbtn call" href="tel:+91' + esc(ph) + '">📞 Phone</a>' +
            '<a class="rbtn wa" target="_blank" rel="noopener" href="https://wa.me/91' + esc(ph) + '">WhatsApp</a>';
        }
        var sub2 = [b.branch, b.block].filter(Boolean).join(' · ');
        h += '<div class="cbc-row"><div class="cbc-head"><div class="cbc-name">' + esc(b.name) +
          ' <span class="muted">' + esc(b.bc_code || '') + '</span></div>' + statusChip(b.status) + '</div>' +
          (sub2 ? '<div class="muted sm">' + esc(sub2) + '</div>' : '') +
          '<div class="cbc-act">' + act + '</div></div>';
      });
      h += '</div>';
      $app.querySelector('.page').innerHTML = h;
      var pg = $app.querySelector('.page');
      var jb = pg.querySelector('[data-join]'); if (jb) jb.onclick = function () { openExt(d.meeting.url); };
      var eb = pg.querySelector('[data-end]'); if (eb) eb.onclick = function () { if (confirm('Meeting end karein?')) cbcEndMeeting(); };
      Array.prototype.forEach.call(pg.querySelectorAll('[data-start]'), function (x) { x.onclick = function () { renderInvite(x.getAttribute('data-start')); }; });
      Array.prototype.forEach.call(pg.querySelectorAll('[data-call]'), function (x) { x.onclick = function () { if (window.BCall) window.BCall.start('bc', parseInt(x.getAttribute('data-call'), 10), x.getAttribute('data-mode'), x.getAttribute('data-nm')); }; });
    });
  }
  function renderCbcMore() {
    api('me').then(function (d) {
      if (!d.ok) return;
      $app.querySelector('.page').innerHTML =
        '<div class="card"><h2>' + esc(d.name || 'CBC') + '</h2><p class="muted">Role: CBC<br>Mobile: ' + esc(d.phone || '') + '<br>BC: ' + (d.bc_count || 0) + '</p></div>' +
        '<div class="card"><p class="muted">Jab aapke kisi BC ki report baaki hogi, app samay par alarm bajayega (internet chahiye).</p></div>';
    });
  }

  // ------------------------------------------------------------------ staff home: CBC / BC Supervisor vs Branch Manager
  function staffHome(roleKey) {
    state.role = roleKey || 'cbc';
    if (state.role === 'manager') renderBm('report'); else renderCbc('status');
  }

  // ------------------------------------------------------------------ Branch Manager view (daily branch report)
  function bmTabs() {
    var t = state.bmTab;
    function b(k, i, l) { return '<button data-btab="' + k + '" class="' + (t === k ? 'on' : '') + '"><b>' + i + '</b>' + l + '</button>'; }
    return '<div class="tabs">' + b('report', 'R', 'Report') + b('history', 'H', 'History') + b('bcs', 'B', 'BC Status') + b('more', 'M', 'More') + '</div>';
  }
  function renderBm(sub) {
    stopChat();
    state.tab = ''; state.bmTab = sub || 'report';
    var head = { report: ['Branch Report', 'Aaj ki shakha report'], history: ['Meri reports', 'Pichhli branch reports'],
      bcs: ['BC Status', 'Branch ke BC ki aaj ki report'], more: ['Profile', 'Branch Manager'] }[state.bmTab];
    $app.innerHTML = top(head[0], head[1]) + '<div class="page"><div class="card muted">Load ho raha hai…</div></div>' + bmTabs();
    Array.prototype.forEach.call(document.querySelectorAll('[data-btab]'), function (el) { el.onclick = function () { renderBm(el.getAttribute('data-btab')); }; });
    ({ report: bmReport, history: bmHistory, bcs: bmBcs, more: bmMore })[state.bmTab]();
  }
  function bmPage(html) { var pg = $app.querySelector('.page'); if (pg) pg.innerHTML = html; return pg; }
  function bmNum(f, v) {
    if (v === null || v === undefined || v === '') return '';
    return f.unit === 'amount' ? String(Math.round(parseFloat(v) * 100) / 100) : String(parseInt(v, 10));
  }
  function bmReport() {
    api('bm_today', { qs: state.bmBranch ? '&branch_id=' + state.bmBranch : '' }).then(function (d) {
      if (!d.ok) { bmPage('<div class="err">' + esc(d.error || 'Error') + '</div>'); return; }
      state.bmBranch = d.branch_id;
      var h = meetBanner(d.meeting);
      if (d.branches.length > 1) {
        h += '<div class="card"><div class="field"><label>Branch chunein</label><select id="bmBr" class="bm-sel">' + d.branches.map(function (b) {
          var mark = b.status === 'submitted' ? ' ✅' : (b.status === 'pending' ? ' ⏳' : '');
          return '<option value="' + b.id + '"' + (b.id === d.branch_id ? ' selected' : '') + '>' + esc(b.name) + mark + '</option>';
        }).join('') + '</select></div></div>';
      }
      if (d.report) h += '<div class="ok">✅ Aaj ki branch report jama hai (' + esc(d.updated_at) + '). Badlav ke liye number badal kar dobara Save karein.</div>';
      else if (!d.working) h += '<div class="ok">🏖️ Aaj ' + esc(d.off_text) + ' hai – report zaroori nahi. Chahein to bhar sakte hain.</div>';
      else if (d.open) h += '<div class="warn">⏳ Aaj ki branch report abhi baaki hai. Antim samay: ' + esc(d.cutoff) + '</div>';
      if (!d.open) h += '<div class="err">⛔ Aaj ka samay khatam. Ab badlav sirf Admin / BC Supervisor kar sakte hain.</div>';
      h += '<div class="card"><h2>🏦 ' + esc(d.branch_name) + ' – ' + esc(d.date_text) + '</h2><div id="bmMsg"></div><div class="grid">';
      d.items.forEach(function (f, i) {
        var amt = f.unit === 'amount';
        h += '<div class="field' + (amt ? ' amt' : '') + '"><label>' + (i + 1) + '. ' + esc(f.label) + (amt ? ' <span class="unit">₹ लाख</span>' : '') + '</label>' +
          '<input type="number" min="0" step="' + (amt ? '0.01' : '1') + '" inputmode="' + (amt ? 'decimal' : 'numeric') + '" data-bk="' + f.key + '" data-amt="' + (amt ? 1 : 0) + '"' +
          ' value="' + esc(d.report ? bmNum(f, d.report[f.key]) : '') + '" placeholder="0"' + (d.open ? '' : ' disabled') + '></div>';
      });
      h += '</div>' + (d.open ? '<button class="btn" id="bmSave">' + (d.report ? 'Update karein' : 'Report bhejein') + '</button>' : '') +
        '<p class="muted">Kuch nahi hua to khali chhod dein ya 0 likhein. ₹ wale khane <b>lakh</b> mein (2.5 = ₹2.5 lakh).</p></div>';
      if (d.month) {
        var rows = d.items.filter(function (f) { return parseFloat(d.month[f.key]) > 0; });
        h += '<div class="card"><h2>📈 ' + esc(d.month_text) + ' – ab tak (' + d.month_days + ' din)</h2>' + (rows.length ? '<table>' + rows.map(function (f) {
          return '<tr><td>' + esc(f.label) + '</td><td class="n"><b>' + esc(bmNum(f, d.month[f.key])) + '</b>' + (f.unit === 'amount' ? ' <span class="muted">₹ लाख</span>' : '') + '</td></tr>';
        }).join('') + '</table>' : '<p class="muted">Abhi sab 0 hai.</p>') + '</div>';
      }
      var pg = bmPage(h);
      var sel = document.getElementById('bmBr'); if (sel) sel.onchange = function () { state.bmBranch = parseInt(sel.value, 10); renderBm('report'); };
      var sb = document.getElementById('bmSave'); if (sb) sb.onclick = function () { bmSubmit(d, pg); };
    });
  }
  function bmSubmit(d, pg) {
    var vals = {}, bad = '';
    Array.prototype.forEach.call(pg.querySelectorAll('input[data-bk]'), function (i) {
      var v = i.value.trim(), amt = i.getAttribute('data-amt') === '1';
      if (v !== '' && !(amt ? /^\d+(\.\d{1,2})?$/ : /^\d+$/).test(v)) bad = amt ? '₹ wale khane mein sahi number likhein (jaise 2.5)' : 'Sankhya wale khane mein sirf poore number likhein (0, 1, 2 …)';
      vals[i.getAttribute('data-bk')] = v === '' ? '0' : v;
    });
    var m = document.getElementById('bmMsg');
    if (bad) { m.innerHTML = '<div class="err">' + esc(bad) + '</div>'; m.scrollIntoView({ block: 'center' }); return; }
    var sb = document.getElementById('bmSave'); sb.disabled = true;
    api('bm_report', { body: { branch_id: state.bmBranch, values: vals } }).then(function (j) {
      sb.disabled = false;
      if (!j.ok) { m.innerHTML = '<div class="err">' + esc(j.error || 'Error') + '</div>'; m.scrollIntoView({ block: 'center' }); return; }
      if (j.all_done && native && native.setReportDone) native.setReportDone(d.date); // stop today's call / alarm
      toast(j.message); renderBm('report');
    });
  }
  function bmHistory() {
    api('bm_history').then(function (d) {
      if (!d.ok) { bmPage('<div class="err">' + esc(d.error || 'Error') + '</div>'); return; }
      if (!d.rows.length) { bmPage('<div class="card muted">Abhi koi report nahi.</div>'); return; }
      bmPage(d.rows.map(function (r) {
        var filled = d.items.filter(function (f) { return parseFloat(r.values[f.key]) > 0; });
        return '<div class="card"><h2>' + esc(r.date_text) + (d.multi ? ' <span class="muted">· ' + esc(r.branch) + '</span>' : '') + '</h2>' +
          (filled.length ? '<table>' + filled.map(function (f) {
            return '<tr><td>' + esc(f.label) + '</td><td class="n">' + esc(bmNum(f, r.values[f.key])) + (f.unit === 'amount' ? ' <span class="muted">₹ लाख</span>' : '') + '</td></tr>';
          }).join('') + '</table>' : '<p class="muted">Sab 0</p>') + '</div>';
      }).join(''));
    });
  }
  function bmBcs() {
    api('status').then(function (d) {
      if (!d.ok) { bmPage('<div class="err">' + esc(d.error || 'Error') + '</div>'); return; }
      var c = d.counts, h = '<div class="cbc-sum">' +
        '<div class="cbc-stat r"><b>' + c.pending + '</b><span>Baaki</span></div>' +
        '<div class="cbc-stat g"><b>' + c.submitted + '</b><span>Jama</span></div>' +
        '<div class="cbc-stat n"><b>' + c.off + '</b><span>Chhutti/Off</span></div></div>';
      h += '<div class="card"><h2>📋 BC list – ' + esc(d.date_text) + '</h2>';
      if (!d.bcs.length) h += '<p class="muted">Aapki branch mein koi active BC nahi hai.</p>';
      d.bcs.forEach(function (b) {
        var ph = String(b.phone || '').replace(/\D/g, '');
        var act = (b.status === 'pending' && ph) ? '<div class="cbc-act"><a class="rbtn call" href="tel:+91' + esc(ph) + '">📞 Phone</a>' +
          '<a class="rbtn wa" target="_blank" rel="noopener" href="https://wa.me/91' + esc(ph) + '">WhatsApp</a></div>' : '';
        h += '<div class="cbc-row"><div class="cbc-head"><div class="cbc-name">' + esc(b.name) + ' <span class="muted">' + esc(b.bc_code || '') + '</span></div>' +
          statusChip(b.status) + '</div>' + (b.branch ? '<div class="muted sm">' + esc(b.branch) + '</div>' : '') + act + '</div>';
      });
      bmPage(h + '</div>');
    });
  }
  function bmMore() {
    api('me').then(function (d) {
      if (!d.ok) return;
      bmPage('<div class="card"><h2>' + esc(d.name || 'Branch Manager') + '</h2><p class="muted">Role: ' + esc(d.role || 'Branch Manager') +
        '<br>Mobile: ' + esc(d.phone || '') + '<br>Branch: ' + esc((d.branches || []).join(', ') || '—') + '<br>BC: ' + (d.bc_count || 0) + '</p></div>' +
        '<div class="card"><p class="muted">Jab tak aaj ki branch report baaki hai, app samay par call aur alarm bajayega (internet chahiye). Report bhejte hi band ho jayega.</p></div>');
    });
  }

  // ------------------------------------------------------------------ start
  if (!token()) { renderLogin(''); return; }
  api('me').then(function (d) {
    if (!d.ok) return;
    if (native && native.setSession) native.setSession(token(), location.origin, '');
    startCallWatch();
    if (d.type === 'cbc') { staffHome(d.role_key); return; }
    if (d.must_change) renderPassword(true); else show(location.hash === '#chat' ? 'chat' : location.hash === '#notices' ? 'notices' : location.hash === '#home' ? 'home' : 'dash');
  });
})();
