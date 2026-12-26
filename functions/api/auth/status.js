import { db, loggedIn, json } from "../../_lib.js";
export async function onRequestGet({ request, env }) {
  const d = await db(env);
  const row = await d.prepare("SELECT 1 FROM planner_auth WHERE id = 1").first();
  return json({ setup: !!row, logged: await loggedIn(request, env) });
}
