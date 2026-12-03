/* Women Diff Valorant Cup — données en direct (/data/cup.json) et session Discord (/api/cup/me) */
(function () {
  var START = new Date('2027-05-08T10:30:00+02:00');
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var DISCORD_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.3 4.4A19.6 19.6 0 0 0 15.4 3l-.6 1.3a18 18 0 0 0-5.6 0L8.6 3a19.6 19.6 0 0 0-4.9 1.4C.6 9 0 13.6.3 18.1a19.8 19.8 0 0 0 6 3l1.3-2a12.8 12.8 0 0 1-2-1l.5-.4a14 14 0 0 0 11.8 0l.5.4a12.8 12.8 0 0 1-2 1l1.3 2a19.7 19.7 0 0 0 6-3c.5-5.2-.8-9.7-3.4-13.7ZM8.7 15.4c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4Zm6.6 0c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4Z"/></svg>';
  window.CUP = { data: null, me: null, esc: esc, svg: DISCORD_SVG };

  function countdown() {
    var el = $('cd'); if (!el) return;
    var d = START - new Date();
    if (d <= 0) { el.textContent = 'En cours'; return; }
    var j = Math.floor(d / 864e5), h = Math.floor(d % 864e5 / 36e5), m = Math.floor(d % 36e5 / 6e4);
    el.textContent = j + ' j ' + h + ' h ' + m + ' min';
  }

  function header(me) {
    var box = $('auth'); if (!box) return;
    if (me && me.logged) {
      box.innerHTML = '<a class="me" href="/equipe" title="Connecté : ' + esc(me.name) + '"' + (location.pathname === '/equipe' ? ' aria-current="page"' : '') + '>' +
        (me.avatar ? '<img src="' + esc(me.avatar) + '" alt="">' : '') + '<span>Mon équipe</span></a>';
    } else {
      box.innerHTML = '<a class="btn btn-discord" href="/auth/login">' + DISCORD_SVG + 'Connexion</a>';
    }
  }

  function adminLink(force) {     // lien « Admin » dans le menu pour le staff du tournoi
    var me = window.CUP.me, c = window.CUP.data, box = $('auth');
    if (!box) return;
    var isStaff = force !== undefined ? force : !!(me && me.logged && c && (c.staff || []).some(function (r) { return (me.roles || []).indexOf(r) >= 0; }));
    if (force === undefined && !(me && c)) return;
    var a = document.getElementById('nav-admin');
    if (!isStaff) { if (a) a.remove(); return; }
    if (a) return;
    a = document.createElement('a');
    a.id = 'nav-admin'; a.href = '/admin'; a.textContent = 'Admin'; a.className = 'nav-admin';
    if (location.pathname === '/admin') a.setAttribute('aria-current', 'page');
    box.parentNode.insertBefore(a, box);
  }
  // le bandeau s'affiche tout de suite comme à la page précédente (connexion et rôle gardés en mémoire)
  function remember() {
    try {
      var me = window.CUP.me, c = window.CUP.data;
      localStorage.setItem('wdcup_nav', JSON.stringify({ me: me && me.logged ? { logged: true, name: me.name, avatar: me.avatar } : { logged: false },
        staff: !!document.getElementById('nav-admin') || !!(me && c && (c.staff || []).some(function (r) { return (me.roles || []).indexOf(r) >= 0; })) }));
    } catch (e) {}
  }
  try { var NAV0 = JSON.parse(localStorage.getItem('wdcup_nav') || 'null'); if (NAV0) { header(NAV0.me); adminLink(NAV0.staff); } } catch (e) {}

  function team(t, i) {
    return '<div class="team"><span class="badge">' + esc(t.tag) + '</span><div><b>' + esc(t.name) + '</b><small>#' + (i + 1) +
      (t.status === 'wait' ? ' · liste d\'attente' : '') + '</small></div></div>';
  }
  function teamFull(t, i) {
    return '<article class="tcard" data-q="' + esc((t.name + ' ' + t.tag + ' ' + (t.players || []).join(' ') + ' ' + (t.sub || '')).toLowerCase()) + '">' +
      '<div class="thead"><span class="badge">' + esc(t.tag) + '</span><div><h3>' + esc(t.name) + '</h3><small class="muted">Équipe #' + (i + 1) + '</small></div></div>' +
      '<ul class="plist">' + (t.players || []).map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') +
      (t.sub ? '<li class="muted">' + esc(t.sub) + ' <small>(remplaçant)</small></li>' : '') + '</ul></article>';
  }
  function filterTeams() {
    var q = ($('tsearch') || {}).value; q = (q || '').trim().toLowerCase();
    document.querySelectorAll('.tcard').forEach(function (c) { c.hidden = q && c.getAttribute('data-q').indexOf(q) < 0; });
  }
  // matchs : à venir / résultats
  function mrow(m) {
    var done = !!m.score, sc = done ? m.score.split('-') : null;
    return '<div class="mrow' + (done ? ' done' : '') + '"><span class="mround">' + esc(m.round || '') + (m.format ? ' · ' + esc(m.format) : '') + '</span>' +
      '<span class="mteam' + (done && +sc[0] > +sc[1] ? ' win' : '') + '">' + esc(m.a) + '</span>' +
      '<span class="mscore">' + (done ? esc(sc[0]) + ' – ' + esc(sc[1]) : 'vs') + '</span>' +
      '<span class="mteam b' + (done && +sc[1] > +sc[0] ? ' win' : '') + '">' + esc(m.b) + '</span>' +
      '<span class="mtime">' + (done ? (m.maps ? esc(m.maps.join(', ')) : 'Terminé') : esc(m.time || 'à venir')) + '</span></div>';
  }
  function dayOf(m) {
    if (!m.iso) return 'Horaire à venir';
    var d = new Date(m.iso + ':00');
    return ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'][d.getDay()] + ' ' + d.getDate() + ' mai';
  }

  function render(c) {
    window.CUP.data = c;
    var paid = (c.teams || []).filter(function (t) { return t.status !== 'wait'; });
    if ($('n-teams')) $('n-teams').textContent = paid.length + ' / ' + (c.slots || 32);
    if ($('n-prize') && c.prize) { $('n-prize').textContent = c.prize.total + ' €'; $('n-split').textContent = '1er ' + c.prize.split[0] + ' € · 2e ' + c.prize.split[1] + ' € · 3e ' + c.prize.split[2] + ' €'; }
    if ($('n-state')) $('n-state').textContent = c.open ? ('Ouvertes jusqu\'au ' + (c.close || '')) : 'Fermées pour le moment';
    var tb = $('teams');
    if (tb) {
      var lim = +tb.getAttribute('data-limit') || 0, list = lim ? paid.slice(0, lim) : paid;
      tb.innerHTML = paid.length ? list.map(tb.getAttribute('data-full') ? teamFull : team).join('') :
        '<div class="empty" style="grid-column:1/-1">Aucune équipe inscrite pour l\'instant. Inscris la tienne !</div>';
      if ($('tsearch')) { $('tsearch').oninput = filterTeams; filterTeams(); }
    }
    if ($('teams-sub')) $('teams-sub').textContent = paid.length + ' équipe' + (paid.length > 1 ? 's' : '') + ' sur ' + (c.slots || 32) + ' · inscription validée après paiement.';
    var ms = c.matches || [];
    if ($('upnext')) {
      var up = ms.filter(function (m) { return !m.score; }).slice(0, 6), last = ms.filter(function (m) { return m.score; }).slice(-4).reverse();
      $('upnext').innerHTML = (up.length || last.length) ?
        (up.length ? '<h3 class="sub">Prochains matchs</h3><div class="mlist">' + up.map(mrow).join('') + '</div>' : '') +
        (last.length ? '<h3 class="sub">Derniers résultats</h3><div class="mlist">' + last.map(mrow).join('') + '</div>' : '') :
        '<div class="empty">Le planning des matchs est publié après la clôture des inscriptions et le tirage des poules.</div>';
    }
    if ($('matchlist')) {
      var days = {};
      ms.forEach(function (m) { var k = dayOf(m); (days[k] = days[k] || []).push(m); });
      $('matchlist').innerHTML = Object.keys(days).map(function (k) {
        return '<h3 class="sub">' + esc(k) + '</h3><div class="mlist">' + days[k].map(mrow).join('') + '</div>';
      }).join('') || '<div class="empty">Les matchs apparaissent ici après le tirage des poules.</div>';
    }
    if ($('wait')) $('wait').textContent = c.waitlist ? 'Liste d\'attente : ' + c.waitlist + ' équipe(s)' : '';
    if ($('groups')) $('groups').innerHTML = (c.groups || []).map(function (g) {
      return '<div class="card"><h3 style="font-size:18px;margin-bottom:10px">Poule ' + esc(g.name) + '</h3><table class="std"><thead><tr><th>Équipe</th><th>V</th><th>D</th><th>+/-</th><th>Pts</th></tr></thead><tbody>' +
        (g.rows || []).map(function (r, i) { return '<tr class="' + (i < 2 ? 'q' : '') + '"><td>' + esc(r.name) + '</td><td>' + r.w + '</td><td>' + r.l + '</td><td>' + r.diff + '</td><td><b>' + r.pts + '</b></td></tr>'; }).join('') +
        '</tbody></table></div>';
    }).join('') || '<div class="empty" style="grid-column:1/-1">Tirage des poules après la clôture des inscriptions.</div>';
    if ($('bracket')) $('bracket').innerHTML = (c.bracket || []).map(function (rd) {
      return '<div class="round"><h3>' + esc(rd.name) + '</h3>' + (rd.matches || []).map(function (m) {
        function row(t) { var cls = m.winner ? (m.winner === t.name ? 'w' : 'l') : ''; return '<div class="r ' + cls + '"><span>' + esc(t.name || 'À définir') + '</span><b>' + (t.score == null ? '' : t.score) + '</b></div>'; }
        return '<div class="match">' + row(m.a || {}) + row(m.b || {}) + (m.time ? '<div class="t">' + esc(m.time) + '</div>' : '') + '</div>';
      }).join('') + '</div>';
    }).join('') || '<div class="empty" style="width:100%">Le bracket s\'affiche à la fin des poules.</div>';
    var mvpHtml = c.mvp ? '<div class="mvp"><span class="medal" aria-hidden="true">🏅</span><div><p class="kick" style="margin:0 0 6px">MVP du tournoi</p><h2 class="mvp-name">' + esc(c.mvp.p) + '</h2><p class="muted" style="margin:4px 0 0">' + esc(c.mvp.team) + (c.mvp.agent ? ' · ' + esc(c.mvp.agent) : '') + '</p></div>' +
      '<div class="nums"><div><b>' + c.mvp.acs + '</b><span>Score moyen</span></div><div><b>' + c.mvp.kd + '</b><span>K/D</span></div><div><b>' + c.mvp.k + '/' + c.mvp.d + '/' + c.mvp.a + '</b><span>K/D/A · ' + c.mvp.maps + ' maps</span></div></div></div>' : '';
    if ($('mvp')) $('mvp').innerHTML = mvpHtml;
    if ($('mvp-top')) { $('mvp-top').hidden = !c.mvp; $('mvp-top-in').innerHTML = mvpHtml; }
    if ($('lb')) $('lb').innerHTML = (c.stats || []).length ? '<div class="tbl"><table class="std"><thead><tr><th>#</th><th>Joueur</th><th>Équipe</th><th>Maps</th><th>K/D/A</th><th>K/D</th><th>Score</th><th>Note</th></tr></thead><tbody>' +
      c.stats.map(function (x, i) { return '<tr class="' + (x.ok ? '' : 'muted') + '"><td class="rk">' + (i + 1) + '</td><td><b style="color:#fff">' + esc(x.p) + '</b>' + (x.agent ? ' <small class="muted">' + esc(x.agent) + '</small>' : '') + '</td><td>' + esc(x.tag || '–') + '</td><td>' + x.maps + '</td><td>' + x.k + '/' + x.d + '/' + x.a + '</td><td>' + x.kd + '</td><td>' + x.acs + '</td><td><b>' + x.note + '</b></td></tr>'; }).join('') +
      '</tbody></table></div>' : '<div class="empty">Les stats apparaissent dès les premiers matchs validés.</div>';
    if (c.discord) document.querySelectorAll('[data-discord]').forEach(function (a) { a.href = c.discord; });
    if ($('upd') && c.updated) $('upd').textContent = 'En direct · mis à jour à ' + new Date(c.updated * 1000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    adminLink(); remember();
    document.dispatchEvent(new CustomEvent('cup:data'));
  }

  var lastRaw = '';
  function load() {      // revalidation légère (/data/* en no-cache : 304 si rien n'a changé) ; pas de re-rendu si identique
    return fetch('/data/cup.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.text() : null; })
      .then(function (t) { if (!t || t === lastRaw) return; lastRaw = t; render(JSON.parse(t)); }).catch(function () {});
  }

  var burger = document.querySelector('.burger');
  if (burger) burger.addEventListener('click', function () {
    var open = document.querySelector('.top').classList.toggle('open');
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  document.querySelectorAll('.tabs button[data-tab]').forEach(function (b) {
    b.addEventListener('click', function () {
      b.parentNode.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); });
      document.querySelectorAll('[data-panel]').forEach(function (p) { p.hidden = p.getAttribute('data-panel') !== b.getAttribute('data-tab'); });
    });
  });
  countdown(); setInterval(countdown, 30000);
  fetch('/api/cup/me', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : { logged: false }; })
    .catch(function () { return { logged: false }; })
    .then(function (me) { window.CUP.me = me; header(me); adminLink(); remember(); document.dispatchEvent(new CustomEvent('cup:me')); });
  load();
  setInterval(function () { if (!document.hidden) load(); }, 30000);           // en pause quand l'onglet est caché
  document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
})();
