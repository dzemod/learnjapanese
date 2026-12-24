// «Мої слабкі місця» + «План до екзамену»: ranking, fading, planning, sync merge.   node tools/test-weak.mjs
import assert from 'assert';
import { weakSpots, DAY } from '../site/js/weak-core.js';
import { makePlan, roll, todayTasks, allTasks, lessonTasks, setDone, progressOf, mergePlan, addDays, daysTo, validDate } from '../site/js/plan-core.js';
import { mergeAll } from '../site/js/sync-merge.js';
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const now = Date.UTC(2026, 11, 20), g = (point, at) => ({ at, mistakes: [{ type: 'p', weak: 'に', ref: { kind: 'g', lesson: 1, point } }] });
const sets = [{ id: 'mnn-01', cards: [{ id: 'mnn-01-1', japanese: '犬' }, { id: 'mnn-01-2', japanese: '猫' }] }];
ok(!weakSpots({ now }).length, 'no data → nothing');
let w = weakSpots({ now, sets, history: [g('1-1', now - DAY), g('1-1', now - DAY), g('1-2', now - 60 * DAY), g('1-3', now - DAY)] });
ok(w.map(x => x.id).join() === '1-1,1-3', 'more and newer mistakes first, old ones fade ' + w.map(x => x.id));
ok(!weakSpots({ now, sets, history: [g('1-1', now - 9 * DAY)], grammar: { '1-1': { last: now - DAY, ivl: 8 * DAY, c: 3, w: 1 } } }).length, 'learned point disappears');
w = weakSpots({ now, sets, progress: { 'mnn-01/mnn-01-1': { c: 1, w: 4, lvl: 1, last: now }, 'mnn-01/mnn-01-2': { c: 9, w: 2, lvl: 2, last: now }, 'gone/1': { c: 0, w: 9, lvl: 1 } } });
ok(w.length === 1 && w[0].kind === 'words' && w[0].ids.join() === 'mnn-01/mnn-01-1', 'hard words only, deleted sets ignored');
w = weakSpots({ now, sets, history: [{ at: now - DAY, mistakes: [{ type: 'w', weak: '猫', ref: { kind: 'w', setId: 'mnn-01' } }, { type: 'k', weak: '妻', ref: { kind: 'k', kanjiId: 'k300-001' } }, null, {}] }] });
ok(w.find(x => x.kind === 'words').ids[0] === 'mnn-01/mnn-01-2' && w.find(x => x.kind === 'kanji').ids[0] === 'k300-001', 'exam mistakes on words and kanji');
w = weakSpots({ now, sets, drill: { te: { n: 10, ok: 3 }, nai: { n: 10, ok: 9 }, ta: { n: 1, ok: 0 } }, counters: { hon: { n: 4, ok: 1 } }, pairs: { part: { n: 20, ok: 1 }, 'v:aku': { n: 4, ok: 1 } }, mock: [{ at: now - DAY, level: 'N5', pct: 40 }] });
ok(w.map(x => x.kind).sort().join() === 'counters,form,mock,pairs' && w.find(x => x.kind === 'pairs').ids.join() === 'aku', 'trainers');
// plan
ok(addDays('2026-12-31', 1) === '2027-01-01' && addDays('2026-03-28', 2) === '2026-03-30' && daysTo('2026-10-20', '2026-10-30') === 10 && !validDate('2026-02-30') && validDate('2028-02-29'), 'dates');
for (const [days, a, b] of [[0, 1, 5], [1, 34, 42], [2, 1, 3], [5, 34, 42], [14, 34, 42], [60, 1, 10], [200, 1, 2], [30, 0, 50]]) {
  const t = '2026-12-24', p = makePlan({ date: addDays(t, days), from: a, to: b }, t), flat = Object.values(p.sched).flat();
  ok(flat.length === allTasks(p).length && new Set(flat).size === flat.length, `${days} d: every task once`);
  ok(Object.keys(p.sched).every(d => d >= t && (d < p.date || days === 0)), `${days} d: before the exam`);
  const les = flat.filter(x => /^[wge]/.test(x)); ok(les.join() === lessonTasks(p).join(), `${days} d: lesson order`);
  const load = Object.values(p.sched).map(x => x.length); ok(Math.max(...load) <= Math.ceil(les.length / Math.max(1, days - Math.max(1, Math.floor(days / 3)))) + 2, `${days} d: balanced ${load}`);
  ok(flat.at(-1)[0] !== 'w', `${days} d: the end is for exams`);
}
let p = makePlan({ date: '2027-01-07', from: 34, to: 42 }, '2026-12-24');
const first = todayTasks(p); p = setDone(p, first[0], true, '2026-12-24');
ok(roll(p, '2026-12-24') === p && todayTasks(p).length === first.length, 'the day does not change after a tick');
p = roll(p, '2026-12-27'); ok(Object.keys(p.sched)[0] === '2026-12-27' && !Object.values(p.sched).flat().includes(first[0]) && todayTasks(p)[0] === first[1], 'missed tasks move on, done ones stay done');
ok(progressOf(p).done === 1, 'progress'); ok(roll(p, '2027-02-01').sched && !todayTasks(roll(p, '2027-02-01')).length, 'after the exam');
let q = p; for (const t of lessonTasks(p)) q = setDone(q, t, true, 'x'); q = roll({ ...q, sched: null }, '2026-12-27'); ok(Object.values(q.sched).flat().join() === 'm1,x,m2', 'only the final tasks are left');
const A = { ...p, at: 5 }, B = { ...p, at: 9, name: 'B' }; ok(mergePlan(A, B) === B && mergePlan(B, A) === B && mergePlan(null, A) === A && mergePlan(null, null) === null, 'merge');
ok(mergeAll({ plan: { off: true, at: 10 } }, { plan: B }).plan.off, 'a deleted plan stays deleted');
console.log(`${n} checks passed`);
