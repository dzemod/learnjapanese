// Browser QA of the password gate (375 + 1280 px): login page, wrong / right password, the #/ page kept, save function,
// Сенсей and the exam AI helper after login (Puter.js mocked), link from another site, expired login while saving,
// service worker (offline while logged in; logout empties its cache), missing SITE_PASSWORD.
//   node tools/qa-gate.mjs   → screenshots in qa/gate/   (random test password, GitHub mocked)
import fs from 'fs';
import http from 'http';
import path from 'path';
import crypto from 'crypto';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { start } from './gate-server.mjs';
import { mockPuter } from './qa-sensei.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(process.env.QA_MODULES ? path.join(process.env.QA_MODULES, 'x.js') : path.join(ROOT, 'x.js'));
const { chromium } = require('playwright-core');
const OUT = path.join(ROOT, 'qa/gate'); fs.mkdirSync(OUT, { recursive: true });
const PW = crypto.randomBytes(12).toString('hex');
Object.assign(process.env, { SITE_PASSWORD: PW, GITHUB_TOKEN: 'test', APP_PASSWORD: 'app-test' });
const real = globalThis.fetch; let written = [];
globalThis.fetch = async (u, o = {}) => {
  if (!String(u).startsWith('https://api.github.com/')) return real(u, o);
  if (o.method === 'PUT') { written.push(JSON.parse(Buffer.from(JSON.parse(o.body).content, 'base64').toString('utf8'))); return Response.json({}); }
  return Response.json({ sha: 'x', content: Buffer.from('{"sets":[]}').toString('base64') });
};
const { srv, base } = await start();
const other = http.createServer((q, r) => { r.setHeader('Content-Type', 'text/html'); r.end(`<a href="${base}/#/kanji">link</a>`); }); await new Promise(r => other.listen(0, r));
let passed = 0; const issues = [];
const ok = (c, name, extra = '') => { if (c) passed++; else { issues.push(name); console.log('FAIL', name, extra); } };
const browser = await chromium.launch({ executablePath: process.env.QA_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
await Promise.all([375, 1280].map(async width => {
  const T = s => `${width}: ${s}`, ctx = await browser.newContext({ viewport: { width, height: 812 }, isMobile: width < 500, hasTouch: width < 500, locale: 'uk-UA' });
  await mockPuter(ctx);
  const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 300)));
  const at = () => page.evaluate(() => location.pathname + location.hash);
  await page.goto(base + '/#/grammar/3', { waitUntil: 'networkidle' });
  ok(await at() === '/login.html#/grammar/3', T('no cookie → login page'), await at());
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && await page.evaluate(() => document.activeElement.id === 'pw'), T('login page fits, field focused'));
  ok(await page.textContent('label') === 'Пароль' && await page.textContent('button') === 'Увійти', T('Ukrainian texts'));
  await page.screenshot({ path: path.join(OUT, `login-${width}.png`) });
  await page.fill('#pw', 'wrong'); await page.press('#pw', 'Enter');
  await page.waitForFunction(() => document.querySelector('#msg').textContent === 'Неправильний пароль');
  ok(!(await ctx.cookies()).some(c => c.name === 'jp_auth') && !(await page.isDisabled('button')), T('wrong password: message, no cookie, can try again'));
  await page.screenshot({ path: path.join(OUT, `wrong-${width}.png`) });
  await page.fill('#pw', PW); await page.click('button');
  await page.waitForSelector('.grammar-lesson');
  ok(await at() === '/#/grammar/3', T('right password → the page that was asked for'), await at());
  const ck = (await ctx.cookies()).find(c => c.name === 'jp_auth');
  ok(ck?.httpOnly && ck.secure && ck.sameSite === 'Strict' && !(await page.evaluate(() => document.cookie)).includes('jp_auth'), T('cookie flags; scripts cannot read it'));
  await page.goto(base + '/#/'); await page.waitForSelector('.drill-entry');
  ok(await page.evaluate(async () => (await fetch('manifest.webmanifest')).ok), T('manifest opens'));
  // save through the site's own code (store.js)
  const id = 'my-gate-' + width;
  const saveSet = () => page.evaluate(async id => { const S = await import('/js/store.js'); S.setPassword('app-test'); S.state.custom.newSets = [{ id, title: 'Тест', dateCreated: '2026-12-24', source: 'my', cards: [{ id: id + '-1', kanji: '', kana: 'いぬ', ukrainian: 'собака' }] }]; S.state.custom.pending = { [id]: 'upsert' }; const r = await S.syncAll({ interactive: false }); return { ...r, left: Object.keys(S.state.custom.pending).length }; }, id);
  let r = await saveSet();
  ok(r.ok && r.saved === 1 && !r.left && written.some(w => w.sets[0].id === id), T('a lesson is saved'), JSON.stringify(r));
  // AI
  await page.goto(base + '/#/sensei'); await page.waitForSelector('.ss-input');
  await page.fill('.ss-input', 'Привіт'); await page.click('.ss-send');
  await page.waitForSelector('.ss-msg.ai:not(.ss-typing)');
  ok(/ок/.test(await page.textContent('.ss-msg.ai:not(.ss-typing)')), T('Сенсей answers'));
  await page.goto(base + '/#/grammar/1'); await page.waitForSelector('.ask-block textarea');
  await page.fill('.ask-block textarea', 'Що таке は?'); await page.click('.ask-block .ask-send');
  await page.waitForSelector('.ask-block .ask-msg.ai');
  ok(true, T('«Запитай ШІ» answers'));
  await page.goto(base + '/#/translate'); await page.waitForSelector('textarea'); // Kuromoji runs in a worker file of the site
  ok(await page.evaluate(() => new Promise(r => { const w = new Worker('/js/dict-worker.js'); w.onerror = () => r(false); setTimeout(() => r(true), 800); })), T('worker files load'));
  // a link from another site: SameSite=Strict cookie is not sent, the login page notices the login and goes on
  await page.goto(`http://127.0.0.1:${other.address().port}/`); await page.click('a');
  await page.waitForURL(base + '/#/kanji', { timeout: 8000 }).catch(() => {});
  ok(await at() === '/#/kanji', T('link from another site opens the site without a new login'), await at());
  // service worker
  await page.goto(base + '/?sw=1#/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
  const cached = () => page.evaluate(async () => (await (await caches.open('kotoba-site-v1')).keys()).map(k => new URL(k.url).pathname));
  for (let i = 0; i < 100; i++) { const k = await cached(); if (['/', '/data/jlpt-mock.json', '/data/sets.json', '/js/app.js', '/js/games-core.js'].every(f => k.includes(f))) break; await page.waitForTimeout(250); }
  await page.waitForTimeout(1000);
  await ctx.setOffline(true); await page.reload({ waitUntil: 'domcontentloaded' });
  ok(await page.waitForSelector('.drill-entry', { timeout: 8000 }).then(() => true, () => false), T('logged in: works offline'));
  await ctx.setOffline(false); await page.reload({ waitUntil: 'networkidle' });
  // login expired while the page is open
  await ctx.clearCookies(); written = written.filter(w => w.sets[0].id !== id);
  r = await saveSet();
  ok(!r.ok && r.left === 1 && /знову увійти/.test(r.error || '') && !written.some(w => w.sets[0].id === id), T('expired login: message, the lesson stays in the browser'), JSON.stringify(r));
  const body = await page.evaluate(async () => { await fetch('/data/sets.json'); const c = await caches.open('kotoba-site-v1'); const h = await c.match('/data/sets.json'); return h ? (await h.text()).slice(0, 40) : ''; });
  ok(!/doctype/i.test(body), T('the login page is not stored as a data file'), body);
  await page.goto(base + '/#/', { waitUntil: 'networkidle' });
  ok((await at()).startsWith('/login.html') && !(await cached()).length, T('expired: login page, site cache emptied'), await at() + ' ' + (await cached()).length);
  await page.fill('#pw', PW); await page.press('#pw', 'Enter'); await page.waitForSelector('.drill-entry');
  ok(await page.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('jp.'))), T('progress is still there after logging in again'));
  await page.goto(base + '/api/logout', { waitUntil: 'networkidle' });
  ok(await at() === '/login.html' && !(await ctx.cookies()).some(c => c.name === 'jp_auth'), T('logout'), await at());
  ok(!errs.length, T('no page errors'), errs.join(' | '));
  await ctx.close();
}));
delete process.env.SITE_PASSWORD;
const p = await (await browser.newContext()).newPage(); await p.goto(base + '/', { waitUntil: 'networkidle' });
ok(await p.textContent('#msg') === 'Пароль не налаштовано', 'missing SITE_PASSWORD: message on the login page');
await p.fill('#pw', PW); await p.click('button'); await p.waitForFunction(() => !document.querySelector('button').disabled);
ok(/login\.html/.test(p.url()) && await p.textContent('#msg') === 'Пароль не налаштовано', 'missing SITE_PASSWORD: nobody gets in');
await browser.close(); srv.close(); other.close();
console.log(`${passed} checks passed, ${issues.length} problems`);
process.exit(issues.length ? 1 : 0);
