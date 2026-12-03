// Détail des inscriptions pour l'interface admin : déchiffre data/cup-staff.enc (clé tirée du jeton du webhook)
// et ne le renvoie qu'aux comptes staff du tournoi.
import { readSession } from '../../../cup/lib/session.js';
const out = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function onRequestGet({ request, env }) {
  const s = await readSession(request, env.SESSION_SECRET);
  if (!s) return out({ ok: false, error: 'Connecte-toi avec Discord.' }, 401);
  const cup = await env.ASSETS.fetch(new URL('/data/cup.json', request.url)).then((r) => r.json()).catch(() => null);
  const roles = s.roles || [];
  if (!((cup && cup.staff) || []).some((r) => roles.includes(r))) return out({ ok: false, error: 'Réservé au staff.' }, 403);
  const canManage = ((cup && cup.admins) || []).some((r) => roles.includes(r));
  const enc = await env.ASSETS.fetch(new URL('/data/cup-staff.enc?t=' + Date.now(), request.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!enc || !env.CUP_WEBHOOK) return out({ ok: true, canManage, data: null });
  try {
    const token = env.CUP_WEBHOOK.replace(/\/+$/, '').split('/').pop();
    const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('wdcup-staff:' + token));
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(enc.iv) }, key, b64(enc.data));
    return out({ ok: true, canManage, data: JSON.parse(new TextDecoder().decode(plain)) });
  } catch {
    return out({ ok: true, canManage, data: null, error: 'Données illisibles (clé différente du webhook).' });
  }
}
