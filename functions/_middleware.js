// L'ancien sous-domaine du tournoi renvoie vers le site principal
export async function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (url.hostname.startsWith("tournois.")) return Response.redirect("https://womendiff.fr/", 301);
  return next();
}
