// «Числа й лічильники» (#/counters, #/counters/run): readings of 三本, 八日, 7時40分, 3800円 — typed, by ear, or «which counter?».
// Logic: counters-core.js; runner: quiz.js. Settings jp.counters.conf, accuracy jp.counters.stats { sub: { n, ok } }.
import { $, $$, esc, furi, I, JA, KANJI, speak, toast } from './util.js';
import { COUNTERS, GROUPS, MODES, makeCounters, rightDigits } from './counters-core.js';
import { normJa } from './drill-core.js';
import { quizRun, quizSet, quizStart, resumeHTML } from './quiz.js';
import { bump } from './achievements.js';

const KEY = 'jp.counters', HOME = '#/counters', RUN = '#/counters/run';
const lget = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) ?? d : d; } catch { return d; } };
const lset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* memory only */ } };
const conf = () => ({ groups: Object.keys(GROUPS), modes: Object.keys(MODES), off: [], n: 10, ...(lget(KEY + '.conf', {}) || {}) });
const DESC = { count: '三本, 八匹, 六回', day: '4月8日, 20日', time: '7時40分', price: '3800円', read: 'каною або ромаджі', listen: 'вимова голосом браузера', which: 'олівці → 本' };
const say = s => `<button type="button" class="icon-btn sm" data-say="${esc(s)}" aria-label="Прослухати">${I.speaker}</button>`;
const wire = el => $$('[data-say]', el).forEach(b => (b.onclick = () => speak(b.dataset.say)));

export function countersView(root, sub = '') { return sub === 'run' ? run(root) : setup(root); }

function setup(root) {
  const c = conf();
  const draw = () => {
    const stats = lget(KEY + '.stats', {}) || {}, weak = Object.entries(COUNTERS).map(([id, C]) => ({ id, C, s: stats[id] })).filter(x => x.s?.n >= 3 && x.s.ok / x.s.n < 0.7);
    const box = (attr, map, list) => Object.entries(map).map(([k, name]) => `<label class="dr-form"><input type="checkbox" ${attr}="${k}" ${list.includes(k) ? 'checked' : ''}><span>${esc(name)}<small class="muted" >${esc(DESC[k])}</small></span></label>`).join('');
    const can = c.groups.length && c.modes.length && (c.groups.includes('count') || c.modes.some(m => m !== 'which')) && (c.groups.length > 1 || c.groups[0] !== 'count' || c.off.length < Object.keys(COUNTERS).length);
    root.innerHTML = `<div class="drill counters fade-in">
      <a class="back" href="#/">${I.back}<span>Головна</span></a>
      <section class="hero"><div><p class="eyebrow" lang="ja">数え方</p><h1>Числа й лічильники</h1>
        <p class="muted">Читання, які змінюються: <span lang="ja">いっぽん</span>, <span lang="ja">さんぼん</span>, <span lang="ja">ようか</span>. Складні числа трапляються частіше.</p></div></section>
      ${resumeHTML(KEY, RUN)}
      <section class="panel"><h2 class="sec-title">Що тренувати</h2>
        <div class="dr-forms">${box('data-g', GROUPS, c.groups)}</div>
        <h2 class="sec-title">Завдання</h2>
        <div class="dr-forms">${box('data-m', MODES, c.modes)}</div>
        ${c.groups.includes('count') ? `<div class="ct-chips" role="group" aria-label="Лічильники">${Object.entries(COUNTERS).map(([id, C]) => `<button type="button" class="chip ${c.off.includes(id) ? '' : 'on'}" data-c="${id}" aria-pressed="${!c.off.includes(id)}" title="${esc(C.uk)}"><span lang="ja">${C.w}</span> ${esc(C.uk)}</button>`).join('')}</div>` : ''}
        <div class="ex-row"><span class="muted small">Питань:</span><div class="seg" data-n>${[10, 20, 40].map(n => `<button type="button" class="${c.n === n ? 'on' : ''}" data-v="${n}">${n}</button>`).join('')}</div></div>
        <button class="btn primary wide" data-start ${can ? '' : 'disabled'}>Почати</button>
        ${weak.length ? `<p class="small">Поки що важко: ${weak.map(x => `<span lang="ja">${x.C.w}</span> (${Math.round((x.s.ok / x.s.n) * 100)}%)`).join(', ')}</p>` : ''}
      </section>
      <section class="panel"><h2 class="sec-title">Таблиця читань</h2>
        ${Object.values(COUNTERS).map(C => `<details class="ct-row"><summary><b lang="ja">${C.w}</b> <span>${esc(C.uk)}</span></summary><div class="ct-grid">${Object.entries(C.r).map(([n, r]) => `<div><small class="muted">${n}</small><span lang="ja">${r[0]}</span></div>`).join('')}<div><small class="muted">?</small><span lang="ja">${C.q}</span></div></div></details>`).join('')}
        <p class="small"><a href="#/grammar/11/11-1">Граматика: урок 11</a></p>
      </section></div>`;
    const save = () => { lset(KEY + '.conf', c); draw(); };
    $$('[data-g]', root).forEach(b => (b.onchange = () => { c.groups = Object.keys(GROUPS).filter(t => (t === b.dataset.g ? b.checked : c.groups.includes(t))); save(); }));
    $$('[data-m]', root).forEach(b => (b.onchange = () => { c.modes = Object.keys(MODES).filter(t => (t === b.dataset.m ? b.checked : c.modes.includes(t))); save(); }));
    $$('[data-c]', root).forEach(b => (b.onclick = () => { const id = b.dataset.c; c.off = c.off.includes(id) ? c.off.filter(x => x !== id) : [...c.off, id]; save(); }));
    $$('[data-n] button', root).forEach(b => (b.onclick = () => { c.n = +b.dataset.v; save(); }));
    $('[data-drop]', root)?.addEventListener('click', () => { quizSet(KEY, null); draw(); });
    $('[data-start]', root).onclick = () => { const qs = makeCounters(c); if (!qs.length) return toast('Немає питань для цього вибору'); quizStart(KEY, qs, RUN); };
  };
  draw();
}

function run(root) {
  const right = (q, v) => (q.m === 'which' ? v === q.a : q.m === 'listen' ? rightDigits(q, v) : q.all.some(x => normJa(x) === normJa(v)));
  return quizRun(root, {
    key: KEY, home: HOME,
    label: q => (q.m === 'which' ? 'Яким лічильником це рахують?' : MODES[q.m]),
    prompt: q => (q.m === 'which' ? `<div class="kg-ja" lang="ja">${furi(q.th[0])}</div><div class="muted">${esc(q.th[1])}: ${q.k}</div>`
      : q.m === 'listen' ? `<button type="button" class="btn ghost ct-play" data-say="${esc(q.all[0])}">${I.speaker}<span>Послухати</span></button><p class="muted small">${q.d.length > 1 ? 'Запишіть цифрами, наприклад 4/8 або 7:40' : 'Запишіть число цифрами'}</p>`
      : `<div class="kg-ja ct-big" lang="ja">${esc(q.w)}</div>`),
    options: q => (q.m === 'which' ? q.opts.map(o => ({ v: o, h: o, ja: true })) : null),
    placeholder: q => (q.m === 'listen' ? '123…' : 'каною…'),
    refuse: (q, v) => (q.m === 'read' && KANJI.test(v) ? 'Напишіть читання каною, без канджі' : q.m === 'listen' && !/[0-9０-９]/.test(v) ? 'Напишіть цифрами' : q.m === 'read' && !JA.test(v) ? 'Напишіть каною або ромаджі' : ''),
    latin: q => q.m === 'read',
    right,
    wire,
    explain: q => {
      const C = q.c && COUNTERS[q.c];
      if (q.m === 'which') return `<div class="dr-ans"><span class="kg-ja sm" lang="ja">${furi(q.th[0])} ${q.k}${q.a}</span> ${say(C.r[q.k][0])}</div><p class="small dr-expl"><span lang="ja">${q.a}</span> — ${esc(C.uk)}. ${q.k}${q.a}: <span lang="ja">${C.r[q.k][0]}</span></p>`;
      return `<div class="dr-ans"><span class="kg-ja sm" lang="ja">${esc(q.w)}</span> <b lang="ja">${esc(q.all[0])}</b> ${say(q.all[0])}</div>${q.all.length > 1 ? `<p class="small muted">Також можна: <span lang="ja">${q.all.slice(1).map(esc).join('、')}</span></p>` : ''}${C ? `<p class="small dr-expl"><span lang="ja">${C.w}</span> — ${esc(C.uk)}. Запитання: <span lang="ja">${C.q}</span></p>` : ''}`;
    },
    missLine: (q, r) => `<span lang="ja">${q.m === 'which' ? `${furi(q.th[0])} → <b>${q.a}</b>` : `${esc(q.w)} — <b>${esc(q.all[0])}</b>`}</span>${r?.given ? ` <span class="given">Ваша відповідь: <s lang="ja">${esc(r.given)}</s></span>` : ''}`,
    onAnswer: (q, ok) => {
      const st = lget(KEY + '.stats', {}) || {}, s = (st[q.sub] ||= { n: 0, ok: 0 });
      s.n++; if (ok) { s.ok++; bump('counters'); }
      lset(KEY + '.stats', st);
    },
  });
}
