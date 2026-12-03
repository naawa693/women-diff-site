// Inscription depuis le site : vérifie la session Discord, puis transmet au bot via le webhook privé (CUP_WEBHOOK).
// Le bot fait les vérifications finales (nom, tag, Riot ID uniques) et publie le résultat dans /data/cup.json.
import { readSession, DISCORD_ID } from '../../../cup/lib/session.js';
const RID = /^.{2,16}#[A-Za-z0-9]{2,5}$/;
const out = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export async function onRequestPost({ request, env }) {
  const s = await readSession(request, env.SESSION_SECRET);
  if (!s) return out({ ok: false, error: 'Connecte-toi avec Discord.' }, 401);
  if (!s.member) return out({ ok: false, error: 'Rejoins d\'abord le Discord du tournoi, puis reconnecte-toi.' }, 403);
  if (!env.CUP_WEBHOOK) return out({ ok: false, error: 'Inscriptions en ligne pas encore activées. Inscris-toi sur Discord.' }, 503);
  let d;
  try { d = await request.json(); } catch { return out({ ok: false, error: 'Formulaire illisible.' }, 400); }
  const name = String(d.name || '').trim().slice(0, 40), tag = String(d.tag || '').trim().toUpperCase().slice(0, 5);
  const players = (Array.isArray(d.players) ? d.players : []).map((p) => String(p).trim()).filter(Boolean);
  const sub = String(d.sub || '').trim().slice(0, 40), infos = String(d.infos || '').trim().slice(0, 500);
  if (name.length < 2 || tag.length < 2) return out({ ok: false, error: 'Nom (2 caractères min.) et tag (2 à 5) obligatoires.' }, 400);
  if (players.length !== 5 || players.some((p) => !RID.test(p))) return out({ ok: false, error: 'Il faut 5 Riot ID au format Pseudo#TAG.' }, 400);
  if (sub && !RID.test(sub)) return out({ ok: false, error: 'Le remplaçant doit être au format Pseudo#TAG.' }, 400);
  const cup = await env.ASSETS.fetch(new URL('/data/cup.json', request.url)).then((r) => r.json()).catch(() => null);
  if (cup && !cup.open) return out({ ok: false, error: 'Les inscriptions ne sont pas ouvertes.' }, 409);
  const payload = { type: 'register', uid: s.id, name, tag, players, sub, infos };
  const r = await fetch(env.CUP_WEBHOOK, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: `<@${DISCORD_ID}> ${JSON.stringify(payload)}`.slice(0, 2000),
      allowed_mentions: { users: [DISCORD_ID] }, username: 'Site tournoi' }),
  });
  if (!r.ok) return out({ ok: false, error: 'Envoi impossible, réessaie dans un instant.' }, 502);
  return out({ ok: true });
}
