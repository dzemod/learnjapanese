// JLPT levels N5–N1 of words and kanji — data/jlpt.json (tools/build-jlpt.mjs; Jonathan Waller’s lists, CC BY).
// Word cards of my lessons show a level ONLY from the reviewed file data/jlpt-labels.json (tools/build-jlpt-labels.mjs):
// cardLabel() / labelHTML(), nothing is computed on display. strictKey() is the rule that file was built with (also used
// for dictionary words): written form AND reading match one list entry, after ます → dictionary form, する-verb → noun,
// with/without a leading [お]/[ご], digits → kanji numerals, notes in brackets and ～ removed; kana-only words match only
// an entry written in that kana; every word of a multi-word card must match; more than one entry → no level.
import { conjugate } from './conjugate.js';

export const LEVELS = [5, 4, 3, 2, 1];
let byPair = new Map(), level = new Map(), byKanji = new Map(), lists = { w: {}, k: {} }, loading = null, ready = false;
let labels = {}, labelsLoading = null;

const clean = s => String(s || '').replace(/\[[^\]]*\]/g, '').replace(/\s*[（(][^）)]*[）)]/g, '').replace(/[～〜。]/g, '').replace(/\s+/g, '').trim();

/** Fill the lookup maps from the jlpt.json object (also used by the build tool and the tests in node). */
export function setJlptData(j) {
  byPair = new Map(); level = new Map(); byKanji = new Map();
  lists = { w: {}, k: {} };
  for (const n of LEVELS) {
    const ws = j?.w?.[n] || [];
    lists.w[n] = ws;
    for (const key of ws) {
      // a list entry may hold alternatives: "足;脚|あし", "いい;よい|いい;よい" — every pair points to the entry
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
    lists.k[n] = [...(j?.k?.[n] || '')];
    for (const ch of lists.k[n]) if (!byKanji.has(ch)) byKanji.set(ch, n);
  }
  ready = true;
}
export function loadJlpt() {
  return (loading ||= fetch('data/jlpt.json').then(r => (r.ok ? r.json() : null)).then(j => setJlptData(j || {}))
    .catch(e => { console.warn('jlpt.json', e); setJlptData({}); }));
}
export const jlptReady = () => ready;
export const jlptLists = () => lists;

const NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
const ALT = /[／、・]/;
/** Normalised [form, reading] pairs of one written form + reading. */
function pairs(f0, r0, group) {
  const out = [], base = [[clean(f0), clean(r0)]];
  const hon = /^\[([おご御])\]/, f1 = f0.trim(), r1 = r0.trim();
  if (hon.test(f1) && hon.test(r1)) base.push([clean(f1.replace(hon, '$1')), clean(r1.replace(hon, '$1'))]);
  for (const [f, r] of [...base]) {
    const m = /^(10|[1-9])(?=\D)/.exec(f), mr = /^(10|[1-9])(?=\D)/.exec(r);
    if (m) base.push([NUM[+m[1]] + f.slice(m[1].length), mr ? r.slice(mr[1].length) : r]);
  }
  for (const [f, r] of base) {
    if (f && r) out.push([f, r]);
    if (group && (/ます$/.test(f) || /ます$/.test(r))) {
      const df = /ます$/.test(f) ? conjugate(f, group, 'dict') : f, dr = /ます$/.test(r) ? conjugate(r, group, 'dict') : r;
      if (df && dr) out.push([df, dr]);
      if (group === 'III' && /します$/.test(f) && /します$/.test(r) && f.length > 3) out.push([f.slice(0, -3), r.slice(0, -3)]);
    }
  }
  return out;
}
/** Strict rule (see the header): the list key ("会う|あう") or '' — written = word as written (kanji, or the kana of a
 *  kana-only word), reading = its kana ('' = same as written). */
export function strictKey(written, reading = '', verbGroup = '') {
  written = String(written || ''); reading = String(reading || '') || written;
  const fs = written.split(ALT), rs = reading.split(ALT), keys = new Set();
  for (let i = 0; i < fs.length; i++) {
    const r0 = rs.length === fs.length ? rs[i] : fs.length === 1 ? reading : '';
    if (!clean(fs[i])) continue;
    const part = new Set();
    if (r0) for (const [f, r] of pairs(fs[i], r0, verbGroup)) for (const k of byPair.get(`${f}|${r}`) || []) part.add(k);
    if (!part.size) return ''; // every word of the card must match
    part.forEach(k => keys.add(k));
  }
  return keys.size === 1 ? [...keys][0] : '';
}
export const keyLevel = key => level.get(key) || 0;
export const wordLevel = (written, reading = '', verbGroup = '') => keyLevel(strictKey(written, reading, verbGroup));

// ----- reviewed labels of my word cards (data/jlpt-labels.json) -----
export const LABEL_NOTE = 'Рівень за неофіційним списком Воллера (CC BY)';
export function setJlptLabels(j) { labels = j?.labels || {}; }
export function loadJlptLabels() {
  return (labelsLoading ||= fetch('data/jlpt-labels.json').then(r => (r.ok ? r.json() : null)).then(j => setJlptLabels(j || {}))
    .catch(e => { console.warn('jlpt-labels.json', e); setJlptLabels({}); }));
}
/** The reviewed label of a card ({ n, e, s, … }) or null. c = study card (id, japanese, reading); a card edited since the
 *  review (other word or reading) has no label. */
export function cardLabel(c) {
  const l = c && labels[c.id];
  if (!l) return null;
  return l.w === c.japanese && (l.r || '') === (c.reading || '') ? l : null;
}
/** «N5 (їсти)» — the level chip + the matched sense in brackets (none when the label has no short sense). */
export function labelHTML(l) {
  if (!l) return '';
  const esc = t => String(t).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  return `<span class="jl-lab" title="${LABEL_NOTE}">${jlptChip(l.n)}${l.s ? `<span class="jl-sense"> (${esc(l.s)})</span>` : ''}</span>`;
}
export const kanjiLevel = ch => byKanji.get(ch) || 0;
/** Small «N5» chip (empty for 0). */
export const jlptChip = n => (n ? `<span class="jlpt-chip" data-n="${n}" title="Рівень JLPT N${n} — ${LABEL_NOTE}">N${n}</span>` : '');
