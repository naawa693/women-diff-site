import { db, hashPassword, makeCookie, json } from "../../_lib.js";
export async function onRequestPost({ request, env }) {
  const d = await db(env);
  const ip = request.headers.get("CF-Connecting-IP") || "?";
  const since = Date.now() - 15 * 60e3;
  await d.prepare("DELETE FROM planner_tries WHERE at < ?").bind(since).run();
  const n = (await d.prepare("SELECT COUNT(*) AS n FROM planner_tries WHERE ip = ?").bind(ip).first()).n;
  if (n >= 8) return json({ error: "Trop d'essais, réessaie dans 15 minutes" }, 429);
  const row = await d.prepare("SELECT salt, hash FROM planner_auth WHERE id = 1").first();
  const { password } = await request.json().catch(() => ({}));
  if (!row || !password || (await hashPassword(password, row.salt)).hash !== row.hash) {
    await d.prepare("INSERT INTO planner_tries (ip, at) VALUES (?, ?)").bind(ip, Date.now()).run();
    return json({ error: "Mot de passe incorrect" }, 401);
  }
  return json({ ok: true }, 200, { "Set-Cookie": await makeCookie(env) });
}
