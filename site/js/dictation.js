// «Диктант» (#/dictation): listen to a textbook sentence and type it (kana, kanji or Latin letters); checked by sentcheck.js.
// Sentences: exam bank t:"ts" of the chosen lessons (read-core.js textFromBank). Settings jp.dictation.conf. Speech only on click.
import { $, $$, esc, I, JA, speak, toast } from './util.js';
import { markStudied } from './store.js';
import { textFromBank, plain } from './read-core.js';
import { checkSentence } from './sentcheck.js';
import { typedKana, latinToKana } from './sent-kana.js';
import { issueHTML, groupToks } from './exam.js';
import { loadScript } from './importer.js';
import { bump } from './achievements.js';

const KC = 'jp.dictation.conf', WK = 'https://cdn.jsdelivr.net/npm/wanakana@5.3.1/wanakana.min.js';
const lget = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) ?? d : d; } catch { return d; } };
const lset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* memory only */ } };
let bank = null;
const loadBank = () => (bank ||= fetch('data/exam.json').then(r => r.json()).then(j => j.lessons.flatMap(l => l.items.filter(it => it.t === 'ts'))).catch(e => { bank = null; throw e; }));
const HEAD = { ok: ['good', 'Правильно!'], almost: ['almost', 'Майже правильно'], bad: ['bad', 'Є помилки'] };
const TITLES = { ok: 'правильно', part: 'почуто не все', miss: 'пропущено', order: 'не на своєму місці' };

export function dictationView(root) {
  const c = { from: 1, to: 10, n: 10, ...(lget(KC, {}) || {}) };
  let S = null;

  function setup(msg = '') {
    const can = 'speechSynthesis' in window;
    root.innerHTML = `<div class="dc-t fade-in"><a class="back" href="#/">${I.back}<span>Головна</span></a>
      <section class="hero"><div><p class="eyebrow" lang="ja">書き取り</p><h1>Диктант</h1><p class="muted">Послухайте речення з підручника й запишіть його. Сайт покаже, що ви не почули.</p></div></section>
      <form class="panel dr-setup">
        <div class="ex-row"><label class="ex-range">Уроки з <input class="input" type="number" name="from" min="1" max="50" value="${c.from}" inputmode="numeric"> по <input class="input" type="number" name="to" min="1" max="50" value="${c.to}" inputmode="numeric"></label></div>
        <div class="ex-row"><span class="muted small">Речень:</span><div class="seg" data-n>${[5, 10, 20].map(n => `<button type="button" class="${c.n === n ? 'on' : ''}" data-v="${n}">${n}</button>`).join('')}</div></div>
        <button class="btn primary wide" data-start ${can ? '' : 'disabled'}>Почати</button>
        <p class="muted small">${can ? 'Можна писати каною, канджі або латинськими літерами. Розділові знаки не враховуються.' : 'Цей браузер не вміє читати вголос. Спробуйте Chrome, Edge або Safari.'}</p>
        ${msg ? `<p class="ask-err small" role="alert">${esc(msg)}</p>` : ''}
      </form></div>`;
    const f = $('form', root);
    const read = () => { const a = Math.max(1, Math.min(50, +f.from.value || 1)), b = Math.max(1, Math.min(50, +f.to.value || a)); c.from = Math.min(a, b); c.to = Math.max(a, b); lset(KC, c); };
    $$('[data-n] button', root).forEach(b => (b.onclick = () => { read(); c.n = +b.dataset.v; lset(KC, c); setup(); }));
    f.onsubmit = async e => {
      e.preventDefault(); read();
      $('[data-start]', f).disabled = true;
      try {
        const text = textFromBank((await loadBank()).filter(it => it.l >= c.from), c.to, c.n);
        if (!text.length) throw new Error('empty');
        if (!root.contains(f)) return;
        S = { text, i: 0, res: [] }; draw();
      } catch { if (root.contains(f)) setup('Не вдалося завантажити речення. Перевірте з’єднання.'); }
    };
  }

  function draw() {
    if (S.i >= S.text.length) return results();
    const s = S.text[S.i], ja = plain(s.toks);
    let busy = false;
    root.innerHTML = `<div class="dc-t fade-in">
      <div class="today-top"><button type="button" class="icon-btn" data-quit aria-label="Завершити">${I.back}</button>
        <div class="bar today-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${S.text.length}" aria-valuenow="${S.i}" aria-label="Прогрес"><i style="width:${Math.round((S.i / S.text.length) * 100)}%"></i></div>
        <span class="muted small today-count">${S.i + 1} / ${S.text.length}</span></div>
      <section class="panel dt-card"><div class="q-label">Послухайте й запишіть</div>
        <div class="btn-row"><button type="button" class="btn primary" data-play>${I.speaker}<span>Послухати</span></button><button type="button" class="btn ghost" data-slow>Повільно</button></div>
        <form class="write-form"><textarea class="input jp" rows="2" lang="ja" aria-label="Що ви почули" placeholder="Що ви почули?" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea>
          <div class="write-btns"><button type="button" class="btn ghost" data-dk>Не розчув(ла)</button><button class="btn primary">Перевірити</button></div></form>
        <div class="dt-out" aria-live="polite"></div></section></div>`;
    const inp = $('textarea', root), out = $('.dt-out', root);
    $('[data-quit]', root).onclick = () => setup();
    $('[data-play]', root).onclick = () => { speak(ja); inp.focus({ preventScroll: true }); };
    $('[data-slow]', root).onclick = () => { speak(ja, true); inp.focus({ preventScroll: true }); };
    inp.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('form', root).requestSubmit(); } };
    const finish = async given => {
      if (busy) return; busy = true;
      $$('form button, textarea', root).forEach(b => (b.disabled = true));
      if (/[a-z]/i.test(given) && !JA.test(given)) {
        try { await loadScript(WK); given = latinToKana(given, s.toks, window.wanakana.toKana); } catch { toast('Не вдалося завантажити перетворювач ромаджі'); }
      }
      const kana = given ? await typedKana(given, [s.toks], t => (out.innerHTML = `<p class="muted small"><span class="spinner"></span> ${esc(t)}</p>`)) : '';
      if (!root.contains(inp)) return;
      const r = checkSentence(kana, [s.toks]);
      S.res[S.i] = { score: r.score, verdict: r.verdict, given };
      markStudied(`dict:${s.id}:${Date.now()}`);
      if (r.verdict === 'ok') bump('dictation');
      const [cls, t] = HEAD[r.verdict];
      out.innerHTML = `<div class="feedback ${cls}">${given ? t : 'Ось це речення'}${given ? ` · ${Math.round(r.score * 100)}%` : ''}</div>
        <div class="dt-ja" lang="ja">${s.toks.map(k => (k[2] !== 's' && /[㐀-鿿々]/.test(k[0]) && k[1] !== k[0] ? `<ruby>${esc(k[0])}<rt>${esc(k[1])}</rt></ruby>` : esc(k[0]))).join('')}</div><p class="muted">${esc(s.uk)}</p>
        ${given ? `<p class="small">Ви написали: <span lang="ja">${esc(given)}</span></p>` : ''}
        ${given && r.verdict !== 'ok' ? `<div class="sc-line" lang="ja">${groupToks(r.toks).map(k => `<span class="sc-t sc-${k.st}" title="${TITLES[k.st] || ''}">${esc(k.s)}</span>`).join('')}</div>${r.issues.length ? `<ul class="sc-issues">${r.issues.slice(0, 5).map(i => `<li>${issueHTML(i)}</li>`).join('')}</ul>` : ''}` : ''}
        <div class="foot-btns"><a class="btn ghost" href="#/grammar/${s.l}/${s.pt}">Граматика: урок ${s.l}</a><button type="button" class="btn primary" data-next>Далі</button></div>`;
      $('[data-next]', out).onclick = () => { S.i++; draw(); scrollTo(0, 0); };
      $('[data-next]', out).focus({ preventScroll: true });
      out.scrollIntoView({ block: 'nearest' });
    };
    $('form', root).onsubmit = e => { e.preventDefault(); const v = inp.value.trim(); if (v) finish(v); else toast('Спочатку запишіть, що почули'); };
    $('[data-dk]', root).onclick = () => finish('');
  }

  function results() {
    const pct = Math.round((S.res.reduce((a, r) => a + (r?.score || 0), 0) / S.text.length) * 100);
    const bad = S.text.filter((_, i) => S.res[i]?.verdict !== 'ok');
    root.innerHTML = `<div class="dc-t fade-in"><div class="results"><div class="score-ring" style="--p:${pct}"><span>${pct}<small>%</small></span></div>
      <h2>${pct >= 90 ? 'Чудовий слух!' : pct >= 60 ? 'Добре, є що підтягнути' : 'Тренуйтеся далі'}</h2><p class="muted">Без помилок: ${S.text.length - bad.length} з ${S.text.length}</p>
      <div class="res-btns">${bad.length ? `<button class="btn primary" data-retry>Повторити з помилками (${bad.length})</button>` : ''}<button class="btn ${bad.length ? 'ghost' : 'primary'}" data-again>Нові речення</button></div></div>
      ${bad.length ? `<section class="panel"><h2 class="sec-title">Ще раз послухайте</h2>${bad.map(s => `<div class="miss qz-miss"><button type="button" class="icon-btn sm" data-say="${esc(plain(s.toks))}" aria-label="Прослухати">${I.speaker}</button> <span lang="ja">${esc(plain(s.toks))}</span><br><small class="muted">${esc(s.uk)}</small></div>`).join('')}</section>` : ''}</div>`;
    $('[data-retry]', root)?.addEventListener('click', () => { S = { text: bad, i: 0, res: [] }; draw(); });
    $('[data-again]', root).onclick = () => setup();
    $$('[data-say]', root).forEach(b => (b.onclick = () => speak(b.dataset.say)));
  }
  setup();
}
