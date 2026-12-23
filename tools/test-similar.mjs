// node tools/test-similar.mjs — «Схожі канджі»: data + question rules (site/js/similar-core.js).
import fs from 'fs';
import assert from 'assert/strict';
import { groupsFor, makeSimilar, groupWeight } from '../site/js/similar-core.js';
const read = f => JSON.parse(fs.readFileSync(new URL('../site/data/' + f, import.meta.url), 'utf8'));
const { groups } = read('kanji-similar.json');
const by = new Map();
for (const b of read('kanji.json').books) for (const l of b.lessons) for (const k of l.kanji) if (!by.has(k.kanji)) by.set(k.kanji, { ...k, book: b.id });
let n = 0;
for (const scope of [() => true, k => k.book === 'k300']) {
  const gs = groupsFor(groups, by, scope);
  assert(gs.length >= 25, `enough groups (${gs.length})`);
  for (let i = 0; i < 100; i++) for (const q of makeSimilar(gs, by, 40)) {
    n++;
    const g = groups.find(x => x.k === q.g);
    assert(q.opts.includes(q.k) && new Set(q.opts).size === q.opts.length && q.opts.length >= 2 && q.opts.length <= 4, 'options');
    assert(q.opts.every(o => g.k.includes(o) && scope(by.get(o))), 'options from the group and the scope');
    if (q.t === 'w') {
      assert.equal(q.word.split(q.k).length, 2);
      const bad = g.x?.[`${q.word}|${q.kana}`] || '';
      assert(!q.opts.some(o => bad.includes(o)), `homophone offered: ${q.word}`);
    } else assert.equal(q.opts.filter(o => by.get(o).meaning === q.uk).length, 1, 'one right meaning');
  }
  const full = makeSimilar(gs, by, 40);
  assert.equal(full.length, 40);
  assert.equal(new Set(full.map(q => q.k + (q.word || ''))).size, 40, 'no repeats');
}
assert(groupWeight({ n: 10, ok: 2 }) > groupWeight(undefined) && groupWeight(undefined) > groupWeight({ n: 10, ok: 10 }), 'weak groups first');
assert.deepEqual(makeSimilar([], by, 10), []);
console.log(`${groups.length} groups, ${n} questions checked\nALL SIMILAR KANJI TESTS PASSED`);
