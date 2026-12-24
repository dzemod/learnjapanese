// «Пари дієслів» — pure logic (tests: tools/test-pairs.mjs). Data: data/pairs.json, one pair of verbs per line:
//   i / t   [ます-form markup, group] of the verb without を (自動詞) and with を (他動詞);  l = lesson by which both are known, 0 = one of
//           them is not in the textbook;  n = noun, pre = words before it
//   ui / ut Ukrainian of «Nが i ました» / «Nを t ました»;  us = Ukrainian of «Nが i ています» (a state), "" = not asked
//   ua      Ukrainian of «Nが t てあります» (done on purpose), "" = not asked
import { conjugate } from './conjugate.js';
import { sameForm } from './keigo-core.js';

export const TYPES = { part: 'が чи を?', mean: 'Яке речення правильне?', state: '～ています чи ～てあります?', write: 'Напишіть пару' };
export const DESC = { part: 'ドア（　）開けました', mean: 'двері відчинилися самі чи їх хтось відчинив', state: 'просто стан чи зроблено навмисно', write: '開きます → 開けます' };
const mix = (a, rnd) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const past = v => v[0].replace(/ます$/, 'ました');
export const te = v => conjugate(v[0], v[1], 'te');
export const forms = p => {
  const N = (p.pre || '') + p.n;
  return { iPast: `${N}が${past(p.i)}`, tPast: `${N}を${past(p.t)}`, iru: `${N}が${te(p.i)}います`, aru: `${N}が${te(p.t)}あります`, doing: `${N}を${te(p.t)}います`, badAru: `${N}が${te(p.i)}あります`, badI: `${N}を${past(p.i)}`, badT: `${N}が${past(p.t)}` };
};
export const poolFor = (D, scope) => D.pairs.filter(p => scope === 'all' || (p.l && p.l <= +scope));

function question(type, p, rnd) {
  const f = forms(p), first = rnd() < 0.5;
  if (type === 'part') return { t: type, key: `p:${p.id}:${first}`, id: p.id, side: first ? 'i' : 't', a: first ? 'が' : 'を', opts: ['が', 'を'] };
  if (type === 'mean') return { t: type, key: `m:${p.id}:${first}`, id: p.id, side: first ? 'i' : 't', uk: first ? p.ui : p.ut, a: first ? f.iPast : f.tPast, opts: mix([f.iPast, f.tPast, f.badI, f.badT], rnd) };
  if (type === 'state') {
    const aru = p.ua && (first || !p.us);
    if (!aru && !p.us) return null;
    return { t: type, key: `s:${p.id}:${!!aru}`, id: p.id, side: aru ? 't' : 'i', uk: aru ? p.ua : p.us, a: aru ? f.aru : f.iru, opts: mix([f.iru, f.aru, f.badAru, f.doing], rnd) };
  }
  return { t: 'write', key: `w:${p.id}:${first}`, id: p.id, side: first ? 'i' : 't', a: (first ? p.i : p.t)[0] };
}
export function makePairs(D, types, scope, n, rnd = Math.random) {
  const pool = poolFor(D, scope), qs = [], used = new Set();
  types = types.filter(t => TYPES[t]);
  for (let tries = 0; types.length && pool.length && qs.length < n && tries < n * 200; tries++) {
    const q = question(types[qs.length % types.length], pool[Math.floor(rnd() * pool.length)], rnd);
    if (!q || used.has(q.key)) continue;
    used.add(q.key); qs.push(q);
  }
  return qs;
}
/** Typed partner: ます-form or dictionary form, kanji or kana. */
export const rightPair = (p, side, given) => sameForm(p[side][0], given) || sameForm(conjugate(p[side][0], p[side][1], 'dict'), given);
