import { db, userId, token, json } from "../../_lib.js";
// Envoi d'une photo (déjà réduite par le navigateur) : { data: "data:image/jpeg;base64,..." }
export async function onRequestPost({ request, env }) {
  const uid = await userId(request, env);
  if (!uid) return json({ error: "auth" }, 401);
  const { data } = await request.json().catch(() => ({}));
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(data || "");
  if (!m) return json({ error: "Image invalide" }, 400);
  if (m[2].length > 700_000) return json({ error: "Image trop lourde" }, 413);
  const id = token();
  await (await db(env)).prepare("INSERT INTO planner_photos (id, uid, mime, data, at) VALUES (?, ?, ?, ?, ?)").bind(id, uid, m[1], m[2], Date.now()).run();
  return json({ id });
}
