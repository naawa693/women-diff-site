import { db, hashPassword, makeCookie, json } from "../../_lib.js";
// Premier passage seulement : choisit le mot de passe du planner
export async function onRequestPost({ request, env }) {
  const d = await db(env);
  if (await d.prepare("SELECT 1 FROM planner_auth WHERE id = 1").first()) return json({ error: "Déjà configuré" }, 409);
  const { password } = await request.json().catch(() => ({}));
  if (!password || password.length < 8) return json({ error: "8 caractères minimum" }, 400);
  const h = await hashPassword(password);
  await d.prepare("INSERT INTO planner_auth (id, salt, hash) VALUES (1, ?, ?)").bind(h.salt, h.hash).run();
  return json({ ok: true }, 200, { "Set-Cookie": await makeCookie(env) });
}
