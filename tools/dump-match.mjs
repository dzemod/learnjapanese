// Prints the matching items (t:"tr") of lessons A–B for writing tools/match/*.txt.   node tools/dump-match.mjs 1 10
import fs from 'fs';
const [a, b] = process.argv.slice(2).map(Number), seen = new Set();
for (const L of JSON.parse(fs.readFileSync(new URL('../site/data/exam.json', import.meta.url), 'utf8')).lessons) if (L.lesson >= a && L.lesson <= b) for (const i of L.items) if (i.t === 'tr') { const k = i.ja + i.uk; if (seen.has(k)) continue; seen.add(k); console.log(`${i.id.slice(1)}|${i.ja.replace(/\{([^|{}]+)\|[^{}]+\}/g, '$1').replace(/ /g, '')}|${i.uk}`); }
