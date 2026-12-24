// Browser QA of «Мої слабкі місця», «План до екзамену», «Диктант», «Щоденник», «Пошук» (320, 375, 1280 px; Puter.js mocked).
//   node tools/qa-plus.mjs   → qa/plus/
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { serve, mockPuter } from './qa-sensei.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(process.env.QA_MODULES ? path.join(process.env.QA_MODULES, 'x.js') : path.join(ROOT, 'x.js'));
const { chromium } = require('playwright-core');
const OUT = path.join(ROOT, 'qa/plus'); fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(), BASE = `http://localhost:${srv.address().port}/`;
let passed = 0; const issues = [];
const ok = (c, name, extra = '') => { if (c) passed++; else { issues.push(name); console.log('FAIL', name, extra); } };
const browser = await chromium.launch({ executablePath: process.env.QA_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const exam = JSON.parse(fs.readFileSync(path.join(ROOT, 'site/data/exam.json'), 'utf8')).lessons.flatMap(l => l.items).filter(i => i.t === 'ts');
const byJa = new Map(exam.map(i => [i.k.map(t => t[0]).join(''), i]));
const DIARY = 'S ||| きのう学校にいきます。 ||| きのう学校に行きました。 ||| きのうがっこうにいきました。 ||| Учора я ходив до школи. ||| Дія вже минула, тому ました.\nS ||| たのしかったです。 ||| たのしかったです。 ||| たのしかったです。 ||| Було весело. ||| OK\nN ||| Гарний запис, пишіть щодня!';
await Promise.all([320, 375, 1280].map(async width => {
  const ctx = await browser.newContext({ viewport: { width, height: 812 }, isMobile: width < 500, hasTouch: width < 500, locale: 'uk-UA' });
  await mockPuter(ctx, { reply: { text: DIARY } });
  await ctx.addInitScript(() => { window.__said = []; if (window.speechSynthesis) speechSynthesis.speak = u => window.__said.push(u.text); });
  const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 400)));
  const T = s => `${width}: ${s}`, fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const shot = async n => { ok(await fits(), T(n + ' fits')); await page.waitForTimeout(350); await page.screenshot({ path: path.join(OUT, `${n}-${width}.png`), fullPage: true }); };
  const go = async h => { await page.goto(BASE + h, { waitUntil: 'networkidle' }); };
  await go('#/');
  for (const h of ['#/weak', '#/dictation', '#/diary']) ok(await page.locator(`.drill-entry[href="${h}"]`).isVisible(), T('entry ' + h));
  // ---- weak spots
  await page.click('.drill-entry[href="#/weak"]'); await page.waitForSelector('.empty'); await shot('weak-empty');
  await page.evaluate(() => {
    const now = Date.now(), g = (l, p) => ({ type: 'p', weak: 'に', ref: { kind: 'g', lesson: l, point: p } });
    localStorage.setItem('jp.examHistory', JSON.stringify([{ at: now - 864e5, name: 'x', n: 10, ok: 4, pct: 40, byType: {}, mistakes: [g(14, '14-4'), g(14, '14-4'), g(14, '14-4'), g(30, '30-1'), { type: 'k', weak: '妻', ref: { kind: 'k', lessonId: 'k300-01', kanjiId: 'k300-001' } }] }]));
    const P = {}; for (let i = 1; i <= 6; i++) P[`mnn-05/mnn-05-${i}`] = { c: 1, w: 5, lvl: 1, last: now - 1000 * i, star: false };
    localStorage.setItem('jp.progress', JSON.stringify(P));
    localStorage.setItem('jp.drill.stats', JSON.stringify({ te: { n: 10, ok: 3 } }));
    localStorage.setItem('jp.pairs.stats', JSON.stringify({ 'v:aku': { n: 4, ok: 0 }, 'v:kieru': { n: 4, ok: 1 } }));
    localStorage.setItem('jp.counters.stats', JSON.stringify({ hon: { n: 5, ok: 1 }, d8: { n: 3, ok: 0 }, time: { n: 9, ok: 3 } }));
    localStorage.setItem('jp.jlptMock.history', JSON.stringify([{ at: now, level: 'N5', pct: 41 }]));
  });
  await go('?1#/weak'); await page.waitForSelector('.wk-item');
  ok(await page.locator('.wk-item').count() === 5, T('five spots')); await shot('weak');
  await page.click('[data-all]'); ok(await page.locator('.wk-item').count() >= 7 && !/undefined|null/.test(await page.textContent('.wk')), T('all spots')); await shot('weak-all');
  await page.locator('.wk-item', { hasText: 'Слова' }).locator('button').click(); await page.waitForSelector('.answer-input');
  const w0 = await page.evaluate(() => { const S = JSON.parse(sessionStorage.getItem('jp.weakWords')); return { n: S.qs.length, id: S.qs[0].id }; });
  const card = JSON.parse(fs.readFileSync(path.join(ROOT, 'site/data/sets.json'), 'utf8')).sets.find(s => s.id === 'mnn-05').cards.find(c => c.id === w0.id);
  await page.fill('.answer-input', card.kana.replace(/\[.*?\]|[～。]/g, '')); await page.keyboard.press('Enter'); await page.waitForSelector('[data-next]');
  ok(w0.n === 6 && /Правильно!/.test(await page.textContent('.feedback')), T('word quiz'), card.kana);
  ok(await page.evaluate(id => JSON.parse(localStorage.getItem('jp.progress'))['mnn-05/' + id].c === 2, w0.id), T('answer counted in the word schedule'));
  await shot('weak-words');
  await go('?2#/weak'); await page.locator('.wk-item', { hasText: 'Урок 14' }).locator('button').click(); await page.waitForURL(/exam\/run/);
  const es = await page.evaluate(() => JSON.parse(sessionStorage.getItem('jp.examSession')).qs.map(q => q.ref.point)); ok(es.length > 3 && es.every(p => p === '14-4'), T('grammar spot opens its own questions'), es.join());
  await page.evaluate(() => sessionStorage.clear());
  // ---- plan
  await go('?3#/exam'); await page.click('.pl-invite'); await page.waitForSelector('.pl-form');
  await page.click('.pl-form .btn.primary'); ok(/Вкажіть дату/.test(await page.textContent('[role=alert]')), T('plan: date needed'));
  const d = await page.evaluate(() => { const x = new Date(); x.setDate(x.getDate() + 12); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; });
  await page.fill('[name=date]', d); await page.fill('[name=from]', '34'); await page.fill('[name=to]', '42'); await page.fill('[name=name]', 'Модуль 2'); await shot('plan-form');
  await page.click('.pl-form .btn.primary'); await page.waitForSelector('.pl-day');
  ok(await page.locator('.pl-task').count() === 30 && /12 днів до екзамену/.test(await page.textContent('.hero')), T('plan: every task'), String(await page.locator('.pl-task').count())); await shot('plan');
  await page.locator('.pl-day.now [data-done]').first().check(); ok(/Виконано 1 з 30/.test(await page.textContent('.pl')), T('plan: tick'));
  await go('?4#/'); ok(/Модуль 2/.test(await page.textContent('.pl-card')) && await page.locator('.pl-card .pl-task.done').count() === 1, T('home card')); await shot('home');
  await go('?5#/plan'); await page.locator('[data-run^="e"]').first().click(); await page.waitForSelector('.ex-setup [name=from]');
  ok(await page.inputValue('[name=from]') === '34' && await page.inputValue('[name=to]') === '34', T('small exam: lesson chosen'));
  await go('?6#/plan'); await page.locator('[data-run="m1"]').click(); await page.waitForSelector('.ex-setup [name=from]');
  ok(await page.inputValue('[name=from]') === '34' && await page.inputValue('[name=to]') === '42', T('mock exam: all lessons'));
  await go('?7#/plan'); await page.click('[data-del]'); await page.waitForSelector('.pl-form'); await page.click('#toast button'); ok(await page.waitForSelector('.pl-day').then(() => true), T('delete + undo'));
  // ---- dictation
  await go('?8#/dictation'); await page.fill('[name=to]', '5'); await page.click('[data-n] [data-v="5"]'); await shot('dict-setup'); await page.click('[data-start]');
  for (let i = 0; i < 5; i++) {
    await page.waitForSelector('.dt-card textarea:not([disabled])');
    ok(await page.evaluate(() => window.__said.length) === i, T('no sound before the click'));
    await page.click(i % 2 ? '[data-slow]' : '[data-play]');
    const it = byJa.get(await page.evaluate(() => window.__said.at(-1))); ok(!!it, T('sentence spoken'));
    const kana = it.k.filter(t => t[2] !== 's').map(t => t[1] || t[0]).join('');
    if (i === 4) await page.click('[data-dk]');
    else { await page.fill('.dt-card textarea', i === 0 ? it.k.map(t => t[0]).join('') : i === 1 ? kana : i === 2 ? kana.slice(0, -4) : 'わかりません'); await page.keyboard.press('Enter'); }
    await page.waitForSelector('.dt-out [data-next]');
    const fb = await page.textContent('.dt-out .feedback');
    ok(i < 2 ? /Правильно! · 100%/.test(fb) : i === 4 ? /Ось це речення/.test(fb) : !/Правильно!/.test(fb), T('dictation verdict ' + i), fb);
    if (i !== 1) await shot('dict-' + i);
    await page.click('[data-next]');
  }
  await page.waitForSelector('.results'); ok(/Без помилок: 2 з 5/.test(await page.textContent('.results')), T('dictation result')); await shot('dict-result');
  // ---- diary
  await go('?9#/diary'); await page.fill('#di-text', 'Привіт'); await page.click('.di-form .btn.primary'); ok(!(await page.$('.di-e')), T('diary needs Japanese'));
  await page.fill('#di-text', 'きのう学校にいきます。たのしかったです。'); await page.reload({ waitUntil: 'networkidle' }); ok(/きのう/.test(await page.inputValue('#di-text')), T('draft kept'));
  await page.click('.di-form .btn.primary'); await page.waitForSelector('.di-res');
  ok(await page.locator('.di-res li').count() === 2 && /行きました/.test(await page.textContent('.di-e')) && await page.inputValue('#di-text') === '', T('corrected entry')); await shot('diary');
  await page.click('[data-cards]'); await page.waitForTimeout(200); if (await page.$('.modal-back [data-cancel]')) await page.click('.modal-back [data-cancel]');
  ok(await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('jp.custom')).newSets.find(x => x.title === 'Щоденник'); return s?.cards.length === 2; }) && /вже в уроці/.test(await page.textContent('.di-e')), T('cards added once'));
  await page.evaluate(() => { window.__pm.reply = { text: 'Просто текст <img src=x onerror=alert(1)> без формату' }; }); await page.fill('#di-text', '犬です。'); await page.click('.di-form .btn.primary'); await page.waitForSelector('.di-raw');
  ok(!(await page.$('.di-raw img')), T('other answer is shown as safe text'));
  await page.evaluate(() => { window.__pm.reply = { reject: new Error('down') }; }); await page.fill('#di-text', '猫です。'); await page.click('.di-form .btn.primary'); await page.waitForSelector('.di-e .ask-err');
  ok(/猫です/.test(await page.textContent('.di-e')) && await page.locator('[data-check]').count() === 1, T('AI failure: the entry stays, can be checked again'));
  await page.locator('[data-del]').first().click(); ok(await page.locator('.di-e').count() === 2, T('entry deleted'));
  // ---- search
  await go('?10#/'); if (await page.$('#syncbar.show [data-hide]')) await page.click('#syncbar [data-hide]'); await page.click('#search-btn'); await page.waitForSelector('.sr-box input');
  for (const [q, want] of [['погода', '天気'], ['tenki', '天気'], ['妻', '妻'], ['てあります', 'あります']]) { await page.fill('.sr-box input', q); await page.waitForFunction(w => [...document.querySelectorAll('.sr-g')].some(x => x.textContent.includes(w)), want, { timeout: 8000 }).then(() => ok(true), () => ok(false, T('search ' + q))); if (q !== '妻') await shot('search-' + (q === 'погода' ? 'uk' : q === 'tenki' ? 'latin' : 'ja')); }
  await page.fill('.sr-box input', 'щщщщ'); await page.waitForFunction(() => /нічого не знайдено/.test(document.querySelector('.sr-out').textContent)); ok(true);
  await page.fill('.sr-box input', '妻'); await page.waitForSelector('.sr-k'); await page.click('.sr-k'); await page.waitForURL(/#\/kanji\/k\d/); await page.goBack(); await page.waitForSelector('.sr-g'); ok(await page.inputValue('.sr-box input') === '妻', T('back keeps the search'));
  await go('?11#/grammar'); await page.keyboard.press('Control+k'); ok(await page.waitForSelector('.sr-box input').then(() => true), T('Ctrl+K'));
  ok(!errs.length, T('no page errors'), errs.join(' | '));
  await ctx.close();
}));
await browser.close(); srv.close();
console.log(`${passed} passed, ${issues.length} failed`);
process.exit(issues.length ? 1 : 0);
