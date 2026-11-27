// Defence in depth behind Cloudflare Access. Static CSS for the sign-in message
// stays open; everything else needs a parent email from family.config.json.
import { humanFromRequest } from './_lib/auth.js';

const OPEN = new Set(['/assets/style.css', '/robots.txt']);

export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (OPEN.has(url.pathname) || url.pathname.startsWith('/api/')) return context.next();
  const who = await humanFromRequest(context.request, context.env);
  if (!who) {
    const body = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Private family hub</title><link rel="stylesheet" href="/assets/style.css">
<main class="container narrow"><h1>Private family hub</h1>
<p>Sign in with a parent email address to open this page.</p></main></html>`;
    return new Response(body, {
      status: 401,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
    });
  }
  const res = await context.next();
  const out = new Response(res.body, res);
  out.headers.set('Cache-Control', 'private, no-store');
  out.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return out;
}
