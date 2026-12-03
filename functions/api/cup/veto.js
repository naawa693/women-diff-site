// Veto des maps en direct entre les deux capitaines (base Cloudflare D1 « CUP_DB »).
// Règlement 8.2 / 8.3 :
//  BO1 : bans alternés en commençant par l'équipe A jusqu'à une map ; l'équipe B choisit son côté.
//  BO3 (pool de 7) : A ban, B ban, A pick (B côté), B pick (A côté), A ban, B ban, map restante = décisive (côté tiré au sort).
// Ouverture : quand les deux équipes ont un résultat enregistré pour leur match précédent (premier match de la journée :
// 12 min avant l'heure). Les deux capitaines cliquent « prêt » ; à défaut, il démarre tout seul 5 min après l'ouverture. 45 s par choix : passé ce délai, le choix est fait au hasard (fin avant le match).
// Le résultat est envoyé au bot via le webhook.
import { readSession, DISCORD_ID } from '../../../cup/lib/session.js';
const TURN = 45, OPEN_BEFORE = 720, AUTO_AFTER = 300;
const out = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const now = () => Math.floor(Date.now() / 1000);
const pickRandom = (a) => a[Math.floor(Math.random() * a.length)];

async function capOf(id) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`wdcup:${id}`));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
}

function parisEpoch(iso) {        // « 2027-05-08T13:00 » à l'heure de Paris -> timestamp
  if (!iso || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(iso)) return null;
  const asUtc = Date.parse(iso + ':00Z') / 1000;
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hourCycle: 'h23', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(asUtc * 1000));
  const g = (t) => f.find((x) => x.type === t).value;
  const shown = Date.parse(`${g('year')}-${g('month')}-${g('day')}T${g('hour')}:${g('minute')}:00Z`) / 1000;
  return asUtc - (shown - asUtc);
}

function sequence(format, n) {
  if (format === 'BO3') {
    return [['A', 'ban'], ['B', 'ban'], ['A', 'pick'], ['B', 'side'], ['B', 'pick'], ['A', 'side'], ['A', 'ban'], ['B', 'ban']]
      .map(([team, type]) => ({ team, type }));
  }
  const s = [];
  for (let i = 0; i < n - 1; i++) s.push({ team: i % 2 ? 'B' : 'A', type: 'ban' });
  s.push({ team: 'B', type: 'side' });
  return s;
}

const used = (st) => st.steps.filter((x) => x.map && x.type !== 'side').map((x) => x.map);
const free = (st) => st.pool.filter((m) => !used(st).includes(m));

function sideMap(st) {        // map sur laquelle se joue le choix de côté en cours
  if (st.format === 'BO3') return [...st.steps].reverse().find((x) => x.type === 'pick').map;
  return free(st)[0];
}

function apply(st, act, auto) {
  const step = st.seq[st.steps.length];
  if (step.type === 'side') {
    const side = act.side === 'def' ? 'def' : 'atk';
    st.steps.push({ team: step.team, type: 'side', map: sideMap(st), side, auto: !!auto });
  } else {
    st.steps.push({ team: step.team, type: step.type, map: act.map, auto: !!auto });
  }
  st.turnAt = now();
  if (st.steps.length === st.seq.length) finish(st);
}

function finish(st) {
  const other = (t) => (t === 'A' ? 'B' : 'A');
  const atkOf = (map) => {
    const s = st.steps.find((x) => x.type === 'side' && x.map === map);
    return s ? (s.side === 'atk' ? s.team : other(s.team)) : null;
  };
  if (st.format === 'BO3') {
    const picks = st.steps.filter((x) => x.type === 'pick');
    const decider = free(st)[0];
    st.result = [...picks.map((p) => ({ map: p.map, by: p.team, atk: atkOf(p.map) })),
      { map: decider, by: 'decider', atk: pickRandom(['A', 'B']) }];
  } else {
    const m = free(st)[0];
    st.result = [{ map: m, by: 'last', atk: atkOf(m) }];
  }
  st.done = true;
}

function timeouts(st) {
  if (!st.started || st.done) return false;
  let changed = false;
  while (!st.done && now() > st.turnAt + TURN) {
    const step = st.seq[st.steps.length];
    const at = st.turnAt + TURN;
    apply(st, step.type === 'side' ? { side: pickRandom(['atk', 'def']) } : { map: pickRandom(free(st)) }, true);
    st.turnAt = at;
    changed = true;
  }
  return changed;
}

async function context(request, env, mid) {
  const cup = await env.ASSETS.fetch(new URL('/data/cup.json', request.url)).then((r) => r.json()).catch(() => null);
  if (!cup) return { error: 'Données du tournoi indisponibles.' };
  const m = ((cup.adm || {}).matches || []).find((x) => x.id === mid);
  if (!m || !m.a || !m.b) return { error: 'Match introuvable ou équipes pas encore connues.' };
  const team = (id) => (cup.teams || []).find((t) => t.id === id) || {};
  const pool = ((cup.adm || {}).pool || []).slice();
  const all = (cup.adm || {}).matches || [];
  const t0 = parisEpoch(m.time);
  let openAt = t0 ? t0 - OPEN_BEFORE : null, waiting = null;
  if (m.time) {
    const opens = [];
    for (const tid of [m.a, m.b]) {
      const prev = all.filter((x) => x.id !== m.id && (x.a === tid || x.b === tid) && (x.time || '') < m.time);
      const missing = prev.find((x) => x.sa === null || x.sa === undefined || x.sb === null || x.sb === undefined);
      if (missing) { waiting = missing; break; }
      const done = prev.map((x) => x.done_at).filter(Boolean);
      opens.push(done.length ? Math.max(...done) : t0 - OPEN_BEFORE);
    }
    openAt = waiting ? null : Math.max(...opens);
  }
  const team2 = (id) => ((cup.teams || []).find((t) => t.id === id) || {}).name || '?';
  return { cup, m, A: team(m.a), B: team(m.b), pool, openAt, closed: !!waiting,
    waitingFor: waiting ? team2(waiting.a) + ' vs ' + team2(waiting.b) : null };
}

async function load(env, mid) {
  await env.CUP_DB.prepare('CREATE TABLE IF NOT EXISTS veto (match TEXT PRIMARY KEY, state TEXT, v INTEGER)').run();
  const r = await env.CUP_DB.prepare('SELECT state, v FROM veto WHERE match = ?').bind(mid).first();
  return r ? { st: JSON.parse(r.state), v: r.v } : null;
}

async function save(env, mid, st, v) {
  if (v === null) {
    const r = await env.CUP_DB.prepare('INSERT OR IGNORE INTO veto (match, state, v) VALUES (?, ?, 1)').bind(mid, JSON.stringify(st)).run();
    return r.meta.changes === 1;
  }
  const r = await env.CUP_DB.prepare('UPDATE veto SET state = ?, v = v + 1 WHERE match = ? AND v = ?').bind(JSON.stringify(st), mid, v).run();
  return r.meta.changes === 1;
}

async function notifyBot(env, st) {
  if (!env.CUP_WEBHOOK) return;
  const fd = new FormData();
  fd.append('payload_json', JSON.stringify({ content: `<@${DISCORD_ID}> wdcup-admin`, username: 'Site tournoi',
    allowed_mentions: { users: [DISCORD_ID] } }));
  fd.append('files[0]', new Blob([JSON.stringify({ type: 'veto', uid: 0, match: st.match, steps: st.steps, result: st.result })],
    { type: 'application/json' }), 'veto.json');
  await fetch(env.CUP_WEBHOOK, { method: 'POST', body: fd }).catch(() => {});
}

function view(st, ctx, you) {
  return { ok: true, you, now: now(), turn: TURN, match: { id: st.match, format: st.format, round: ctx.m.phase === 'group' ? 'Poule ' + ctx.m.stage : ctx.m.stage, time: ctx.m.time },
    A: { name: ctx.A.name, tag: ctx.A.tag }, B: { name: ctx.B.name, tag: ctx.B.tag },
    openAt: ctx.openAt, autoAt: ctx.openAt ? ctx.openAt + AUTO_AFTER : null, closed: ctx.closed, waitingFor: ctx.waitingFor,
    pool: st.pool, seq: st.seq, steps: st.steps, ready: st.ready, started: st.started, turnAt: st.turnAt, done: st.done, result: st.result || null,
    sideMap: !st.done && st.started && st.seq[st.steps.length].type === 'side' ? sideMap(st) : null };
}

async function handle(request, env, mid, act) {
  if (!env.CUP_DB) return out({ ok: false, error: 'Veto pas encore activé (base CUP_DB à relier dans Cloudflare).' }, 503);
  const ctx = await context(request, env, mid);
  if (ctx.error) return out({ ok: false, error: ctx.error }, 404);
  const s = await readSession(request, env.SESSION_SECRET);
  let you = null;
  if (s) {
    const cap = await capOf(s.id);
    if (cap === ctx.A.cap) you = 'A';
    else if (cap === ctx.B.cap) you = 'B';
    else if ((ctx.cup.staff || []).some((r) => (s.roles || []).includes(r))) you = 'staff';
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await load(env, mid);
    let st = row && row.st, v = row ? row.v : null, changed = false;
    if (!st) {
      const fmt = ctx.m.format === 'BO3' ? 'BO3' : 'BO1';
      if (ctx.pool.length < 2 || (fmt === 'BO3' && ctx.pool.length !== 7)) {
        return out({ ok: false, error: fmt === 'BO3' ? 'Le pool de maps doit contenir 7 maps (interface admin).' : 'Le pool de maps n\'est pas encore défini (interface admin).' }, 409);
      }
      st = { match: mid, format: fmt, pool: ctx.pool, seq: sequence(fmt, ctx.pool.length), steps: [], ready: { A: false, B: false },
        started: null, turnAt: null, done: false, notified: false };
      changed = true;
    }
    if (!st.started && !ctx.closed && ctx.openAt && now() >= ctx.openAt + AUTO_AFTER && !st.done) {   // capitaine absent : départ automatique
      st.started = ctx.openAt + AUTO_AFTER; st.turnAt = st.started; changed = true;
    }
    if (timeouts(st)) changed = true;
    let err = null;
    if (act) {
      const step = !st.done && st.started ? st.seq[st.steps.length] : null;
      if (act.action === 'ready' && (ctx.closed || (ctx.openAt && now() < ctx.openAt))) err = ctx.closed ? 'Le veto ouvre quand le résultat du match précédent est enregistré.' : 'Le veto n\'est pas encore ouvert.';
      else if (act.action === 'ready' && (you === 'A' || you === 'B') && !st.started) { st.ready[you] = true; changed = true; }
      else if (act.action === 'start' && you === 'staff' && !st.started) { st.ready = { A: true, B: true }; changed = true; }
      else if (act.action === 'reset' && you === 'staff') {
        st = { ...st, steps: [], ready: { A: false, B: false }, started: null, turnAt: null, done: false, result: null, notified: false };
        changed = true;
      } else if (['ban', 'pick', 'side'].includes(act.action)) {
        if (!step) err = 'Ce n\'est pas le moment.';
        else if (you !== step.team && you !== 'staff') err = 'Ce n\'est pas ton tour.';
        else if (act.action !== step.type) err = 'Action attendue : ' + step.type + '.';
        else if (step.type !== 'side' && !free(st).includes(act.map)) err = 'Map indisponible.';
        else { apply(st, act, false); changed = true; }
      } else err = 'Action refusée.';
      if (st.ready.A && st.ready.B && !st.started) { st.started = now(); st.turnAt = now(); changed = true; }
    }
    let notify = false;
    if (st.done && !st.notified) { st.notified = true; notify = true; changed = true; }
    if (changed && !(await save(env, mid, st, v))) continue;      // quelqu'un a joué en même temps : on recharge
    if (notify) await notifyBot(env, st);
    if (err) return out({ ...view(st, ctx, you), ok: false, error: err }, 409);
    return out(view(st, ctx, you));
  }
  return out({ ok: false, error: 'Trop d\'actions simultanées, réessaie.' }, 409);
}

export async function onRequestGet({ request, env }) {
  const mid = new URL(request.url).searchParams.get('m') || '';
  return handle(request, env, mid, null);
}

export async function onRequestPost({ request, env }) {
  let d;
  try { d = await request.json(); } catch { return out({ ok: false, error: 'Requête illisible.' }, 400); }
  return handle(request, env, String(d.m || ''), d);
}
