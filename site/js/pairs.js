// «Пари дієслів» (#/pairs, #/pairs/run): 自動詞 / 他動詞 — が or を, ～ています or ～てあります, the partner verb.
// Data: data/pairs.json; logic: pairs-core.js; runner: quiz.js. Settings jp.pairs.conf, accuracy jp.pairs.stats.
import { $, $$, esc, furi, furiSay, I, speak, toast } from './util.js';
import { TYPES, DESC, makePairs, poolFor, rightPair, forms, te } from './pairs-core.js';
import { quizRun, quizSet, quizStart, resumeHTML } from './quiz.js';
import { bump } from './achievements.js';

const KEY = 'jp.pairs', HOME = '#/pairs', RUN = '#/pairs/run';
const lget = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) ?? d : d; } catch { return d; } };
const lset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* memory only */ } };
const conf = () => ({ types: Object.keys(TYPES), scope: '50', n: 10, ...(lget(KEY + '.conf', {}) || {}) });
let data = null;
const loadPairs = () => (data ||= fetch('data/pairs.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { data = null; throw e; }));
const say = ja => `<button type="button" class="icon-btn sm" data-say="${esc(furiSay(ja))}" aria-label="Прослухати">${I.speaker}</button>`;
const SCOPES = [['30', 'до уроку 30'], ['50', 'до уроку 50'], ['all', 'усі пари']];
const RULES = `<ul class="pr-rules"><li><b lang="ja">ドアが ${furi('{開|あ}きます')}</b> — щось сталося само, хто це зробив, не кажемо.</li><li><b lang="ja">ドアを ${furi('{開|あ}けます')}</b> — хтось робить це з предметом.</li><li><b lang="ja">ドアが ${furi('{開|あ}いて います')}</b> — просто бачимо стан.</li><li><b lang="ja">ドアが ${furi('{開|あ}けて あります')}</b> — стан, який хтось навмисно створив.</li></ul>`;

export async function pairsView(root, sub = '') {
  let D;
  try { D = await loadPairs(); } catch {
    root.innerHTML = '<div class="empty fade-in"><div class="empty-jp" lang="ja">対</div><p>Не вдалося завантажити вправи. Перевірте з’єднання й відкрийте сторінку ще раз.</p><a class="btn primary" href="#/">Головна</a></div>';
    return;
  }
  return sub === 'run' ? run(root, D) : setup(root, D);
}

function setup(root, D) {
  const c = conf();
  const draw = () => {
    const stats = lget(KEY + '.stats', {}) || {}, pool = poolFor(D, c.scope);
    root.innerHTML = `<div class="drill pairs fade-in">
      <a class="back" href="#/">${I.back}<span>Головна</span></a>
      <section class="hero"><div><p class="eyebrow" lang="ja">自動詞・他動詞</p><h1>Пари дієслів</h1>
        <p class="muted">Двері відчинилися чи їх хтось відчинив? У японській це різні дієслова й різні частки. Найкраще після уроків 29 і 30.</p></div></section>
      ${resumeHTML(KEY, RUN)}
      <section class="panel"><h2 class="sec-title">Завдання</h2>
        <div class="dr-forms">${Object.entries(TYPES).map(([t, name]) => `<label class="dr-form"><input type="checkbox" data-t="${t}" ${c.types.includes(t) ? 'checked' : ''}><span>${esc(name)}<small class="muted">${esc(DESC[t])}${stats[t]?.n ? ` · ${Math.round((stats[t].ok / stats[t].n) * 100)}%` : ''}</small></span></label>`).join('')}</div>
        <div class="ex-row"><span class="muted small">Дієслова:</span><div class="seg" data-scope>${SCOPES.map(([v, t]) => `<button type="button" class="${c.scope === v ? 'on' : ''}" data-v="${v}">${t}</button>`).join('')}</div></div>
        <div class="ex-row"><span class="muted small">Питань:</span><div class="seg" data-n>${[10, 20, 40].map(n => `<button type="button" class="${c.n === n ? 'on' : ''}" data-v="${n}">${n}</button>`).join('')}</div></div>
        <button class="btn primary wide" data-start ${c.types.length ? '' : 'disabled'}>Почати</button>
      </section>
      <section class="panel"><h2 class="sec-title">Коротке правило</h2>
        ${RULES}
        <p class="small"><a href="#/grammar/29/29-1">Граматика: урок 29, ～て います</a> · <a href="#/grammar/30/30-1">урок 30, ～て あります</a></p>
      </section>
      <section class="panel"><h2 class="sec-title">Пари: ${pool.length}</h2>
        <div class="kg-table">${pool.map(p => `<div class="kg-verb"><dl><dt lang="ja">${furi(p.n)}が</dt><dd lang="ja"><b>${furi(p.i[0])}</b> ${say(p.i[0])}</dd><dt lang="ja">${furi(p.n)}を</dt><dd lang="ja"><b>${furi(p.t[0])}</b> ${say(p.t[0])}</dd></dl><small class="muted">${esc(p.ui)} ${esc(p.ut)}</small></div>`).join('')}</div>
        <p class="muted small">Речення написав Claude, їх немає в підручнику. <span class="badge">перевірити</span></p>
      </section></div>`;
    const save = () => lset(KEY + '.conf', c);
    $$('[data-t]', root).forEach(b => (b.onchange = () => { c.types = Object.keys(TYPES).filter(t => (t === b.dataset.t ? b.checked : c.types.includes(t))); save(); draw(); }));
    $$('[data-scope] button', root).forEach(b => (b.onclick = () => { c.scope = b.dataset.v; save(); draw(); }));
    $$('[data-n] button', root).forEach(b => (b.onclick = () => { c.n = +b.dataset.v; save(); draw(); }));
    $$('[data-say]', root).forEach(b => (b.onclick = () => speak(b.dataset.say)));
    $('[data-drop]', root)?.addEventListener('click', () => { quizSet(KEY, null); draw(); });
    $('[data-start]', root).onclick = () => {
      const qs = makePairs(D, c.types, c.scope, c.n);
      if (!qs.length) return toast('Немає питань для цього вибору');
      quizStart(KEY, qs, RUN);
    };
  };
  draw();
}

function run(root, D) {
  const P = q => D.pairs.find(p => p.id === q.id) || D.pairs[0];
  const sent = (q, f = forms(P(q))) => (q.t === 'write' ? P(q)[q.side][0] : q.t === 'part' ? (q.side === 'i' ? f.iPast : f.tPast) : q.a);
  const uk = q => (q.uk || (q.side === 'i' ? P(q).ui : P(q).ut));
  return quizRun(root, {
    key: KEY, home: HOME,
    label: q => ({ part: 'Яка частка: が чи を?', mean: 'Яке речення правильне?', state: 'Стан: як це сказати?', write: 'Напишіть дієслово-пару' })[q.t],
    prompt: q => {
      const p = P(q);
      if (q.t === 'part') return `<div class="kg-ja" lang="ja">${furi((p.pre || '') + p.n)}（　）${furi((q.side === 'i' ? p.i : p.t)[0].replace(/ます$/, 'ました'))}</div>`;
      if (q.t === 'write') return `<div class="kg-ja" lang="ja">${furi(p.n)}${q.side === 'i' ? 'を' : 'が'} ${furi((q.side === 'i' ? p.t : p.i)[0])}</div><div class="dr-arrow">→ <b lang="ja">${furi(p.n)}${q.side === 'i' ? 'が' : 'を'} …</b></div>`;
      return `<div class="qz-uk">«${esc(q.uk)}»</div>${q.t === 'state' ? `<div class="muted">${q.side === 'i' ? 'Ви просто бачите цей стан.' : 'Хтось зробив це з певною метою.'}</div>` : ''}`;
    },
    options: q => (q.t === 'write' ? null : q.opts.map(o => ({ v: o, h: furi(o), ja: true }))),
    placeholder: () => '～ます або словникова форма',
    right: (q, v) => (q.t === 'write' ? rightPair(P(q), q.side, v) : v === q.a),
    explain: q => {
      const p = P(q), f = forms(p), s = sent(q, f);
      const why = q.t === 'state'
        ? (q.side === 'i' ? `Просто стан після зміни: дієслово без を у て-формі + います (${furi(te(p.i))} います).` : `Стан створено навмисно: дієслово з を у て-формі + あります (${furi(te(p.t))} あります), предмет із часткою が.`)
        : q.side === 'i' ? `${furi(p.i[0])} — дія стається сама, предмет має частку が.` : `${furi(p.t[0])} — хтось робить це з предметом, предмет має частку を.`;
      return `<div class="dr-ans"><span class="kg-ja sm" lang="ja">${furi(s)}</span> ${say(s)}</div>${q.t === 'part' || q.t === 'write' ? `<p class="small muted">${esc(uk(q))}</p>` : ''}
        <p class="small dr-expl">${why}</p><p class="small">Пара: <span lang="ja">${furi(p.n)}が ${furi(p.i[0])}</span> ⇄ <span lang="ja">${furi(p.n)}を ${furi(p.t[0])}</span></p>
        <a class="small" href="${q.t === 'state' && q.side === 't' ? '#/grammar/30/30-1' : '#/grammar/29/29-1'}">Граматика: ${q.t === 'state' && q.side === 't' ? 'урок 30' : 'урок 29'}</a>`;
    },
    wire: el => $$('[data-say]', el).forEach(b => (b.onclick = () => speak(b.dataset.say))),
    missLine: (q, r) => `${esc(uk(q))} <b lang="ja">${furi(sent(q))}</b>${r?.given ? ` <span class="given">Ваша відповідь: <s lang="ja">${furi(r.given)}</s></span>` : ''}`,
    onAnswer: (q, ok) => {
      const st = lget(KEY + '.stats', {}) || {};
      for (const k of [q.t, 'v:' + q.id]) { const s = (st[k] ||= { n: 0, ok: 0 }); s.n++; if (ok) s.ok++; }
      if (ok) bump('pairs');
      lset(KEY + '.stats', st);
    },
  });
}
