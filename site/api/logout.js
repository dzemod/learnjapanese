// GET /api/logout → clears the login cookie (middleware.js, api/login.js) and opens the login page. Progress in the browser stays.
module.exports = function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Метод не підтримується.' }); }
  res.setHeader('Set-Cookie', 'jp_auth=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict');
  res.setHeader('Location', '/login.html');
  return res.status(303).end();
};
