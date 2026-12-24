// Wrong options of the matching questions: tools/match/*.txt → field `m` of the t:"tr" items in site/data/exam.json.
//   node tools/build-match.mjs [--write] [--show 1-5]
// Line:  <item> # <A> # <B> [# <C>]      item = 7-9 (t7-9);  A/B/C = <Japanese edits> = <Ukrainian edits>
//   edit = old>new, several joined with &; old must occur once, *old = every place. Japanese is written without readings
//   and spaces are free (readings are added; an ambiguous one must be given: {来|こ}). Options: A, B and A + B.
//   +C = C is applied to the right sentence instead of A + B;  +B likewise when A and B cannot be combined (then C is needed).
// Items with the same Japanese and Ukrainian share a line. Errors stop the build.
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { plainJa, lenOk, MIN_JA, MIN_UK } from '../site/js/match-core.js';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
const FILE = path.join(ROOT, 'site/data/exam.json'), bank = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const G = fs.readFileSync(path.join(ROOT, 'site/data/grammar.json'), 'utf8') + fs.readFileSync(path.join(ROOT, 'tools/match/readings.txt'), 'utf8');
const sets = JSON.parse(fs.readFileSync(path.join(ROOT, 'site/data/sets.json'), 'utf8')).sets;
const write = process.argv.includes('--write'), show = process.argv.includes('--show') ? process.argv[process.argv.indexOf('--show') + 1] : null;
const isK = c => /[㐀-鿿々]/.test(c);
// readings: every {word|kana} of the textbook grammar + my words written with kanji only
const R = new Map(), addR = (w, r, n = 1) => { const m = R.get(w) || R.set(w, new Map()).get(w); m.set(r, (m.get(r) || 0) + n); };
for (const m of G.matchAll(/\{([^{}|]+)\|([^{}]+)\}/g)) addR(m[1], m[2]);
for (const s of sets) if (/^mnn-/.test(s.id)) for (const c of s.cards) if (c.kanji && [...c.kanji].every(isK) && /^[ぁ-ん]+$/.test(c.kana)) addR(c.kanji, c.kana);
const FIX = new Map(); for (const l of fs.readFileSync(path.join(ROOT, 'tools/match/readings.txt'), 'utf8').split(/\r?\n/)) { const m = /^!\{([^|]+)\|([^}]+)\}/.exec(l); if (m) FIX.set(m[1], m[2]); }
const errors = [], used = new Set(), added = new Map();
function reading(w) {
  if (FIX.has(w)) return FIX.get(w);
  const m = R.get(w); if (!m) return null;
  const a = [...m].sort((x, y) => y[1] - x[1]), t = a.reduce((s, x) => s + x[1], 0);
  return a[0][1] / t >= 0.8 ? a[0][0] : null;
}
const DAY = { 1: 'ついたち', 2: 'ふつか', 3: 'みっか', 4: 'よっか', 5: 'いつか', 6: 'むいか', 7: 'なのか', 8: 'ようか', 9: 'ここのか', 10: 'とおか', 14: 'じゅうよっか', 20: 'はつか', 24: 'にじゅうよっか' };
/** Counters after a number and 何 — readings that depend on the neighbours. */
function byRule(run, before, after) {
  const d = /(\d+)$/.exec(before)?.[1];
  if (d) {
    const r = { 月: 'がつ', 日: 4 === +d || 14 === +d || 24 === +d ? 'か' : 'にち', 分: /[134680]$/.test(d) ? 'ぷん' : 'ふん', 時: 'じ', 時半: 'じはん', 時間: 'じかん', 人: 'にん', 年: 'ねん', 円: 'えん', 歳: 'さい', 回: 'かい', 週間: 'しゅうかん', か月: 'かげつ', 番: 'ばん', 枚: 'まい', 台: 'だい', 度: 'ど', 階: 'かい', 年前: 'ねんまえ', 時間前: 'じかんまえ', 分前: 'ふんまえ' }[run];
    if (run === '日' && DAY[d]) return DAY[d];
    if (r) return r;
  }
  if (run === '月' && /か$/.test(before)) return 'げつ';
  if (run === '来') return /^(る|れ)/.test(after) ? 'く' : /^(な|ら|い|よ|さ)/.test(after) ? 'こ' : 'き';
  if (run === '出') return /^[さしすせそ]/.test(after) ? 'だ' : 'で';
  const next = (map) => { for (const [re, r] of map) if (re.test(after)) return r; };
  const V = {
    下: [[/^[がげ]/, 'さ'], [/^/, 'した']], 少: [[/^な/, 'すく'], [/^/, 'すこ']], 生: [[/^け花/, 'い']], 消: [[/^え/, 'き'], [/^[さしすせ]/, 'け']],
    会: [[/^($|[のは])/, 'かい']], 足: [[/^[りしらさ]/, 'た'], [/^/, 'あし']], 訳: [[/^[さしすせ]/, 'やく'], [/^/, 'わけ']], 遅: [[/^[いくか]/, 'おそ'], [/^れ/, 'おく']],
    話: [[/^[さしすせそ]/, 'はな'], [/^/, 'はなし']], 楽: [[/^[しみ]/, 'たの'], [/^/, 'らく']], 回: [[/^[さしすせそ]/, 'まわ']],
    入: [[/^れ(。|$)/, 'はい'], [/^れ/, /に$/.test(before) && /^れ(ませ|な)/.test(after) ? 'はい' : 'い'], [/^[らりるろっ]/, 'はい']],
  }[run];
  if (V) { const r = next(V); if (r) return r; }
  if (run === '父' && /お$/.test(before) && /^さん/.test(after)) return 'とう';
  if (run === '母' && /お$/.test(before) && /^さん/.test(after)) return 'かあ';
  if (run === '花' && /生け$/.test(before)) return 'ばな';
  if (run === '上' && /召し$/.test(before)) return 'あ';
  if (run === '何') return /^[でのとだ]/.test(after) ? 'なん' : 'なに';
  return null;
}
/** Bare kanji → {word|kana}, longest known word first. */
function mark(s, where) {
  return s.split(/(\{[^{}]+\})/).map(p => {
    if (p[0] === '{') return p;
    return p.replace(/[㐀-鿿々]+/g, (run, at) => {
      const rule = byRule(run, p.slice(0, at), p.slice(at + run.length)); if (rule) { added.set(p.slice(Math.max(0, at - 2), at) + run, rule); return `{${run}|${rule}}`; }
      let out = '';
      for (let i = 0; i < run.length;) {
        let n = run.length - i, r = null;
        for (; n > 0; n--) if ((r = reading(run.slice(i, i + n)))) break;
        if (!r) { errors.push(`${where}: reading of ${run.slice(i)}?`); return run; }
        out += `{${run.slice(i, i + n)}|${r}}`; added.set(run.slice(i, i + n), r); i += n;
      }
      return out;
    });
  }).join('');
}
/** units of a marked sentence: { t: text without reading, r: raw } */
const units = s => (s.match(/\{[^{}]+\}|[^]/g) || []).map(r => ({ r, t: r[0] === '{' ? r.slice(1, r.indexOf('|')) : r === ' ' ? '' : r }));
function editJa(s, e, where) {
  let [old, neu] = e.split('>').map(x => x.trim()); const all = old[0] === '*'; if (all) old = old.slice(1);
  if (neu == null || !old) { errors.push(`${where}: bad edit «${e}»`); return s; }
  if (all && neu[0] === '*') neu = neu.slice(1);
  const o = plainJa(old), U = units(s), hits = [];
  for (let i = 0; i < U.length; i++) { if (!U[i].t) continue; let t = '', j = i; while (j < U.length && t.length < o.length) t += U[j++].t; if (t === o) hits.push([i, j]); }
  if (!hits.length || (hits.length > 1 && !all)) { errors.push(`${where}: «${o}» found ${hits.length}× in ${plainJa(s)}`); return s; }
  let out = '', at = 0;
  for (const [a, b] of hits) { out += U.slice(at, a).map(u => u.r).join('') + mark(neu, where); at = b; }
  return (out + U.slice(at).map(u => u.r).join('')).replace(/ {2,}/g, ' ').replace(/ (?=[。、？?])/g, '').trim();
}
function editUk(s, e, where) {
  let [old, neu] = e.split('>'); old = old.trim(); neu = (neu ?? '').trim(); const all = old[0] === '*'; if (all) old = old.slice(1);
  const L = 'А-Яа-яІіЇїЄєҐґ’0-9', q = old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp((/^[А-Яа-яІіЇїЄєҐґ0-9]/.test(old) ? `(?<![${L}])` : '') + q + (/[А-Яа-яІіЇїЄєҐґ0-9]$/.test(old) ? `(?![${L}])` : ''), 'g');
  const n = (s.match(re) || []).length;
  if (!n || (n > 1 && !all)) { errors.push(`${where}: «${old}» found ${n}× in ${s}`); return s; }
  return s.replace(re, () => neu).replace(/ {2,}/g, ' ').replace(/ (?=[.,?!])/g, '').trim();
}
const apply = ([ja, uk], set, where) => {
  const k = set.indexOf('='); if (k < 0) { errors.push(`${where}: no «=»`); return [ja, uk]; }
  for (const e of set.slice(0, k).split('&')) ja = editJa(ja, e, where);
  for (const e of set.slice(k + 1).split('&')) uk = editUk(uk, e, where);
  return [ja, uk];
};
const items = bank.lessons.flatMap(L => L.items.filter(i => i.t === 'tr')), byId = new Map(items.map(i => [i.id, i]));
const made = new Map(); let exJa = 0, exUk = 0;
for (const f of fs.readdirSync(path.join(ROOT, 'tools/match')).filter(f => /^L.*\.txt$/.test(f)).sort()) for (const line of fs.readFileSync(path.join(ROOT, 'tools/match', f), 'utf8').split(/\r?\n/)) {
  if (!line.trim() || line.startsWith('//')) continue;
  const [id, ...sets3] = line.split('#').map(s => s.trim()), it = byId.get('t' + id);
  if (!it) { errors.push(`${id}: no such item`); continue; }
  if (made.has(it.ja + it.uk)) { errors.push(`${id}: written twice`); continue; }
  const [A, B0, C] = sets3; if (!A || !B0) { errors.push(`${id}: A and B needed`); continue; }
  const right = [it.ja, it.uk], a = apply(right, A.replace(/^\+/, ''), id), b = apply(right, B0.replace(/^\+/, ''), id);
  const c = C ? apply(right, C.replace(/^\+/, ''), id + ' C') : apply(a, B0, id + ' A+B');
  const m = [a, b, c];
  for (const k of [0, 1]) {
    const v = [right, ...m].map(x => (k ? x[1] : plainJa(x[0])));
    if (new Set(v).size !== 4) errors.push(`${id}: equal options: ${v.join(' / ')}`);
    for (const x of v.slice(1)) { if (!lenOk(x, v[0], k ? MIN_UK : MIN_JA)) errors.push(`${id}: length ${v[0].length} → ${x.length}: ${x}`); else if (Math.abs(x.length - v[0].length) > v[0].length * 0.2) k ? exUk++ : exJa++; }
  }
  for (const [ja, uk] of m) {
    // slips that edits can produce (only reported when the textbook sentence itself does not have them)
    const pj = plainJa(ja);
    for (const re of [/いるです|が[^を。、]*ておき|いだと|もし時間あ|を[をがに]|が[がに]|に[にを]|。。|、、/, /てして|にして して/]) if (re.test(pj) && !re.test(plainJa(it.ja))) errors.push(`${id}: Japanese? ${pj}`);
    for (const re of [/(^|[^а-яіїєґ’])у [АЕІОУаеіоу]/i, /,\s*,|\s,|—\s*—/, /— (Ні|Так), [УВ] /, / об [дптчшв]/, /(немає|нема) [а-яіїє’]+ [а-яіїє’]+ий(\s|\.)/]) if (re.test(uk) && !re.test(it.uk)) errors.push(`${id}: Ukrainian? ${uk}`);
    if (/\?/.test(uk) !== /\?/.test(it.uk) || /か。|か$|？/.test(ja) !== /か。|か$|？/.test(it.ja)) errors.push(`${id}: other sentence type: ${uk}`);
    if (/[ыэъёa-z]{2}|[ыэъё]/i.test(uk.replace(/[A-Za-z «»“”]+/g, m => (/[ыэъё]/i.test(m) ? m : ' ')))) errors.push(`${id}: letters: ${uk}`);
  }
  made.set(it.ja + it.uk, m);
  if (show) { const [x, y] = show.split('-').map(Number); if (it.l >= x && it.l <= (y || x)) console.log(`${id}  ${plainJa(it.ja)} = ${it.uk}\n` + m.map(([j, u]) => `     ${plainJa(j)} = ${u}`).join('\n')); }
}
let n = 0; const missing = {};
for (const it of items) { const m = made.get(it.ja + it.uk); if (m) { it.m = m; delete it.d; n++; } else if (!it.m) missing[it.l] = (missing[it.l] || 0) + 1; }
if (process.argv.includes('--readings')) console.log([...added].map(([w, r]) => `${w}|${r}`).join(' '));
if (errors.length) { console.error(errors.join('\n') + `\n${errors.length} errors`); process.exit(1); }
console.log(`${n} of ${items.length} questions; short-sentence length exceptions: ja ${exJa}, uk ${exUk}; still old: ${Object.entries(missing).map(([l, k]) => `L${l}:${k}`).join(' ') || 'none'}`);
if (write) {
  const J = JSON.stringify;
  fs.writeFileSync(FILE, '{\n  "lessons": [\n' + bank.lessons.map(l => '    {\n      "lesson": ' + l.lesson + ',\n      "items": [\n' + l.items.map(i => '        ' + J(i)).join(',\n') + '\n      ]\n    }').join(',\n') + '\n  ]\n}\n');
  console.log('exam.json written');
}
