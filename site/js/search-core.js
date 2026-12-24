// Search across the site — pure logic (tests: tools/test-search.mjs). Entries: words of lessons, kanji-book words, kanji, grammar
// points, textbook examples. Every entry has keys: j (Japanese, hiragana, kanji and kana spellings) and u (Ukrainian, lower case).
const hira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
export const normQ = s => hira(String(s || '').normalize('NFKC').toLowerCase()).replace(/[ʼ’‘`´]/g, "'").replace(/[.,!?;:"«»„“”()[\]{}「」『』【】。、！？・…〜~／|]/g, ' ').replace(/\s+/g, ' ').trim();
const FG = /\{([^{}|]+)\|([^{}]+)\}/g;
const base = s => String(s || '').replace(FG, '$1'), kana = s => String(s || '').replace(FG, '$2');
const jkey = (...a) => [...new Set(a.filter(Boolean).map(x => normQ(x).replace(/ /g, '')))];
const JA = /[぀-ヿ㐀-鿿]/;
export const GROUPS = [['word', 'Слова уроків'], ['kanji', 'Канджі'], ['grammar', 'Граматика'], ['kword', 'Слова з книжок канджі'], ['ex', 'Приклади речень']];

export function buildSearch({ sets = [], books = [], grammar = [] }) {
  const out = [];
  for (const s of sets) for (const c of s.cards) out.push({ g: 'word', j: jkey(c.japanese, c.reading), u: normQ(c.ukrainian), c, t: s.title, href: `#/set/${encodeURIComponent(s.id)}` });
  for (const b of books) for (const l of b.lessons) for (const k of l.kanji) {
    out.push({ g: 'kanji', j: jkey(k.kanji, ...(k.on || []), ...(k.kun || []).map(x => x.replace(/-/g, '')), ...(k.kun || []).map(x => x.split('-')[0])), u: normQ(k.meaning), k, t: `${b.title}, ${l.no}課`, href: `#/kanji/${l.id}/${k.id}` });
    for (const w of k.examples || []) out.push({ g: 'kword', j: jkey(w.word, w.kana), u: normQ(w.uk), c: { japanese: w.word, reading: w.kana, ukrainian: w.uk }, t: k.kanji, href: `#/kanji/${l.id}/${k.id}` });
  }
  for (const L of grammar) for (const p of L.points) {
    const text = [...p.blocks, ...(p.details || [])].map(x => x.h || x.p || x.note || '').join(' ');
    const title = base(p.title);
    // «дієслово て-форма あります» is also found by てあります
    const typed = normQ(title.replace(/(て|た|ない)-форма ?(ない(?=で))?/g, (_, f, n) => (n && f === 'ない' ? '' : f) + (n || '')).replace(/[^\u3040-\u30ff\u3400-\u9fff／ ]+/g, '')).replace(/ /g, '');
    out.push({ g: 'grammar', j: jkey(title, kana(p.title), typed, ...title.split(/[^぀-ヿ㐀-鿿～]+/).filter(x => JA.test(x))), jt: normQ(base(text)).replace(/ /g, ''), u: normQ(title), ut: normQ(base(text)), p, t: `Урок ${L.lesson}`, href: `#/grammar/${L.lesson}/${p.id}` });
    for (const x of p.blocks) if (x.ex) out.push({ g: 'ex', j: jkey(base(x.ex), kana(x.ex)), u: normQ(x.uk), x, t: `Урок ${L.lesson}`, href: `#/grammar/${L.lesson}/${p.id}` });
  }
  return out;
}
/** Rank: 0 exact, 1 starts, 2 a word starts with it, 3 inside; null = no match. Every word of a Ukrainian query must be found. */
export function rankOf(e, q) {
  if (JA.test(q)) {
    const n = q.replace(/ /g, '');
    if (e.j.includes(n)) return 0;
    if (e.j.some(k => k.startsWith(n))) return 1;
    if (e.j.some(k => k.includes(n))) return e.g === 'kanji' ? null : 3;
    return e.jt && n.length > 1 && e.jt.includes(n) ? 4 : null;
  }
  if (e.u === q || e.u.split(' ').join(' ') === q) return 0;
  const parts = q.split(' '), ws = e.u.split(' ');
  if (parts.length === 1 && ws.includes(q)) return ws[0] === q ? 1 : 2;
  if (e.u.startsWith(q)) return 1;
  if (parts.every(p => ws.some(w => w.startsWith(p)))) return 2;
  if (parts.every(p => p.length > 2 && e.u.includes(p))) return 3;
  return e.ut && parts.every(p => p.length > 2 && e.ut.includes(p)) ? 4 : null;
}
/** → { word: [entries], kanji: … } best first (short entries before long ones). */
export function search(index, query) {
  const q = normQ(query), res = Object.fromEntries(GROUPS.map(([g]) => [g, []]));
  if (!q || (q.length < 2 && !JA.test(q))) return res;
  index.forEach((e, i) => { const r = rankOf(e, q); if (r != null) res[e.g].push({ e, r, i, len: JA.test(q) ? Math.min(...e.j.map(x => x.length)) : e.u.length }); });
  const seen = new Set();
  for (const g of Object.keys(res)) res[g] = res[g].sort((a, b) => a.r - b.r || (g === 'grammar' ? 0 : a.len - b.len) || a.i - b.i).map(x => x.e).filter(e => { if (g !== 'kword' && g !== 'ex') return true; const k = g + e.j[0] + e.u; return seen.has(k) ? false : seen.add(k); });
  return res;
}
