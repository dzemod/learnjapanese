// Browser QA of «Пари дієслів» and «Числа й лічильники» (320, 375, 1280 px).   node tools/qa-pairs.mjs   → qa/pairs/
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { serve } from './qa-sensei.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(process.env.QA_MODULES ? path.join(process.env.QA_MODULES, 'x.js') : path.join(ROOT, 'x.js'));
const { chromium } = require('playwright-core');
const OUT = path.join(ROOT, 'qa/pairs'); fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(), BASE = `http://localhost:${srv.address().port}/`;
let passed = 0; const issues = [];
const ok = (c, name, extra = '') => { if (c) passed++; else { issues.push(name); console.log('FAIL', name, extra); } };
const browser = await chromium.launch({ executablePath: process.env.QA_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const pairs = JSON.parse(fs.readFileSync(path.join(ROOT, 'site/data/pairs.json'), 'utf8')).pairs;
const kana = s => s.replace(/\{[^|}]+\|([^}]+)\}/g, '$1');
await Promise.all([320, 375, 1280].map(async width => {
  const ctx = await browser.newContext({ viewport: { width, height: 812 }, isMobile: width < 500, hasTouch: width < 500, locale: 'uk-UA' });
  await ctx.addInitScript(() => { window.__said = []; if (window.speechSynthesis) speechSynthesis.speak = u => window.__said.push(u.text); });
  const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 400)));
  const T = s => `${width}: ${s}`, fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const shot = n => page.screenshot({ path: path.join(OUT, `${n}-${width}.png`), fullPage: true });
  for (const [name, entry] of [['pairs', '#/pairs'], ['counters', '#/counters']]) {
    await page.goto(BASE + '#/', { waitUntil: 'networkidle' });
    if (name === 'pairs') { ok(await fits(), T('home fits')); await shot('home'); }
    await page.click(`.drill-entry[href="${entry}"]`);
    await page.waitForSelector('[data-start]');
    ok(await fits(), T(`${name} setup fits`)); await shot(`${name}-setup`);
    if (name === 'pairs') { await page.click('[data-scope] [data-v="all"]'); ok(await page.locator('.kg-verb').count() === pairs.length, T('all pairs listed')); }
    else { await page.click('.ct-row summary'); ok(/とお/.test(await page.textContent('.ct-row[open]')), T('reading table')); }
    await page.click('[data-n] [data-v="20"]'); await page.click('[data-start]');
    const seen = new Set(); let right = 0;
    for (let i = 0; i < 20; i++) {
      await page.waitForSelector('.choice:not([disabled]), .answer-input:not([disabled])');
      const q = await page.evaluate(k => { const S = JSON.parse(sessionStorage.getItem(k)); return S.qs[S.i]; }, 'jp.' + name);
      const t = q.t || q.m, good = i % 4 !== 1; if (good) right++;
      if (q.opts) { const at = q.opts.indexOf(q.a), idx = good ? at : (at + 1) % q.opts.length; if (i % 2) await page.keyboard.press(String(idx + 1)); else await page.click(`.choice[data-i="${idx}"]`); }
      else {
        if (t === 'listen') { const b = await page.evaluate(() => window.__said.length); await page.click('.ct-play'); ok(await page.evaluate(() => window.__said.length) === b + 1, T('listen button speaks')); await page.fill('.answer-input', 'один'); await page.keyboard.press('Enter'); ok(!(await page.$('[data-next]')), T('letters are refused, not counted as a mistake')); }
        if (t === 'read' && !seen.has('r')) { seen.add('r'); await page.fill('.answer-input', '三本'); await page.keyboard.press('Enter'); await page.waitForTimeout(150); ok(!(await page.$('[data-next]')), T('kanji are refused')); }
        const a = t === 'write' ? kana(q.a) : t === 'listen' ? q.d.join('/') : q.all.at(-1);
        await page.fill('.answer-input', good ? a : t === 'listen' ? '99' : 'ねこ'); await page.keyboard.press('Enter');
      }
      await page.waitForSelector('[data-next]');
      ok(/Правильно!/.test(await page.textContent('.feedback')) === good, T(`${name} ${t} ${good}`), JSON.stringify(q));
      ok(await fits(), T(`${name} ${t} fits`));
      if (!seen.has(t + good)) { seen.add(t + good); await shot(`${name}-${t}-${good ? 'ok' : 'bad'}`); }
      if (i === 5) { await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('[data-next]'); ok(/6 \/ 20/.test(await page.textContent('.today-count')), T(`${name}: reload keeps the place`)); }
      await page.click('[data-next]');
    }
    await page.waitForSelector('.results'); ok(new RegExp(`${right} з 20`).test(await page.textContent('.results')) && await fits(), T(`${name} result`));
    await shot(`${name}-results`);
    ok(await page.evaluate(k => Object.keys(JSON.parse(localStorage.getItem(k + '.stats'))).length > 3 && JSON.parse(localStorage.getItem('jp.ach.counts'))[k.slice(3)] > 0, 'jp.' + name), T(`${name}: accuracy + achievement counter`));
  }
  // Latin letters → kana
  await page.evaluate(() => { sessionStorage.setItem('jp.counters', JSON.stringify({ qs: [{ m: 'read', w: '3本', all: ['さんぼん'], d: [3], c: 'hon', sub: 'hon' }], i: 0, res: [], start: 1 })); });
  await page.goto(BASE + '?r#/counters/run', { waitUntil: 'networkidle' });
  await page.fill('.answer-input', 'sanbon'); await page.keyboard.press('Enter'); await page.waitForSelector('[data-next]');
  ok(/Правильно!/.test(await page.textContent('.feedback')), T('romaji accepted'));
  ok(!errs.length, T('no page errors'), errs.join(' | '));
  await ctx.close();
}));
await browser.close(); srv.close();
console.log(`${passed} passed, ${issues.length} failed`);
process.exit(issues.length ? 1 : 0);
