import { signSession, DISCORD_ID, COMMU_GUILD } from '../../cup/lib/session.js';
const back = (origin, err) => Response.redirect(`${origin}/equipe${err ? `?erreur=${err}` : ''}`, 302);

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const saved = ((request.headers.get('Cookie') || '').match(/(?:^|;\s*)wd_cup_state=([^;]+)/) || [])[1];
  if (!code || !state || state !== saved) return back(url.origin, 'connexion');
  if (!env.DISCORD_CLIENT_SECRET || !env.SESSION_SECRET) return back(url.origin, 'config');
  const tok = await fetch('https://discord.com/api/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.DISCORD_CLIENT_ID || DISCORD_ID, client_secret: env.DISCORD_CLIENT_SECRET,
      grant_type: 'authorization_code', code, redirect_uri: `${url.origin}/auth/callback`,
    }),
  }).then((r) => r.json());
  if (!tok.access_token) return back(url.origin, 'connexion');
  const auth = { Authorization: `Bearer ${tok.access_token}` };
  const user = await fetch('https://discord.com/api/users/@me', { headers: auth }).then((r) => r.json());
  const member = await fetch(`https://discord.com/api/users/@me/guilds/${COMMU_GUILD}/member`, { headers: auth })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const session = {
    id: user.id, name: (member && member.nick) || user.global_name || user.username,
    avatar: user.avatar ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128` : null,
    member: !!member, roles: (member && member.roles) || [], exp: Math.floor(Date.now() / 1000) + 7 * 86400,
  };
  const cookie = await signSession(session, env.SESSION_SECRET);
  const next = ((request.headers.get('Cookie') || '').match(/(?:^|;\s*)wd_cup_next=(\/[a-z]{1,20})/) || [])[1] || '/equipe';
  const headers = new Headers({ Location: `${url.origin}${next}` });
  headers.append('Set-Cookie', `wd_cup=${cookie}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${7 * 86400}`);
  headers.append('Set-Cookie', 'wd_cup_state=; Path=/auth; Max-Age=0');
  headers.append('Set-Cookie', 'wd_cup_next=; Path=/auth; Max-Age=0');
  return new Response(null, { status: 302, headers });
}
