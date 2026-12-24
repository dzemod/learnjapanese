// Browser QA of the matching questions in both directions (Exam, 320 / 375 / 1280 px): 4 options, right answer in
// changing places, layout, readings, the note about a wrong choice, listening, old settings get the new type.
//   node tools/qa-match.mjs   → screenshots in qa/match/
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { serve } from './qa-sensei.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(process.env.QA_MODULES ? path.join(process.env.QA_MODULES, 'x.js') : path.join(ROOT, 'x.js'));
const { chromium } = require('playwright-core');
const OUT = path.join(ROOT, 'qa/match');
fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(), BASE = `http://localhost:${srv.address().port}/`;
let passed = 0; const issues = [];
const ok = (c, name, extra = '') => { if (c) passed++; else { issues.push(name); console.log('FAIL', name, extra); } };
const browser = await chromium.launch({ executablePath: process.env.QA_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
await Promise.all([320, 375, 1280].map(async width => {
  const ctx = await browser.newContext({ viewport: { width, height: 812 }, isMobile: width < 500, hasTouch: width < 500, locale: 'uk-UA' });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 400)));
  for (const type of ['um', 'tj', 'l']) {
    const T = s => `${width} ${type}: ${s}`;
    // «old» settings without umAdded: with tj / tu chosen the new type must appear
    await page.goto(BASE + '#/', { waitUntil: 'networkidle' });
    await page.evaluate(t => { sessionStorage.clear(); localStorage.setItem('jp.examPresets.last', JSON.stringify({ name: '', part: 'all', from: 1, to: 50, tsAdded: true, wtAdded: true, umAdded: t !== 'tj', mine: false, kanji: false, types: [t], count: 50, mock: false, timer: 0 })); }, type);
    await page.goto(BASE + '#/exam'); await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('[data-start]');
    if (width === 1280 || type === 'um') await page.screenshot({ path: path.join(OUT, `setup-${type}-${width}.png`), fullPage: true });
    await page.click('[data-start]');
    await page.waitForSelector('.ex-answer .choice');
    const qs = await page.evaluate(() => JSON.parse(sessionStorage.getItem('jp.examSession')).qs);
    const kinds = new Set(qs.map(q => q.type));
    ok(type === 'tj' ? kinds.has('um') && kinds.has('tj') : kinds.size === 1 && kinds.has(type), T('types in the session'), [...kinds].join());
    if (type !== 'l') {
      const pos = [0, 0, 0, 0]; qs.forEach(q => pos[q.options.findIndex(o => o.v === q.answer)]++);
      ok(qs.length === 50 && pos.every(n => n > 0 && n < 30), T('50 questions, right answer in all 4 places'), pos.join('/'));
      const order = qs.map(q => q.lesson).join(); ok(order !== qs.map(q => q.lesson).sort((a, b) => a - b).join(), T('question order is mixed'));
      ok(qs.every(q => new Set(q.options.map(o => o.v)).size === 4), T('4 different options'));
    }
    for (let i = 0; i < 12; i++) {
      await page.waitForSelector('.ex-answer .choice:not([disabled])');
      const q = qs[i], at = q.options.findIndex(o => o.v === q.answer), good = i % 3 === 0, idx = good ? at : (at + 1) % 4;
      const lay = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth <= innerWidth + 1, cut: [...document.querySelectorAll('.ex-answer .choice')].filter(b => b.scrollWidth > b.clientWidth + 1).length, n: document.querySelectorAll('.ex-answer .choice').length, bare: [...document.querySelectorAll('.ex-answer .choice span[lang=ja]')].filter(e => /[一-鿿]/.test(e.textContent.replace(/[一-鿿々]+\([ぁ-ん]+\)/g, '')) && !e.querySelector('ruby, rt, .rd, small')).length }));
      ok(lay.wide && !lay.cut && lay.n === 4, T(`question ${q.uid} fits`), JSON.stringify(lay));
      if (i < 2) await page.screenshot({ path: path.join(OUT, `${type}-q${i}-${width}.png`), fullPage: true });
      if (i % 2) await page.keyboard.press(String(idx + 1)); else await page.locator('.ex-answer .choice').nth(idx).click();
      await page.waitForSelector('[data-next]');
      const why = await page.locator('.ex-why').count() ? await page.textContent('.ex-why') : '';
      if (good) ok(!why, T('no note after a right answer'), why);
      else if (q.options[idx].m) ok(/Вибране речення означає|Такий переклад мало б речення/.test(why), T(`note about the wrong choice ${q.uid}`), why);
      if (i === 1) await page.screenshot({ path: path.join(OUT, `${type}-wrong-${width}.png`), fullPage: true });
      await page.click('[data-next]');
    }
  }
  ok(!errs.length, `${width}: no page errors`, errs.join(' | '));
  await ctx.close();
}));
await browser.close(); srv.close();
console.log(`${passed} checks passed, ${issues.length} problems`);
process.exit(issues.length ? 1 : 0);
