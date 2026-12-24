// «Пошук» (#/search[/<text>]): one box for words, kanji, grammar and textbook examples; Latin letters are also read as kana.
// Opened by the magnifier in the header or Ctrl+K. Logic: search-core.js; the full dictionary is one link away.
import { $, $$, esc, furi, furiT, I, speak } from './util.js';
import { getSets } from './store.js';
import { loadGrammar, grammarLessons } from './grammar.js';
import { loadKanji, books } from './kanji.js';
import { buildSearch, search, GROUPS } from './search-core.js';
import { loadScript } from './importer.js';

const WK = 'https://cdn.jsdelivr.net/npm/wanakana@5.3.1/wanakana.min.js', FIRST = 6;
export async function searchView(root, start = '') {
  root.innerHTML = `<div class="sr fade-in"><h1 class="sr-h">Пошук</h1>
    <label class="search sr-box">${I.search}<input type="search" placeholder="Слово, канджі, граматика…" aria-label="Пошук по сайту" value="${esc(start)}" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search"></label>
    <div class="sr-out" aria-live="polite"><p class="muted"><span class="spinner"></span> Завантажую…</p></div></div>`;
  const inp = $('input', root), out = $('.sr-out', root), open = new Set();
  inp.focus({ preventScroll: true });
  let index = null, no = 0, timer = null;
  const row = e => {
    const sub = `<small class="muted">${esc(e.t)}</small>`;
    const say = s => `<button type="button" class="icon-btn sm" data-say="${esc(s)}" aria-label="Прослухати">${I.speaker}</button>`;
    if (e.c) return `<li><a href="${e.href}"><span class="sr-ja" lang="ja">${esc(e.c.japanese)}</span>${e.c.reading && e.c.reading !== e.c.japanese ? ` <span class="muted" lang="ja">${esc(e.c.reading)}</span>` : ''}<span class="sr-uk">${esc(e.c.ukrainian)}</span>${sub}</a>${say(e.c.reading || e.c.japanese)}</li>`;
    if (e.k) return `<li><a href="${e.href}"><span class="sr-ja sr-k" lang="ja">${esc(e.k.kanji)}</span> <span class="muted" lang="ja">${esc([...e.k.on, ...e.k.kun].slice(0, 4).join('、'))}</span><span class="sr-uk">${esc(e.k.meaning)}</span>${sub}</a></li>`;
    if (e.p) return `<li><a href="${e.href}"><b>${furiT(e.p.title)}</b>${sub}</a></li>`;
    return `<li><a href="${e.href}"><span class="sr-ja" lang="ja">${furi(e.x.ex)}</span><span class="sr-uk">${esc(e.x.uk || '')}</span>${sub}</a></li>`;
  };
  async function run() {
    const my = ++no, q = inp.value.trim();
    history.replaceState(null, '', '#/search' + (q ? '/' + encodeURIComponent(q) : ''));
    if (!index) return;
    if (!q) { out.innerHTML = '<p class="muted">Шукайте українською, японською або латинськими літерами: «погода», 天気, tenki.</p>'; return; }
    let res = search(index, q), as = '';
    if (/^[a-z' -]+$/i.test(q)) {
      try { await loadScript(WK); if (my !== no) return; const k = window.wanakana.toHiragana(q.toLowerCase().replace(/ /g, '')); if (!/[a-z]/i.test(k)) { res = search(index, k); as = k; } } catch { /* offline: no Latin search */ }
      if (my !== no) return;
    }
    const total = Object.values(res).reduce((n, l) => n + l.length, 0);
    out.innerHTML = `${as ? `<p class="muted small">Шукаю: <span lang="ja">${esc(as)}</span></p>` : ''}
      ${GROUPS.filter(([g]) => res[g].length).map(([g, t]) => { const l = res[g], n = open.has(g) ? 60 : FIRST; return `<section class="panel sr-g"><h2 class="sec-title">${t} <span class="muted small">${l.length}</span></h2><ul>${l.slice(0, n).map(row).join('')}</ul>${l.length > n && !open.has(g) ? `<button type="button" class="btn ghost sm" data-more="${g}">Показати ще</button>` : l.length > n ? '<p class="muted small">Показано перші 60. Уточніть запит.</p>' : ''}</section>`; }).join('')}
      ${total ? '' : '<div class="empty small-empty"><p>У ваших уроках нічого не знайдено.</p></div>'}
      <a class="drill-entry" href="#/dict/q/${encodeURIComponent(as || q)}"><span class="mode-ic" lang="ja">辞</span><span><b>Шукати «${esc(as || q)}» у словнику</b><small>понад 200 тисяч слів</small></span><span class="today-ach-go" aria-hidden="true">›</span></a>`;
    $$('[data-more]', out).forEach(b => (b.onclick = () => { open.add(b.dataset.more); run(); }));
    $$('[data-say]', out).forEach(b => (b.onclick = () => speak(b.dataset.say)));
  }
  inp.oninput = () => { clearTimeout(timer); open.clear(); timer = setTimeout(run, 160); };
  await Promise.all([loadGrammar(), loadKanji()]);
  if (!root.contains(inp)) return;
  index = buildSearch({ sets: getSets(), books: books(), grammar: grammarLessons() });
  run();
  return () => clearTimeout(timer);
}
/** Header button + Ctrl+K / Cmd+K. */
export function initSearch() {
  const go = () => { if (location.hash.startsWith('#/search')) $('.sr-box input')?.focus(); else location.hash = '#/search'; };
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === 'KeyK' && !document.querySelector('.modal-back')) { e.preventDefault(); go(); } });
}
