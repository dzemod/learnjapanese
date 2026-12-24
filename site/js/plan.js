// «План до екзамену» (#/plan): exam date + lessons → a small list of tasks for every day. Logic: plan-core.js; stored in jp.plan
// (synced between devices). The line in «Сьогодні» and the card in the Exam tab show today's tasks.
import { $, $$, esc, I, plWord, today, toast } from './util.js';
import { getSets, prog } from './store.js';
import { makePlan, roll, todayTasks, progressOf, setDone, daysTo, validDate, addDays } from './plan-core.js';
import { startMistakesExam, savedMistakeList, presetRange } from './exam.js';

const KEY = 'jp.plan';
let mem = null;
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return mem; } };
const save = p => { mem = p; try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* memory only */ } };
const deleted = p => !p || p.off;
const wordsSeen = l => { const s = getSets().find(x => x.id === `mnn-${String(l).padStart(2, '0')}`); return !!s && s.cards.length > 0 && s.cards.every(c => prog(s.id, c.id).lvl > 0); };

/** The current plan for today, or null. Word tasks tick themselves when every word of the lesson was answered. */
export function currentPlan() {
  let p = load();
  if (deleted(p) || !validDate(p.date)) return null;
  const t = today(), before = JSON.stringify(p);
  for (let l = p.from; p.words && l <= p.to; l++) if (!p.done?.['w' + l] && wordsSeen(l)) p = setDone(p, 'w' + l, true, t, p.at);
  p = roll(p, t);
  if (JSON.stringify(p) !== before) save(p);
  return p;
}
const TASK = {
  w: l => [l ? `Слова уроку ${l}` : 'Слова Вступного уроку', 'вивчити або повторити', `#/set/mnn-${String(l).padStart(2, '0')}`],
  g: l => [`Граматика уроку ${l}`, 'прочитати й перевірити себе', `#/grammar/${l}`],
  e: l => [`Міні-екзамен: урок ${l}`, 'коротка перевірка', '', 'exam'],
  m: () => ['Пробний екзамен', 'усі уроки плану', '', 'mock'],
  x: () => ['Робота над помилками', 'збережені помилки або слабкі місця', '', 'fix'],
};
const taskOf = id => { const n = +id.slice(1) || 0, [t, d, go, act] = TASK[id[0]](n); return { id, n, t, d, go, act }; };
const daysTxt = n => (n === 0 ? 'екзамен сьогодні' : n === 1 ? 'екзамен завтра' : `${n} ${plWord(n, ['день', 'дні', 'днів'])} до екзамену`);
const fmt = d => new Date(d + 'T12:00').toLocaleDateString('uk-UA', { weekday: 'short', day: 'numeric', month: 'long' });

const rowHTML = (id, p) => { const t = taskOf(id), on = !!p.done?.[id]; return `<li class="pl-task ${on ? 'done' : ''}"><label class="pl-check"><input type="checkbox" data-done="${id}" ${on ? 'checked' : ''} aria-label="Зроблено: ${esc(t.t)}"></label>${t.go ? `<a href="${t.go}">` : `<button type="button" data-run="${id}">`}<b>${esc(t.t)}</b><small class="muted">${esc(t.d)}</small>${t.go ? '</a>' : '</button>'}</li>`; };
function wire(el, p, redraw) {
  $$('[data-done]', el).forEach(b => (b.onchange = () => { save(setDone(load() || p, b.dataset.done, b.checked, today())); redraw(); }));
  $$('[data-run]', el).forEach(b => (b.onclick = () => {
    const t = taskOf(b.dataset.run), a = Math.max(1, p.from);
    if (t.act === 'fix') { const l = savedMistakeList(); if (l.length) startMistakesExam(l, 'План: мої помилки'); else location.hash = '#/weak'; return; }
    presetRange(t.act === 'exam' ? t.n : a, t.act === 'exam' ? t.n : p.to, t.act === 'mock');
    location.hash = '#/exam';
    toast('Уроки вже вибрано. Натисніть «Почати екзамен»', { duration: 4000 });
  }));
}

/** Card for the home page and the Exam tab. invite = also shown (as a link) when there is no plan. */
export function mountPlanCard(slot, invite = false) {
  if (!slot) return;
  const draw = () => {
    const p = currentPlan(), left = p ? daysTo(today(), p.date) : 0;
    if (!p || left < 0) { slot.innerHTML = invite ? `<a class="drill-entry pl-invite" href="#/plan"><span class="mode-ic" lang="ja">計</span><span><b>План до екзамену</b><small>${p ? 'Екзамен позаду. Можна скласти новий план' : 'вкажіть дату й уроки — сайт розкладе матеріал по днях'}</small></span><span class="today-ach-go" aria-hidden="true">›</span></a>` : ''; return; }
    const ids = todayTasks(p), pr = progressOf(p);
    slot.innerHTML = `<section class="panel pl-card"><div class="today-head"><h2 class="sec-title">${esc(p.name || 'План до екзамену')}</h2><span class="muted small">${daysTxt(left)}</span></div>
      <div class="stack-bar" role="img" aria-label="Виконано ${pr.pct}%"><i class="m" style="width:${pr.pct}%"></i></div>
      ${ids.length ? `<ul class="pl-tasks">${ids.map(id => rowHTML(id, p)).join('')}</ul>${ids.every(id => p.done?.[id]) ? '<p class="small pl-ok">На сьогодні за планом усе зроблено.</p>' : ''}` : '<p class="muted small">На сьогодні нових завдань немає — повторіть слова в «Сьогодні».</p>'}
      <a class="link small" href="#/plan">Весь план</a></section>`;
    wire(slot, p, draw);
  };
  draw();
}

export function planView(root) {
  let edit = false;
  const form = p => {
    const t = today(), min = addDays(t, 0);
    root.innerHTML = `<div class="pl fade-in"><a class="back" href="#/exam">${I.back}<span>Екзамен</span></a>
      <section class="hero"><div><p class="eyebrow" lang="ja">計画</p><h1>План до екзамену</h1><p class="muted">Вкажіть дату й уроки. Сайт розкладе слова, граматику й перевірки по днях, а останні дні залишить на пробний екзамен і помилки.</p></div></section>
      <form class="panel pl-form">
        <label class="field"><span>Дата екзамену</span><input class="input" type="date" name="date" min="${min}" value="${p && daysTo(t, p.date) >= 0 ? p.date : ''}" required></label>
        <div class="ex-row"><label class="ex-range">Уроки з <input class="input" type="number" name="from" min="0" max="50" value="${p?.from ?? 1}" inputmode="numeric" required> по <input class="input" type="number" name="to" min="1" max="50" value="${p?.to ?? 10}" inputmode="numeric" required></label></div>
        <label class="field"><span>Назва (необов’язково)</span><input class="input" name="name" maxlength="60" value="${esc(p?.name || '')}" placeholder="Модуль 2"></label>
        <label class="check"><input type="checkbox" name="words" ${p && !p.words ? '' : 'checked'}><span>Слова</span></label>
        <label class="check"><input type="checkbox" name="grammar" ${p && !p.grammar ? '' : 'checked'}><span>Граматика</span></label>
        <p class="ask-err small" role="alert" hidden></p>
        <div class="btn-row">${p ? '<button type="button" class="btn ghost" data-cancel>Скасувати</button>' : ''}<button class="btn primary">Скласти план</button></div>
      </form></div>`;
    $('[data-cancel]', root)?.addEventListener('click', () => { edit = false; draw(); });
    const f = $('form', root);
    f.noValidate = true;
    f.onsubmit = e => {
      e.preventDefault();
      const from = parseInt(f.from.value, 10), to = parseInt(f.to.value, 10);
      const err = !validDate(f.date.value) ? 'Вкажіть дату екзамену' : daysTo(t, f.date.value) < 0 ? 'Ця дата вже минула' : daysTo(t, f.date.value) > 366 ? 'Виберіть дату в межах року' : !(from >= 0 && from <= 50 && to >= 1 && to <= 50) ? 'Уроки мають бути від 0 (Вступний) до 50' : '';
      const box = $('[role="alert"]', f); box.hidden = !err; box.textContent = err;
      if (err) return;
      const n = makePlan({ name: f.name.value, date: f.date.value, from, to, words: f.words.checked, grammar: f.grammar.checked }, t);
      if (p) n.done = Object.fromEntries(Object.entries(p.done || {}).filter(([id]) => /^[wge]/.test(id))); // finished lessons stay finished
      save(roll({ ...n, sched: null }, t)); edit = false; draw(); scrollTo(0, 0);
    };
  };
  function draw() {
    const p = currentPlan();
    if (!p || edit) return form(p);
    const t = today(), left = daysTo(t, p.date), pr = progressOf(p), days = Object.entries(p.sched || {}).filter(([d, ids]) => ids.length || d === t);
    const max = Math.max(0, ...days.map(([, ids]) => ids.length));
    root.innerHTML = `<div class="pl fade-in"><a class="back" href="#/exam">${I.back}<span>Екзамен</span></a>
      <section class="hero"><div><p class="eyebrow" lang="ja">計画</p><h1>${esc(p.name || 'План до екзамену')}</h1><p class="muted">${left < 0 ? 'Екзамен позаду' : daysTxt(left)} · ${fmt(p.date)} · уроки ${p.from}–${p.to}</p></div></section>
      <section class="panel"><div class="today-head"><b>Виконано ${pr.done} з ${pr.total}</b><span class="muted small">${pr.pct}%</span></div><div class="stack-bar"><i class="m" style="width:${pr.pct}%"></i></div>
        <p class="muted small">Не встигли щось сьогодні? Завтра план сам розкладеться на дні, що залишилися.${max > 6 ? ` Навантаження велике: до ${max} завдань на день.` : ''}</p>
        <div class="btn-row"><button type="button" class="btn ghost sm" data-edit>Змінити</button><button type="button" class="btn ghost sm" data-del>Видалити план</button></div></section>
      ${left < 0 ? '<div class="empty small-empty"><p>Сподіваємося, усе вийшло! Складіть новий план, коли з’явиться наступна дата.</p></div>' : days.map(([d, ids]) => `<section class="panel pl-day ${d === t ? 'now' : ''}"><h2 class="sec-title">${d === t ? 'Сьогодні' : fmt(d)}</h2>${ids.length ? `<ul class="pl-tasks">${ids.map(id => rowHTML(id, p)).join('')}</ul>` : '<p class="muted small">Вільний день — повторіть слова в «Сьогодні».</p>'}</section>`).join('')}</div>`;
    wire(root, p, draw);
    $('[data-edit]', root).onclick = () => { edit = true; draw(); };
    $('[data-del]', root).onclick = () => { const old = load(); save({ off: true, at: Date.now() }); draw(); toast('План видалено', { duration: 6000, action: { label: 'Повернути', fn: () => { save({ ...old, at: Date.now() }); draw(); } } }); };
  }
  draw();
}
