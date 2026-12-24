// «Пари дієслів» + «Числа й лічильники»: data, readings, one right option per question, typed answers.   node tools/test-pairs.mjs
import fs from 'fs';
import assert from 'assert';
import { makePairs, rightPair, forms, poolFor, TYPES } from '../site/js/pairs-core.js';
import { COUNTERS, makeCounters, numKana, yen, clock, dayKana, rightDigits, GROUPS, MODES } from '../site/js/counters-core.js';
import { conjugate } from '../site/js/conjugate.js';
const D = JSON.parse(fs.readFileSync(new URL('../site/data/pairs.json', import.meta.url), 'utf8'));
const sets = JSON.parse(fs.readFileSync(new URL('../site/data/sets.json', import.meta.url), 'utf8')).sets.filter(s => /^mnn/.test(s.id));
const kana = s => s.replace(/\{[^|}]+\|([^}]+)\}/g, '$1'), base = s => s.replace(/\{([^|}]+)\|[^}]+\}/g, '$1');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const lessonOf = v => { const ls = sets.flatMap(s => s.cards.filter(c => c.kana === kana(v[0]) && c.verbGroup === v[1] && (!c.kanji || !/\{/.test(v[0]) || c.kanji === base(v[0]))).map(() => +s.id.slice(4))); return ls.length ? Math.min(...ls) : 0; };
ok(new Set(D.pairs.map(p => p.id)).size === D.pairs.length, 'ids');
for (const p of D.pairs) {
  const li = lessonOf(p.i), lt = lessonOf(p.t);
  ok((li && lt ? Math.max(li, lt) : 0) <= (p.l || 0), `${p.id}: lesson ${p.l}, textbook ${li}/${lt}`);
  ok(!!p.l === !!(li && lt), `${p.id}: in the textbook`);
  ok(new Set(Object.values(forms(p))).size === 8 && !Object.values(forms(p)).join().includes('null'), `${p.id}: forms`);
  for (const s of ['i', 't']) { const d = conjugate(p[s][0], p[s][1], 'dict'); for (const f of [p[s][0], d]) ok(rightPair(p, s, kana(f)) && rightPair(p, s, base(f)), f); ok(!rightPair(p, s, kana(p[s === 'i' ? 't' : 'i'][0])), `${p.id}: other verb`); }
}
for (let i = 0; i < 300; i++) for (const q of makePairs(D, Object.keys(TYPES), ['30', '50', 'all'][i % 3], 20)) if (q.opts) assert(q.opts.filter(o => o === q.a).length === 1 && new Set(q.opts).size === q.opts.length, q.key);
ok(poolFor(D, '30').length >= 7 && makePairs(D, ['state'], '30', 10).length === 10, 'narrow range still gives a full quiz');
const f1 = forms(D.pairs[0]); ok(base(f1.iru) === 'ドアが開いています' && base(f1.aru) === 'ドアが開けてあります', 'aku');
// counters: hand-written expected readings
const R = { hon: 'いっぽん にほん さんぼん よんほん ごほん ろっぽん ななほん はっぽん きゅうほん じゅっぽん', hiki: 'いっぴき にひき さんびき よんひき ごひき ろっぴき ななひき はっぴき きゅうひき じゅっぴき', hai: 'いっぱい にはい さんばい よんはい ごはい ろっぱい ななはい はっぱい きゅうはい じゅっぱい', satsu: 'いっさつ にさつ さんさつ よんさつ ごさつ ろくさつ ななさつ はっさつ きゅうさつ じゅっさつ', soku: 'いっそく にそく さんぞく よんそく ごそく ろくそく ななそく はっそく きゅうそく じゅっそく', chaku: 'いっちゃく にちゃく さんちゃく よんちゃく ごちゃく ろくちゃく ななちゃく はっちゃく きゅうちゃく じゅっちゃく', ken: 'いっけん にけん さんげん よんけん ごけん ろっけん ななけん はっけん きゅうけん じゅっけん', kai: 'いっかい にかい さんかい よんかい ごかい ろっかい ななかい はっかい きゅうかい じゅっかい', fl: 'いっかい にかい さんがい よんかい ごかい ろっかい ななかい はっかい きゅうかい じゅっかい', sai: 'いっさい にさい さんさい よんさい ごさい ろくさい ななさい はっさい きゅうさい じゅっさい', nin: 'ひとり ふたり さんにん よにん ごにん ろくにん しちにん はちにん きゅうにん じゅうにん', mai: 'いちまい にまい さんまい よんまい ごまい ろくまい ななまい はちまい きゅうまい じゅうまい', dai: 'いちだい にだい さんだい よんだい ごだい ろくだい ななだい はちだい きゅうだい じゅうだい', tsu: 'ひとつ ふたつ みっつ よっつ いつつ むっつ ななつ やっつ ここのつ とお' };
for (const [c, s] of Object.entries(R)) ok(s.split(' ').every((x, i) => COUNTERS[c].r[i + 1][0] === x), `${c}: ${Object.values(COUNTERS[c].r).map(x => x[0])}`);
ok(Object.keys(R).length === Object.keys(COUNTERS).length, 'every counter checked');
for (const [x, y] of [[300, 'さんびゃく'], [600, 'ろっぴゃく'], [800, 'はっぴゃく'], [3000, 'さんぜん'], [8000, 'はっせん'], [1000, 'せん'], [3860, 'さんぜんはっぴゃくろくじゅう'], [15, 'じゅうご'], [10000, 'いちまん'], [25000, 'にまんごせん']]) ok(numKana(x) === y, y);
ok(yen(4)[0] === 'よえん' && yen(104)[0] === 'ひゃくよえん', 'yen');
ok(clock(7, 40)[0] === 'しちじよんじゅっぷん' && clock(4, 30).includes('よじはん') && clock(9, 5)[0] === 'くじごふん' && clock(12, 13)[0] === 'じゅうにじじゅうさんぷん' && clock(1, 0)[0] === 'いちじ', 'time');
for (const [d, k] of [[1, 'ついたち'], [4, 'よっか'], [8, 'ようか'], [14, 'じゅうよっか'], [17, 'じゅうしちにち'], [19, 'じゅうくにち'], [20, 'はつか'], [24, 'にじゅうよっか'], [31, 'さんじゅういちにち']]) ok(dayKana(d)[0] === k, k);
ok(rightDigits({ d: [4, 8] }, '4/8') && rightDigits({ d: [4, 8] }, '4月8日') && !rightDigits({ d: [4, 8] }, '4/4') && rightDigits({ d: [3800] }, '3 800') && rightDigits({ d: [3800] }, '３８００円') && rightDigits({ d: [7, 30], sub: 'time' }, '7時半') && rightDigits({ d: [7], sub: 'time' }, '7:00') && !rightDigits({ d: [7], sub: 'time' }, '7:10'), 'digits');
for (let i = 0; i < 300; i++) { const qs = makeCounters({ groups: Object.keys(GROUPS), modes: Object.keys(MODES), n: 20 }); assert(qs.length === 20); for (const q of qs) { assert(q.m === 'which' ? q.opts.length === 4 && new Set(q.opts).size === 4 && q.opts.includes(q.a) : q.all[0] && !/undefined/.test(q.all.join()), JSON.stringify(q)); if (q.m === 'listen') assert(rightDigits(q, q.w), q.w); } }
ok(!makeCounters({ groups: ['day'], modes: ['which'], n: 5 }).length, 'no counters chosen → no «which»');
console.log(`${n} checks passed`);
