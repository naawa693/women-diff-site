import { db, loggedIn, json } from "../../_lib.js";
// Tout le planner tient dans un seul document JSON
export async function onRequestGet({ request, env }) {
  if (!(await loggedIn(request, env))) return json({ error: "auth" }, 401);
  const row = await (await db(env)).prepare("SELECT v, updated FROM planner_data WHERE k = 'state'").first();
  return json({ state: row ? JSON.parse(row.v) : null, updated: row ? row.updated : 0 });
}
export async function onRequestPut({ request, env }) {
  if (!(await loggedIn(request, env))) return json({ error: "auth" }, 401);
  const body = await request.text();
  if (body.length > 4_000_000) return json({ error: "trop gros" }, 413);
  const { state } = JSON.parse(body);
  const now = Date.now();
  await (await db(env)).prepare("INSERT INTO planner_data (k, v, updated) VALUES ('state', ?, ?) " +
    "ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated = excluded.updated").bind(JSON.stringify(state), now).run();
  return json({ ok: true, updated: now });
}
