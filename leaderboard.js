// Global leaderboard for TClark Clicker.
// Ranks players by lifetime TCoins earned (state.earned), stored by the Cool Stuff 123 backend.
// Needs, in index.html: a #leaderboardButton, state.earned, and window.TClarkGame.getState().
(function () {
  'use strict';
  var API = 'https://script.google.com/macros/s/AKfycbzUb3ezESJ0Jm14rdYRSixYGE1Gkgkkc-eC7MBJI-bmbCksjJ8jE_cFX5SjOFEdw7U-HA/exec';
  var NAME_KEY = 'tclarkClicker.lbName';
  var ID_KEY = 'tclarkClicker.lbId';
  var SEND_EVERY = 30; // seconds between automatic score updates

  function store(key, value) {
    try {
      if (value === undefined) return localStorage.getItem(key);
      localStorage.setItem(key, value);
    } catch (e) { return null; }
    return value;
  }
  var id = store(ID_KEY) || store(ID_KEY, 'p' + Math.random().toString(36).slice(2) + Date.now().toString(36));
  var name = store(NAME_KEY) || '';
  var lastSent = -1;

  var UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  function fmt(n) {
    n = Math.floor(n);
    if (n < 1000) return String(n);
    var i = Math.min(Math.floor(Math.log10(n) / 3), UNITS.length - 1);
    var v = n / Math.pow(1000, i);
    return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.floor(v)) + UNITS[i];
  }
  function clean(text) { return String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); }
  function esc(text) { return String(text).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  function current() {
    var s = window.TClarkGame && window.TClarkGame.getState();
    return s ? { score: Math.floor(s.earned || 0), rebirths: s.rebirths || 0 } : null;
  }
  function send(force, asName) {
    var s = current(), who = asName || name;
    if (!who || !s || (!force && s.score === lastSent)) return Promise.resolve(null);
    return fetch(API, {
      method: 'POST',
      keepalive: true,
      body: JSON.stringify({ action: 'clicker', voter: id, name: who, score: s.score, rebirths: s.rebirths })
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (d.ok) lastSent = s.score;
      return d;
    });
  }
  function load() {
    return fetch(API + '?action=clicker_top&player=' + encodeURIComponent(id)).then(function (r) { return r.json(); });
  }

  // ---- popups, built in the game's own dialog style ----
  var css = document.createElement('style');
  css.textContent =
    '.lb-input{width:100%;margin:6px 0 4px;padding:10px 12px;font:700 22px var(--mono);letter-spacing:4px;text-transform:uppercase;color:var(--paper);background:var(--ink);border:1px solid var(--line-hot);border-radius:4px}' +
    '.lb-error{min-height:1.3em;color:var(--paper-soft);font-size:14px}' +
    '.lb-list{list-style:none;margin:10px 0;padding:0;font-family:var(--mono)}' +
    '.lb-list li{display:grid;grid-template-columns:2.2em 1fr auto;gap:10px;padding:7px 4px;border-bottom:1px solid var(--line)}' +
    '.lb-list li.me{color:#fff;font-weight:700;background:rgba(255,255,255,.06)}' +
    '.lb-list .r{color:var(--paper-dim)}' +
    '.lb-you{color:var(--paper-soft);font-size:14px}';
  document.head.appendChild(css);

  var wrap = document.createElement('div');
  wrap.innerHTML =
    '<dialog class="dialog" id="lbNameDialog"><form class="dialog-inner" id="lbNameForm" method="dialog">' +
      '<h2>Leaderboard name</h2><p>Pick a name for the global leaderboard. 6 letters or numbers max.</p>' +
      '<input class="lb-input" id="lbNameInput" maxlength="6" autocomplete="off" spellcheck="false" aria-label="Leaderboard name">' +
      '<div class="lb-error" id="lbNameError"></div>' +
      '<div class="dialog-actions"><button type="button" class="utility-button" id="lbNameSkip">Skip</button>' +
      '<button type="submit" class="utility-button" id="lbNameSave">Save name</button></div>' +
    '</form></dialog>' +
    '<dialog class="dialog" id="lbDialog"><div class="dialog-inner">' +
      '<h2>Global Leaderboard</h2><p>Most TCoins earned, all time.</p>' +
      '<ol class="lb-list" id="lbList"></ol><div class="lb-you" id="lbYou"></div>' +
      '<div class="dialog-actions"><button type="button" class="utility-button" id="lbRename">Change name</button>' +
      '<button type="button" class="utility-button" id="lbClose">Close</button></div>' +
    '</div></dialog>';
  document.body.appendChild(wrap);
  var $ = function (x) { return document.getElementById(x); };

  function askName() {
    $('lbNameInput').value = name;
    $('lbNameError').textContent = '';
    $('lbNameDialog').showModal();
    $('lbNameInput').focus();
  }
  $('lbNameInput').addEventListener('input', function () {
    var v = clean(this.value);
    if (v !== this.value) this.value = v;
  });
  $('lbNameSkip').addEventListener('click', function () { $('lbNameDialog').close(); });
  $('lbNameForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = clean($('lbNameInput').value);
    if (!v) { $('lbNameError').textContent = 'Type a name first.'; return; }
    $('lbNameSave').disabled = true;
    $('lbNameError').textContent = 'Saving...';
    send(true, v).then(function (d) {
      if (d && !d.ok) { $('lbNameError').textContent = d.error || 'Could not save that name.'; return; }
      name = v;
      store(NAME_KEY, v);
      $('lbNameDialog').close();
      if (d) showBoard(d);
    }).catch(function () {
      $('lbNameError').textContent = 'Could not reach the leaderboard. Try again.';
    }).then(function () { $('lbNameSave').disabled = false; });
  });

  function showBoard(d) {
    if (!$('lbDialog').open) $('lbDialog').showModal();
    var list = $('lbList');
    if (!d) { list.innerHTML = '<li><span></span><span>Loading...</span><span></span></li>'; $('lbYou').textContent = ''; return; }
    if (!d.ok) { list.innerHTML = '<li><span></span><span>Could not load the leaderboard.</span><span></span></li>'; return; }
    list.innerHTML = d.top.length ? d.top.map(function (p, i) {
      return '<li class="' + (i + 1 === d.rank ? 'me' : '') + '"><span class="r">#' + (i + 1) + '</span><span>' + esc(p.name) +
        '</span><span>' + fmt(p.score) + '</span></li>';
    }).join('') : '<li><span></span><span>No scores yet. Be the first.</span><span></span></li>';
    $('lbYou').textContent = !name ? 'Pick a name to get on the board.' :
      d.rank ? 'You (' + name + ') are #' + d.rank + ' of ' + d.players + '.' : '';
  }
  function openBoard() {
    showBoard(null);
    (name ? send(true) : Promise.resolve(null)).then(function (d) { return d && d.ok ? d : load(); })
      .then(showBoard).catch(function () { showBoard({ ok: false }); });
  }
  $('lbClose').addEventListener('click', function () { $('lbDialog').close(); });
  $('lbRename').addEventListener('click', function () { $('lbDialog').close(); askName(); });

  var button = $('leaderboardButton');
  if (button) button.addEventListener('click', function () { if (name) openBoard(); else askName(); });

  setInterval(function () { send(false).catch(function () {}); }, SEND_EVERY * 1000);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) send(false).catch(function () {});
  });

  if (!name) setTimeout(askName, 400);
})();
