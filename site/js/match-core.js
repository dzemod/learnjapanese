// Matching questions (sentence ⇄ translation) — pure logic, shared by exam.js, tools/build-match.mjs and the tests.
// Bank item t:"tr" has m: [[ja, uk], [ja, uk], [ja, uk]] — wrong options: real sentences with their own translation,
// made from the right one by two grammar changes A and B (A, B, A + B), so no option stands out.
export const plainJa = s => s.replace(/\{([^{}|]+)\|[^{}]+\}/g, '$1').replace(/ /g, '');
const mix = (a, rnd) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** dir 'uk' = options are translations, 'ja' = options are Japanese sentences. → [{ ja, uk, ok }] in random order */
export function matchOptions(it, rnd = Math.random) {
  if (!it?.m?.length) return null;
  return mix([{ ja: it.ja, uk: it.uk, ok: true }, ...it.m.map(([ja, uk]) => ({ ja, uk, ok: false }))], rnd);
}
/** Allowed length difference: 20 %; very short sentences may differ by a few characters (a particle, «теж»). */
export const lenOk = (a, right, min) => Math.abs(a.length - right.length) <= Math.max(right.length * 0.2, min);
export const MIN_JA = 3, MIN_UK = 6;
