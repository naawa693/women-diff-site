// Adresses du site :
//  - womendiff.fr : site principal (www et women-diff.pages.dev y sont redirigés)
//  - tournois.womendiff.fr : plateforme du tournoi (fichiers du dossier /cup, connexion Discord)
//  - tournois.womendiff.fr/admin : interface admin du tournoi, servie seulement aux comptes staff
import { readSession } from '../cup/lib/session.js';
const MAIN = 'womendiff.fr';
const CUP = 'tournois.womendiff.fr';
const CUP_PAGES = { '/': '/cup/', '/equipes': '/cup/equipes', '/competition': '/cup/competition', '/programme': '/cup/programme',
  '/stats': '/cup/stats', '/equipe': '/cup/equipe', '/reglement': '/cup/reglement', '/inscription': '/cup/inscription', '/veto': '/cup/veto' };

async function isStaff(request, env) {
  const s = await readSession(request, env.SESSION_SECRET);
  if (!s) return null;
  const cup = await env.ASSETS.fetch(new URL('/data/cup.json', request.url)).then((r) => r.json()).catch(() => null);
  return ((cup && cup.staff) || []).some((r) => (s.roles || []).includes(r)) ? s : false;
}

// Accès restreint (site en préparation) : variable Cloudflare CUP_ALLOW_IPS = liste d'IP séparées par des virgules.
// Une entrée qui finit par * autorise un préfixe (utile en IPv6, ex. 2a01:e0a:12:3456:*). Variable vide ou absente = site ouvert à tous.
function allowed(request, env) {
  const list = String(env.CUP_ALLOW_IPS || '').split(',').map((x) => x.trim()).filter(Boolean);
  if (!list.length) return true;
  const ip = request.headers.get('CF-Connecting-IP') || '';
  return list.some((a) => (a.endsWith('*') ? ip.startsWith(a.slice(0, -1)) : ip === a));
}
const SOON = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Women Diff Valorant Cup · bientôt</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#06040B;color:#F4EEFC;font:16px/1.6 system-ui,sans-serif;text-align:center;padding:24px}
h1{font-size:clamp(30px,6vw,52px);margin:16px 0 8px}h1 span{color:#E13CF0}p{color:#B4A6C8;margin:0}img{width:120px}</style></head>
<body><div><img src="/images/logo.webp" alt=""><h1>Women Diff <span>Valorant Cup</span></h1><p>Le site du tournoi ouvre très bientôt. Rendez-vous sur womendiff.fr en attendant.</p></div></body></html>`;

export async function onRequest({ request, next, env }) {
  const url = new URL(request.url);
  const host = url.hostname;
  if ((host === CUP || url.pathname.startsWith('/cup/')) && !allowed(request, env) && !url.pathname.startsWith('/images/')) {
    return new Response(SOON, { status: 403, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  // la page admin n'est jamais servie directement
  if (/^\/cup\/(admin|staff)(\.html)?\/?$/.test(url.pathname)) return new Response('Not found', { status: 404 });
  if (host === 'www.womendiff.fr' || host === 'women-diff.pages.dev') {
    url.hostname = MAIN;
    url.protocol = 'https:';
    return Response.redirect(url.toString(), 301);
  }
  // l'ancienne page /tournoi renvoie vers la plateforme du tournoi
  if (host === MAIN && (url.pathname === '/tournoi' || url.pathname === '/tournoi.html')) {
    return Response.redirect(`https://${CUP}/`, 301);
  }
  if (host === CUP) {
    const p = url.pathname.replace(/\/$/, '') || '/';
    if (p === '/admin' || p === '/staff') {
      const s = await isStaff(request, env);
      if (s === null) return Response.redirect(`https://${CUP}/auth/login?next=/admin`, 302);
      if (!s) return Response.redirect(`https://${CUP}/equipe?erreur=staff`, 302);
      const r = await env.ASSETS.fetch(new URL('/cup/admin', url.origin));
      const h = new Headers(r.headers);
      h.set('Cache-Control', 'no-store');
      h.set('X-Robots-Tag', 'noindex');
      return new Response(r.body, { status: r.status, headers: h });
    }
    if (p.startsWith('/auth/') || p.startsWith('/api/') || p.startsWith('/cup/') || p.startsWith('/data/')
        || p.startsWith('/images/') || p.startsWith('/assets/') || p === '/favicon.ico') {
      return next();
    }
    const target = CUP_PAGES[p];
    if (target) return env.ASSETS.fetch(new URL(target, url.origin));
    return Response.redirect(`https://${CUP}/`, 302);
  }
  return next();
}
