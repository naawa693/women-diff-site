// Planning du tournoi saisi par le staff : vérifie la session Discord et le rôle (CEO, Manager ou Arbitre),
// puis transmet l'état complet au bot (pièce jointe JSON via le webhook privé). Le bot revérifie le rôle.
import { readSession, DISCORD_ID } from '../../../cup/lib/session.js';
const out = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export async function onRequestPost({ request, env }) {
  const s = await readSession(request, env.SESSION_SECRET);
  if (!s) return out({ ok: false, error: 'Connecte-toi avec Discord.' }, 401);
  const cup = await env.ASSETS.fetch(new URL('/data/cup.json', request.url)).then((r) => r.json()).catch(() => null);
  const staff = (cup && cup.staff) || [];
  if (!(s.roles || []).some((r) => staff.includes(r))) return out({ ok: false, error: 'Réservé au staff et aux arbitres.' }, 403);
  if (!env.CUP_WEBHOOK) return out({ ok: false, error: 'Webhook non configuré.' }, 503);
  let d;
  try { d = await request.json(); } catch { return out({ ok: false, error: 'Données illisibles.' }, 400); }
  const body = JSON.stringify({ type: 'admin', uid: s.id, groups: d.groups || [], matches: d.matches || [] });
  if (body.length > 200000) return out({ ok: false, error: 'Trop de données.' }, 413);
  const fd = new FormData();
  fd.append('payload_json', JSON.stringify({ content: `<@${DISCORD_ID}> wdcup-admin`, username: 'Site tournoi',
    allowed_mentions: { users: [DISCORD_ID] } }));
  fd.append('files[0]', new Blob([body], { type: 'application/json' }), 'planning.json');
  const r = await fetch(env.CUP_WEBHOOK, { method: 'POST', body: fd });
  if (!r.ok) return out({ ok: false, error: 'Envoi au bot impossible, réessaie.' }, 502);
  return out({ ok: true });
}
