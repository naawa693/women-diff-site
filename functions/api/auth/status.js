import { db, userId, json } from "../../_lib.js";
export async function onRequestGet({ request, env }) {
  const d = await db(env), uid = await userId(request, env);
  const any = await d.prepare("SELECT 1 FROM planner_users WHERE hash IS NOT NULL LIMIT 1").first();
  const me = uid ? await d.prepare("SELECT name FROM planner_users WHERE id = ?").bind(uid).first() : null;
  return json({ setup: !!any, logged: !!me, name: me ? me.name : null });
}
