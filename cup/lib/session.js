// Session signée (cookie wd_cup) : {id, name, avatar, roles, exp} + signature HMAC-SHA256 (SESSION_SECRET).
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function key(secret) {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
export async function signSession(data, secret) {
  const body = b64u(enc.encode(JSON.stringify(data)));
  const sig = b64u(await crypto.subtle.sign('HMAC', await key(secret), enc.encode(body)));
  return `${body}.${sig}`;
}
export async function readSession(request, secret) {
  const m = (request.headers.get('Cookie') || '').match(/(?:^|;\s*)wd_cup=([^;]+)/);
  if (!m || !secret) return null;
  const [body, sig] = m[1].split('.');
  if (!body || !sig) return null;
  const ok = await crypto.subtle.verify('HMAC', await key(secret), fromB64u(sig), enc.encode(body));
  if (!ok) return null;
  const data = JSON.parse(new TextDecoder().decode(fromB64u(body)));
  return data.exp > Date.now() / 1000 ? data : null;
}
export const DISCORD_ID = '1568183059784667237';     // application Discord du bot Women Diff
export const COMMU_GUILD = '1577018013872292053';    // Discord communautaire (tournoi)
