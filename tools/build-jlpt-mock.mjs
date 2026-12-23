// Builds site/data/jlpt-mock.json from tools/jlpt-mock/n5.js, n4.js.   node tools/build-jlpt-mock.mjs [--review]
// Written test: words with kanji above the level get a reading {漢字|かな} automatically (like the real papers).
// Errors stop the build: odd lists, repeated options, wrong option counts, a wrong reading/spelling that is a real one
// in the dictionary, a gap missing. --review lists the added readings and the words that are not on the N5/N4 lists.
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
const read = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const kuro = process.env.KUROMOJI || path.join(ROOT, 'node_modules/kuromoji'), REVIEW = process.argv.includes('--review');
const tok = await new Promise((r, j) => require(kuro).builder({ dicPath: path.join(kuro, 'dict') }).build((e, t) => (e ? j(e) : r(t))));
const J = read('site/data/jlpt.json');
const listK = n => [].concat(J.k[n]).join(''), KAN = { 5: new Set(listK(5)), 4: new Set(listK(5) + listK(4)) };
const W = { 5: new Set(), 4: new Set() };
for (const n of [5, 4]) for (const e of J.w[n]) for (const p of e.split('|')) for (const f of p.split(';')) { W[4].add(f); if (n === 5) W[5].add(f); }
const hira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)), isK = c => /[一-鿿々]/.test(c);
const dict = new Set();
for (const f of fs.readdirSync(path.join(ROOT, 'site/data/dict')).filter(f => /^words-\d+\.json$/.test(f))) for (const [, a, b] of read('site/data/dict/' + f).e) for (const x of a.split('|')) for (const y of b.split('|')) dict.add(x + '|' + hira(y));
const errors = [], added = new Map(), above = new Map();
const NAMES = { 十分: 'じゅっぷん', 佐藤: 'さとう', 前田: 'まえだ', 木村: 'きむら', 山田: 'やまだ', 田中: 'たなか' };

/** Kanji above the level → {word|reading}. */
function mark(s, lv, where) {
  if (/\{/.test(s)) return s;
  let out = '';
  for (const t of tok.tokenize(s)) {
    const w = t.surface_form;
    if (/^(名詞|動詞|形容詞|副詞)/.test(t.pos) && t.pos_detail_1 !== '固有名詞' && !/^[\d０-９]/.test(w)) {
      const b = t.basic_form === '*' ? w : t.basic_form;
      if (!W[lv].has(b) && !W[lv].has(w) && !(t.reading && W[lv].has(hira(t.reading)))) above.set(`N${lv} ${b}`, where);
    }
    if (![...w].some(c => isK(c) && !KAN[lv].has(c))) { out += w; continue; }
    let r = NAMES[w] || hira(t.reading || ''), a = w, tail = '';
    if (!r) { errors.push(`${where}: no reading for ${w}`); out += w; continue; }
    while (a.length > 1 && !isK(a.at(-1)) && hira(a.at(-1)) === r.at(-1)) { tail = a.at(-1) + tail; a = a.slice(0, -1); r = r.slice(0, -1); }
    out += `{${a}|${r}}${tail}`; added.set(`${a}|${r}`, where);
  }
  return out;
}
const HALVES = ['read', 'write', 'ctx', 'para', 'usage', 'gram', 'star', 'text', 'short', 'mid', 'info', 'task', 'point', 'expr', 'quick'];
const levels = {};
for (const lv of [5, 4]) {
  const S = require(`./jlpt-mock/n${lv}.js`), out = (levels[lv] = {});
  for (const type of HALVES) {
    if (!S[type]) continue;
    if (S[type].length % 2) errors.push(`n${lv} ${type}: odd number of items`);
    out[type] = S[type].map((x, i) => {
      const where = `n${lv} ${type} ${i + 1}`, M = s => mark(s, lv, where), need = AUDIO3(type) ? 3 : 4;
      const opts = (o, n = need) => { if (o.length !== n || new Set(o).size !== n) errors.push(`${where}: options ${o.join(' / ')}`); return o; };
      if (type === 'read' || type === 'write') {
        const [s, uk, wrong] = x, m = /\[([^|\]]+)\|([^\]]+)\]/.exec(s);
        if (!m) { errors.push(`${where}: no [target]`); return null; }
        const [, a, b] = m;
        for (const w of wrong) if (type === 'read' ? dict.has(`${a}|${w}`) : dict.has(`${w}|${a}`)) errors.push(`${where}: «${w}» is also right`);
        const kan = type === 'read' ? a : b;
        for (const c of kan) if (isK(c) && !KAN[lv].has(c)) errors.push(`${where}: ${c} is above N${lv}`);
        return { b: M(s.slice(0, m.index)), t: a, e: M(s.slice(m.index + m[0].length)), uk, o: opts([b, ...wrong]) };
      }
      if (type === 'star') { opts(x[1]); return { b: M(x[0]), w: x[1].map(M), e: M(x[2]), uk: x[3] }; }
      if (type === 'usage') return { s: x[0], uk: x[1], o: opts(x[2]).map(M) };
      if (type === 'expr' || type === 'quick') return { s: x[0], o: opts(x[1]), uk: x[2] };
      if (type === 'task' || type === 'point') { if (!x.d.every(l => /^[MF]:/.test(l))) errors.push(`${where}: speakers`); return { s: x.s, q: x.q, d: x.d, o: opts(x.o).map(M), uk: x.uk }; }
      if (type === 'text') { if ((x.t.match(/【\d】/g) || []).length !== x.q.length) errors.push(`${where}: gaps`); return { t: x.t.split(/(【\d】|\n)/).map(p => (/^(【|\n)/.test(p) ? p : M(p))).join(''), uk: x.uk, q: x.q.map(q => opts(q).map(M)) }; }
      if (x.t) return { t: x.t.split('\n').map(M).join('\n'), uk: x.uk, q: x.q.map(q => [M(q[0]), ...opts(q.slice(1)).map(M)]) };
      if ((type === 'ctx' || type === 'gram') && x[0].split('＿＿').length !== 2) errors.push(`${where}: gap`);
      return { s: M(x[0]), uk: x[1], o: opts(x[2]).map(M), ...(x[3] ? { x: x[3] } : {}) };
    });
  }
}
function AUDIO3(t) { return t === 'expr' || t === 'quick'; }
if (REVIEW) { console.log('readings added:', [...added.keys()].join(' ')); console.log('\nnot on the lists:', [...above].map(([w, a]) => `${w} (${a.slice(3)})`).join(', ')); }
if (errors.length) { console.error('\n' + errors.join('\n')); process.exit(1); }
const L = o => `{\n${Object.entries(o).map(([t, l]) => `"${t}": [\n${l.map(x => JSON.stringify(x)).join(',\n')}\n]`).join(',\n')}\n}`;
fs.writeFileSync(path.join(ROOT, 'site/data/jlpt-mock.json'), `{ "check": true, "levels": { "5": ${L(levels[5])},\n"4": ${L(levels[4])} } }\n`);
console.log('built', Object.entries(levels).map(([l, o]) => `N${l}: ` + Object.entries(o).map(([t, x]) => `${t} ${x.length}`).join(', ')).join('\n'));
