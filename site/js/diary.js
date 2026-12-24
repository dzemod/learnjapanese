// «Щоденник» (#/diary): 2–3 sentences a day, corrected by Сенсей (shared Puter.js client chat() of ai-helper.js, only on click);
// corrected sentences can become cards of my lesson «Щоденник». Entries: jp.diary (this browser + progress sync). Logic: diary-core.js.
import { $, $$, esc, I, speak, toast, today, uid, plWord } from './util.js';
import { getSets, isMine, addCards, createSet, markStudied } from './store.js';
import { chat, loadPuter } from './ai-helper.js';
import { afterSave } from './edit.js';
import { renderReply } from './reply-md.js';
import { MAX, topicOf, diaryMessages, parseDiary, cardFrom, visible } from './diary-core.js';
import { bump } from './achievements.js';

const KEY = 'jp.diary', DRAFT = 'jp.diary.draft', TITLE = 'Щоденник', SIGNIN = 'Щоб Сенсей перевірив запис, увійдіть у безкоштовний акаунт Puter. Запис збережено.';
let mem = [], busy = false;
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return mem; } };
const save = l => { mem = l; try { localStorage.setItem(KEY, JSON.stringify(l)); return true; } catch { toast('Не вдалося зберегти запис у браузері'); return false; } };
const put = (id, patch) => { const l = load(), i = l.findIndex(e => e.id === id); if (i < 0) return; l[i] = { ...l[i], ...patch, at: Date.now() }; save(l); };
const draft = v => { try { if (v == null) return localStorage.getItem(DRAFT) || ''; v ? localStorage.setItem(DRAFT, v) : localStorage.removeItem(DRAFT); } catch { /* no draft */ } return ''; };
const fmt = d => new Date(d + 'T12:00').toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' });
const lesson = () => getSets().find(s => isMine(s) && s.title === TITLE);
const known = c => !!lesson()?.cards.some(x => x.japanese === c.japanese);

export function diaryView(root) {
  let error = '', errId = '', more = 10;
  loadPuter().catch(() => {}); // so the sign-in window can open right on the click
  const resHTML = e => {
    if (!e.res) return e.raw ? `<div class="ss-reply di-raw">${renderReply(e.raw)}</div>` : '';
    const cards = e.res.s.map(cardFrom).filter(Boolean), fresh = cards.filter(c => !known(c));
    return `<ol class="di-res">${e.res.s.map(s => `<li class="${s.ok ? 'ok' : 'fix'}">${s.ok ? `<p class="di-ja" lang="ja">${esc(s.c)} <span class="di-ok">✓</span></p>` : `<p class="di-old" lang="ja"><s>${esc(s.o)}</s></p><p class="di-ja" lang="ja">${esc(s.c)}</p>`}
        ${s.k && s.k !== s.c ? `<p class="small muted" lang="ja">${esc(s.k)}</p>` : ''}<p class="small muted">${esc(s.uk)}</p>${s.x ? `<p class="small">${esc(s.x)}</p>` : ''}
        <button type="button" class="icon-btn sm" data-say="${esc(s.c)}" aria-label="Прослухати">${I.speaker}</button></li>`).join('')}</ol>
      ${e.res.note ? `<p class="di-note">${esc(e.res.note)}</p>` : ''}
      ${cards.length ? (fresh.length ? `<button type="button" class="btn ghost sm" data-cards="${e.id}">${I.plus}<span>До карток: ${fresh.length} ${plWord(fresh.length, ['речення', 'речення', 'речень'])}</span></button>` : `<p class="small muted">Речення вже в уроці «${TITLE}». <a href="#/set/${encodeURIComponent(lesson().id)}">Відкрити</a></p>`) : ''}`;
  };
  const draw = () => {
    const list = visible(load()), t = today(), topic = topicOf(t);
    root.innerHTML = `<div class="di fade-in"><a class="back" href="#/">${I.back}<span>Головна</span></a>
      <section class="hero"><div><p class="eyebrow" lang="ja">日記</p><h1>Щоденник</h1><p class="muted">Пишіть 2–3 речення японською на день. Сенсей виправить їх, а виправлені речення можна додати до карток.</p></div></section>
      <form class="panel di-form"><label for="di-text"><b>Тема дня:</b> ${esc(topic)} <span class="muted small">Можна писати й про інше.</span></label>
        <textarea id="di-text" class="input jp" rows="4" lang="ja" maxlength="${MAX}" placeholder="今日は…" ${busy ? 'disabled' : ''}>${esc(draft())}</textarea>
        <div class="di-foot"><span class="muted small" data-count></span><button class="btn primary" ${busy ? 'disabled' : ''}>${busy ? '<span class="spinner"></span> Сенсей читає…' : 'Зберегти й перевірити'}</button></div>
        <p class="muted small">Запис перевіряє ШІ сервісу Puter (безкоштовний акаунт). Він може помилятися. Не пишіть особистих даних.</p></form>
      ${list.length ? `<h2 class="group-title">Записи: ${list.length}</h2>${list.slice(0, more).map(e => `<article class="panel di-e" data-id="${e.id}"><header><b>${fmt(e.day)}</b><button type="button" class="icon-btn sm" data-del="${e.id}" aria-label="Видалити запис">${I.trash}</button></header>
          ${e.res ? '' : `<p class="di-ja" lang="ja">${esc(e.text)}</p>`}${resHTML(e)}
          ${e.res || e.raw ? '' : `<button type="button" class="btn ghost sm" data-check="${e.id}" ${busy ? 'disabled' : ''}>${busy === e.id ? '<span class="spinner"></span> Сенсей читає…' : 'Перевірити'}</button>`}
          ${errId === e.id && error ? `<p class="ask-err small" role="alert">${esc(error)}</p>` : ''}</article>`).join('')}${list.length > more ? '<button type="button" class="btn ghost wide" data-more>Показати ще</button>' : ''}` : ''}</div>`;
    const f = $('form', root), inp = $('textarea', f), cnt = $('[data-count]', f);
    const count = () => (cnt.textContent = `${inp.value.length} / ${MAX}`);
    count();
    inp.oninput = () => { draft(inp.value); count(); };
    f.onsubmit = e => {
      e.preventDefault();
      const text = inp.value.trim();
      if (!/[぀-ヿ㐀-鿿]/.test(text)) return toast(text ? 'Напишіть хоча б одне речення японською' : 'Спочатку напишіть кілька речень');
      if (busy) return;
      const en = { id: uid(), at: Date.now(), day: t, topic, text, res: null };
      if (!save([...load(), en]) && !load().length) mem = [en];
      draft(''); markStudied(`diary:${en.id}`); bump('diary');
      checkIt(en.id);
    };
    $$('[data-check]', root).forEach(b => (b.onclick = () => checkIt(b.dataset.check)));
    $$('[data-say]', root).forEach(b => (b.onclick = () => speak(b.dataset.say)));
    $('[data-more]', root)?.addEventListener('click', () => { more += 20; draw(); });
    $$('[data-del]', root).forEach(b => (b.onclick = () => {
      const old = load().find(x => x.id === b.dataset.del);
      put(old.id, { off: true, text: '', res: null, raw: '' }); draw();
      toast('Запис видалено', { duration: 6000, action: { label: 'Повернути', fn: () => { put(old.id, { ...old, off: false }); if (root.querySelector('.di')) draw(); } } });
    }));
    $$('[data-cards]', root).forEach(b => (b.onclick = () => {
      const e = load().find(x => x.id === b.dataset.cards), cs = e.res.s.map(cardFrom).filter(c => c && !known(c));
      if (!cs.length) return;
      const s = lesson();
      if (s) addCards(s.id, cs); else createSet(TITLE, cs);
      draw(); afterSave(`Додано до уроку «${TITLE}»`);
    }));
  };
  async function checkIt(id) {
    if (busy) return;
    const e = load().find(x => x.id === id);
    if (!e) return;
    busy = id; error = ''; errId = id;
    draw();
    const r = await chat(diaryMessages(e.text), { signin: SIGNIN, maxTokens: 4000 });
    busy = false;
    if (r.error) error = r.error;
    else { const res = r.cut ? null : parseDiary(r.raw || r.answer); put(id, res ? { res, raw: '' } : { raw: r.answer }); }
    if (root.querySelector('.di')) draw(); // still on this page
  }
  draw();
}
