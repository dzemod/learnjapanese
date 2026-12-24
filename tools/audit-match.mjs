// Read-only audit of the sentence-matching questions (bank items t:"tr" → qTransJ in site/js/exam.js, also used by the
// grammar review and by sentence listening). Writes reference/qa/match-audit.md.   node tools/audit-match.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const bank = read('site/data/exam.json').lessons, sets = read('site/data/sets.json').sets;
const plain = s => s.replace(/\{([^{}|]+)\|[^{}]+\}/g, '$1').replace(/ /g, '');
const kana = s => s.replace(/\{[^{}|]+\|([^{}]+)\}/g, '$1').replace(/ /g, '');
const STOP = new Set('який яка яке які цей ця це ці той там тут дуже його вона воно вони мені тобі вам нам коли якщо щоб через після перед також можна треба будь ласка може бути було була були буде більше менше один одна одне така такий такі свій своя свого пан пані пана панові'.split(' '));
const stems = s => new Set((s.toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').match(/[а-яіїєґ’]{4,}/g) || []).filter(w => !STOP.has(w)).map(w => w.slice(0, Math.max(4, Math.min(5, w.length - 2)))));
const share = (a, b) => { for (const x of a) if (b.has(x)) return true; return false; };
const kind = s => (/\?/.test(s) ? 'питання' : /(^|[^а-яіїєґ’])(не|ні|немає|нема|ніхто|нічого|ніколи|ніде|нікуди|неможливо|жоден|жодного)($|[^а-яіїєґ’])/i.test(s) ? 'заперечення' : 'твердження');
// Ukrainian meanings of my lesson words that occur in a Japanese sentence (≥ 2 characters; verbs by their stem)
const words = [];
for (const s of sets) if (/^mnn-/.test(s.id)) for (const c of s.cards) for (const f of [c.kanji, c.kana]) {
  const w = String(f || '').replace(/[～〜。\s]/g, '').replace(/(します|ます)$/, ''); 
  if (w.length >= 2) words.push([w, stems(c.ukrainian)]);
}
const meaning = ja => { const a = plain(ja), b = kana(ja), out = new Set(); for (const [w, st] of words) if (a.includes(w) || (w.length > 2 && b.includes(w))) st.forEach(x => out.add(x)); return out; };

const rows = [], byLesson = {}, reviewPts = new Set();
for (const L of bank) for (const it of L.items.filter(i => i.t === 'tr')) {
  const ds = (it.m ? it.m.map(x => x[1]) : it.d || []).slice(0, 3), n = it.uk.length, own = stems(it.uk), m = meaning(it.ja), k = kind(it.uk);
  const f = ds.map(d => ({ d, len: Math.abs(d.length - n) / n, longer: Math.abs(d.length - n) / n > 0.3, type: kind(d) !== k, topic: !share(stems(d), own), broken: !d.trim() || /неправильно|[×→]|[぀-ヿ㐀-鿿]/.test(d) || (d.match(/\(/g) || []).length !== (d.match(/\)/g) || []).length }));
  const bad = f.map(x => x.longer || x.type || x.topic || x.broken);
  const hit = o => share(stems(o), m);
  const r = { l: L.lesson, it, f, k, nBad: bad.filter(Boolean).length, len: f.some(x => x.longer), type: f.some(x => x.type), topic: f.some(x => x.topic), topicAll: f.length > 0 && f.every(x => x.topic), broken: f.some(x => x.broken),
    similar: f.filter(x => !x.topic).length, cue: hit(it.uk) && !ds.some(hit), known: hit(it.uk), typeUnique: f.length > 0 && f.every(x => x.type), nd: ds.length };
  rows.push(r); reviewPts.add(it.pt);
  const b = (byLesson[L.lesson] ||= { n: 0, all: 0, cue: 0 }); b.n++; if (r.nd && r.nBad === r.nd) b.all++; if (r.cue) b.cue++;
}
const N = rows.length, c = f => rows.filter(f).length, pc = x => `${x} (${Math.round((x / N) * 100)} %)`;
const count = t => bank.reduce((s, L) => s + L.items.filter(i => i.t === t).length, 0);
const okTiles = it => !/……|：|:/.test(it.ja) && it.ja.split(' ').length >= 3 && it.ja.split(' ').length <= 9;
const tiles = bank.reduce((s, L) => s + L.items.filter(i => i.t === 'tr' && okTiles(i)).length, 0);
const picked = []; const want = [r => r.typeUnique && r.topicAll, r => r.topicAll && r.cue, r => r.len && r.topicAll, r => r.cue && r.type, r => r.similar === 1 && r.nBad >= 2];
for (let i = 0; picked.length < 10; i++) { const lo = (i % 10) * 5 + 1; const r = rows.find(x => x.l >= lo && x.l < lo + 5 && !picked.includes(x) && want[i % 5](x)) || rows.find(x => x.l >= lo && !picked.includes(x) && want[i % 5](x)); if (r) picked.push(r); if (i > 60) break; }
const why = x => [x.longer && `довжина ${Math.round(x.len * 100)} %`, x.type && 'інший тип речення', x.topic && 'інша тема', x.broken && 'зламана форма'].filter(Boolean).join(', ') || 'правдоподібний';
const md = `# Audit of the matching questions (sentence ⇄ translation)

Made by \`node tools/audit-match.mjs\` (read-only; no question was changed).

## Where they are

| Place | Type | Questions | Wrong options come from |
|---|---|---|---|
| Exam «${'Переклад: японська → українська'}» (\`tj\`, \`qTransJ\`) | choice, 4 options | ${N} items \`t:"tr"\` in \`site/data/exam.json\` | field \`d\`: other sentences of the same lesson (\`tools/build-exam.js\`) |
| «Повторення граматики» → the same type | choice, 4 options | the same ${N} items (${reviewPts.size} grammar points) | the same field \`d\` |
| Exam «Аудіювання», sentence questions (\`qListen\`) | choice after listening | built from the same ${N} items | translations of random sentences in the chosen range |
| Exam + review «українська → японська» (\`tu\` / \`uj\`, \`qTiles\`) | put tiles in order | ${tiles} of the same items | **there are no wrong options** — it is not matching |

\`site/data/grammar.json\` holds no matching questions; the review takes everything from \`exam.json\`. \`site/js/grammar.js\` only starts the review. The typed translation (\`ts\`, ${count('ts')} items) has no options either.

**So a Ukrainian → Japanese choice question does not exist yet.** It would be a new question type.

## Result (Japanese → Ukrainian, ${N} questions)

| Check | Questions |
|---|---|
| At least one obviously wrong option | ${pc(c(r => r.nBad > 0))} |
| **All wrong options are obviously wrong** | ${pc(c(r => r.nd > 0 && r.nBad === r.nd))} |
| – an option differs in length by more than 30 % | ${pc(c(r => r.len))} |
| – an option has another sentence type (statement / question / negative) | ${pc(c(r => r.type))} |
| – an option is about another topic (no content word in common with the right answer) | ${pc(c(r => r.topic))} |
| – all options are about another topic | ${pc(c(r => r.topicAll))} |
| – a clearly broken option | ${pc(c(r => r.broken))} |
| The right answer is the only option of its sentence type | ${pc(c(r => r.typeUnique))} |
| **Exactly one wrong option looks similar to the right answer** | ${pc(c(r => r.similar === 1))} |
| No wrong option looks similar | ${pc(c(r => r.nd > 0 && r.similar === 0))} |
| **Only the right answer has a word that can be recognised in the Japanese sentence** | ${pc(c(r => r.cue))} |
| Fewer than 3 stored wrong options (filled with random sentences) | ${pc(c(r => r.nd < 3))} |

«Similar» = shares at least one content word. «Recognised» = the meaning of a word from the lesson lists that occurs in the Japanese sentence; so these questions can be answered by knowing one word, without grammar. The checks compare word beginnings automatically, so single cases may be judged wrongly; the totals are reliable enough to show the size of the problem.

## By lesson

| Lesson | Questions | All options obviously wrong | One known word is enough |
|---|---|---|---|
${Object.entries(byLesson).map(([l, b]) => `| ${l} | ${b.n} | ${b.all} | ${b.cue} |`).join('\n')}

## Randomness now

- The answer position is shuffled when a question is built, and the order of questions is shuffled in every session (\`build\`, \`startGrammarReview\`). There is no test for it.
- The three wrong options of a question are always the same ones, so the learner can memorise them.

## 10 examples

${picked.map((r, i) => `### ${i + 1}. ${r.it.id} (lesson ${r.l}, point ${r.it.pt})

${plain(r.it.ja)}

- ✅ ${r.it.uk}
${r.f.map(x => `- ❌ ${x.d} — *${why(x)}*`).join('\n')}
${r.cue ? '\nOnly the right answer contains a word recognisable in the Japanese sentence.\n' : ''}`).join('\n')}`;
fs.writeFileSync(path.join(ROOT, 'reference/qa/match-audit.md'), md.replace(/\n{3,}/g, '\n\n') + '\n');
console.log(md.split('## By lesson')[0]); console.log(md.split('## 10 examples')[1]);
