export async function onRequest({ request }) {
  const url = new URL(request.url);
  return new Response(null, { status: 302, headers: {
    Location: `${url.origin}/`, 'Set-Cookie': 'wd_cup=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0' } });
}
