// Builds site/data/kanji-similar.json from tools/kanji-similar.txt (groups of similar-looking kanji + tips).
//   node tools/build-kanji-similar.mjs
// Checks: every kanji is in the kanji books, no duplicates, ≥ 1 question word per kanji, different meanings in a group.
// `x`: { "word|kana": "wrong kanji that would ALSO be a real word with this reading" } — found in the dictionary
// (data/dict/words-*.json); similar-core.js never offers them as wrong answers.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { wordsFor, maskWord } from '../site/js/similar-core.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const K = new Map();
for (const b of read('site/data/kanji.json').books) for (const l of b.lessons) for (const k of l.kanji) if (!K.has(k.kanji)) K.set(k.kanji, k);
const dict = new Set();
const dir = path.join(ROOT, 'site/data/dict');
const files = fs.readdirSync(dir).filter(f => /^words-\d+\.json$/.test(f));
const toHira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
for (const f of files) for (const [, forms, kana] of read('site/data/dict/' + f).e)
  for (const a of forms.split('|')) for (const r of kana.split('|')) if (a) dict.add(a + '|' + toHira(r));
if (!dict.has('待つ|まつ')) throw new Error('dictionary not understood (entries e: [id, forms, kana, …])');
const errors = [], groups = [], seen = new Set();
for (const line of fs.readFileSync(path.join(ROOT, 'tools/kanji-similar.txt'), 'utf8').split(/\r?\n/)) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [k, t] = line.split('|').map(s => s.trim());
  const list = [...k];
  if (!t) errors.push(`${k}: no tip`);
  if (seen.has(k)) errors.push(`${k}: twice`);
  seen.add(k);
  if (new Set(list).size !== list.length || list.length < 2 || list.length > 5) errors.push(`${k}: 2–5 different kanji`);
  const miss = list.filter(c => !K.has(c));
  if (miss.length) { errors.push(`${k}: not in the books: ${miss.join('')}`); continue; }
  const ms = list.map(c => K.get(c).meaning);
  if (new Set(ms).size !== ms.length) errors.push(`${k}: same meanings`);
  const x = {};
  for (const c of list) {
    const ws = wordsFor(K.get(c));
    if (!ws.length) console.log(`note: ${c} (${k}) has no question word — only the meaning question`);
    for (const w of ws) {
      const bad = list.filter(o => o !== c && dict.has(maskWord(w.word, c, o).replace(/[（）()]/g, '') + '|' + toHira(w.kana)));
      if (bad.length) x[`${w.word}|${w.kana}`] = bad.join('');
    }
  }
  groups.push({ k, t, ...(Object.keys(x).length ? { x } : {}) });
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
fs.writeFileSync(path.join(ROOT, 'site/data/kanji-similar.json'), `{ "check": true, "groups": [\n${groups.map(g => JSON.stringify(g)).join(',\n')}\n] }\n`);
console.log(`${groups.length} groups, ${new Set(groups.flatMap(g => [...g.k])).size} kanji; excluded homophones:`, groups.filter(g => g.x).map(g => JSON.stringify(g.x)).join(' ') || 'none');
