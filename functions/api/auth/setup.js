import { db, hashPassword, makeCookie, json } from "../../_lib.js";
// Tout premier compte (quand il n'y en a encore aucun)
export async function onRequestPost({ request, env }) {
  const d = await db(env);
  if (await d.prepare("SELECT 1 FROM planner_users LIMIT 1").first()) return json({ error: "Déjà configuré" }, 409);
  const { name, password } = await request.json().catch(() => ({}));
  if (!name || !name.trim()) return json({ error: "Indique ton prénom" }, 400);
  if (!password || password.length < 8) return json({ error: "8 caractères minimum" }, 400);
  const h = await hashPassword(password);
  const r = await d.prepare("INSERT INTO planner_users (name, salt, hash) VALUES (?, ?, ?)").bind(name.trim().slice(0, 30), h.salt, h.hash).run();
  return json({ ok: true }, 200, { "Set-Cookie": await makeCookie(env, r.meta.last_row_id) });
}
