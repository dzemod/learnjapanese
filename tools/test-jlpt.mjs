// JLPT lookup (site/js/jlpt.js) with the real site/data/jlpt.json: the strict matching rule, the reviewed labels file
// site/data/jlpt-labels.json (only source of card badges), the kanji books.
//   node tools/test-jlpt.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const J = await import(pathToFileURL(path.join(ROOT, 'site/js/jlpt.js')).href);
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'site/data/jlpt.json'), 'utf8'));
J.setJlptData(data);
let passed = 0;
const fails = [];
const ok = (c, name) => { if (c) passed++; else { fails.push(name); console.log('FAIL', name); } };

ok(J.LEVELS.every(n => data.w[n].length > 500 && data.k[n].length >= 79), 'all five levels have words and kanji');
const all = J.LEVELS.flatMap(n => data.w[n]);
ok(new Set(all).size === all.length, 'every word on one level only');
ok(all.every(k => /^[^|～〜()（）]+\|[^|～〜()（）]+$/.test(k)), 'keys "form|reading" without notes or ～');

// strict rule (jlpt.js strictKey): form AND kana of ONE list entry
const cases = [
  ['会います', 'あいます', 'I', 5, 'verb ます-form → dictionary form'],
  ['食べます', 'たべます', 'II', 5, 'group II verb'],
  ['結婚します', 'けっこんします', 'III', 5, 'する-verb → noun'],
  ['2つ', 'ふたつ', '', 5, 'digits → kanji numerals'],
  ['足', 'あし', '', 5, 'list alternatives 足;脚'],
  ['先生', 'せんせい', '', 5, 'noun'],
  ['ああ', '', '', 5, 'kana word written in kana on the list'],
  ['すみません。', '', '', 3, 'final 。 ignored'],
  ['生活', 'せいかつ', '', 4, 'list reading without する (correction 2026-12-22)'],
  ['もも', '', '', 0, 'もも: kana-only, the list has only 股/腿 (thigh) — no reading-only match'],
  ['はがき', '', '', 0, 'kana-only card, list writes it with kanji → no level'],
  ['なす', '', '', 0, 'kana-only なす ≠ 為す'],
  ['土', 'ど', '', 0, 'same kanji, other reading (土|つち) → no level'],
  ['一月', 'いちがつ', '', 0, '一月|ひとつき has another reading → no level'],
  ['夫／主人', 'おっと／しゅじん', '', 0, 'two entries match → no level'],
  ['月・水・金', 'げつ・すい・きん', '', 0, 'every word of a multi-word card must match'],
  ['あれ？', '', '', 0, 'あれ？ (interjection) ≠ あれ'],
];
for (const [ja, rd, g, want, name] of cases) { const n = J.wordLevel(ja, rd, g); ok(n === want, `${name}: ${ja} → N${n} (want N${want})`); }
ok(J.wordLevel('ニューヨーク') === 0 && J.wordLevel('') === 0, 'names / empty: no level');
ok(!all.some(k => { const [f, r] = k.split('|'); return /する$/.test(r) && !/る$/.test(f); }), 'no list noun carries する in its reading');
ok(J.kanjiLevel('日') === 5 && J.kanjiLevel('働') === 3 && J.kanjiLevel('x') === 0, 'kanji levels');
ok(J.jlptChip(3).includes('N3') && J.jlptChip(0) === '', 'chip HTML');

// ----- reviewed labels: data/jlpt-labels.json is the only source of a card's badge -----
const allSets = JSON.parse(fs.readFileSync(path.join(ROOT, 'site/data/sets.json'), 'utf8')).sets;
const LJ = JSON.parse(fs.readFileSync(path.join(ROOT, 'site/data/jlpt-labels.json'), 'utf8'));
J.setJlptLabels(LJ);
const L = LJ.labels, byId = new Map();
for (const s of allSets) for (const c of s.cards) byId.set(c.id, c);
// a card as the site shows it (store.js): japanese = kanji or kana, reading = kana only when there is kanji
const shown = c => ({ id: c.id, japanese: c.kanji || c.kana, reading: c.kanji ? c.kana : '', verbGroup: c.verbGroup });
let badges = 0, stray = [];
for (const c of byId.values()) {
  const html = J.labelHTML(J.cardLabel(shown(c)));
  if (html) badges++;
  if (html && !L[c.id]) stray.push(c.id);
  if (!html && L[c.id]) stray.push('missing ' + c.id);
}
ok(!stray.length, 'a card shows a level badge only if it is in jlpt-labels.json', stray.slice(0, 10).join(' '));
ok(badges === Object.keys(L).length && badges > 1500, `badges = labels: ${badges}`);
ok(!L['mnn-30-9'] && J.labelHTML(J.cardLabel(shown(byId.get('mnn-30-9')))) === '', 'mnn-30-9 しまいます: no level badge');
const momo = [...byId.values()].filter(c => c.kana === 'もも' && /персик/.test(c.ukrainian));
ok(momo.length >= 1 && momo.every(c => !L[c.id] && J.labelHTML(J.cardLabel(shown(c))) === ''), 'もも (персик): no level badge', momo.map(c => c.id).join(' '));
ok(J.cardLabel({ ...shown(byId.get('mnn-01-3')), japanese: 'x' }) === null, 'a card edited since the review loses its label');
const bad = [];
for (const [id, l] of Object.entries(L)) {
  const c = byId.get(id);
  if (!c) { bad.push(`${id}: no card`); continue; }
  const w = c.kanji || c.kana, r = c.kanji ? c.kana : '';
  if (l.w !== w || l.r !== r) bad.push(`${id}: word/reading differ from the card`);
  if (!J.LEVELS.flatMap(n => data.w[n]).includes(l.e) || J.keyLevel(l.e) !== l.n) bad.push(`${id}: entry ${l.e} not on level N${l.n}`);
  if (J.strictKey(w, r, c.verbGroup) !== l.e) bad.push(`${id}: entry ${l.e} does not have the same form and reading`);
  if (typeof l.s !== 'string' || l.s.length > 40 || /[A-Za-zыэъё]/.test(l.s) || /[()]/.test(l.s.replace(/\([^()]*\)/g, ''))) bad.push(`${id}: sense «${l.s}»`);
  if (!l.g) bad.push(`${id}: no English gloss`);
  const html = J.labelHTML(l);
  if (l.s ? !html.includes(` (${l.s})`) : /jl-sense/.test(html)) bad.push(`${id}: bracket text`);
}
ok(!bad.length, 'every label: a card, a list entry with the same form and reading, a short sense in brackets or none', bad.slice(0, 10).join('; '));
// no other card renderer computes a level
const src = f => fs.readFileSync(path.join(ROOT, 'site/js', f), 'utf8');
ok(!/wordLevel|strictKey/.test(src('modes.js') + src('views.js') + src('jlpt-view.js')), 'card views use the labels file only (no wordLevel / strictKey)');
ok(!fs.readdirSync(path.join(ROOT, 'site/js')).some(f => /新完全/.test(src(f))), 'nothing reads the 新完全 sheet');
const kb = JSON.parse(fs.readFileSync(path.join(ROOT, 'site/data/kanji.json'), 'utf8'));
const ks = kb.books.flatMap(b => b.lessons.flatMap(l => l.kanji.map(k => k.kanji)));
ok(ks.filter(ch => J.kanjiLevel(ch)).length >= 990, 'kanji books: ≥ 990 of 1000 have a level');
ok([...data.k[5]].every(ch => ks.includes(ch)), 'every N5 kanji is in the kanji books');

console.log(`${passed} passed, ${fails.length} failed`);
process.exit(fails.length ? 1 : 0);
