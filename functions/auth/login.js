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
  return new Response(null, { status: 302, headers: {
    Location: d.toString(),
    'Set-Cookie': `wd_cup_state=${state}; Path=/auth; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
  } });
}
