// Builds site/data/jlpt-labels.json — the reviewed JLPT labels of my word cards (the site shows a level badge ONLY
// from this file). Rule = jlpt.js strictKey() (form AND reading of one entry of site/data/jlpt.json, see its header).
//   node tools/build-jlpt-labels.mjs <dir with Waller's n5.csv … n1.csv (open-anki-jlpt-decks src/)>
// The English gloss comes from those CSVs; the short Ukrainian sense from tools/jlpt-senses/*.tsv
// ("form|reading<TAB>sense", empty sense = the badge shows no brackets). Every used entry must have a line there;
// lines for entries no card uses are reported. EXCLUDE = cards whose label was removed after a manual review.
// Output: { source, license, note, labels: { cardId: { w, r, n, e, g, s } } } — one label per line.
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = process.argv[2];
if (!SRC) { console.error('usage: node tools/build-jlpt-labels.mjs <dir with n5.csv … n1.csv>'); process.exit(1); }
const J = await import(pathToFileURL(path.join(ROOT, 'site/js/jlpt.js')).href);
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'site/data/jlpt.json'), 'utf8'));
J.setJlptData(data);

export const EXCLUDE = {
  'mnn-30-9': 'しまいます «ховати»: the list gloss names only ～てしまう «end up» (sample review 2026-12-22)',
};

// ----- English glosses (same key normalisation as build-jlpt.mjs) -----
function csv(t) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"' && t[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.length > 1);
}
const cf = s => String(s || '').replace(/\s*[（(][^）)]*[）)]/g, '').replace(/[～〜]/g, '').replace(/\s+/g, '').trim();
const gloss = new Map();
for (const n of [5, 4, 3, 2, 1]) {
  const rows = csv(fs.readFileSync(path.join(SRC, `n${n}.csv`), 'utf8'));
  const head = rows.shift(), ie = head.indexOf('expression'), ir = head.indexOf('reading'), im = head.indexOf('meaning');
  for (const r of rows) {
    const e = cf(r[ie]);
    let rd = cf(r[ir]) || e;
    if (/する$/.test(rd) && !/る$/.test(e)) rd = rd.slice(0, -2);
    if (!gloss.has(`${e}|${rd}`)) gloss.set(`${e}|${rd}`, r[im].trim());
  }
}
// ----- Ukrainian senses -----
const SDIR = path.join(ROOT, 'tools/jlpt-senses'), sense = new Map(), errors = [];
for (const f of fs.readdirSync(SDIR).filter(f => f.endsWith('.tsv')).sort()) {
  fs.readFileSync(path.join(SDIR, f), 'utf8').split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const [k, s = ''] = line.split('\t');
    const at = `${f}:${i + 1}`;
    if (!/^[^|]+\|[^|]+$/.test(k) || /[A-Za-zЀ-ӿ]/.test(k)) errors.push(`${at} bad key «${k}»`);
    else if (sense.has(k)) errors.push(`${at} duplicate ${k}`);
    if (/[A-Za-z]/.test(s)) errors.push(`${at} Latin in sense «${s}»`);
    if (/[ыэъёЫЭЪЁ]/.test(s)) errors.push(`${at} non-Ukrainian letter «${s}»`);
    if (/'/.test(s)) errors.push(`${at} use ’ «${s}»`);
    if (s.length > 40) errors.push(`${at} sense over 40 characters «${s}»`);
    if (/[()（）]/.test(s)) errors.push(`${at} no brackets inside a sense (it is shown in brackets) «${s}»`);
    sense.set(k, s.trim());
  });
}
// ----- labels -----
const sets = JSON.parse(fs.readFileSync(path.join(ROOT, 'site/data/sets.json'), 'utf8')).sets;
const labels = {}, used = new Set(), excluded = [];
for (const s of sets) for (const c of s.cards) {
  const w = c.kanji || c.kana, r = c.kanji ? c.kana : '';
  const key = J.strictKey(w, r, c.verbGroup);
  if (!key) continue;
  if (EXCLUDE[c.id]) { excluded.push(c.id); continue; }
  if (!gloss.has(key)) errors.push(`${c.id}: no gloss for ${key}`);
  if (!sense.has(key)) errors.push(`${c.id}: no sense line for ${key}`);
  used.add(key);
  labels[c.id] = { w, r, n: J.keyLevel(key), e: key, g: gloss.get(key) || '', s: sense.get(key) || '' };
}
for (const id of Object.keys(EXCLUDE)) if (!excluded.includes(id)) errors.push(`EXCLUDE ${id} is not a strict match (any more)`);
const unused = [...sense.keys()].filter(k => !used.has(k));
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
const out = path.join(ROOT, 'site/data/jlpt-labels.json');
const ids = Object.keys(labels);
fs.writeFileSync(out, `{"source":"Jonathan Waller’s JLPT lists (tanos.co.uk) via open-anki-jlpt-decks; Ukrainian senses: tools/jlpt-senses","license":"CC BY (J. Waller), MIT (open-anki-jlpt-decks)","note":"${J.LABEL_NOTE}",\n"labels":{\n${ids.map(id => `${JSON.stringify(id)}:${JSON.stringify(labels[id])}`).join(',\n')}\n}}\n`);
const per = {};
for (const id of ids) per[`N${labels[id].n}`] = (per[`N${labels[id].n}`] || 0) + 1;
console.log('labels', ids.length, per, 'excluded', excluded.length, 'without short sense', ids.filter(id => !labels[id].s).length, 'unused sense lines', unused.length, unused.slice(0, 20).join(' '));
