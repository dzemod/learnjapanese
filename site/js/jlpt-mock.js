// JLPT N5 / N4 mock test: #/jlpt/test (setup), #/jlpt/test/run, #/jlpt/test/result.
// Bank data/jlpt-mock.json (original questions, not from real papers); rules and scoring: jlpt-mock-core.js.
// The running test is kept in localStorage jp.jlptMock.session (survives closing the tab), the finished one in
// jp.jlptMock.last, the history in jp.jlptMock.history. Speech only after «Прослухати».
import { $, $$, esc, furi, furiBase, I, modal, plWord, setSound, speakLines, speechState, stopSpeech, toast } from './util.js';
import { markStudied } from './store.js';
import { bump } from './achievements.js';
import { PARTS, TASKS, MINUTES, PASS, GROUPED, AUDIO, questions, flat, shuffleOptions, score, audioLines } from './jlpt-mock-core.js';

const K = { session: 'jp.jlptMock.session', last: 'jp.jlptMock.last', history: 'jp.jlptMock.history', conf: 'jp.jlptMock.conf' };
const HOME = '#/jlpt/test', mem = {};
const get = (k, d = null) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) ?? d : mem[k] ?? d; } catch { return mem[k] ?? d; } };
const set = (k, v) => { mem[k] = v; try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* kept in memory */ } };
let bank = null;
const loadBank = () => (bank ||= fetch('data/jlpt-mock.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { bank = null; throw e; }));
const go = hash => { if (location.hash === hash) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = hash; };
const ukN = (n, f) => `${n} ${plWord(n, f)}`, QN = ['питання', 'питання', 'питань'];

export async function jlptMockView(root, sub = '') {
  let B;
  try { B = await loadBank(); } catch {
    root.innerHTML = `<div class="empty fade-in"><div class="empty-jp" lang="ja">試</div><p>Не вдалося завантажити тест. Перевірте з’єднання й відкрийте сторінку ще раз.</p><a class="btn primary" href="#/jlpt">Шлях до JLPT</a></div>`;
    return;
  }
  return sub === 'run' ? run(root, B) : sub === 'result' ? result(root, B) : setup(root, B);
}

// ---------- setup ----------
function setup(root, B) {
  const c = { level: 5, variant: 1, part: 'all', timer: true, once: true, ...get(K.conf, {}) };
  const draw = () => {
    const S = get(K.session), H = get(K.history, []), parts = c.part === 'all' ? Object.keys(PARTS) : [c.part];
    const P = PASS[c.level], total = flat(questions(B, c.level, c.variant, parts)).length;
    const seg = (name, items) => `<div class="seg" data-c="${name}">${items.map(([v, t]) => `<button type="button" class="${String(c[name]) === String(v) ? 'on' : ''}" data-v="${v}">${t}</button>`).join('')}</div>`;
    root.innerHTML = `<div class="jm fade-in">
      <a class="back" href="#/jlpt">${I.back}<span>Шлях до JLPT</span></a>
      <section class="hero"><div><p class="eyebrow" lang="ja">模擬試験</p><h1>Пробний JLPT</h1>
        <p class="muted">Тест за форматом JLPT N5 і N4: слова, граматика, читання й аудіювання. Для кожного рівня є два варіанти з різними питаннями.</p></div></section>
      ${S ? `<div class="sync-box"><div><b>Є незавершений тест</b> — N${S.level}, варіант ${S.variant}, розділ «${PARTS[S.parts[S.pi]].name}».</div><div class="sync-btns"><a class="btn sm primary" href="${HOME}/run">Продовжити</a><button type="button" class="btn sm ghost" data-drop>Скасувати</button></div></div>` : ''}
      <section class="panel jm-setup">
        <div class="ex-row"><span class="muted small">Рівень:</span>${seg('level', [[5, 'N5'], [4, 'N4']])}</div>
        <div class="ex-row"><span class="muted small">Варіант:</span>${seg('variant', [[1, '1'], [2, '2']])}</div>
        <div class="ex-row"><span class="muted small">Розділи:</span>${seg('part', [['all', 'Увесь тест'], ...Object.entries(PARTS).map(([p, x]) => [p, x.name])])}</div>
        <label class="check"><input type="checkbox" name="timer" ${c.timer ? 'checked' : ''}><span>Обмежити час, як на іспиті</span></label>
        <label class="check"><input type="checkbox" name="once" ${c.once ? 'checked' : ''}><span>Аудіо можна прослухати лише один раз</span></label>
        <p class="muted small">${ukN(total, QN)} · ${parts.map(p => `${PARTS[p].name.toLowerCase()} ${MINUTES[c.level][p]} хв`).join(' · ')}</p>
        <button type="button" class="btn primary wide" data-start>Почати тест</button>
      </section>
      ${H.length ? `<section class="panel"><h2 class="sec-title">Попередні спроби</h2>${H.slice(0, 10).map(h => `<div class="jm-h"><span>N${h.level}, варіант ${h.variant}<small class="muted">${new Date(h.at).toLocaleDateString('uk-UA')}${h.full ? '' : ` · ${h.parts.map(p => PARTS[p].name).join(', ')}`}</small></span><b>${h.full ? `≈ ${h.total} / 180` : `${h.pct}%`}</b>${h.full ? `<span class="chip ${h.pass ? 'jm-ok' : ''}">${h.pass ? 'складено' : 'не складено'}</span>` : ''}</div>`).join('')}${get(K.last) ? `<a class="btn ghost sm" href="${HOME}/result">Відкрити останній результат</a>` : ''}</section>` : ''}
      <section class="panel"><h2 class="sec-title">Як рахуються бали</h2>
        <p class="small">Щоб скласти N${c.level}, потрібно ${P.total} зі 180 балів: щонайменше ${P.lang} зі 120 за слова, граматику й читання та ${P.lis} із 60 за аудіювання.</p>
        <p class="muted small">Справжній JLPT рахує бали за складнішою шкалою, тому наш результат — лише орієнтир. Питань трохи менше, ніж на іспиті, а в аудіюванні замість малюнків — текст. Питання написав Claude, це не завдання справжніх іспитів. <span class="badge">перевірити</span></p></section>
    </div>`;
    $$('[data-c] button', root).forEach(b => (b.onclick = () => { const k = b.parentNode.dataset.c; c[k] = k === 'part' ? b.dataset.v : +b.dataset.v; set(K.conf, c); draw(); }));
    for (const n of ['timer', 'once']) $(`[name="${n}"]`, root).onchange = e => { c[n] = e.target.checked; set(K.conf, c); };
    $('[data-drop]', root)?.addEventListener('click', () => { set(K.session, null); draw(); });
    $('[data-start]', root).onclick = () => {
      const start = () => { set(K.session, { level: c.level, variant: c.variant, parts, pi: 0, open: false, end: 0, timer: c.timer, once: c.once, perm: shuffleOptions(questions(B, c.level, c.variant, parts)), ans: {}, plays: {}, start: Date.now() }); go(`${HOME}/run`); };
      if (!get(K.session)) return start();
      modal('<h2>Почати новий тест?</h2><p class="muted small">Відповіді незавершеного тесту буде видалено.</p><div class="modal-btns"><button type="button" class="btn ghost" data-no>Назад</button><button type="button" class="btn primary" data-yes>Почати новий</button></div>', (m, close) => { $('[data-no]', m).onclick = close; $('[data-yes]', m).onclick = () => { close(); start(); }; });
    };
  };
  draw();
}

// ---------- questions: the same markup for the test and the review ----------
const gap = s => furi(s).replace('＿＿', '<span class="jm-gap">（　　）</span>');
const stem = q => {
  const it = q.item;
  if (q.type === 'read' || q.type === 'write') return `<span lang="ja">${furi(it.b)}<u class="jm-t">${esc(it.t)}</u>${furi(it.e)}</span>`;
  if (q.type === 'star') return `<span lang="ja">${furi(it.b)} ${[0, 1, 2, 3].map(i => `<span class="jm-slot">${i === 2 ? '★' : ''}</span>`).join(' ')} ${furi(it.e)}</span>`;
  if (q.type === 'usage') return `<b lang="ja">${furi(it.s)}</b>`;
  if (q.type === 'text') return `Пропуск <b>【${q.sub + 1}】</b>`;
  if (GROUPED.includes(q.type)) return `<span lang="ja">${furi(it.q[q.sub][0])}</span>`;
  if (q.type === 'task' || q.type === 'point') return `<span lang="ja">${esc(it.q)}</span>`;
  return q.type === 'expr' || q.type === 'quick' ? '' : `<span lang="ja">${gap(it.s)}</span>`;
};
const passage = t => `<div class="jm-text" lang="ja">${furi(t).replace(/【(\d)】/g, '<b class="jm-gap">【$1】</b>').replace(/\n/g, '<br>')}</div>`;
const spokenOnly = q => q.type === 'expr' || q.type === 'quick';

// ---------- run ----------
function run(root, B) {
  const S = get(K.session);
  if (!S) { location.replace(get(K.last) ? `${HOME}/result` : HOME); return; }
  let tick = null, playing = null, dead = false;
  const save = () => set(K.session, S);
  const cleanup = () => { dead = true; clearInterval(tick); stopSpeech(); };

  function draw() {
    clearInterval(tick);
    const part = S.parts[S.pi], min = MINUTES[S.level][part];
    if (!S.open) {
      root.innerHTML = `<div class="jm fade-in"><a class="back" href="${HOME}">${I.back}<span>Пробний JLPT</span></a><section class="panel jm-break">
        <p class="eyebrow" lang="ja">${PARTS[part].jp}</p><h1>${PARTS[part].name}</h1>
        <p class="muted">N${S.level}, варіант ${S.variant} · розділ ${S.pi + 1} з ${S.parts.length} · ${ukN(flat(questions(B, S.level, S.variant, [part])).length, QN)}${S.timer ? ` · ${min} хв` : ''}</p>
        ${part === 'lis' ? `<p>Увімкніть звук. ${S.once ? 'Кожен запис можна прослухати лише один раз.' : 'Записи можна слухати скільки завгодно.'} Голос синтезований, тому звучить не так, як на іспиті.</p>` : ''}
        ${S.timer ? '<p class="muted small">Час іде й тоді, коли сторінку закрито. Коли він закінчиться, розділ завершиться сам.</p>' : ''}
        <button type="button" class="btn primary wide" data-go>Почати розділ</button></section></div>`;
      $('[data-go]', root).onclick = () => { S.open = true; S.end = S.timer ? Date.now() + min * 60000 : 0; save(); draw(); scrollTo(0, 0); };
      return;
    }
    if (S.end && Date.now() >= S.end) return finishPart(true);
    const blocks = questions(B, S.level, S.variant, [part]), qs = flat(blocks);
    let no = 0;
    root.innerHTML = `<div class="jm fade-in"><div class="u-top jm-top"><a class="icon-btn" href="${HOME}" aria-label="Перервати" title="Перервати">${I.back}</a><b>${PARTS[part].name}</b><span class="muted small" data-count></span>${S.end ? '<span class="jm-time" data-time role="timer"></span>' : ''}</div>
      ${blocks.map((b, bi) => `<section class="panel"><h2 class="sec-title">${bi + 1}. ${TASKS[b.type][0]}</h2><p class="muted small jm-task">${TASKS[b.type][1]}</p>
        ${b.groups.map(g => `<div class="jm-group">${g.item.t && GROUPED.includes(b.type) ? passage(g.item.t) : ''}${g.qs.map(q => question(q, ++no)).join('')}</div>`).join('')}</section>`).join('')}
      <button type="button" class="btn primary wide" data-done>${S.pi + 1 < S.parts.length ? 'Завершити розділ' : 'Завершити тест'}</button></div>`;
    const count = () => ($('[data-count]', root).textContent = `${qs.filter(q => S.ans[q.id] != null).length} / ${qs.length}`);
    count();
    $$('input[type="radio"]', root).forEach(r => (r.onchange = () => { S.ans[r.name] = +r.value; save(); count(); markStudied(`jlptMock:${S.start}:${r.name}`); }));
    const byId = Object.fromEntries(qs.map(q => [q.id, q]));
    $$('[data-play]', root).forEach(b => (b.onclick = () => play(byId[b.dataset.play])));
    $('[data-done]', root).onclick = () => {
      const left = qs.filter(q => S.ans[q.id] == null).length;
      if (!left) return finishPart();
      modal(`<h2>Завершити розділ?</h2><p>Без відповіді: ${ukN(left, QN)}. Повернутися до розділу потім не можна.</p><div class="modal-btns"><button type="button" class="btn ghost" data-no>Назад до питань</button><button type="button" class="btn primary" data-yes>Завершити</button></div>`, (m, close) => { $('[data-no]', m).onclick = close; $('[data-yes]', m).onclick = () => { close(); if (!dead) finishPart(); }; });
    };
    if (S.end) {
      const time = () => {
        const s = Math.max(0, Math.ceil((S.end - Date.now()) / 1000)), el = $('[data-time]', root);
        if (!el) return clearInterval(tick);
        el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
        el.classList.toggle('low', s <= 300);
        if (!s) finishPart(true);
      };
      time(); tick = setInterval(time, 1000);
    }
  }
  function question(q, no) {
    const used = S.once && S.plays[q.id];
    return `<fieldset class="jm-q" id="q-${q.id}"><legend><span class="jm-no">${no}</span> ${stem(q)}</legend>
      ${AUDIO.includes(q.type) ? `<div class="jm-audio"><button type="button" class="btn ghost sm" data-play="${q.id}" ${used ? 'disabled' : ''}>${used ? 'Прослухано' : '▶ Прослухати'}</button><div data-note="${q.id}"></div></div>` : ''}
      <div class="jm-opts ${spokenOnly(q) ? 'nums' : ''}">${S.perm[q.id].map((o, i) => `<label class="jm-opt"><input type="radio" name="${q.id}" value="${o}" ${S.ans[q.id] === o ? 'checked' : ''}><span class="jm-n">${i + 1}</span>${spokenOnly(q) ? '' : `<span lang="ja">${furi(q.opts[o])}</span>`}</label>`).join('')}</div></fieldset>`;
  }
  function play(q) {
    const btn = $(`[data-play="${q.id}"]`, root), note = $(`[data-note="${q.id}"]`, root), st = speechState();
    if (playing) return toast('Дочекайтеся кінця запису');
    if (st !== 'ok') {
      note.innerHTML = st === 'muted' ? '<p class="small">Звук на сайті вимкнено. <button type="button" class="btn sm ghost" data-on>Увімкнути звук</button></p>'
        : '<p class="small">У браузері немає японського голосу. <button type="button" class="btn sm ghost" data-text>Показати текст</button></p>';
      $('[data-on]', note)?.addEventListener('click', () => { setSound(true); note.innerHTML = ''; play(q); });
      $('[data-text]', note)?.addEventListener('click', () => { note.innerHTML = script(q, S.perm[q.id]); });
      return;
    }
    playing = q.id; btn.disabled = true; btn.textContent = 'Звучить…';
    speakLines(audioLines(q, S.perm[q.id]), done => {
      playing = null;
      if (dead || !btn.isConnected) return;
      if (done) { S.plays[q.id] = (S.plays[q.id] || 0) + 1; save(); } else toast('Запис не прозвучав до кінця. Спробуйте ще раз');
      btn.disabled = done && S.once;
      btn.textContent = done && S.once ? 'Прослухано' : '▶ Прослухати';
    });
  }
  function finishPart(timeUp = false) {
    clearInterval(tick); stopSpeech(); playing = null;
    $('.modal-back')?.remove();
    if (timeUp) toast('Час розділу вийшов');
    S.open = false; S.end = 0;
    if (++S.pi < S.parts.length) { save(); draw(); scrollTo(0, 0); return; }
    const r = score(questions(B, S.level, S.variant, S.parts), S.ans, S.level);
    set(K.last, { ...S, at: Date.now() });
    set(K.history, [{ at: Date.now(), level: S.level, variant: S.variant, parts: S.parts, full: r.full, pct: r.pct, total: r.total, pass: r.pass }, ...get(K.history, [])].slice(0, 30));
    set(K.session, null);
    bump('mock');
    if (r.pass) bump('mockPass');
    location.replace(`${HOME}/result`);
  }
  draw();
  return cleanup;
}

// ---------- result ----------
const script = (q, perm) => `<div class="jm-script" lang="ja">${audioLines(q, perm).filter((l, i) => !(i && l.who === 'N' && l.t === q.item.q && i > 1)).map(l => `<div>${l.who === 'N' ? '' : `<span class="jm-who">${l.who === 'M' ? '男' : '女'}</span>`}${esc(l.t)}</div>`).join('')}</div>`;
const fullJa = q => { const it = q.item; return furiBase(q.type === 'star' ? `${it.b} ${it.w.join(' ')} ${it.e}` : q.type === 'read' || q.type === 'write' ? `${it.b}${q.type === 'read' ? it.t : it.o[0]}${it.e}` : q.type === 'usage' ? it.o[0] : it.s.replace('＿＿', it.o[0])); };

function result(root, B) {
  const S = get(K.last);
  if (!S) { location.replace(HOME); return; }
  const blocks = questions(B, S.level, S.variant, S.parts), r = score(blocks, S.ans, S.level), P = PASS[S.level];
  let only = r.ok < r.n;
  const bar = (name, ok, n) => `<div class="ex-stat"><span>${name}</span><div class="stack-bar"><i class="m" style="width:${n ? (ok / n) * 100 : 0}%"></i></div><b>${Math.round((ok / n) * 100)}%</b><small class="muted">${ok}/${n}</small></div>`;
  const draw = () => {
    let no = 0;
    const body = blocks.map(b => {
      const gs = b.groups.map(g => {
        const qs = g.qs.map(q => ({ q, no: ++no })).filter(x => !only || S.ans[x.q.id] !== 0);
        if (!qs.length) return '';
        return `<div class="jm-group">${GROUPED.includes(b.type) ? `${passage(g.item.t)}<details class="jm-tr"><summary>Переклад</summary><p>${esc(g.item.uk)}</p></details>` : ''}${qs.map(x => review(x.q, x.no)).join('')}</div>`;
      }).join('');
      return gs ? `<section class="panel"><h2 class="sec-title">${TASKS[b.type][0]}</h2>${gs}</section>` : '';
    }).join('');
    root.innerHTML = `<div class="jm fade-in"><a class="back" href="${HOME}">${I.back}<span>Пробний JLPT</span></a>
      <div class="results"><p class="eyebrow">N${S.level}, варіант ${S.variant}</p>
        ${r.full ? `<div class="jm-total">≈ ${r.total}<small> / 180</small></div><h2>${r.pass ? 'Орієнтовно складено' : 'Поки що не складено'}</h2><p class="muted">Прохідний бал — ${P.total}. Правильно ${r.ok} з ${r.n}.</p>
          <div class="jm-two"><div class="${r.lang >= P.lang ? 'ok' : ''}"><b>${r.lang} / 120</b><small>слова, граматика, читання<br>мінімум ${P.lang}</small></div><div class="${r.lis >= P.lis ? 'ok' : ''}"><b>${r.lis} / 60</b><small>аудіювання<br>мінімум ${P.lis}</small></div></div>`
          : `<div class="score-ring" style="--p:${r.pct}"><span>${r.pct}<small>%</small></span></div><p class="muted">Правильно ${r.ok} з ${r.n}. Бали за шкалою JLPT рахуємо лише для всього тесту.</p>`}
      </div>
      <section class="panel"><h2 class="sec-title">За розділами</h2><div class="ex-stats">${S.parts.map(p => bar(PARTS[p].name, r.parts[p].ok, r.parts[p].n)).join('')}</div>
        <h3 class="sub-title">За завданнями</h3><div class="ex-stats">${Object.entries(r.types).map(([t, x]) => bar(TASKS[t][0], x.ok, x.n)).join('')}</div></section>
      <div class="ex-row"><div class="seg" data-only><button type="button" class="${only ? 'on' : ''}" data-v="1">Лише помилки (${r.n - r.ok})</button><button type="button" class="${only ? '' : 'on'}" data-v="0">Усі питання</button></div></div>
      ${body || '<p class="muted">Помилок немає.</p>'}
      <a class="btn primary wide" href="${HOME}">Інший тест</a></div>`;
    $$('[data-only] button', root).forEach(b => (b.onclick = () => { only = b.dataset.v === '1'; draw(); }));
    const byId = Object.fromEntries(flat(blocks).map(q => [q.id, q]));
    $$('[data-play]', root).forEach(b => (b.onclick = () => { const st = speechState(); if (st !== 'ok') return toast(st === 'muted' ? 'Звук на сайті вимкнено' : 'У браузері немає японського голосу'); const q = byId[b.dataset.play]; speakLines(AUDIO.includes(q.type) ? audioLines(q, S.perm[q.id]) : [{ who: 'F', t: fullJa(q) }]); }));
  };
  function review(q, no) {
    const a = S.ans[q.id], it = q.item, single = !GROUPED.includes(q.type) && !AUDIO.includes(q.type);
    const opt = (o, i) => `<div class="jm-opt ${o === 0 ? 'right' : o === a ? 'wrong' : ''}"><span class="jm-n">${i + 1}</span><span lang="ja">${furi(q.opts[o])}</span>${o === 0 ? '<small>правильно</small>' : o === a ? '<small>ваша відповідь</small>' : ''}</div>`;
    return `<div class="jm-q"><div class="jm-stem"><span class="jm-no">${no}</span> ${stem(q)} <span class="chip ${a === 0 ? 'jm-ok' : ''}">${a === 0 ? 'правильно' : a == null ? 'без відповіді' : 'помилка'}</span></div>
      ${AUDIO.includes(q.type) ? `<button type="button" class="btn ghost sm" data-play="${q.id}">▶ Прослухати</button>${script(q, S.perm[q.id])}` : ''}
      <div class="jm-opts">${S.perm[q.id].map(opt).join('')}</div>
      ${GROUPED.includes(q.type) ? '' : `<p class="small jm-uk">${q.type === 'star' ? `<span lang="ja">${furi(`${it.b} ${it.w.join(' ')} ${it.e}`)}</span><br>` : ''}${esc(it.uk)}</p>${it.x ? `<p class="small muted">${esc(it.x)}</p>` : ''}`}
      ${single ? `<div class="jm-links"><button type="button" class="icon-btn sm" data-play="${q.id}" aria-label="Прослухати">${I.speaker}</button><a class="small" href="#/translate/${encodeURIComponent(fullJa(q))}">Розібрати речення</a></div>` : ''}</div>`;
  }
  draw();
  return stopSpeech;
}
