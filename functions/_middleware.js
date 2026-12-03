// Adresses du site :
//  - womendiff.fr : site principal (www et women-diff.pages.dev y sont redirigés)
//  - tournois.womendiff.fr : plateforme du tournoi (fichiers du dossier /cup, connexion Discord)
const MAIN = 'womendiff.fr';
const CUP = 'tournois.womendiff.fr';
const CUP_PAGES = { '/': '/cup/', '/equipe': '/cup/equipe', '/reglement': '/cup/reglement', '/inscription': '/cup/inscription', '/staff': '/cup/staff' };

export async function onRequest({ request, next, env }) {
  const url = new URL(request.url);
  const host = url.hostname;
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
