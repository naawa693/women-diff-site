/* Women Diff Valorant Cup — données en direct (/data/cup.json) et session Discord (/api/cup/me) */
/* Taille d'affichage : au-delà de 1920 px de large (grand écran ou navigateur dézoomé), la page est agrandie
   d'autant pour garder les mêmes proportions ; le dézoom (Ctrl + molette, Ctrl + -) est bloqué. Le zoom avant reste possible. */
(function () {
  var root = document.documentElement;
  function fit() { var z = window.innerWidth / 1920; root.style.zoom = z > 1.02 ? Math.min(z, 3).toFixed(3) : ''; }
  fit(); window.addEventListener('resize', fit);
  window.addEventListener('wheel', function (e) { if ((e.ctrlKey || e.metaKey) && e.deltaY > 0) e.preventDefault(); }, { passive: false });
  window.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract' || e.code === 'Minus')) e.preventDefault();
  });
})();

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
      box.innerHTML = '<a class="me" href="/equipe">' + (me.avatar ? '<img src="' + esc(me.avatar) + '" alt="">' : '') +
        '<span>' + esc(me.name) + '</span></a>';
    } else {
      box.innerHTML = '<a class="btn btn-discord" href="/auth/login">' + DISCORD_SVG + 'Connexion</a>';
    }
  }

  function adminLink() {     // lien « Admin » dans le menu pour le staff du tournoi
    var me = window.CUP.me, c = window.CUP.data, box = $('auth');
    if (!me || !me.logged || !c || !box || document.getElementById('nav-admin')) return;
    if (!(c.staff || []).some(function (r) { return (me.roles || []).indexOf(r) >= 0; })) return;
    var a = document.createElement('a');
    a.id = 'nav-admin'; a.href = '/admin'; a.textContent = 'Admin'; a.className = 'nav-admin';
    if (location.pathname === '/admin') a.setAttribute('aria-current', 'page');
    box.parentNode.insertBefore(a, box);
  }

  function team(t, i) {
    return '<div class="team"><span class="badge">' + esc(t.tag) + '</span><div><b>' + esc(t.name) + '</b><small>#' + (i + 1) +
      (t.status === 'wait' ? ' · liste d\'attente' : '') + '</small></div></div>';
  }

  function render(c) {
    window.CUP.data = c;
    var paid = (c.teams || []).filter(function (t) { return t.status !== 'wait'; });
    if ($('n-teams')) $('n-teams').textContent = paid.length + ' / ' + (c.slots || 32);
    if ($('n-prize') && c.prize) { $('n-prize').textContent = c.prize.total + ' €'; $('n-split').textContent = '1er ' + c.prize.split[0] + ' € · 2e ' + c.prize.split[1] + ' € · 3e ' + c.prize.split[2] + ' €'; }
    if ($('n-state')) $('n-state').textContent = c.open ? ('Ouvertes jusqu\'au ' + (c.close || '')) : 'Fermées pour le moment';
    if ($('teams')) $('teams').innerHTML = paid.length ? paid.map(team).join('') : '<div class="empty" style="grid-column:1/-1">Aucune équipe inscrite pour l\'instant. Sois la première !</div>';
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
    var mvpHtml = c.mvp ? '<div class="mvp"><span class="medal" aria-hidden="true">🏅</span><div><p class="kick" style="margin:0 0 6px">MVP du tournoi</p><h3>' + esc(c.mvp.p) + '</h3><p class="muted" style="margin:4px 0 0">' + esc(c.mvp.team) + (c.mvp.agent ? ' · ' + esc(c.mvp.agent) : '') + '</p></div>' +
      '<div class="nums"><div><b>' + c.mvp.acs + '</b><span>ACS moyen</span></div><div><b>' + c.mvp.kd + '</b><span>K/D</span></div><div><b>' + c.mvp.k + '/' + c.mvp.d + '/' + c.mvp.a + '</b><span>K/D/A · ' + c.mvp.maps + ' maps</span></div></div></div>' : '';
    if ($('mvp')) $('mvp').innerHTML = mvpHtml;
    if ($('mvp-top')) { $('mvp-top').hidden = !c.mvp; $('mvp-top-in').innerHTML = mvpHtml; }
    if ($('lb')) $('lb').innerHTML = (c.stats || []).length ? '<div class="tbl"><table class="std"><thead><tr><th>#</th><th>Joueur</th><th>Équipe</th><th>Maps</th><th>K/D/A</th><th>K/D</th><th>ACS</th><th>Note</th></tr></thead><tbody>' +
      c.stats.map(function (x, i) { return '<tr class="' + (x.ok ? '' : 'muted') + '"><td class="rk">' + (i + 1) + '</td><td><b style="color:#fff">' + esc(x.p) + '</b>' + (x.agent ? ' <small class="muted">' + esc(x.agent) + '</small>' : '') + '</td><td>' + esc(x.tag || '–') + '</td><td>' + x.maps + '</td><td>' + x.k + '/' + x.d + '/' + x.a + '</td><td>' + x.kd + '</td><td>' + x.acs + '</td><td><b>' + x.note + '</b></td></tr>'; }).join('') +
      '</tbody></table></div>' : '<div class="empty">Les stats apparaissent dès les premiers matchs validés.</div>';
    if (c.discord) document.querySelectorAll('[data-discord]').forEach(function (a) { a.href = c.discord; });
    if ($('upd') && c.updated) $('upd').textContent = 'En direct · mis à jour à ' + new Date(c.updated * 1000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    adminLink();
    document.dispatchEvent(new CustomEvent('cup:data'));
  }

  function load() {
    return fetch('/data/cup.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (c) { if (c) render(c); }).catch(function () {});
  }

  document.querySelectorAll('.tabs button').forEach(function (b, _, all) {
    b.addEventListener('click', function () {
      all.forEach(function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); });
      document.querySelectorAll('[data-panel]').forEach(function (p) { p.hidden = p.getAttribute('data-panel') !== b.getAttribute('data-tab'); });
    });
  });
  countdown(); setInterval(countdown, 30000);
  fetch('/api/cup/me', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : { logged: false }; })
    .catch(function () { return { logged: false }; })
    .then(function (me) { window.CUP.me = me; header(me); adminLink(); document.dispatchEvent(new CustomEvent('cup:me')); });
  load(); setInterval(load, 30000);
})();
