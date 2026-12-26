import { db, userId, json } from "../../_lib.js";
// Une photo n'est servie qu'au compte qui l'a envoyée
export async function onRequestGet({ request, env, params }) {
  const uid = await userId(request, env);
  if (!uid) return json({ error: "auth" }, 401);
  const row = await (await db(env)).prepare("SELECT mime, data FROM planner_photos WHERE id = ? AND uid = ?").bind(params.id, uid).first();
  if (!row) return new Response("", { status: 404 });
  const bin = Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0));
  return new Response(bin, { headers: { "Content-Type": row.mime, "Cache-Control": "private, max-age=31536000, immutable" } });
}
export async function onRequestDelete({ request, env, params }) {
  const uid = await userId(request, env);
  if (!uid) return json({ error: "auth" }, 401);
  await (await db(env)).prepare("DELETE FROM planner_photos WHERE id = ? AND uid = ?").bind(params.id, uid).run();
  return json({ ok: true });
}
