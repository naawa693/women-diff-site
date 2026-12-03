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

export async function onRequest({ request, next, env }) {
  const url = new URL(request.url);
  const host = url.hostname;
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
