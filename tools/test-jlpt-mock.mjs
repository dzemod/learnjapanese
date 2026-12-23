// node tools/test-jlpt-mock.mjs — JLPT mock test: bank, variants, shuffling, scoring, audio scripts.
import fs from 'fs';
import assert from 'assert/strict';
import { PARTS, TASKS, MINUTES, questions, flat, shuffleOptions, score, audioLines } from '../site/js/jlpt-mock-core.js';
const bank = JSON.parse(fs.readFileSync(new URL('../site/data/jlpt-mock.json', import.meta.url), 'utf8'));
const jl = JSON.parse(fs.readFileSync(new URL('../site/data/jlpt.json', import.meta.url), 'utf8')).k;
const naked = (s, ok) => [...String(s).replace(/\{[^{}]+\}/g, '')].filter(c => /[一-鿿]/.test(c) && !ok.has(c));
// fixed seed: the place check below gives the same result on every run
let seed = 20261224;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const want = { 5: { voc: 21, gram: 22, lis: 17 }, 4: { voc: 27, gram: 26, lis: 17 } };
for (const lv of [5, 4]) {
  const okK = new Set([].concat(jl[5], lv === 4 ? jl[4] : []).join(''));
  const ids = [];
  for (const v of [1, 2]) {
    const bl = questions(bank, lv, v), qs = flat(bl);
    ids.push(qs.map(q => q.id));
    for (const p of Object.keys(PARTS)) { assert.equal(flat(questions(bank, lv, v, [p])).length, want[lv][p], `N${lv} v${v} ${p}`); assert(MINUTES[lv][p] > 0); }
    for (const q of qs) {
      assert(TASKS[q.type] && q.opts.every(Boolean) && new Set(q.opts).size === q.opts.length, q.id);
      assert.equal(q.opts.length, ['expr', 'quick'].includes(q.type) ? 3 : 4, q.id);
      if (!['expr', 'quick', 'write'].includes(q.type)) for (const s of [...q.opts, q.item.t, q.item.b, q.item.e, ...(['task', 'point'].includes(q.type) ? [] : [q.item.s])].filter(Boolean)) assert.deepEqual(naked(s, okK), [], `${q.id}: kanji above the level without a reading in «${s}»`);
      assert(q.item.uk, `${q.id}: no translation`);
    }
    // the right answer is spread over all places; star never shows the solved order
    const pos = {};
    for (let i = 0; i < 300; i++) { const perm = shuffleOptions(bl, rnd); for (const q of qs) { const p = perm[q.id]; assert.deepEqual([...p].sort(), q.opts.map((_, k) => k)); (pos[q.opts.length] ||= [0, 0, 0, 0])[p.indexOf(0)]++; if (q.type === 'star') assert.notEqual(p.join(), '1,2,0,3'); } }
    for (const [n, a] of Object.entries(pos)) { const s = a.reduce((x, y) => x + y); for (let i = 0; i < +n; i++) assert(Math.abs(a[i] / s - 1 / n) < 0.03, `place ${i} of ${n}: ${a}`); }
    // scoring
    const all = Object.fromEntries(qs.map(q => [q.id, 0]));
    const best = score(bl, all, lv);
    assert.deepEqual([best.total, best.lang, best.lis, best.pass], [180, 120, 60, true]);
    assert.deepEqual([score(bl, {}, lv).total, score(bl, {}, lv).pass], [0, false]);
    const deaf = score(bl, Object.fromEntries(qs.filter(q => !PARTS.lis.types.includes(q.type)).map(q => [q.id, 0])), lv);
    assert.deepEqual([deaf.total, deaf.pass], [120, false], 'listening below its minimum = not passed');
    const part = questions(bank, lv, v, ['gram']);
    assert.equal(score(part, {}, lv).total, undefined, 'no 180-point score for one part');
    // audio
    for (const q of qs.filter(q => PARTS.lis.types.includes(q.type))) {
      const perm = shuffleOptions(bl)[q.id], L = audioLines(q, perm);
      assert(L.every(l => /^[NMF]$/.test(l.who) && l.t.trim() && !/[{}|]/.test(l.t)), q.id);
      if (q.opts.length === 3) assert.equal(L[perm.indexOf(0) * 2 + 2].t, q.item.o[0], 'spoken order = shown order');
    }
  }
  assert(!ids[0].some(i => ids[1].includes(i)), 'variants share no question');
  const st = JSON.stringify; const texts = flat([1, 2].flatMap(v => questions(bank, lv, v))).map(q => st([q.item.s || q.item.b || q.item.t, q.item.t || '', q.sub ?? '', q.item.q || '', q.item.d || '', q.item.w || ''])); 
  assert.equal(new Set(texts).size, texts.length, `N${lv}: repeated question`);
  console.log(`N${lv}: 2 × ${ids[0].length} questions`);
}
console.log('ALL JLPT MOCK TESTS PASSED');
