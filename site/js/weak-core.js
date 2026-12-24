// «Мої слабкі місця» — pure logic (tests: tools/test-weak.mjs): one ranked list from everything the site already stores.
// score ≈ «recent mistakes»: exam mistakes fade (half after 14 days), trainers count by their share of wrong answers.
export const DAY = 864e5, HALF = 14 * DAY;
export const fade = (at, now) => Math.pow(0.5, Math.max(0, now - at) / HALF);
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
/** Accuracy of a trainer { key: { n, ok } } → the keys below `limit` with at least `min` answers, worst first. */
export function lowKeys(stats, { min = 4, limit = 0.75, keep = () => true } = {}) {
  return Object.entries(obj(stats)).filter(([k, s]) => keep(k) && s && +s.n >= min && +s.ok / +s.n < limit).map(([k, s]) => ({ k, n: +s.n, rate: +s.ok / +s.n })).sort((a, b) => a.rate - b.rate || b.n - a.n);
}

/**
 * d = { now, sets: [{ id, cards: [{ id, japanese }] }], progress, kanji (writing schedule), history (exams), grammar (review schedule),
 *       drill, similar, keigo, pairs, counters (accuracy tables), mock (JLPT history, newest first) }
 * → [{ kind, id, n, score, … }] best first. kinds: grammar (point id), words (cards), kanji (ids), form, similar, keigo, pairs, counters, mock.
 */
export function weakSpots(d) {
  const now = d.now, out = [], hist = Array.isArray(d.history) ? d.history : [], G = obj(d.grammar);
  const points = new Map(), words = new Map(), kanji = new Map();
  const add = (m, k, v) => { const x = m.get(k) || { s: 0, n: 0 }; x.s += v; x.n++; m.set(k, x); };
  const byJa = new Map(); // setId|japanese → card id
  for (const s of d.sets || []) for (const c of s.cards) byJa.set(`${s.id}|${c.japanese}`, c.id);
  for (const h of hist) for (const m of h?.mistakes || []) {
    const r = m?.ref; if (!r) continue;
    const v = fade(+h.at || 0, now);
    if (r.kind === 'g' && r.point) { const g = G[r.point]; if (g && +g.last > h.at && +g.ivl >= 7 * DAY) continue; add(points, r.point, v); }
    else if (r.kind === 'w' && byJa.has(`${r.setId}|${m.weak}`)) { const key = `${r.setId}/${byJa.get(`${r.setId}|${m.weak}`)}`, p = obj(d.progress)[key]; if (p && +p.last > h.at && +p.lvl >= 2) continue; add(words, key, v); }
    else if (r.kind === 'k' && r.kanjiId) { const k = obj(d.kanji)[r.kanjiId]; if (k && +k.last > h.at && +k.interval >= 7 * DAY) continue; add(kanji, r.kanjiId, v); }
  }
  for (const [id, g] of Object.entries(G)) if (+g?.w > 0 && +g.ivl < 2 * DAY && !points.has(id)) add(points, id, Math.min(2, +g.w) * fade(+g.last || 0, now));
  const have = new Set((d.sets || []).flatMap(s => s.cards.map(c => `${s.id}/${c.id}`)));
  for (const [key, p] of Object.entries(obj(d.progress))) {
    if (!have.has(key) || !p || +p.lvl >= 2 || +p.w < 2 || +p.w < +p.c * 0.6) continue;
    add(words, key, Math.min(3, +p.w / 2));
  }
  for (const [id, k] of Object.entries(obj(d.kanji))) if (k && +k.totalMistakes >= 2 && +k.interval < 7 * DAY && +k.totalMistakes >= (+k.reps || 1)) add(kanji, id, Math.min(3, +k.totalMistakes / 2));
  const rank = m => [...m].sort((a, b) => b[1].s - a[1].s || (a[0] < b[0] ? -1 : 1));
  for (const [id, x] of rank(points)) if (x.s >= 0.3) out.push({ kind: 'grammar', id, n: x.n, score: x.s });
  const top = (m, kind) => { const l = rank(m).filter(([, x]) => x.s >= 0.3); if (l.length) out.push({ kind, id: kind, n: l.length, ids: l.slice(0, 20).map(x => x[0]), score: Math.min(6, l.slice(0, 12).reduce((s, [, x]) => s + x.s, 0) * 0.5) }); };
  top(words, 'words'); top(kanji, 'kanji');
  for (const f of lowKeys(d.drill)) out.push({ kind: 'form', id: f.k, n: f.n, rate: f.rate, score: (1 - f.rate) * 5 });
  for (const [kind, opt] of [['similar', { min: 2 }], ['keigo', {}], ['pairs', { min: 2, keep: k => k.startsWith('v:') }], ['counters', { min: 3 }]]) {
    const low = lowKeys(d[kind], opt);
    if (low.length) out.push({ kind, id: kind, n: low.length, ids: low.slice(0, 8).map(x => x.k.replace(/^v:/, '')), rate: low[0].rate, score: Math.min(5, (1 - low[0].rate) * 3 + low.length * 0.3) });
  }
  const last = (Array.isArray(d.mock) ? d.mock : []).find(h => h && +h.at > now - 60 * DAY);
  if (last && +last.pct < 70) out.push({ kind: 'mock', id: last.level, n: 1, rate: +last.pct / 100, score: 2 });
  return out.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
}
