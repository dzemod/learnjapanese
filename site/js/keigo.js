// «Ввічливість» (#/keigo, #/keigo/run): choose the right style for the listener — plain, polite, 尊敬語, 謙譲語, 丁寧語.
// Data: data/keigo.json; logic: keigo-core.js; runner: quiz.js. Settings jp.keigo.conf, accuracy jp.keigo.stats.
import { $, $$, esc, furi, furiSay, I, speak, toast } from './util.js';
import { STYLES, TYPES, makeKeigo, rightVerb } from './keigo-core.js';
import { quizRun, quizSet, quizStart, resumeHTML } from './quiz.js';
import { bump } from './achievements.js';

const KEY = 'jp.keigo', HOME = '#/keigo', RUN = '#/keigo/run';
const lget = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) ?? d : d; } catch { return d; } };
const lset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* memory only */ } };
const conf = () => ({ types: Object.keys(TYPES), n: 10, write: false, ...(lget(KEY + '.conf', {}) || {}) });
let data = null;
const loadKeigo = () => (data ||= fetch('data/keigo.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { data = null; throw e; }));
const DESC = { sit: 'кому ви це кажете → найдоречніша фраза', conv: 'те саме речення в іншому стилі', style: 'визначте стиль речення', verb: '食べます → 召し上がります / いただきます' };
const say = ja => `<button type="button" class="icon-btn sm" data-say="${esc(furiSay(ja))}" aria-label="Прослухати">${I.speaker}</button>`;

export async function keigoView(root, sub = '') {
  let D;
  try { D = await loadKeigo(); } catch {
    root.innerHTML = `<div class="empty fade-in"><div class="empty-jp" lang="ja">敬</div><p>Не вдалося завантажити вправи. Перевірте з’єднання й відкрийте сторінку ще раз.</p><a class="btn primary" href="#/">Головна</a></div>`;
    return;
  }
  return sub === 'run' ? run(root, D) : setup(root, D);
}
const wireSay = el => $$('[data-say]', el).forEach(b => (b.onclick = () => speak(b.dataset.say)));

function setup(root, D) {
  const c = conf();
  const draw = () => {
    const stats = lget(KEY + '.stats', {}) || {};
    root.innerHTML = `<div class="drill keigo fade-in">
      <a class="back" href="#/">${I.back}<span>Головна</span></a>
      <section class="hero"><div><p class="eyebrow" lang="ja">敬語</p><h1>Ввічливість</h1>
        <p class="muted">Одну думку другові, професорові й клієнтові кажуть по-різному. Тренуйте вибір стилю. Найкраще після уроків 49 і 50.</p></div></section>
      ${resumeHTML(KEY, RUN)}
      <section class="panel"><h2 class="sec-title">Завдання</h2>
        <div class="dr-forms">${Object.entries(TYPES).map(([t, name]) => `<label class="dr-form"><input type="checkbox" data-t="${t}" ${c.types.includes(t) ? 'checked' : ''}><span>${name}<small class="muted">${esc(DESC[t])}${stats[t]?.n ? ` · ${Math.round((stats[t].ok / stats[t].n) * 100)}%` : ''}</small></span></label>`).join('')}</div>
        <div class="ex-row"><span class="muted small">Питань:</span><div class="seg" data-n>${[10, 20, 40].map(n => `<button type="button" class="${c.n === n ? 'on' : ''}" data-v="${n}">${n}</button>`).join('')}</div></div>
        <label class="check"><input type="checkbox" data-write ${c.write ? 'checked' : ''}><span>Дієслова писати самостійно, без варіантів</span></label>
        <button class="btn primary wide" data-start ${c.types.length ? '' : 'disabled'}>Почати</button>
      </section>
      <section class="panel"><h2 class="sec-title">П’ять стилів</h2>
        ${Object.values(STYLES).map(s => `<div class="kg-style"><b>${esc(s.full[0].toUpperCase() + s.full.slice(1))}</b><span class="muted small">${esc(s.d)}</span><a class="small" href="${s.ref}">${s.refT}</a></div>`).join('')}
      </section>
      <section class="panel"><h2 class="sec-title">Таблиця дієслів</h2>
        <div class="kg-table">${D.verbs.map(v => `<div class="kg-verb"><div><b lang="ja">${furi(v.b)}</b><small class="muted">${esc(v.uk)}</small></div><dl>${['son', 'ken', 'tei'].filter(k => v[k]).map(k => `<dt>${STYLES[k].name}</dt><dd lang="ja">${furi(v[k][0])}</dd>`).join('')}</dl></div>`).join('')}</div>
        <p class="muted small">Речення й пояснення написав Claude, їх немає в підручнику. <span class="badge">перевірити</span></p>
      </section></div>`;
    const save = () => lset(KEY + '.conf', c);
    $$('[data-t]', root).forEach(b => (b.onchange = () => { c.types = Object.keys(TYPES).filter(t => (t === b.dataset.t ? b.checked : c.types.includes(t))); save(); draw(); }));
    $$('[data-n] button', root).forEach(b => (b.onclick = () => { c.n = +b.dataset.v; save(); draw(); }));
    $('[data-write]', root).onchange = e => { c.write = e.target.checked; save(); };
    $('[data-drop]', root)?.addEventListener('click', () => { quizSet(KEY, null); draw(); });
    $('[data-start]', root).onclick = () => {
      const qs = makeKeigo(D, c.types, c.n).map(q => (q.t === 'verb' && c.write ? { ...q, write: true } : q));
      if (!qs.length) return toast('Немає питань для цього вибору');
      quizStart(KEY, qs, RUN);
    };
  };
  draw();
}

function run(root, D) {
  const item = q => D.items.find(i => i.id === q.id);
  const styleOf = (it, ja) => (ja === it.h ? it.k : ja === it.c ? 'c' : ja === it.p ? 'p' : null);
  const ref = s => `<a class="small" href="${STYLES[s].ref}">Граматика: ${STYLES[s].refT}</a>`;
  return quizRun(root, {
    key: KEY, home: HOME,
    label: q => ({ sit: 'Що найдоречніше сказати?', conv: 'Змініть стиль', style: 'Який це стиль?', verb: 'Відповідник дієслова' })[q.t],
    prompt: q => (q.t === 'sit' ? `<div>Ви кажете <b>${esc(q.to)}</b>:</div><div class="qz-uk">«${esc(q.uk)}»</div>`
      : q.t === 'conv' ? `<div class="kg-ja" lang="ja">${furi(q.from)}</div><div class="muted">${esc(q.uk)}</div><div class="dr-arrow">→ <b>${esc(STYLES[q.st].full)}</b></div>`
      : q.t === 'style' ? `<div class="kg-ja" lang="ja">${furi(q.ja)}</div><div class="muted">${esc(q.uk)}</div>`
      : `<div class="kg-ja" lang="ja">${furi(q.b)}</div><div class="muted">${esc(q.uk)}</div><div class="dr-arrow">→ <b>${esc(STYLES[q.k].full)}</b></div>`),
    options: q => (q.write ? null : q.t === 'style' ? q.opts.map(o => ({ v: o, h: `${STYLES[o].name}<small class="muted kg-d">${esc(STYLES[o].d)}</small>` })) : q.opts.map(o => ({ v: o, h: furi(o), ja: true }))),
    right: (q, v) => (q.write ? rightVerb(q, v) : v === q.a),
    explain: (q, r) => {
      if (q.t === 'verb') return `<div class="dr-ans"><b lang="ja">${furi(q.a)}</b> ${say(q.a)}</div>${q.all.length > 1 ? `<p class="small muted">Також можна: <span lang="ja">${q.all.slice(1).map(furi).join('、')}</span></p>` : ''}<p class="small dr-expl">${esc(STYLES[q.k].full[0].toUpperCase() + STYLES[q.k].full.slice(1))}: ${esc(STYLES[q.k].d)}.</p>${ref(q.k)}`;
      const it = item(q);
      if (!it) return '';
      const st = q.t === 'style' ? q.a : styleOf(it, q.a), ja = q.t === 'style' ? q.ja : q.a;
      const chose = q.t !== 'style' && !r.ok && styleOf(it, r.given);
      return `<div class="dr-ans"><span class="kg-ja sm" lang="ja">${furi(ja)}</span> ${say(ja)}</div>
        <p class="small dr-expl">Це ${esc(STYLES[st].full)}: ${esc(STYLES[st].d)}.${chose ? ` Ви вибрали ${esc(STYLES[chose].full)}.` : ''}</p>
        ${q.t !== 'style' && r.given === it.w ? `<p class="small">${furi(it.x)}</p>` : q.t !== 'style' && st === it.k ? `<p class="small">Типова помилка: <s lang="ja">${furi(it.w)}</s> ${furi(it.x)}</p>` : ''}${ref(st)}`;
    },
    wire: el => wireSay(el),
    missLine: (q, r) => {
      const q1 = q.t === 'style' ? `<span lang="ja">${furi(q.ja)}</span> — <b>${esc(STYLES[q.a].name)}</b>` : q.t === 'verb' ? `<span lang="ja">${furi(q.b)}</span> → <b lang="ja">${furi(q.a)}</b> (${esc(STYLES[q.k].name.toLowerCase())})` : `${esc(q.uk)} <b lang="ja">${furi(q.a)}</b>`;
      return q1 + (r?.given ? ` <span class="given">Ваша відповідь: <s ${q.t === 'style' ? '' : 'lang="ja"'}>${q.t === 'style' ? esc(STYLES[r.given].name) : furi(r.given)}</s></span>` : '');
    },
    onAnswer: (q, ok) => {
      const st = lget(KEY + '.stats', {}) || {}, s = (st[q.t] ||= { n: 0, ok: 0 });
      s.n++; if (ok) { s.ok++; bump('keigo'); }
      lset(KEY + '.stats', st);
    },
  });
}
