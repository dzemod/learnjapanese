// «План до екзамену» — pure logic (tests: tools/test-plan.mjs).
// plan = { name, date (exam day), from, to, words, grammar, kanji (book lesson range or null), at, done: { taskId: day }, day, sched: { "YYYY-MM-DD": [taskId] } }
// Tasks: w<l> words, g<l> grammar, e<l> small test of the lesson; final phase: r1… review, m1/m2 full mock exam, x mistakes.
// roll(): every new day the tasks that are not done yet are spread over the days that are left, so nothing is ever «overdue».
const pad = n => String(n).padStart(2, '0');
const utc = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const addDays = (s, n) => { const d = new Date(utc(s) + n * 864e5); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
export const daysTo = (from, to) => Math.round((utc(to) - utc(from)) / 864e5);
export const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(utc(s)) && addDays(s, 0) === s;

export function lessonTasks(p) {
  const out = [];
  for (let l = p.from; l <= p.to; l++) { if (p.words) out.push('w' + l); if (p.grammar && l) out.push('g' + l); if (l) out.push('e' + l); }
  return out;
}
export const finalTasks = days => (days >= 6 ? ['m1', 'x', 'm2'] : days >= 2 ? ['m1', 'x'] : ['m1']);
export const allTasks = p => [...lessonTasks(p), ...(p.final || [])];

/** Spread the open tasks over the days today … the day before the exam (the exam day itself if it is today). */
export function roll(p, today) {
  if (p.day === today && p.sched) return p;
  const left = daysTo(today, p.date), done = p.done || {};
  if (left < 0) return { ...p, day: today, sched: {} };
  const days = Array.from({ length: Math.max(1, left) }, (_, i) => addDays(today, i));
  const open = lessonTasks(p).filter(t => !done[t]), fin = (p.final || []).filter(t => !done[t]);
  const sched = Object.fromEntries(days.map(d => [d, []]));
  // the last days belong to the mock exam and mistakes: one task a day, at most a third of the time
  const k = !open.length ? days.length : Math.min(fin.length, Math.max(days.length > 1 ? 1 : 0, Math.floor(days.length / 3)));
  const learn = open.length ? days.slice(0, days.length - (fin.length ? k : 0)) : [], last = days.slice(learn.length);
  const use = learn.length ? learn : days;
  open.forEach((t, i) => sched[use[Math.floor((i * use.length) / open.length)]].push(t));
  const end = last.length ? last : days.slice(-1);
  fin.forEach((t, i) => { const at = fin.length >= end.length ? Math.floor((i * end.length) / fin.length) : end.length - fin.length + i; sched[end[at]].push(t); });
  return { ...p, day: today, sched };
}
export function makePlan({ name = '', date, from, to, words = true, grammar = true }, today, at = Date.now()) {
  [from, to] = [Math.min(from, to), Math.max(from, to)];
  const p = { name: name.trim().slice(0, 60), date, from, to, words, grammar, at, done: {}, start: today, final: finalTasks(daysTo(today, date)) };
  return roll(p, today);
}
export const todayTasks = p => p.sched?.[p.day] || [];
export const progressOf = p => { const a = allTasks(p), d = a.filter(t => p.done?.[t]).length; return { done: d, total: a.length, pct: a.length ? Math.round((d / a.length) * 100) : 0 }; };
export const setDone = (p, id, on, day, at = Date.now()) => { const done = { ...(p.done || {}) }; if (on) done[id] = day; else delete done[id]; return { ...p, done, at }; };
/** Sync: the plan changed later wins; the same plan (same start + date + range) keeps the ticks of both devices. */
export function mergePlan(a, b) {
  const A = a && a.at ? a : null, B = b && b.at ? b : null;
  if (!A || !B) return A || B || null;
  if (A.at !== B.at) return A.at > B.at ? A : B;
  return JSON.stringify(A) >= JSON.stringify(B) ? A : B;
}
