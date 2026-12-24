// Commands of one or two words (lesson 33: 急げ。) cannot share a word with another command.
// Matching questions (exam bank t:"tr", options m): node tools/test-match.mjs
// Data rules for every question + the shuffling of the options and of a session.
import fs from 'node:fs';
import { matchOptions, plainJa, lenOk, MIN_JA, MIN_UK } from '../site/js/match-core.js';
const J = f => JSON.parse(fs.readFileSync(new URL('../site/data/' + f, import.meta.url), 'utf8'));
const items = J('exam.json').lessons.flatMap(l => l.items.filter(i => i.t === 'tr'));
const points = new Set(J('grammar.json').lessons.flatMap(l => l.points.map(p => p.id)));
let bad = 0, n = 0;
const ok = (c, name, d = '') => { n++; if (!c) bad++; if (!c || d === 'show') console.log(`${c ? 'ok  ' : 'FAIL'} ${name}${c ? '' : ' — ' + d}`); };
const all = (name, f) => { const b = items.filter(i => { try { return !f(i); } catch { return true; } }); ok(!b.length, name, b.length ? `${b.length}: ` + b.slice(0, 6).map(i => i.id).join(' ') : 'show'); };
const turns = s => s.replace(/……。\s*$/, '').split('……').length;
const kindUk = s => s.split('…')[0] && /\?/.test(s);
const words = s => new Set((s.toLowerCase().match(/[а-яіїєґ’]{2,}/g) || []).map(w => w.slice(0, 4)));
const grams = s => { const p = plainJa(s).replace(/[。、？……「」]/g, ''); return new Set([...p].map((c, i) => p.slice(i, i + 2)).filter(x => x.length === 2)); };
const share = (a, b) => [...a].some(x => b.has(x));
let exJa = 0, exUk = 0;

all('every question has exactly 3 wrong options and no old field d', i => i.m.length === 3 && !i.d);
all('the grammar point exists', i => points.has(i.pt));
all('4 different Japanese sentences and 4 different translations', i => new Set([i.ja, ...i.m.map(x => x[0])].map(plainJa)).size === 4 && new Set([i.uk, ...i.m.map(x => x[1])].map(s => s.toLowerCase().replace(/[\s.,!?…«»—–-]/g, ''))).size === 4);
all('length within 20 % (very short sentences: up to 3 kana / 6 letters)', i => i.m.every(([ja, uk]) => {
  const a = plainJa(ja), b = plainJa(i.ja);
  if (Math.abs(a.length - b.length) > b.length * 0.2) exJa++;
  if (Math.abs(uk.length - i.uk.length) > i.uk.length * 0.2) exUk++;
  return lenOk(a, b, MIN_JA) && lenOk(uk, i.uk, MIN_UK);
}));
all('same number of dialogue lines', i => i.m.every(([ja]) => turns(ja) === turns(i.ja)));
const typeOff = items.filter(i => i.m.filter(x => kindUk(x[1]) === kindUk(i.uk)).length === 0);
ok(!typeOff.length, 'the right answer is never the only question / statement', typeOff.length ? typeOff.map(i => i.id).join(' ') : 'show');
const short = i => plainJa(i.ja).length <= 8;
all('the right translation is not the only one with its words', i => short(i) || i.m.some(x => share(words(x[1]), words(i.uk))));
all('the right Japanese sentence is not the only one with its words', i => short(i) || i.m.some(x => share(grams(x[0]), grams(i.ja))));
all('every kanji has a reading', i => i.m.every(x => !/[一-鿿々]/.test(x[0].replace(/\{[^|}]+\|[^}]+\}/g, ''))));
all('no broken markup, Latin or wrong characters', i => i.m.every(([ja, uk]) => /^[^{}|]*(\{[^{}|]+\|[ぁ-んァ-ヶー]+\}[^{}|]*)*$/.test(ja) && !/[ыэъё"'`]/i.test(uk) && !/  | [.,?!]/.test(uk) && !/[ぁ-んァ-ヶ]/.test(uk.replace(/[(«].*?[)»]/g, ''))));

// shuffling: 50 questions in each direction; the place of the right answer changes, also for one and the same question
const pos = [0, 0, 0, 0];
for (let k = 0; k < 50; k++) pos[matchOptions(items[(k * 23) % items.length]).findIndex(o => o.ok)]++;
ok(pos.every(x => x > 0 && x < 30), 'place of the right answer over 50 questions: ' + pos.join(' / '), pos.every(x => x > 0 && x < 30) ? 'show' : 'fixed place');
const one = new Set(Array.from({ length: 50 }, () => matchOptions(items[0]).findIndex(o => o.ok)));
ok(one.size === 4, 'the same question asked 50 times: all 4 places', one.size === 4 ? 'show' : String(one.size));
const fair = [0, 0, 0, 0]; for (let k = 0; k < 20; k++) for (const i of items) fair[matchOptions(i).findIndex(o => o.ok)]++;
ok(fair.every(x => Math.abs(x / (items.length * 20) - 0.25) < 0.02), 'all 4 places equally often', fair.join('/'));
console.log(`${items.length} questions; options over 20 % by a few characters: Japanese ${exJa}, Ukrainian ${exUk}`);
console.log(bad ? `${bad} of ${n} FAILED` : `all ${n} checks passed`);
process.exit(bad ? 1 : 0);
