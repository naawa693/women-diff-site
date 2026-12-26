// Comptes du planner : prénom + mot de passe (PBKDF2), session signée (HMAC). Base D1 : binding CUP_DB.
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

export const token = () => b64u(crypto.getRandomValues(new Uint8Array(18)));

export async function db(env) {
  const D = env.CUP_DB;
  await D.batch([
    D.prepare("CREATE TABLE IF NOT EXISTS planner_auth (id INTEGER PRIMARY KEY, salt TEXT, hash TEXT)"),
    D.prepare("CREATE TABLE IF NOT EXISTS planner_users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE COLLATE NOCASE, salt TEXT, hash TEXT, invite TEXT)"),
    D.prepare("CREATE TABLE IF NOT EXISTS planner_data (k TEXT PRIMARY KEY, v TEXT, updated INTEGER)"),
    D.prepare("CREATE TABLE IF NOT EXISTS planner_tries (ip TEXT, at INTEGER)"),
    D.prepare("CREATE TABLE IF NOT EXISTS planner_photos (id TEXT PRIMARY KEY, uid INTEGER, mime TEXT, data TEXT, at INTEGER)"),
  ]);
  // ancien compte unique → compte « Gregory » (id 1), ses données suivent
  if (!(await D.prepare("SELECT 1 FROM planner_users LIMIT 1").first())) {
    const old = await D.prepare("SELECT salt, hash FROM planner_auth WHERE id = 1").first();
    if (old) {
      await D.batch([
        D.prepare("INSERT INTO planner_users (id, name, salt, hash) VALUES (1, 'Gregory', ?, ?)").bind(old.salt, old.hash),
        D.prepare("UPDATE planner_data SET k = 'state:1' WHERE k = 'state'"),
      ]);
    }
  }
  return D;
}

export async function makeCookie(env, uid) {
  const exp = String(Date.now() + 90 * 864e5);
  const sig = await hmac(env.SESSION_SECRET, `planner:${uid}:${exp}`);
  return `pl=${uid}.${exp}.${sig}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${90 * 86400}`;
}

/** id du compte connecté, ou 0 */
export async function userId(request, env) {
  const m = (request.headers.get("Cookie") || "").match(/(?:^|;\s*)pl=(\d+)\.(\d+)\.([\w-]+)/);
  if (!m || Number(m[2]) < Date.now()) return 0;
  return (await hmac(env.SESSION_SECRET, `planner:${m[1]}:${m[2]}`)) === m[3] ? Number(m[1]) : 0;
}

export async function tooMany(d, request) {
  const ip = request.headers.get("CF-Connecting-IP") || "?";
  await d.prepare("DELETE FROM planner_tries WHERE at < ?").bind(Date.now() - 15 * 60e3).run();
  const n = (await d.prepare("SELECT COUNT(*) AS n FROM planner_tries WHERE ip = ?").bind(ip).first()).n;
  return { blocked: n >= 8, fail: () => d.prepare("INSERT INTO planner_tries (ip, at) VALUES (?, ?)").bind(ip, Date.now()).run() };
}

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers } });
