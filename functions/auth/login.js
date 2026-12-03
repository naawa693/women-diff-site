// Connexion avec Discord. Variables Cloudflare : DISCORD_CLIENT_SECRET, SESSION_SECRET.
import { DISCORD_ID } from '../../cup/lib/session.js';
export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const state = crypto.randomUUID();
  const d = new URL('https://discord.com/oauth2/authorize');
  d.searchParams.set('client_id', env.DISCORD_CLIENT_ID || DISCORD_ID);
  d.searchParams.set('response_type', 'code');
  d.searchParams.set('redirect_uri', `${url.origin}/auth/callback`);
  d.searchParams.set('scope', 'identify guilds.members.read');
  d.searchParams.set('state', state);
  d.searchParams.set('prompt', 'none');
  const next = url.searchParams.get('next') || '';
  const h = new Headers({ Location: d.toString() });
  h.append('Set-Cookie', `wd_cup_state=${state}; Path=/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
  if (/^\/[a-z]{1,20}$/.test(next)) h.append('Set-Cookie', `wd_cup_next=${next}; Path=/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
  return new Response(null, { status: 302, headers: h });
}
