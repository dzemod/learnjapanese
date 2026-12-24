// The site with its password gate on this computer: runs site/middleware.js and site/api/*.js the way Vercel does.
//   node tools/gate-server.mjs [port]   → http://localhost:3000 (SITE_PASSWORD etc. from .env.local in the project folder)
// The tests use start() (tools/test-gate.mjs, tools/qa-gate.mjs). `npx serve site` still shows the site without the gate.
import http from 'http';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath, pathToFileURL } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), SITE = path.join(ROOT, 'site');
const require = createRequire(import.meta.url);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };

export async function start(port = 0) {
  const { default: middleware } = await import(pathToFileURL(path.join(SITE, 'middleware.js')).href);
  const srv = http.createServer(async (req, res) => {
    try {
      const url = new URL(`http://${req.headers.host}${req.url}`);
      const m = await middleware(new Request(url, { method: req.method, headers: req.headers }));
      if (m && m.headers.get('x-middleware-next') !== '1') { res.writeHead(m.status, Object.fromEntries(m.headers)); return res.end(await m.text()); }
      const api = /^\/api\/([a-z-]+)$/.exec(url.pathname);
      if (api && fs.existsSync(path.join(SITE, 'api', api[1] + '.js'))) {
        const chunks = []; for await (const c of req) chunks.push(c);
        const raw = Buffer.concat(chunks).toString('utf8');
        try { req.body = /json/.test(req.headers['content-type'] || '') ? JSON.parse(raw) : raw; } catch { req.body = raw; }
        res.status = c => { res.statusCode = c; return res; };
        res.json = o => { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(o)); return res; };
        return await require(path.join(SITE, 'api', api[1] + '.js'))(req, res);
      }
      const file = path.join(SITE, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
      if (!file.startsWith(SITE + path.sep) || /[\\/](api[\\/]|middleware\.js$)/.test(file.slice(SITE.length)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
      if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); return res.end(); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'public, max-age=0, must-revalidate' });
      res.end(req.method === 'HEAD' ? undefined : fs.readFileSync(file));
    } catch (e) { console.error(e); if (!res.headersSent) res.writeHead(500); res.end('error'); }
  });
  await new Promise(r => srv.listen(port, r));
  return { srv, base: `http://localhost:${srv.address().port}` };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const env = path.join(ROOT, '.env.local');
  if (fs.existsSync(env)) process.loadEnvFile(env);
  const { base } = await start(+process.argv[2] || 3000);
  console.log(`${base}  (SITE_PASSWORD ${process.env.SITE_PASSWORD ? 'is set' : 'is MISSING: add it to .env.local'})`);
}
