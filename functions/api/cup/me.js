// Qui est connecté ? (lu depuis le cookie signé ; jamais de jeton Discord côté navigateur)
import { readSession } from '../../../cup/lib/session.js';
async function cap(id) {   // même empreinte que le bot (cup.json → "cap") pour retrouver l'équipe du capitaine
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`wdcup:${id}`));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
}
export async function onRequest({ request, env }) {
  const s = await readSession(request, env.SESSION_SECRET);
  const body = s ? { logged: true, name: s.name, avatar: s.avatar, member: s.member, roles: s.roles,
    cap: await cap(s.id), since: s.exp - 7 * 86400 } : { logged: false };
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}
