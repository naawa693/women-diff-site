import { db, userId, json } from "../../_lib.js";
// Le planner de chaque compte tient dans un document JSON (clé state:<id du compte>)
export async function onRequestGet({ request, env }) {
  const uid = await userId(request, env);
  if (!uid) return json({ error: "auth" }, 401);
  const row = await (await db(env)).prepare("SELECT v, updated FROM planner_data WHERE k = ?").bind("state:" + uid).first();
  return json({ state: row ? JSON.parse(row.v) : null, updated: row ? row.updated : 0 });
}
export async function onRequestPut({ request, env }) {
  const uid = await userId(request, env);
  if (!uid) return json({ error: "auth" }, 401);
  const body = await request.text();
  if (body.length > 4_000_000) return json({ error: "trop gros" }, 413);
  const { state } = JSON.parse(body), now = Date.now();
  await (await db(env)).prepare("INSERT INTO planner_data (k, v, updated) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated = excluded.updated")
    .bind("state:" + uid, JSON.stringify(state), now).run();
  return json({ ok: true, updated: now });
}
