// Password gate over HTTP: middleware.js + api/login.js + api/logout.js + api/save-set.js.   node tools/test-gate.mjs
// The passwords here are random and exist only during the test; GitHub is mocked.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { start } from './gate-server.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const http = globalThis.fetch;
let bad = 0, n = 0; const ok = (c, name, d = '') => { n++; if (!c) bad++; console.log(`${c ? 'ok  ' : 'FAIL'} ${name}${c ? '' : ' — ' + d}`); };
const PW = 'тест-' + crypto.randomBytes(12).toString('hex');
process.env.SITE_PASSWORD = PW;
const { srv, base } = await start();
const get = (p, cookie, o = {}) => http(base + p, { redirect: 'manual', ...o, headers: { ...(cookie ? { cookie } : {}), ...o.headers } });
const login = (password, o = {}) => get('/api/login', '', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }), ...o });
const toLogin = async (r, q = '') => r.status === 303 && r.headers.get('location') === base + '/login.html' + q && (await r.text()) === '';

// every file of the site (except the gate's own page) and odd spellings of the paths
const files = []; (function walk(d) { for (const f of fs.readdirSync(path.join(ROOT, 'site', d))) { const p = d + '/' + f; fs.statSync(path.join(ROOT, 'site', p)).isDirectory() ? walk(p) : files.push(p); } })('');
const locked = files.filter(f => f !== '/login.html' && !f.startsWith('/api/'));
const open = []; for (const f of locked) if (!(await toLogin(await get(f)))) open.push(f);
ok(!open.length, `no cookie: all ${locked.length} files of the site redirect to /login.html`, open.join());
for (const p of ['/', '/index.html', '/js/app.js', '/data/jlpt.json', '/data/sets.json', '/api/save-set', '/?x=1', '/data/jlpt.json?login.html', '//login.html', '/login.html/', '/LOGIN.HTML', '/api/login/', '/api/login.js', '/data/%6Alpt.json', '/login.html%2f..%2fdata/jlpt.json', '/nothing']) ok(await toLogin(await get(p)), `no cookie: ${p} → login`);
ok(await toLogin(await get('/api/save-set', '', { method: 'POST', body: '{}' })), 'no cookie: POST /api/save-set → login');
const page = await get('/login.html'), html = await page.text();
ok(page.status === 200 && /Пароль/.test(html) && /Увійти/.test(html), 'login page opens');
ok(!/(src|href)="(?!https:|data:)/.test(html), 'login page needs no other file of the site');

let t = performance.now(), r = await login('wrong');
ok(r.status === 401 && (await r.json()).error === 'Неправильний пароль' && !r.headers.get('set-cookie') && performance.now() - t >= 990, 'wrong password: error after 1 s, no cookie');
const wrong = await Promise.all([login(''), login(PW + 'x'), login(PW.slice(0, -1)), login([PW]), login(null), login(PW, { body: 'not json' }), login(PW, { body: '' })]);
ok(wrong.every(x => x.status === 401 && !x.headers.get('set-cookie')), 'empty / longer / shorter / wrong type / broken body: refused', wrong.map(x => x.status).join());
ok((await get('/api/login')).status === 405, 'GET /api/login is refused');
r = await login(PW);
const set = r.headers.get('set-cookie') || '', cookie = set.split(';')[0];
ok(r.status === 200 && /^jp_auth=[0-9a-f]{64};/.test(set), 'right password: cookie');
ok(['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', 'Max-Age=2592000'].every(x => set.split('; ').includes(x)), 'cookie: HttpOnly, Secure, SameSite=Strict, Path=/, 30 days', set.replace(/=[0-9a-f]{64}/, '=…'));
ok(!set.includes(PW) && !(await r.text()).includes(PW), 'the password is not in the answer');
for (const p of ['/', '/js/app.js', '/data/jlpt.json']) { r = await get(p, 'a=1; ' + cookie + '; b=2'); ok(r.status === 200 && (await r.text()).length > 100, `with cookie: ${p} opens`); }
const last = cookie.at(-1), tampered = cookie.slice(0, -1) + (last === '0' ? '1' : '0');
for (const [name, c] of [['last character changed', tampered], ['shorter', cookie.slice(0, -1)], ['longer', cookie + '0'], ['empty', 'jp_auth='], ['other name', 'x' + cookie], ['password itself', 'jp_auth=' + encodeURIComponent(PW)]]) ok(await toLogin(await get('/', c)), `cookie ${name} → login`);

// save function behind the gate (GitHub mocked)
process.env.GITHUB_TOKEN = 'test'; process.env.APP_PASSWORD = 'app-test';
let written = null;
globalThis.fetch = async (u, o = {}) => {
  if (!String(u).startsWith('https://api.github.com/')) return http(u, o);
  if (o.method === 'PUT') { written = JSON.parse(Buffer.from(JSON.parse(o.body).content, 'base64').toString('utf8')); return Response.json({}); }
  return Response.json({ sha: 'x', content: Buffer.from('{"sets":[]}').toString('base64') });
};
const save = c => get('/api/save-set', c, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'upsert', password: 'app-test', set: { id: 'my-test', title: 'Тест', cards: [{ id: 'my-test-1', kana: 'いぬ', ukrainian: 'собака' }] } }) });
ok((await (await get('/api/save-set', cookie)).json()).configured === true, 'with cookie: save function answers');
r = await save(cookie); ok(r.status === 200 && written?.sets[0].cards[0].kana === 'いぬ', 'with cookie: a lesson is saved');
written = null; ok(await toLogin(await save(tampered)) && !written, 'tampered cookie: nothing is saved');

r = await get('/api/logout', cookie);
ok(r.status === 303 && r.headers.get('location') === '/login.html' && /^jp_auth=; Path=\/; Max-Age=0; HttpOnly; Secure; SameSite=Strict$/.test(r.headers.get('set-cookie')), 'logout clears the cookie');
process.env.SITE_PASSWORD = PW + '2'; ok(await toLogin(await get('/', cookie)), 'changed password: old cookie is refused');
for (const v of [undefined, '']) {
  if (v === undefined) delete process.env.SITE_PASSWORD; else process.env.SITE_PASSWORD = v;
  ok(await toLogin(await get('/', cookie), '?error=config') && await toLogin(await get('/data/jlpt.json'), '?error=config'), `SITE_PASSWORD ${v === undefined ? 'missing' : 'empty'}: everybody → login with the message`);
  r = await login(''); ok(r.status === 503 && (await r.json()).error === 'Пароль не налаштовано' && !r.headers.get('set-cookie'), `SITE_PASSWORD ${v === undefined ? 'missing' : 'empty'}: login refused`);
}

// no secret in the repository
const ls = execSync('git ls-files', { cwd: ROOT, encoding: 'utf8' }).split('\n');
ok(!ls.some(f => /(^|\/)\.env/.test(f)) && execSync('git check-ignore .env.local', { cwd: ROOT, encoding: 'utf8' }).trim() === '.env.local', '.env.local is ignored by git');
const env = path.join(ROOT, '.env.local'), real = fs.existsSync(env) && /^SITE_PASSWORD="?([^"\r\n]+)/m.exec(fs.readFileSync(env, 'utf8'))?.[1];
if (real) { const hashes = [real, ...['hex', 'base64'].flatMap(e => [crypto.createHash('sha256').update(real).digest(e), crypto.createHmac('sha256', real).update('jp-auth-v1').digest(e)])]; ok(!ls.some(f => f && fs.existsSync(path.join(ROOT, f)) && hashes.some(h => fs.readFileSync(path.join(ROOT, f)).includes(h))), 'neither the local password nor a hash of it is in a tracked file'); }
srv.close();
console.log(bad ? `${bad} of ${n} FAILED` : `all ${n} checks passed`);
process.exit(bad ? 1 : 0);
