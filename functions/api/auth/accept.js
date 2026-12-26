import { db, hashPassword, makeCookie, json } from "../../_lib.js";
export async function onRequestPost({ request, env }) {
  const d = await db(env);
  const { invite, password } = await request.json().catch(() => ({}));
  if (!password || password.length < 8) return json({ error: "8 caractères minimum" }, 400);
  const u = invite ? await d.prepare("SELECT id FROM planner_users WHERE invite = ? AND hash IS NULL").bind(invite).first() : null;
  if (!u) return json({ error: "Invitation invalide ou déjà utilisée" }, 404);
  const h = await hashPassword(password);
  await d.prepare("UPDATE planner_users SET salt = ?, hash = ?, invite = NULL WHERE id = ?").bind(h.salt, h.hash, u.id).run();
  return json({ ok: true }, 200, { "Set-Cookie": await makeCookie(env, u.id) });
}
