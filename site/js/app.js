import { $, stopSpeech, modal, plWord, soundOn, setSound, I } from './util.js';
import { loadBase, streakData, studiedToday, setPasswordPrompt, syncAll, state, onSync } from './store.js';
import { bulkEditView } from './edit.js';
import { homeView, setView, editorView } from './views.js';
import { modeView } from './modes.js';
import { loadKanji, kanjiHome, kanjiLessonView, isKanjiSet } from './kanji.js';
import { kanjiWriteView } from './kanji-write.js';
import { kanjiBoardView } from './kanji-board.js';
import { kanjiPrintView } from './kanji-print.js';
import { loadGrammar, grammarHome, grammarLesson } from './grammar.js';
import { examView, returnButton } from './exam.js';
import { translateView } from './translate.js';
import { senseiView } from './sensei.js';
import { todaySessionView } from './today.js';
import { initProgressSync } from './sync-progress.js';
import { achievementsView, initAchievements } from './achievements.js';
import { drillView } from './drill.js';
import { readView } from './read.js';
import { speakView } from './speak.js';
import { dictView } from './dict.js';
import { weekView } from './week-view.js';
import { similarView } from './similar.js';
import { keigoView } from './keigo.js';
import { pairsView } from './pairs.js';
import { countersView } from './counters.js';
import { weakView } from './weak.js';
import { planView } from './plan.js';
import { dictationView } from './dictation.js';
import { diaryView } from './diary.js';
import { searchView, initSearch } from './search.js';
import { playView } from './games.js';
import { jlptView } from './jlpt-view.js';
import { jlptMockView } from './jlpt-mock.js';
import { loadJlpt, loadJlptLabels } from './jlpt.js';
import { loadPitch } from './pitch.js';
import { initPWA } from './pwa.js';

const app = $('#app');
let cleanup = null;
let keyHandler = null;
const timers = new Set();

// API passed to views/modes: key handling + timers that are cleared on navigation.
const api = {
  setKey(fn) { keyHandler = fn; },
  later(fn, ms) { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; },
  every(fn, ms) { const id = setInterval(fn, ms); timers.add(id); return id; },
  clear(id) { if (id == null) return; clearTimeout(id); clearInterval(id); timers.delete(id); },
  clearTimers() { timers.forEach(id => { clearTimeout(id); clearInterval(id); }); timers.clear(); },
};

document.addEventListener('keydown', e => {
  if (document.querySelector('.modal-back') || e.metaKey || e.altKey) return;
  keyHandler?.(e);
});

function refreshStreak() {
  const st = streakData(), n = st.streak;
  const el = $('#streak');
  el.innerHTML = `<span class="streak-dot ${studiedToday() ? 'on' : ''}"></span><b>${n}</b><span class="streak-lbl">${plWord(n, ['день', 'дні', 'днів'])}</span>${st.freezes ? `<span class="streak-fz" aria-hidden="true">❄${st.freezes > 1 ? st.freezes : ''}</span>` : ''}`;
  el.title = (studiedToday() ? 'Сьогодні ви вже вчилися' : 'Повчіться сьогодні, щоб не перервати серію') + (st.freezes ? ` · заморозок: ${st.freezes}` : '') + ' · Досягнення';
  el.setAttribute('aria-label', `Серія: ${n} ${plWord(n, ['день', 'дні', 'днів'])}${st.freezes ? `, заморозок ${st.freezes}` : ''}. Досягнення`);
}

let routeNo = 0;
async function route() {
  const my = ++routeNo;
  try { cleanup?.(); } catch (e) { console.error(e); }
  cleanup = null;
  document.querySelectorAll('.modal-back').forEach(m => m.remove()); // dialogs never survive navigation
  keyHandler = null;
  api.clearTimers();
  stopSpeech();
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  window.scrollTo(0, 0);
  const kanjiRoute = parts[0] === 'kanji' || (parts[0] === 'set' && isKanjiSet(parts[1] || ''));
  document.body.dataset.view = parts[0] === 'kanji' && parts[1] === 'write' ? 'mode' : parts[0] === 'set' && parts[2] && !['add', 'edit'].includes(parts[2]) ? 'mode' : parts[0] || 'home';
  document.body.dataset.tab = kanjiRoute ? 'kanji' : parts[0] === 'grammar' ? 'grammar' : ['exam', 'plan'].includes(parts[0]) ? 'exam' : parts[0] === 'translate' ? 'translate' : parts[0] === 'sensei' ? 'sensei' : parts[0] === 'dict' ? 'dict' : 'words';
  returnButton(parts[0]);
  if (kanjiRoute || parts[0] === 'grammar') {
    app.innerHTML = '<div class="loading"><span class="sun pulse"></span></div>';
    await (kanjiRoute ? loadKanji() : loadGrammar());
    if (my !== routeNo) return;
  }
  const out = v => { cleanup = typeof v === 'function' ? v : null; };
  if (!parts.length) cleanup = homeView(app, api);
  else if (parts[0] === 'grammar') out(parts[1] ? grammarLesson(app, +parts[1], parts[2]) : grammarHome(app));
  else if (parts[0] === 'kanji' && parts[1] === 'print') out(kanjiPrintView(app, parts[2] || ''));
  else if (parts[0] === 'kanji' && parts[1] === 'similar') { const v = await similarView(app, parts[2] || ''); if (my === routeNo) out(v); }
  else if (parts[0] === 'kanji' && parts[1] === 'board') out(kanjiBoardView(app, parts[2] || ''));
  else if (parts[0] === 'kanji' && parts[1] === 'write') out(kanjiWriteView(app, parts[2] || '', parts[3] || ''));
  else if (parts[0] === 'kanji') out(parts[1] ? kanjiLessonView(app, parts[1], parts[2]) : kanjiHome(app));
  else if (parts[0] === 'translate') out(translateView(app, parts.slice(1).join('/')));
  else if (parts[0] === 'sensei') out(senseiView(app, parts[1] || ''));
  else if (parts[0] === 'achievements') out(achievementsView(app));
  else if (parts[0] === 'week') { await weekView(app, parts[1] || '0'); if (my !== routeNo) return; }
  else if (parts[0] === 'dict') { const v = await dictView(app, parts.slice(1)); if (my === routeNo) out(v); }
  else if (parts[0] === 'play') { const v = await playView(app, parts.slice(1)); if (my === routeNo) out(v); }
  else if (parts[0] === 'jlpt' && parts[1] === 'test') { const v = await jlptMockView(app, parts[2] || ''); if (my === routeNo) out(v); }
  else if (parts[0] === 'jlpt') { await jlptView(app); if (my !== routeNo) return; }
  else if (parts[0] === 'keigo') { const v = await keigoView(app, parts[1] || ''); if (my === routeNo) out(v); }
  else if (parts[0] === 'weak') { const v = await weakView(app, parts[1] || ''); if (my === routeNo) out(v); }
  else if (parts[0] === 'plan') planView(app);
  else if (parts[0] === 'dictation') dictationView(app);
  else if (parts[0] === 'diary') diaryView(app);
  else if (parts[0] === 'search') { const v = await searchView(app, parts.slice(1).join('/')); if (my === routeNo) out(v); }
  else if (parts[0] === 'pairs') { const v = await pairsView(app, parts[1] || ''); if (my === routeNo) out(v); }
  else if (parts[0] === 'counters') out(countersView(app, parts[1] || ''));
  else if (parts[0] === 'read') readView(app);
  else if (parts[0] === 'speak') out(speakView(app));
  else if (parts[0] === 'drill') out(drillView(app, parts[1] || ''));
  else if (parts[0] === 'today') { await todaySessionView(app); if (my !== routeNo) return; }
  else if (parts[0] === 'exam') { const v = await examView(app, parts[1]); if (my === routeNo) out(v); }
  else if (parts[0] === 'set' && parts[1] && isKanjiSet(parts[1]) && (!parts[2] || ['add', 'edit'].includes(parts[2]))) {
    location.replace('#/kanji/' + encodeURIComponent(parts[1].replace(/-w$/, ''))); return;
  }
  else if (parts[0] === 'new') cleanup = editorView(app, null, api);
  else if (parts[0] === 'set' && parts[1]) {
    if (!parts[2]) cleanup = setView(app, parts[1], api);
    else if (parts[2] === 'add') cleanup = editorView(app, parts[1], api);
    else if (parts[2] === 'edit') cleanup = bulkEditView(app, parts[1], api);
    else cleanup = modeView(app, parts[1], parts[2], api);
  } else { location.hash = '#/'; return; }
  refreshStreak();
}

// Refresh the streak badge whenever progress is recorded.
window.addEventListener('storage', refreshStreak);
document.addEventListener('click', () => setTimeout(refreshStreak, 0), true);

// Password for saving lessons to GitHub — asked once, remembered on this device.
setPasswordPrompt(() => new Promise(resolve => {
  let done = false;
  const finish = v => { if (!done) { done = true; resolve(v); } };
  const close = modal(`<h2>Пароль для збереження</h2>
    <p class="muted small">Щоб зберегти урок у GitHub назавжди, введіть пароль (APP_PASSWORD з налаштувань Vercel). Його буде запам’ятовано на цьому пристрої.</p>
    <form><label class="field"><input class="input" type="password" name="pw" autocomplete="current-password" required></label>
    <div class="modal-btns"><button type="button" class="btn ghost" data-cancel>Лише в браузері</button><button class="btn primary">Зберегти</button></div></form>`,
  (m, close) => {
    const f = m.querySelector('form');
    f.pw.focus();
    m.querySelector('[data-cancel]').onclick = () => { finish(null); close(); };
    f.onsubmit = e => { e.preventDefault(); finish(f.pw.value.trim() || null); close(); };
  });
  // resolve null if closed by Escape / backdrop
  const obs = new MutationObserver(() => { if (!document.querySelector('.modal-back')) { obs.disconnect(); finish(null); } });
  obs.observe(document.body, { childList: true });
  void close;
}));

// Global save status: visible on every page (also inside study modes).
let lastPending = 0, okTimer = null;
function drawSyncBar() {
  const bar = $('#syncbar');
  const pend = Object.keys(state.custom.pending).length;
  const s = state.sync;
  clearTimeout(okTimer);
  if (s.busy) { bar.className = 'show'; bar.innerHTML = '<span class="spinner"></span><span>Зберігаю в GitHub…</span>'; }
  else if (pend && s.error) {
    bar.className = 'show err';
    bar.innerHTML = `<span>${s.error.replace(/[<>&]/g, '')}</span><button type="button" data-retry>Спробувати ще</button><button type="button" data-hide aria-label="Сховати">✕</button>`;
    bar.querySelector('[data-retry]').onclick = () => syncAll();
    bar.querySelector('[data-hide]').onclick = () => (bar.className = '');
  } else if (!pend && lastPending) {
    bar.className = 'show ok';
    bar.innerHTML = '<span>☁ Збережено в GitHub ✓ — на всіх пристроях за ~1 хв</span>';
    okTimer = setTimeout(() => (bar.className = ''), 3500);
  } else if (!pend) bar.className = '';
  lastPending = pend;
}
onSync(drawSyncBar);

// Offline use + install: sw.js (site files network-first, CDN files cache-first) — pwa.js.
initPWA();
initSearch();

(async function init() {
  await Promise.all([loadBase(), loadJlpt(), loadJlptLabels(), loadPitch()]); // JLPT labels (data/jlpt-labels.json) are shown on word rows, so they load with the lessons
  // Retry unsaved lessons quietly (without asking for the password).
  if (Object.keys(state.custom.pending).length) syncAll({ interactive: false });
  window.addEventListener('hashchange', route);
  route();
  initAchievements(); // achievements.js: checks after study actions, navigation and sync
  initProgressSync(); // progress sync between devices (sync-progress.js; only if the learner turned it on)
})();

// Sound: header toggle 🔊/🔇 (remembered on this device) and a floating Stop while speech plays.
function drawSound() {
  const b = $('#sound-btn'), on = soundOn();
  b.innerHTML = on ? I.speaker : I.mute;
  b.classList.toggle('off', !on);
  b.setAttribute('aria-pressed', String(on));
  b.setAttribute('aria-label', on ? 'Звук увімкнено — натисніть, щоб вимкнути' : 'Звук вимкнено — натисніть, щоб увімкнути');
  b.title = on ? 'Звук увімкнено (🔊)' : 'Звук вимкнено (🔇)';
  document.querySelectorAll('[data-sound]').forEach(c => (c.checked = on)); // home settings checkbox, if shown
}
$('#sound-btn').onclick = () => setSound(!soundOn());
$('#speech-stop').onclick = () => stopSpeech();
document.addEventListener('kotoba:sound', drawSound);
document.addEventListener('kotoba:speaking', e => ($('#speech-stop').hidden = !e.detail));
drawSound();
