// Shared runner for short quizzes («Схожі канджі», «Ввічливість»): progress bar, options (keys 1–4) or typing,
// feedback, results, «Повторити помилки». The page gives a spec:
//   key       sessionStorage key of the running quiz { qs, i, res: [{ ok, given }], start }
//   home      hash of the setup page
//   prompt(q) HTML of the task;  label(q) small heading
//   options(q) → [{ v, h, ja }] or null = typing (placeholder(q));  right(q, given) → boolean
//   explain(q, r) HTML under the answer;  missLine(q, r) HTML in the results;  onAnswer(q, ok)
//   marks     true = onAnswer itself reports the study action (store.js record)
//   refuse(q, given) → message = not accepted yet (e.g. kanji where kana is asked);  latin(q) → true: Latin letters are
//             turned into kana (default: typed questions; wanakana is loaded only when they are used)
import { $, $$, esc, I, speak, toast } from './util.js';
import { loadScript } from './importer.js';
import { markStudied } from './store.js';

const mem = {};
const WK = 'https://cdn.jsdelivr.net/npm/wanakana@5.3.1/wanakana.min.js';
export const quizGet = key => { try { return JSON.parse(sessionStorage.getItem(key) || 'null'); } catch { return mem[key] || null; } };
export const quizSet = (key, v) => { mem[key] = v; try { v ? sessionStorage.setItem(key, JSON.stringify(v)) : sessionStorage.removeItem(key); } catch { /* memory only */ } };
export const quizStart = (key, qs, hash) => { quizSet(key, { qs, i: 0, res: [], start: Date.now() }); if (location.hash === hash) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = hash; };

/** «Є незавершене тренування» box for the setup page. */
export const resumeHTML = (key, runHash) => {
  const S = quizGet(key);
  return S && S.i < S.qs.length ? `<div class="sync-box"><div><b>Є незавершене тренування</b> — питання ${S.i + 1} з ${S.qs.length}.</div><div class="sync-btns"><a class="btn sm primary" href="${runHash}">Продовжити</a><button class="btn sm ghost" type="button" data-drop>Скасувати</button></div></div>` : '';
};

export function quizRun(root, spec) {
  const S = quizGet(spec.key);
  if (!S || !S.qs?.length) { location.replace(spec.home); return; }
  const runHash = location.hash;
  const save = () => quizSet(spec.key, S);
  let keyFn = null;
  const onKey = e => { if (!e.ctrlKey && !e.metaKey && !e.altKey) keyFn?.(e); };
  document.addEventListener('keydown', onKey);

  function draw() {
    keyFn = null;
    if (S.i >= S.qs.length) return results();
    const q = S.qs[S.i], prev = S.res[S.i], opts = spec.options(q);
    root.innerHTML = `<div class="drill fade-in">
      <div class="today-top"><a class="icon-btn" href="${spec.home}" aria-label="Завершити" title="Завершити">${I.back}</a>
        <div class="bar today-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${S.qs.length}" aria-valuenow="${S.i}" aria-label="Прогрес"><i style="width:${Math.round((S.i / S.qs.length) * 100)}%"></i></div>
        <span class="muted small today-count">${S.i + 1} / ${S.qs.length}</span></div>
      <section class="panel dr-card qz-card">
        <div class="q-label">${esc(spec.label(q))}</div>
        <div class="qz-prompt">${spec.prompt(q)}</div>
        ${opts ? `<div class="choices">${opts.map((o, i) => `<button type="button" class="choice" data-i="${i}"><kbd>${i + 1}</kbd><span class="opt-main ${o.ja ? 'jp' : ''}" ${o.ja ? 'lang="ja"' : ''}>${o.h}</span></button>`).join('')}</div>`
          : `<form class="write-form" autocomplete="off"><input class="answer-input" lang="ja" aria-label="Ваша відповідь" placeholder="${esc(spec.placeholder?.(q) || '日本語で…')}" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done">
            <div class="write-btns"><button type="button" class="btn ghost" data-dk>Не знаю</button><button class="btn primary" type="submit">Перевірити</button></div></form>`}
        <div class="q-foot" aria-live="polite"></div>
      </section></div>`;
    $$('.qz-prompt [data-say]', root).forEach(b => (b.onclick = () => speak(b.dataset.say)));
    if (prev) return feedback(prev);
    const answer = given => {
      if (S.res[S.i]) return;
      const ok = !!given && spec.right(q, given);
      const r = (S.res[S.i] = { ok, given });
      save();
      if (!spec.marks) markStudied(`${spec.key}:${S.start}:${S.i}`);
      spec.onAnswer?.(q, ok);
      feedback(r);
    };
    if (opts) {
      $$('.choice', root).forEach(b => (b.onclick = () => answer(opts[+b.dataset.i].v)));
      keyFn = e => { const b = $$('.choice', root)[+e.key - 1]; if (/^[1-9]$/.test(e.key) && b && !e.repeat) { e.preventDefault(); b.click(); } };
    } else {
      const inp = $('.answer-input', root);
      setTimeout(() => inp.focus({ preventScroll: true }), 60);
      $('form', root).onsubmit = async e => {
        e.preventDefault();
        if (!inp.value.trim()) { inp.classList.remove('shake'); void inp.offsetWidth; inp.classList.add('shake'); return; }
        let v = inp.value.trim();
        if (/[a-z]/i.test(v) && (spec.latin ? spec.latin(q) : true)) {
          try { await loadScript(WK); v = window.wanakana.toKana(v.toLowerCase()); } catch { return toast('Не вдалося завантажити перетворювач ромаджі'); }
        }
        const no = spec.refuse?.(q, v);
        if (no) return toast(no);
        if (inp.isConnected) answer(v);
      };
      $('[data-dk]', root).onclick = () => answer('');
    }
  }

  function feedback(r) {
    const q = S.qs[S.i], opts = spec.options(q), foot = $('.q-foot', root);
    if (opts) $$('.choice', root).forEach((b, i) => { b.disabled = true; const v = opts[i].v; if (spec.right(q, v)) b.classList.add('correct'); else if (v === r.given) b.classList.add('wrong'); });
    else { const inp = $('.answer-input', root); inp.value = r.given; inp.disabled = true; inp.classList.add(r.ok ? 'good' : 'bad'); $$('.write-btns button', root).forEach(b => (b.disabled = true)); }
    foot.innerHTML = `<div class="feedback ${r.ok ? 'good' : 'bad'}">${r.ok ? 'Правильно!' : 'Не зовсім.'}</div>${spec.explain(q, r)}
      <div class="foot-btns"><button class="btn primary" data-next>Далі <kbd>Enter</kbd></button></div>`;
    spec.wire?.(foot, q);
    const go = () => { S.i++; save(); draw(); };
    $('[data-next]', foot).onclick = go;
    $('[data-next]', foot).focus({ preventScroll: true });
    foot.scrollIntoView({ block: 'nearest' });
    keyFn = e => { if (e.key === 'Enter' && !e.repeat && !e.target.closest?.('a, button:not([data-next])')) { e.preventDefault(); go(); } };
  }

  function results() {
    const n = S.qs.length, ok = S.res.filter(r => r?.ok).length, pct = Math.round((ok / n) * 100);
    const wrong = S.qs.map((q, i) => ({ q, r: S.res[i] })).filter(x => !x.r?.ok);
    root.innerHTML = `<div class="drill fade-in"><div class="results">
      <div class="score-ring" style="--p:${pct}"><span>${pct}<small>%</small></span></div>
      <h2>${pct === 100 ? '完璧 — ідеально!' : pct >= 80 ? 'Добре!' : 'Ще трохи практики'}</h2>
      <p class="muted">${ok} з ${n} правильно</p>
      <div class="res-btns">${wrong.length ? `<button class="btn primary" data-retry>Повторити помилки (${wrong.length})</button>` : ''}<a class="btn ${wrong.length ? 'ghost' : 'primary'}" href="${spec.home}">Нове тренування</a></div></div>
      ${wrong.length ? `<section class="panel"><h2 class="sec-title">Помилки</h2>${wrong.map(({ q, r }) => `<div class="miss qz-miss">${spec.missLine(q, r)}</div>`).join('')}</section>` : ''}
    </div>`;
    $('[data-retry]', root)?.addEventListener('click', () => quizStart(spec.key, wrong.map(x => x.q), runHash));
  }
  draw();
  return () => document.removeEventListener('keydown', onKey);
}
