// «Ввічливість» — pure logic (tests: tools/test-keigo.mjs). Data: data/keigo.json
//   items: one sentence in styles c (простий) / p (ввічливий) / h (кейґо of kind k: son | ken | tei) + a typical mistake w
//   verbs: b (ます-form) → son / ken / tei, the first form is the main one, the others are accepted too
import { normJa } from './drill-core.js';

export const STYLES = {
  c: { name: 'Простий', full: 'простий стиль', d: 'друзі, родина', ref: '#/grammar/20/20-1', refT: 'урок 20' },
  p: { name: 'Ввічливий', full: 'ввічливий стиль (です／ます)', d: 'незнайомі, колеги', ref: '#/grammar/20/20-1', refT: 'урок 20' },
  son: { name: 'Шанобливий', full: 'шанобливий вираз (尊敬語)', d: 'підносить дії іншої людини', ref: '#/grammar/49/49-3', refT: 'урок 49' },
  ken: { name: 'Скромний', full: 'скромний вираз (謙譲語)', d: 'применшує мої дії та дії «своїх»', ref: '#/grammar/50/50-1', refT: 'урок 50' },
  tei: { name: 'Дуже ввічливий', full: 'дуже ввічливий вираз (丁寧語)', d: 'сфера обслуговування: ございます', ref: '#/grammar/50/50-2', refT: 'урок 50' },
};
export const TYPES = { sit: 'Ситуація', conv: 'Зміна стилю', style: 'Який це стиль?', verb: 'Дієслова' };

const base = s => s.replace(/\{([^{}|]+)\|[^{}]+\}/g, '$1'), kana = s => s.replace(/\{[^{}|]+\|([^{}]+)\}/g, '$1');
const mix = (a, rnd) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a, rnd) => a[Math.floor(rnd() * a.length)];

/** Accepts kanji or kana, also a mix (each {漢字|かな} either way). */
export function sameForm(markup, input) {
  const a = normJa(input);
  if (!a) return false;
  let variants = [''];
  for (const part of markup.split(/(\{[^{}]+\})/)) {
    const m = /^\{([^|]+)\|([^}]+)\}$/.exec(part);
    variants = variants.flatMap(v => (m ? [v + m[1], v + m[2]] : [v + part]));
  }
  return variants.some(v => normJa(v) === a);
}
export const rightVerb = (q, given) => q.all.some(f => sameForm(f, given));

function question(type, D, rnd) {
  if (type === 'verb') {
    const v = pick(D.verbs, rnd), kind = pick(['son', 'ken', 'tei'].filter(k => v[k]), rnd), all = v[kind];
    // wrong: the opposite form of the same verb, then forms of other verbs — never an accepted form
    const other = ['son', 'ken', 'tei'].filter(k => k !== kind && v[k]).map(k => v[k][0]);
    const rest = mix([...new Set(D.verbs.filter(x => x !== v).flatMap(x => [x.son?.[0], x.ken?.[0], x.tei?.[0]].filter(Boolean)))], rnd);
    const wrong = [...new Set([...other, ...rest])].filter(f => !all.includes(f)).slice(0, 3);
    return { t: 'verb', key: `v:${v.b}:${kind}`, b: v.b, uk: v.uk, k: kind, a: all[0], all, opts: mix([all[0], ...wrong], rnd) };
  }
  const it = pick(D.items, rnd), three = ['c', 'p', 'h'];
  if (type === 'style') {
    const s = pick(three, rnd), a = s === 'h' ? it.k : s;
    return { t: 'style', key: `y:${it.id}:${s}`, id: it.id, ja: it[s], uk: s === 'c' ? it.ut || it.uk : it.uk, a, opts: ['c', 'p', 'son', 'ken', 'tei'].slice(0, a === 'tei' ? 5 : 4) };
  }
  if (type === 'sit') {
    const s = !it.nc && rnd() < 0.3 ? 'c' : 'h'; // nc: nobody says this to a close friend
    return { t: 'sit', key: `s:${it.id}:${s}`, id: it.id, to: s === 'c' ? 'близькому другові' : it.to, uk: s === 'c' ? it.ut || it.uk : it.uk, s, a: it[s], opts: mix([it.c, it.p, it.h, it.w], rnd) };
  }
  const to = pick(['h', 'h', 'c', 'p'], rnd), from = to === 'p' ? pick(['c', 'h'], rnd) : to === 'c' ? 'p' : 'p';
  return { t: 'conv', key: `c:${it.id}:${to}`, id: it.id, from: it[from], uk: it.uk, s: to, st: to === 'h' ? it.k : to, a: it[to], opts: mix([it.c, it.p, it.h, it.w].filter(x => x !== it[from]), rnd) };
}

export function makeKeigo(D, types, n, rnd = Math.random) {
  const qs = [], used = new Set();
  types = types.filter(t => TYPES[t]);
  for (let tries = 0; types.length && qs.length < n && tries < n * 300; tries++) {
    const q = question(types[qs.length % types.length], D, rnd);
    if (used.has(q.key)) continue;
    used.add(q.key);
    qs.push(q);
  }
  return mix(qs, rnd);
}
export { base, kana };
