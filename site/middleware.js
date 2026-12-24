// Password gate for the whole site (Vercel Edge Middleware, free plan).
// Every request needs the cookie jp_auth = HMAC-SHA256(key: SITE_PASSWORD, text: "jp-auth-v1"), set by api/login.js.
// Without it → redirect to /login.html. The password lives only in the environment variable SITE_PASSWORD.
export const config = { runtime: 'edge' }; // no matcher: it runs on every request; the exceptions are the exact paths below

const OPEN = new Set(['/login.html', '/api/login', '/api/logout']); // login.html has its styles and icon inside
const TEXT = 'jp-auth-v1';

const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
async function sign(password) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(TEXT)));
}
/** Constant time for the fixed length of the signature. */
function same(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) diff |= (a.charCodeAt(i) || 0) ^ b.charCodeAt(i);
  return diff === 0;
}
const cookie = req => {
  for (const part of (req.headers.get('cookie') || '').split(';')) { const p = part.trim(); if (p.startsWith('jp_auth=')) return p.slice(8); }
  return '';
};
const next = () => new Response(null, { headers: { 'x-middleware-next': '1' } }); // = next() of @vercel/functions
// 303: also a POST becomes a GET of the login page. The #/… part of the address is kept by the browser.
const toLogin = (req, query = '') => new Response(null, { status: 303, headers: { Location: new URL('/login.html' + query, req.url).href, 'Cache-Control': 'no-store' } });

export default async function middleware(req) {
  if (OPEN.has(new URL(req.url).pathname)) return next();
  const password = process.env.SITE_PASSWORD;
  if (!password) return toLogin(req, '?error=config');
  return same(cookie(req), await sign(password)) ? next() : toLogin(req);
}
