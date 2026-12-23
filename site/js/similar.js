// «Схожі канджі» (#/kanji/similar, #/kanji/similar/run): tell look-alike kanji apart in a word or by meaning.
// Groups + tips: data/kanji-similar.json; logic: similar-core.js; runner: quiz.js. Words and meanings come from
// kanji.json. Storage: jp.similar.conf, jp.similar.stats { group: { n, ok } } (weak groups are asked more often).
import { $, $$, esc, I, toast, speak } from './util.js';
import { books, openKanji } from './kanji.js';
import { groupsFor, makeSimilar } from './similar-core.js';
import { quizRun, quizSet, quizStart, resumeHTML } from './quiz.js';
import { bump } from './achievements.js';

const KEY = 'jp.similar', RUN = '#/kanji/similar/run', HOME = '#/kanji/similar';
const lget = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) ?? d : d; } catch { return d; } };
const lset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* memory only */ } };
const SCOPES = [['k300', 'Канджі 300'], ['all', 'Усі 1000'], ['mine', 'Які я вже писав(ла)']];

let data = null;
const loadGroups = () => (data ||= fetch('data/kanji-similar.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => d.groups).catch(e => { data = null; throw e; }));
/** kanji character → { …kanji, lessonId, book } */
function kanjiMap() {
  const m = new Map();
  for (const b of books()) for (const l of b.lessons) for (const k of l.kanji) if (!m.has(k.kanji)) m.set(k.kanji, { ...k, lessonId: l.id, book: b.id });
  return m;
}

export async function similarView(root, sub = '') {
  let groups;
  try { groups = await loadGroups(); } catch {
    root.innerHTML = `<div class="empty fade-in"><div class="empty-jp" lang="ja">似</div><p>Не вдалося завантажити схожі канджі. Перевірте з’єднання й відкрийте сторінку ще раз.</p><a class="btn primary" href="#/kanji">Канджі</a></div>`;
    return;
  }
  const by = kanjiMap(), byKey = new Map(groups.map(g => [g.k, g]));
  return sub === 'run' ? run(root, by, byKey) : setup(root, by, groups);
}

const cells = (g, by, mark) => `<div class="sim-row">${[...g.k].filter(c => by.has(c)).map(c => `<button type="button" class="sim-k ${c === mark ? 'on' : ''}" data-open="${c}"><span lang="ja">${c}</span><small>${esc(by.get(c).meaning)}</small></button>`).join('')}</div>`;
const wireOpen = (el, by) => $$('[data-open]', el).forEach(b => (b.onclick = () => { const k = by.get(b.dataset.open); openKanji(k.lessonId, k.id); }));

function setup(root, by, groups) {
  const c = { scope: 'k300', n: 20, ...(lget(KEY + '.conf', {}) || {}) };
  const draw = () => {
    const wrote = lget('jp.kanjiWrite', {}) || {}, stats = lget(KEY + '.stats', {}) || {};
    const inScope = c.scope === 'k300' ? k => k.book === 'k300' : c.scope === 'mine' ? k => !!wrote[k.id] : () => true;
    const gs = groupsFor(groups, by, inScope);
    root.innerHTML = `<div class="drill similar fade-in">
      <a class="back" href="#/kanji">${I.back}<span>Канджі</span></a>
      <section class="hero"><div><p class="eyebrow" lang="ja">似ている漢字</p><h1>Схожі канджі</h1>
        <p class="muted">Навчіться розрізняти канджі, які легко переплутати: 待 чи 持, 緑 чи 録.</p></div></section>
      ${resumeHTML(KEY, RUN)}
      <section class="panel">
        <div class="ex-row"><span class="muted small">Канджі:</span><div class="seg" data-scope>${SCOPES.map(([v, t]) => `<button type="button" class="${c.scope === v ? 'on' : ''}" data-v="${v}">${t}</button>`).join('')}</div></div>
        <div class="ex-row"><span class="muted small">Питань:</span><div class="seg" data-n>${[10, 20, 40].map(n => `<button type="button" class="${c.n === n ? 'on' : ''}" data-v="${n}">${n}</button>`).join('')}</div></div>
        <button class="btn primary wide" data-start ${gs.length ? '' : 'disabled'}>Почати</button>
        ${gs.length ? '' : '<p class="muted small">Серед канджі, які ви писали, ще немає схожих. Виберіть «Канджі 300».</p>'}
      </section>
      <section class="panel"><h2 class="sec-title">Групи <span class="muted">(${gs.length})</span></h2>
        <p class="muted small">Торкніться канджі, щоб відкрити його картку. Підказки написав Claude, їх немає в підручнику. <span class="badge">перевірити</span></p>
        ${gs.map(g => { const s = stats[g.k]; return `<article class="sim-g">${cells(g, by)}<p class="small">${esc(g.t)}${s?.n ? ` <span class="muted">Ваша точність: ${Math.round((s.ok / s.n) * 100)}%</span>` : ''}</p></article>`; }).join('')}
      </section></div>`;
    $$('[data-scope] button', root).forEach(b => (b.onclick = () => { c.scope = b.dataset.v; lset(KEY + '.conf', c); draw(); }));
    $$('[data-n] button', root).forEach(b => (b.onclick = () => { c.n = +b.dataset.v; lset(KEY + '.conf', c); draw(); }));
    $('[data-drop]', root)?.addEventListener('click', () => { quizSet(KEY, null); draw(); });
    $('[data-start]', root).onclick = () => {
      const qs = makeSimilar(gs, by, c.n, stats);
      if (!qs.length) return toast('Немає питань для цього вибору');
      quizStart(KEY, qs, RUN);
    };
    wireOpen(root, by);
  };
  draw();
}

function run(root, by, byKey) {
  const word = q => q.word.replace(q.k, () => '<span class="sim-gap">◯</span>');
  return quizRun(root, {
    key: KEY, home: HOME,
    label: q => (q.t === 'w' ? 'Який канджі пропущено?' : 'Який канджі має це значення?'),
    prompt: q => (q.t === 'w' ? `<div class="dr-jp" lang="ja">${word(q)}</div><div class="reading" lang="ja">${esc(q.kana)}</div><div class="muted">${esc(q.uk)}</div>` : `<div class="qz-uk">${esc(q.uk)}</div>`),
    options: q => q.opts.map(o => ({ v: o, h: `<span class="sim-opt">${o}</span>`, ja: true })),
    right: (q, v) => v === q.k,
    explain: (q, r) => `${q.t === 'w' ? `<div class="dr-ans"><b lang="ja">${esc(q.word)}</b> <span class="reading" lang="ja">${esc(q.kana)}</span> <button type="button" class="icon-btn sm" data-say aria-label="Прослухати">${I.speaker}</button></div>` : ''}
      ${byKey.has(q.g) ? `${cells(byKey.get(q.g), by, q.k)}<p class="small dr-expl">${esc(byKey.get(q.g).t)}</p>` : ''}${!r.ok && by.has(r.given) ? `<p class="small">Ви вибрали <span lang="ja">${r.given}</span> — «${esc(by.get(r.given).meaning)}».</p>` : ''}`,
    wire: (el, q) => { wireOpen(el, by); $('[data-say]', el)?.addEventListener('click', () => speak(q.kana)); },
    missLine: (q, r) => `<b lang="ja">${esc(q.t === 'w' ? q.word : q.k)}</b> ${q.t === 'w' ? `<span class="reading" lang="ja">${esc(q.kana)}</span> ` : ''}— ${esc(q.uk)}${r?.given ? ` <span class="given">Ви вибрали: <s lang="ja">${esc(r.given)}</s></span>` : ''}`,
    onAnswer: (q, ok) => {
      const st = lget(KEY + '.stats', {}) || {}, s = (st[q.g] ||= { n: 0, ok: 0 });
      s.n++; if (ok) { s.ok++; bump('similar'); }
      lset(KEY + '.stats', st);
    },
  });
}
