// Browser QA of the JLPT mock test, screens side by side (speech stubbed): N5 variant 1 at 320, N4 variant 2 at 375,
// N4 variant 1 at 1280: setup → 3 parts → result; saved answers after a reload, audio once, muted, no voice, time up,
// one part only, history, fit to the screen, no page errors.   node tools/qa-jlpt-mock.mjs → qa/jlpt-mock/
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { serve } from './qa-sensei.mjs';
import { questions, flat } from '../site/js/jlpt-mock-core.js';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(process.env.QA_MODULES ? path.join(process.env.QA_MODULES, 'x.js') : path.join(ROOT, 'x.js'));
const { chromium } = require('playwright-core');
const bank = JSON.parse(fs.readFileSync(path.join(ROOT, 'site/data/jlpt-mock.json'), 'utf8'));
const OUT = path.join(ROOT, 'qa/jlpt-mock'); fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(), BASE = `http://localhost:${srv.address().port}/`;
let passed = 0; const issues = [];
const ok = (c, name, extra = '') => { if (c) passed++; else { issues.push(name); console.log('FAIL', name, extra); } };
const browser = await chromium.launch({ executablePath: process.env.QA_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const stub = `(() => { window.__said = []; const v = window.__noVoice ? [] : [{ name: 'Google 日本語', lang: 'ja-JP' }];
  const ss = { speaking: false, getVoices: () => v, addEventListener() {}, cancel() {}, speak(u) { window.__said.push(u.text); setTimeout(() => u.onend && u.onend(), 5); } };
  Object.defineProperty(window, 'speechSynthesis', { value: ss, configurable: true });
  window.SpeechSynthesisUtterance = function (t) { this.text = t; }; })()`;
await Promise.all([[320, 5, 1], [375, 4, 2], [1280, 4, 1]].map(async ([width, level, variant]) => {
  const T = s => `${width} N${level}/${variant}: ${s}`, shot = (p, n, full = true) => p.screenshot({ path: path.join(OUT, `${n}-${width}.png`), fullPage: full });
  const ctx = await browser.newContext({ viewport: { width, height: 812 }, isMobile: width < 500, hasTouch: width < 500, locale: 'uk-UA' });
  await ctx.addInitScript(stub);
  const page = await ctx.newPage(), errs = [];
  page.setDefaultTimeout(12000);
  page.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 400)));
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  await page.goto(BASE + '#/jlpt', { waitUntil: 'networkidle' });
  await page.click('a[href="#/jlpt/test"]');
  await page.click(`[data-c="level"] [data-v="${level}"]`); await page.click(`[data-c="variant"] [data-v="${variant}"]`);
  ok(await fits(), T('setup fits')); await shot(page, 'setup');
  await page.click('[data-start]');
  let right = 0, total = 0;
  for (const part of ['voc', 'gram', 'lis']) {
    const qs = flat(questions(bank, level, variant, [part]));
    await page.click('[data-go]'); await page.waitForSelector('[data-done]');
    ok(await page.locator('.jm-q').count() === qs.length, T(`${part}: ${qs.length} questions`));
    ok(await fits(), T(`${part} fits`));
    ok((await page.evaluate(() => window.__said.length)) === 0 || part !== 'lis', T('nothing speaks by itself'));
    if (part === 'lis') {
      const b = page.locator('[data-play]').first();
      await b.click();
      await page.waitForFunction(() => /Прослухано/.test(document.querySelector('[data-play]').textContent));
      ok(await b.isDisabled(), T('audio only once'));
      const q = qs[0], said = await page.evaluate(() => window.__said);
      ok(said.length === q.item.d.length + 3 && said[1] === q.item.q, T('dialogue spoken line by line'), said.join('|'));
      await page.evaluate(() => localStorage.setItem('jp.sound', 'off'));
      await page.locator('[data-play]').nth(1).click();
      ok(await page.locator('[data-on]').count() === 1, T('muted: offers to turn the sound on'));
      await page.click('[data-on]');
      await page.waitForFunction(() => /Прослухано/.test(document.querySelectorAll('[data-play]')[1].textContent));
      ok(true, T('plays after turning the sound on'));
    }
    // every 4th answer wrong, every 9th left out
    const wrongSet = i => i % 4 === 3, skip = i => i % 9 === 8;
    for (const [i, q] of qs.entries()) { total++; if (skip(i)) continue; if (!wrongSet(i)) right++; await page.locator(`label:has(input[name="${q.id}"][value="${wrongSet(i) ? 1 : 0}"])`).click(); }
    const n = qs.filter((_, i) => !skip(i)).length;
    ok((await page.textContent('[data-count]')) === `${n} / ${qs.length}`, T(`${part}: counter`));
    await shot(page, part);
    if (part === 'gram') { await page.reload({ waitUntil: 'networkidle' }); await page.waitForSelector('[data-done]'); ok(await page.locator('input:checked').count() === n, T('answers kept after a reload')); ok(/^\d+:\d\d$/.test(await page.textContent('[data-time]')), T('timer goes on')); }
    await page.click('[data-done]');
    ok(/Без відповіді: \d+/.test(await page.textContent('.modal-back')), T(`${part}: warns about empty answers`));
    await page.click('.modal-back [data-yes]');
  }
  await page.waitForSelector('.jm-total');
  ok(new RegExp(`Правильно ${right} з ${total}`).test(await page.textContent('.results')), T('score'), await page.textContent('.results'));
  ok(await page.locator('.jm-q').count() === total - right, T('only the mistakes are listed'));
  ok(await fits(), T('result fits')); await shot(page, 'result');
  await page.click('[data-only] [data-v="0"]');
  ok(await page.locator('.jm-q').count() === total && await page.locator('.jm-opt.right').count() === total, T('all questions with the right answer'));
  ok(await fits(), T('all questions fit')); await shot(page, 'result-all');
  ok(!/undefined|null|NaN|\{|\}/.test(await page.textContent('.jm')), T('clean text in the review'));
  await page.goto(BASE + '#/jlpt/test', { waitUntil: 'networkidle' });
  ok(await page.locator('.jm-h').count() === 1, T('attempt in the history'));
  // one part, time runs out
  await page.click('[data-c="part"] [data-v="voc"]'); await page.click('[data-start]'); await page.click('[data-go]'); await page.waitForSelector('[data-done]');
  await page.evaluate(() => { const k = 'jp.jlptMock.session', s = JSON.parse(localStorage.getItem(k)); s.end = Date.now() - 1; localStorage.setItem(k, JSON.stringify(s)); });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.score-ring');
  ok(/лише для всього тесту/.test(await page.textContent('.results')), T('time up → the part ends; no 180-point score for one part'));
  ok(!errs.length, T('no page errors'), errs.join(' | '));
  // no Japanese voice → text
  const p2 = await ctx.newPage();
  await p2.addInitScript('window.__noVoice = true;' + stub);
  await p2.goto(BASE + '#/jlpt/test', { waitUntil: 'networkidle' });
  await p2.click('[data-c="part"] [data-v="lis"]'); await p2.click('[data-start]'); await p2.click('[data-go]');
  await p2.locator('[data-play]').first().click(); await p2.click('[data-text]');
  ok(await p2.locator('.jm-script').count() === 1, T('no Japanese voice → the text can be shown'));
  await ctx.close();
}));
await browser.close(); srv.close();
console.log(issues.length ? `${passed} passed, ${issues.length} failed` : `${passed} passed\nALL JLPT MOCK UI CHECKS PASSED`);
process.exit(issues.length ? 1 : 0);
