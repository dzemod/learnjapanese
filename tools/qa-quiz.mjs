// Browser QA of «Схожі канджі» and «Ввічливість» (320, 375, 1280 px): entries, setup, every question type answered right
// and wrong by click and key, feedback, results, «Повторити помилки», typed verbs, stats, blocked data, no page errors.
//   node tools/qa-quiz.mjs   → screenshots in qa/quiz/
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { serve } from './qa-sensei.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(process.env.QA_MODULES ? path.join(process.env.QA_MODULES, 'x.js') : path.join(ROOT, 'x.js'));
const { chromium } = require('playwright-core');
const OUT = path.join(ROOT, 'qa/quiz');
fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(), BASE = `http://localhost:${srv.address().port}/`;
let passed = 0; const issues = [];
const ok = (c, name, extra = '') => { if (c) passed++; else { issues.push(name); console.log('FAIL', name, extra); } };
const browser = await chromium.launch({ executablePath: process.env.QA_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const fits = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const base = s => s.replace(/\{([^{}|]+)\|[^{}]+\}/g, '$1');

// the widths run side by side, each in its own browser context (own storage)
await Promise.all([320, 375, 1280].map(async width => {
  const ctx = await browser.newContext({ viewport: { width, height: 812 }, isMobile: width < 500, hasTouch: width < 500, locale: 'uk-UA' });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 500)));
  for (const [name, key, from, entry, home] of [['similar', 'jp.similar', '#/kanji', 'a[href="#/kanji/similar"]', '#/kanji/similar'], ['keigo', 'jp.keigo', '#/', 'a[href="#/keigo"]', '#/keigo']]) {
    const T = s => `${width} ${name}: ${s}`;
    await page.goto(BASE + from, { waitUntil: 'networkidle' });
    await page.click(entry);
    await page.waitForSelector('[data-start]');
    ok(await fits(page), T('setup fits'));
    await page.screenshot({ path: path.join(OUT, `${name}-setup-${width}.png`), fullPage: true });
    if (name === 'similar') { await page.click('[data-scope] [data-v="mine"]'); ok(await page.isDisabled('[data-start]'), T('no written kanji → start disabled')); await page.click('[data-scope] [data-v="all"]'); ok(await page.locator('.sim-g').count() === 123, T('123 groups')); }
    await page.click('[data-n] [data-v="20"]');
    await page.click('[data-start]');
    const seen = new Set(); let right = 0;
    for (let i = 0; i < 20; i++) {
      await page.waitForSelector('.qz-card .choice:not([disabled])');
      const q = await page.evaluate(k => { const S = JSON.parse(sessionStorage.getItem(k)); return S.qs[S.i]; }, key);
      const a = name === 'similar' ? q.k : q.a, at = q.opts.indexOf(a), good = i % 3 !== 1, idx = good ? at : (at + 1) % q.opts.length;
      if (i % 2) await page.keyboard.press(String(idx + 1)); else await page.click(`.choice[data-i="${idx}"]`);
      await page.waitForSelector('[data-next]');
      if (good) right++;
      ok((/Правильно!/.test(await page.textContent('.feedback'))) === good, T(`feedback ${q.t}`));
      ok(await page.locator('.choice.correct').count() === 1, T(`one correct option ${q.t}`));
      ok(await fits(page), T(`question ${q.t} fits`));
      if (!seen.has(q.t + good)) { seen.add(q.t + good); await page.screenshot({ path: path.join(OUT, `${name}-${q.t}-${good ? 'ok' : 'bad'}-${width}.png`), fullPage: true }); }
      if (i === 4) { await page.goto(BASE + home, { waitUntil: 'networkidle' }); await page.click('.sync-box a'); await page.waitForSelector('[data-next]'); ok(/5 \/ 20/.test(await page.textContent('.today-count')), T('resume keeps the place')); }
      await page.keyboard.press('Enter');
    }
    await page.waitForSelector('.results');
    ok(new RegExp(`${right} з 20`).test(await page.textContent('.results')), T('score'));
    ok(await page.locator('.qz-miss').count() === 20 - right && await fits(page), T('mistakes listed'));
    await page.screenshot({ path: path.join(OUT, `${name}-results-${width}.png`), fullPage: true });
    const st = await page.evaluate(k => JSON.parse(localStorage.getItem(k + '.stats')), key);
    ok(Object.values(st).reduce((s, x) => s + x.n, 0) === 20 && Object.values(st).reduce((s, x) => s + x.ok, 0) === right, T('accuracy stored'));
    await page.click('[data-retry]');
    await page.waitForSelector('.qz-card');
    ok(new RegExp(`1 / ${20 - right}`).test(await page.textContent('.today-count')), T('retry mistakes'));
  }
  // typed verbs
  await page.goto(BASE + '#/keigo', { waitUntil: 'networkidle' });
  await page.click('[data-drop]');
  for (const t of ['sit', 'conv', 'style']) await page.uncheck(`[data-t="${t}"]`);
  await page.check('[data-write]');
  await page.click('[data-start]');
  for (const mode of ['kanji', 'kana', 'alt', 'dk']) {
    await page.waitForSelector('.answer-input:not([disabled])');
    const q = await page.evaluate(() => { const S = JSON.parse(sessionStorage.getItem('jp.keigo')); return S.qs[S.i]; });
    if (mode === 'dk') await page.click('[data-dk]');
    else { await page.fill('.answer-input', mode === 'kana' ? q.a.replace(/\{[^{}|]+\|([^{}]+)\}/g, '$1') : base(mode === 'alt' ? q.all.at(-1) : q.a)); await page.keyboard.press('Enter'); }
    await page.waitForSelector('[data-next]');
    ok(/Правильно!/.test(await page.textContent('.feedback')) === (mode !== 'dk'), `${width} typed verb: ${mode}`);
    if (mode === 'alt') await page.screenshot({ path: path.join(OUT, `keigo-typed-${width}.png`) });
    await page.click('[data-next]');
  }
  ok(!errs.length, `${width}: no page errors`, errs.join(' | '));
  await page.route('**/data/keigo.json', r => r.abort());
  await page.goto(BASE + '?x=1#/keigo', { waitUntil: 'networkidle' });
  ok(/Не вдалося завантажити вправи/.test(await page.textContent('#app')), `${width}: message when data is missing`);
  await ctx.close();
}));
await browser.close(); srv.close();
console.log(issues.length ? `${passed} passed, ${issues.length} failed` : `${passed} passed\nALL QUIZ UI CHECKS PASSED`);
process.exit(issues.length ? 1 : 0);
