// Le capitaine modifie son roster depuis le site : vérifie la session et le format, puis transmet au bot
// via le webhook privé. Le bot retrouve l'équipe du capitaine et applique les mêmes règles que sur Discord
// (inscriptions ouvertes, Riot ID uniques dans le tournoi) ; le résultat revient dans /data/cup.json.
import { readSession, DISCORD_ID } from '../../../cup/lib/session.js';
const RID = /^.{2,16}#[A-Za-z0-9]{2,5}$/;
const out = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export async function onRequestPost({ request, env }) {
  const s = await readSession(request, env.SESSION_SECRET);
  if (!s) return out({ ok: false, error: 'Connecte-toi avec Discord.' }, 401);
  if (!env.CUP_WEBHOOK) return out({ ok: false, error: 'Service indisponible.' }, 503);
  let d;
  try { d = await request.json(); } catch { return out({ ok: false, error: 'Formulaire illisible.' }, 400); }
  const players = (Array.isArray(d.players) ? d.players : []).map((p) => String(p).trim()).filter(Boolean);
  const sub = String(d.sub || '').trim().slice(0, 40);
  if (players.length !== 5 || players.some((p) => !RID.test(p))) return out({ ok: false, error: 'Il faut 5 Riot ID au format Pseudo#TAG.' }, 400);
  if (sub && !RID.test(sub)) return out({ ok: false, error: 'Le remplaçant doit être au format Pseudo#TAG.' }, 400);
  const payload = { type: 'roster', uid: s.id, players, sub };
  const r = await fetch(env.CUP_WEBHOOK, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: `<@${DISCORD_ID}> ${JSON.stringify(payload)}`.slice(0, 2000),
      allowed_mentions: { users: [DISCORD_ID] }, username: 'Site tournoi' }),
  });
  if (!r.ok) return out({ ok: false, error: 'Envoi impossible, réessaie dans un instant.' }, 502);
  return out({ ok: true });
}
