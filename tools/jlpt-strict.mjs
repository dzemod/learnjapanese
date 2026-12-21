// Strict JLPT matching of a word card against site/data/jlpt.json (user rule 2026-12-22).
// A card gets a level only when its written form AND its kana both match the same list entry, after these
// normalisations only: ます-form → dictionary form (form and reading, each where it ends in ます), する-verb → noun,
// with or without a leading [お]/[ご], digits → kanji numerals, removing ～ and notes in brackets.
// Kana-only cards match only an entry whose form and reading are both that kana. No reading-only or form-only
// matching. More than one matching entry → no level.
//   import { makeStrict } from './jlpt-strict.mjs'; const match = makeStrict(jlptJson); match(card) → { key, level } | null
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { conjugate } = await import(pathToFileURL(path.join(ROOT, 'site/js/conjugate.js')).href);

const NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
// removes notes in [] and ()/（）, ～/〜, a final 。/？ and spaces
const clean = s => String(s || '').replace(/\[[^\]]*\]/g, '').replace(/\s*[（(][^）)]*[）)]/g, '').replace(/[～〜。？?]/g, '').replace(/\s+/g, '').trim();
const ALT = /[／、・]/;

/** Normalised [form, reading] pairs for one written form + reading of a card. */
function pairs(f0, r0, group) {
  const out = [];
  const add = (f, r) => { if (f && r) out.push([f, r]); };
  const base = [[clean(f0), clean(r0)]];
  const hon = /^\[([おご御])\]/;
  if (hon.test(f0.trim()) && hon.test(r0.trim())) base.push([clean(f0.trim().replace(hon, '$1')), clean(r0.trim().replace(hon, '$1'))]);
  for (const [f, r] of [...base]) {
    const m = /^(10|[1-9])(?=\D)/.exec(f), mr = /^(10|[1-9])(?=\D)/.exec(r);
    if (m) base.push([NUM[+m[1]] + f.slice(m[1].length), mr ? r.slice(mr[1].length) : r]);
  }
  for (const [f, r] of base) {
    add(f, r);
    if (group && (/ます$/.test(f) || /ます$/.test(r))) {
      const df = /ます$/.test(f) ? conjugate(f, group, 'dict') : f, dr = /ます$/.test(r) ? conjugate(r, group, 'dict') : r;
      if (df && dr) add(df, dr);
      if (group === 'III' && /します$/.test(f) && /します$/.test(r) && f.length > 3) add(f.slice(0, -3), r.slice(0, -3));
    }
  }
  return out;
}

export function makeStrict(j) {
  const level = new Map(), byPair = new Map(); // "form|reading" → Set of list keys
  for (const n of [5, 4, 3, 2, 1]) for (const key of j.w[n] || []) {
    level.set(key, n);
    const [fs, rs] = key.split('|').map(x => x.split(';'));
    fs.forEach((form, i) => {
      for (const rd of rs.length === fs.length ? [rs[i]] : rs) {
        const p = `${form}|${rd}`;
        if (!byPair.has(p)) byPair.set(p, new Set());
        byPair.get(p).add(key);
      }
    });
  }
  /** card = { kanji, kana, verbGroup } → { key, level } | { none: 'no match' | 'ambiguous', keys } */
  return function match(card) {
    const written = card.kanji || card.kana, reading = card.kana || '';
    const fs = String(written).split(ALT), rs = String(reading).split(ALT);
    const keys = new Set();
    fs.forEach((f0, i) => {
      const r0 = rs.length === fs.length ? rs[i] : fs.length === 1 ? reading : card.kanji ? '' : f0;
      if (!r0) return;
      for (const [f, r] of pairs(f0, r0, card.verbGroup)) for (const k of byPair.get(`${f}|${r}`) || []) keys.add(k);
    });
    if (keys.size === 1) { const key = [...keys][0]; return { key, level: level.get(key) }; }
    return { none: keys.size ? 'ambiguous' : 'no match', keys: [...keys] };
  };
}
