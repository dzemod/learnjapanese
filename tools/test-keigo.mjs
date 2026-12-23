// node tools/test-keigo.mjs — «Ввічливість»: data + question rules (site/js/keigo-core.js).
import fs from 'fs';
import assert from 'assert/strict';
import { makeKeigo, rightVerb, sameForm, base, TYPES, STYLES } from '../site/js/keigo-core.js';
const D = JSON.parse(fs.readFileSync(new URL('../site/data/keigo.json', import.meta.url), 'utf8'));
const G = JSON.parse(fs.readFileSync(new URL('../site/data/grammar.json', import.meta.url), 'utf8'));
const pts = new Set(G.lessons.flatMap(l => l.points.map(p => `#/grammar/${l.lesson}/${p.id}`)));
for (const s of Object.values(STYLES)) assert(pts.has(s.ref), `no grammar point ${s.ref}`);
const naked = s => /[㐀-鿿々]/.test(s.replace(/\{[^{}]+\}/g, ''));
assert.equal(new Set(D.items.map(i => i.id)).size, D.items.length);
for (const it of D.items) {
  const all = [it.c, it.p, it.h, it.w];
  assert.equal(new Set(all.map(base)).size, 4, `${it.id}: four different sentences`);
  assert(all.every(s => s && !naked(s)) && !naked(it.x), `${it.id}: kanji without reading`);
  assert(['son', 'ken', 'tei'].includes(it.k) && it.to && it.uk && it.x, it.id);
  assert(!/(です|ます|ました|ません|ますか|ですか)[。？]?$/.test(it.c), `${it.id}: c is not plain`);
  assert(/(です|ます|ました|ません|ますか|ましたか|ですか|ください)。$/.test(it.p), `${it.id}: p is not polite`);
}
for (const v of D.verbs) for (const k of ['son', 'ken', 'tei']) for (const f of v[k] || []) assert(!naked(f), `${v.b}: ${f}`);
let n = 0;
for (let i = 0; i < 200; i++) for (const q of makeKeigo(D, Object.keys(TYPES), 40)) {
  n++;
  assert.equal(new Set(q.opts).size, q.opts.length);
  assert.equal(q.opts.filter(o => o === q.a).length, 1, q.key);
  assert(q.opts.length >= 3, q.key);
  if (q.t === 'verb') assert.equal(q.opts.filter(o => rightVerb(q, base(o))).length, 1, `two right answers: ${q.key}`);
  if (q.t === 'conv') assert(!q.opts.includes(q.from));
}
assert(sameForm('{召|め}し{上|あ}がります', '召し上がります') && sameForm('{召|め}し{上|あ}がります', 'めしあがります') && sameForm('{召|め}し{上|あ}がります', '召しあがります'));
assert(!sameForm('{召|め}し{上|あ}がります', 'いただきます') && !sameForm('{召|め}します', ''));
assert.deepEqual(makeKeigo(D, [], 10), []);
const pool = D.verbs.reduce((s, v) => s + ['son', 'ken', 'tei'].filter(k => v[k]).length, 0);
assert.equal(makeKeigo(D, ['verb'], 40).length, Math.min(40, pool), 'every verb question is reachable');
console.log(`${D.items.length} sentences, ${D.verbs.length} verbs, ${n} questions checked\nALL KEIGO TESTS PASSED`);
