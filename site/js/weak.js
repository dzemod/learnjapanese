// «Мої слабкі місця» (#/weak): what goes wrong most often, from words, kanji, grammar, exams, trainers and JLPT tests, each with
// «Потренувати». #/weak/words = typed quiz of the hardest words (answers count in the normal word schedule). Logic: weak-core.js.
import { $, $$, esc, I, plWord, speakCard, toast, check, furiT } from './util.js';
import { getSets, record, prog, state } from './store.js';
import { loadGrammar, grammarLessons } from './grammar.js';
import { loadKanji, books } from './kanji.js';
import { startGrammarReview } from './exam.js';
import { gsLoad } from './grammar-srs.js';
import { weakSpots } from './weak-core.js';
import { formLabel } from './drill-core.js';
import { STYLES, TYPES as KG } from './keigo-core.js';
import { COUNTERS } from './counters-core.js';
import { quizRun, quizSet, quizStart, quizGet } from './quiz.js';

const lget = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) ?? d : d; } catch { return d; } };
const WKEY = 'jp.weakWords';
export function currentSpots(now = Date.now()) {
  return weakSpots({
    now, sets: getSets(), progress: state.progress, kanji: lget('jp.kanjiWrite', {}), history: lget('jp.examHistory', []), grammar: gsLoad(),
    drill: lget('jp.drill.stats', {}), similar: lget('jp.similar.stats', {}), keigo: lget('jp.keigo.stats', {}), pairs: lget('jp.pairs.stats', {}), counters: lget('jp.counters.stats', {}), mock: lget('jp.jlptMock.history', []),
  });
}
const cardOf = key => { const i = key.indexOf('/'), s = getSets().find(x => x.id === key.slice(0, i)), c = s?.cards.find(x => x.id === key.slice(i + 1)); return c ? { s, c } : null; };
const mist = n => `${n} ${plWord(n, ['помилка', 'помилки', 'помилок'])}`;
const pc = r => `${Math.round(r * 100)}% правильно`;

export async function weakView(root, sub = '') {
  if (sub === 'words') return wordsRun(root);
  root.innerHTML = '<div class="loading"><span class="sun pulse"></span></div>';
  await Promise.all([loadGrammar(), loadKanji()]);
  const pairs = await fetch('data/pairs.json').then(r => r.json()).then(j => j.pairs, () => []);
  if (!root.querySelector('.loading')) return; // left the page meanwhile
  const kj = new Map(books().flatMap(b => b.lessons.flatMap(l => l.kanji.map(k => [k.id, { ch: k.kanji, l: l.id }]))));
  const point = id => { const L = grammarLessons().find(l => l.lesson === +id.split('-')[0]), p = L?.points.find(x => x.id === id); return p ? { l: L.lesson, t: p.title } : null; };
  const ja = s => `<span class="chip wk-chip" lang="ja">${esc(s)}</span>`;
  const show = w => { // → { tag, title, sub, extra, go, act }
    if (w.kind === 'grammar') { const p = point(w.id); return p && { tag: 'Граматика', title: furiT(p.t), sub: `Урок ${p.l} · ${mist(w.n)}`, extra: `<a class="small" href="#/grammar/${p.l}/${w.id}">Пояснення</a>`, act: 'grammar' }; }
    if (w.kind === 'words') { const cs = w.ids.map(cardOf).filter(Boolean); return cs.length && { tag: 'Слова', title: `${w.n} ${plWord(w.n, ['слово не запам’ятовується', 'слова не запам’ятовуються', 'слів не запам’ятовуються'])}`, extra: `<div class="wk-chips">${cs.slice(0, 8).map(x => ja(x.c.japanese)).join('')}</div>`, act: 'words' }; }
    if (w.kind === 'kanji') { const ks = w.ids.map(id => ({ id, ...kj.get(id) })).filter(k => k.ch); return ks.length && { tag: 'Канджі', title: `${w.n} канджі з помилками`, extra: `<div class="wk-chips">${ks.slice(0, 10).map(k => `<a class="chip wk-chip" lang="ja" href="#/kanji/${k.l}/${k.id}">${k.ch}</a>`).join('')}</div>`, go: `#/kanji/write/${ks[0].l}/${ks[0].id}` }; }
    if (w.kind === 'form') return { tag: 'Дієслова', title: esc(formLabel(w.id)), sub: pc(w.rate), go: '#/drill' };
    if (w.kind === 'similar') return { tag: 'Канджі', title: 'Схожі канджі', sub: 'Плутаєте в цих групах:', extra: `<div class="wk-chips">${w.ids.map(ja).join('')}</div>`, go: '#/kanji/similar' };
    if (w.kind === 'keigo') return { tag: 'Мовлення', title: 'Ввічливість', sub: w.ids.map(k => KG[k] || STYLES[k]?.name || '').filter(Boolean).join(', '), go: '#/keigo' };
    if (w.kind === 'pairs') return { tag: 'Дієслова', title: 'Пари дієслів', extra: `<div class="wk-chips">${w.ids.map(id => pairs.find(p => p.id === id)).filter(Boolean).map(p => ja(`${p.i[0]} ⇄ ${p.t[0]}`.replace(/\{([^|}]+)\|[^}]+\}/g, '$1'))).join('')}</div>`, go: '#/pairs' };
    if (w.kind === 'counters') { const N = { time: 'час', price: 'ціни' }, days = w.ids.filter(k => /^d\d/.test(k)).map(k => k.slice(1) + '日'); return { tag: 'Числа', title: 'Числа й лічильники', extra: `<div class="wk-chips">${[...w.ids.filter(k => COUNTERS[k]).map(k => COUNTERS[k].w), ...days].map(ja).join('')}${w.ids.filter(k => N[k]).map(k => `<span class="chip wk-chip">${N[k]}</span>`).join('')}</div>`, go: '#/counters' }; }
    if (w.kind === 'mock') return { tag: 'JLPT', title: `Пробний ${esc(w.id)}`, sub: `Останній результат: ${Math.round(w.rate * 100)}%`, go: '#/jlpt/test' };
    return null;
  };
  let all = false;
  const spots = currentSpots();
  const draw = () => {
    const items = spots.map((w, i) => ({ i, x: show(w) })).filter(y => y.x), list = all ? items.slice(0, 30) : items.slice(0, 5);
    root.innerHTML = `<div class="wk fade-in"><a class="back" href="#/">${I.back}<span>Головна</span></a>
      <section class="hero"><div><p class="eyebrow" lang="ja">弱点</p><h1>Мої слабкі місця</h1><p class="muted">Те, у чому ви помиляєтеся найчастіше: слова, канджі, граматика, екзамени й тренажери. Коли відповіді стають правильними, пункт зникає.</p></div></section>
      ${list.length ? `<ol class="wk-list">${list.map(({ i, x }) => `<li class="panel wk-item"><div class="wk-main"><span class="wk-tag">${x.tag}</span><h2>${x.title}</h2>${x.sub ? `<p class="muted small">${esc(x.sub)}</p>` : ''}${x.extra || ''}</div>${x.go ? `<a class="btn primary sm" href="${x.go}">Потренувати</a>` : `<button type="button" class="btn primary sm" data-act="${i}">Потренувати</button>`}</li>`).join('')}</ol>
        ${items.length > 5 && !all ? `<button type="button" class="btn ghost wide" data-all>Показати ще (${Math.min(30, items.length) - 5})</button>` : ''}`
        : '<div class="empty"><div class="empty-jp" lang="ja">強</div><p>Слабких місць поки не видно. Пройдіть екзамен або кілька тренувань — і тут з’явиться, що варто повторити.</p><a class="btn primary" href="#/exam">До екзамену</a></div>'}</div>`;
    $('[data-all]', root)?.addEventListener('click', () => { all = true; draw(); });
    $$('[data-act]', root).forEach(b => (b.onclick = async () => {
      const w = spots[+b.dataset.act];
      if (w.kind === 'words') return startWords(w.ids);
      b.disabled = true;
      const ok = await startGrammarReview([w.id], 'Слабке місце', [], { types: ['tj', 'fill', 'choose', 'build'], count: 8 }).catch(() => false);
      if (!ok) { b.disabled = false; toast('До цього пункту немає завдань — відкриваю пояснення'); location.hash = `#/grammar/${w.id.split('-')[0]}/${w.id}`; }
    }));
  };
  draw();
}

/** Typed quiz of the given words («setId/cardId»). */
export function startWords(ids) {
  const qs = ids.map(cardOf).filter(Boolean).slice(0, 15).map(({ s, c }) => ({ s: s.id, id: c.id }));
  if (!qs.length) return toast('Немає слів для тренування');
  quizStart(WKEY, qs, '#/weak/words');
}
function wordsRun(root) {
  const S = quizGet(WKEY), find = q => cardOf(`${q.s}/${q.id}`)?.c;
  if (S && !S.qs.every(find)) quizSet(WKEY, null); // a word was deleted meanwhile
  return quizRun(root, {
    key: WKEY, home: '#/weak', marks: true,
    label: () => 'Напишіть японською: канджі або каною',
    prompt: q => { const c = find(q); return `<div class="qz-uk">${esc(c.ukrainian)}</div>${c.hint ? `<div class="muted">${esc(c.hint)}</div>` : ''}`; },
    options: () => null,
    right: (q, v) => check(v, find(q), 'ja'),
    explain: q => { const c = find(q), p = prog(q.s, q.id); return `<div class="dr-ans"><span class="kg-ja sm" lang="ja">${esc(c.japanese)}</span>${c.reading && c.reading !== c.japanese ? ` <span lang="ja">${esc(c.reading)}</span>` : ''} <button type="button" class="icon-btn sm" data-say-w aria-label="Прослухати">${I.speaker}</button></div><p class="small muted">${esc(c.ukrainian)} · правильно ${p.c}, помилок ${p.w}</p>`; },
    wire: (el, q) => { $('[data-say-w]', el).onclick = () => speakCard(find(q)); },
    missLine: (q, r) => { const c = find(q); return `${esc(c.ukrainian)} — <b lang="ja">${esc(c.japanese)}</b>${r?.given ? ` <span class="given">Ваша відповідь: <s lang="ja">${esc(r.given)}</s></span>` : ''}`; },
    onAnswer: (q, ok) => record(q.s, q.id, ok, 'write'),
  });
}
