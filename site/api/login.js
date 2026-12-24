// POST /api/login { password } → cookie jp_auth (see middleware.js). The password is only in the env variable SITE_PASSWORD.
const crypto = require('crypto');

const TEXT = 'jp-auth-v1';
const DAYS = 30;
const WAIT = 1000; // a wrong password is answered after 1 s, to slow down guessing

const digest = s => crypto.createHash('sha256').update(String(s)).digest();
/** Constant time: hashes of equal length are compared, so neither the length nor the first wrong character shows. */
const same = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Метод не підтримується.' }); }
  const password = process.env.SITE_PASSWORD;
  if (!password) return res.status(503).json({ code: 'not_configured', error: 'Пароль не налаштовано' });

  let given = '';
  try { const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; if (typeof body?.password === 'string') given = body.password; } catch { /* not JSON = wrong password */ }
  if (!same(given, password)) {
    await new Promise(r => setTimeout(r, WAIT));
    return res.status(401).json({ code: 'bad_password', error: 'Неправильний пароль' });
  }
  const value = crypto.createHmac('sha256', password).update(TEXT).digest('hex');
  res.setHeader('Set-Cookie', `jp_auth=${value}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Strict`);
  return res.status(200).json({ ok: true });
};
