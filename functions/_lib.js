// Session signée (HMAC) + mot de passe (PBKDF2) pour le planner privé. Base D1 : binding CUP_DB.
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

export async function hashPassword(pw, saltB64) {
  const salt = saltB64 ? Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0)) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, key, 256);
  return { salt: btoa(String.fromCharCode(...salt)), hash: b64u(bits) };
}

export async function db(env) {
  await env.CUP_DB.batch([
    env.CUP_DB.prepare("CREATE TABLE IF NOT EXISTS planner_auth (id INTEGER PRIMARY KEY, salt TEXT, hash TEXT)"),
    env.CUP_DB.prepare("CREATE TABLE IF NOT EXISTS planner_data (k TEXT PRIMARY KEY, v TEXT, updated INTEGER)"),
    env.CUP_DB.prepare("CREATE TABLE IF NOT EXISTS planner_tries (ip TEXT, at INTEGER)"),
  ]);
  return env.CUP_DB;
}

export async function makeCookie(env) {
  const exp = String(Date.now() + 90 * 864e5);
  const sig = await hmac(env.SESSION_SECRET, "planner:" + exp);
  return `pl=${exp}.${sig}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${90 * 86400}`;
}

export async function loggedIn(request, env) {
  const m = (request.headers.get("Cookie") || "").match(/(?:^|;\s*)pl=(\d+)\.([\w-]+)/);
  if (!m || Number(m[1]) < Date.now()) return false;
  return (await hmac(env.SESSION_SECRET, "planner:" + m[1])) === m[2];
}

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers } });
