import { db, userId, token, json } from "../../_lib.js";
// Un compte connecté crée un compte pour quelqu'un d'autre : la personne choisit son mot de passe via le lien
export async function onRequestPost({ request, env }) {
  const uid = await userId(request, env);
  if (!uid) return json({ error: "auth" }, 401);
  const d = await db(env);
  const { name } = await request.json().catch(() => ({}));
  if (!name || !name.trim()) return json({ error: "Indique un prénom" }, 400);
  const ex = await d.prepare("SELECT id, hash FROM planner_users WHERE name = ?").bind(name.trim()).first();
  if (ex && ex.hash) return json({ error: "Ce prénom a déjà un compte" }, 409);
  const tk = token();
  if (ex) await d.prepare("UPDATE planner_users SET invite = ? WHERE id = ?").bind(tk, ex.id).run();
  else await d.prepare("INSERT INTO planner_users (name, invite) VALUES (?, ?)").bind(name.trim().slice(0, 30), tk).run();
  return json({ ok: true, link: new URL(request.url).origin + "/?invitation=" + tk });
}
// Infos d'une invitation (prénom), sans connexion
export async function onRequestGet({ request, env }) {
  const tk = new URL(request.url).searchParams.get("t") || "";
  const u = tk ? await (await db(env)).prepare("SELECT name FROM planner_users WHERE invite = ? AND hash IS NULL").bind(tk).first() : null;
  return u ? json({ name: u.name }) : json({ error: "Invitation invalide ou déjà utilisée" }, 404);
}
