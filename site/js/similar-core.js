// «Схожі канджі» — pure logic (tests: tools/test-similar.mjs). Data: data/kanji-similar.json (tools/build-kanji-similar.mjs).
//   groupsFor(groups, byChar, scope) → groups with ≥ 2 kanji of the scope (only those kanji are asked)
//   makeSimilar(groups, byChar, n, stats, rnd) → questions { g, k, t: 'w' | 'm', word?, kana?, uk, opts: [kanji] }

/** Words of a kanji that can be asked: the kanji once, no «～», reading known. */
export const wordsFor = k => (k.examples || []).filter(e => e.kana && e.uk && !/[～〜]/.test(e.word) && e.word.split(k.kanji).length === 2);
export const maskWord = (word, ch, to = '◯') => word.replace(ch, () => to);

export function groupsFor(groups, byChar, inScope = () => true) {
  return groups.map(g => ({ ...g, list: [...g.k].filter(c => byChar.has(c) && inScope(byChar.get(c))) })).filter(g => g.list.length >= 2);
}

/** Weight of a group: new 2, then 1 + error rate × 4. */
export const groupWeight = s => (!s || !s.n ? 2 : 1 + ((s.n - s.ok) / s.n) * 4);

/** Meanings too close to be told apart in Ukrainian (перевіряти / перевірка): the same first 5 letters of a word. */
const stems = s => String(s).toLowerCase().split(/[^а-яіїєґ’]+/).filter(w => w.length > 3).map(w => w.slice(0, 5));
export const closeMeaning = (a, b) => { const y = stems(b); return stems(a).some(w => y.includes(w)); };

const mix = (a, rnd) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function makeSimilar(groups, byChar, n, stats = {}, rnd = Math.random) {
  const qs = [], used = new Set();
  if (!groups.length) return qs;
  const ws = groups.map(g => groupWeight(stats[g.k])), total = ws.reduce((a, b) => a + b, 0);
  for (let tries = 0; qs.length < n && tries < n * 40; tries++) {
    let r = rnd() * total, gi = 0;
    while (gi < groups.length - 1 && (r -= ws[gi]) >= 0) gi++;
    const g = groups[gi], ch = g.list[Math.floor(rnd() * g.list.length)], k = byChar.get(ch);
    const words = wordsFor(k);
    const w = words.length && rnd() < 0.75 ? words[Math.floor(rnd() * words.length)] : null;
    const key = ch + (w ? w.word : '');
    if (used.has(key)) continue;
    const bad = w ? g.x?.[`${w.word}|${w.kana}`] || '' : '';
    const wrong = mix(g.list.filter(c => c !== ch && !bad.includes(c) && (w || !closeMeaning(k.meaning, byChar.get(c).meaning))), rnd).slice(0, 3);
    if (!wrong.length) continue;
    used.add(key);
    qs.push({ g: g.k, k: ch, t: w ? 'w' : 'm', ...(w ? { word: w.word, kana: w.kana, uk: w.uk } : { uk: k.meaning }), opts: mix([ch, ...wrong], rnd) });
  }
  return qs;
}
