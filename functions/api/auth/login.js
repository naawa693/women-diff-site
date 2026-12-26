import { db, hashPassword, makeCookie, tooMany, json } from "../../_lib.js";
export async function onRequestPost({ request, env }) {
  const d = await db(env), t = await tooMany(d, request);
  if (t.blocked) return json({ error: "Trop d'essais, réessaie dans 15 minutes" }, 429);
  const { name, password } = await request.json().catch(() => ({}));
  const u = name ? await d.prepare("SELECT id, salt, hash FROM planner_users WHERE name = ? AND hash IS NOT NULL").bind(name.trim()).first() : null;
  if (!u || !password || (await hashPassword(password, u.salt)).hash !== u.hash) {
    await t.fail();
    return json({ error: "Prénom ou mot de passe incorrect" }, 401);
  }
  return json({ ok: true }, 200, { "Set-Cookie": await makeCookie(env, u.id) });
}
