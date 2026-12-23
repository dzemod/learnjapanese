// JLPT mock test — pure logic (tests: tools/test-jlpt-mock.mjs). Bank: data/jlpt-mock.json (tools/build-jlpt-mock.mjs).
// In the bank the first option is always right; paper() shuffles. Variant 1 = first half of every list, 2 = second half.
export const PARTS = {
  voc: { name: 'Слова й канджі', jp: '文字・語彙', types: ['read', 'write', 'ctx', 'para', 'usage'] },
  gram: { name: 'Граматика й читання', jp: '文法・読解', types: ['gram', 'star', 'text', 'short', 'mid', 'info'] },
  lis: { name: 'Аудіювання', jp: '聴解', types: ['task', 'point', 'expr', 'quick'] },
};
export const TASKS = {
  read: ['Читання канджі', 'Як читається виділене слово?'],
  write: ['Написання', 'Як записати виділене слово?'],
  ctx: ['Слово за змістом', 'Яке слово підходить у пропуск?'],
  para: ['Близьке значення', 'Яке речення має майже те саме значення?'],
  usage: ['Уживання слова', 'У якому реченні слово вжито правильно?'],
  gram: ['Граматична форма', 'Що підходить у пропуск?'],
  star: ['Порядок слів', 'Складіть речення. Що стоїть на місці ★?'],
  text: ['Граматика в тексті', 'Прочитайте текст і заповніть пропуски.'],
  short: ['Короткі тексти', 'Прочитайте текст і дайте відповідь.'],
  mid: ['Довший текст', 'Прочитайте текст і дайте відповіді.'],
  info: ['Пошук інформації', 'Знайдіть потрібне в оголошенні.'],
  task: ['Що треба зробити', 'Прослухайте розмову й виберіть відповідь.'],
  point: ['Головне в розмові', 'Прослухайте розмову й виберіть відповідь.'],
  expr: ['Що сказати', 'Прослухайте ситуацію та три фрази. Яка підходить?'],
  quick: ['Швидка відповідь', 'Прослухайте фразу та три відповіді. Яка підходить?'],
};
/** Minutes per part — the real test: N5 20/40/30, N4 25/55/35 (ours has fewer reading and listening questions). */
export const MINUTES = { 5: { voc: 20, gram: 40, lis: 30 }, 4: { voc: 25, gram: 50, lis: 30 } };
/** Pass marks of the real test: total of 180; language + reading of 120; listening of 60. */
export const PASS = { 5: { total: 80, lang: 38, lis: 19 }, 4: { total: 90, lang: 38, lis: 19 } };
export const GROUPED = ['text', 'short', 'mid', 'info'], AUDIO = ['task', 'point', 'expr', 'quick'];

const half = (list, variant) => { const h = Math.floor(list.length / 2); return variant === 2 ? list.map((x, i) => [x, i]).slice(h) : list.map((x, i) => [x, i]).slice(0, h); };

/** Questions of a variant: [{ part, type, groups: [{ item, qs: [{ id, type, item, sub, opts }] }] }]; opts[0] is right. */
export function questions(bank, level, variant, parts = Object.keys(PARTS)) {
  const B = bank.levels[level], out = [];
  for (const part of parts) for (const type of PARTS[part].types) {
    if (!B[type]) continue;
    const groups = half(B[type], variant).map(([item, i]) => {
      const id = `${level}-${type}-${i + 1}`;
      return { item, qs: GROUPED.includes(type) ? item.q.map((q, k) => ({ id: `${id}-${k + 1}`, type, item, sub: k, opts: type === 'text' ? q : q.slice(1) })) : [{ id, type, item, opts: type === 'star' ? [item.w[2], item.w[0], item.w[1], item.w[3]] : item.o }] };
    });
    out.push({ part, type, groups });
  }
  return out;
}
export const flat = blocks => blocks.flatMap(b => b.groups.flatMap(g => g.qs));

/** Order in which the options are shown: { questionId: [option indexes] }. The star task never shows the solved order. */
export function shuffleOptions(blocks, rnd = Math.random) {
  const perm = {};
  for (const q of flat(blocks)) {
    let p, guard = 0;
    do { p = q.opts.map((_, i) => i); for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } } while (q.type === 'star' && p.join() === '1,2,0,3' && guard++ < 20);
    perm[q.id] = p;
  }
  return perm;
}

/** ans = { questionId: option index in the bank (0 = right) }. Points are an estimate: share of right answers × 120 / 60. */
export function score(blocks, ans, level) {
  const types = {}, parts = {};
  for (const b of blocks) for (const g of b.groups) for (const q of g.qs) {
    const ok = ans[q.id] === 0 ? 1 : 0;
    for (const s of [(types[b.type] ||= { n: 0, ok: 0 }), (parts[b.part] ||= { n: 0, ok: 0 })]) { s.n++; s.ok += ok; }
  }
  const n = Object.values(parts).reduce((s, x) => s + x.n, 0), ok = Object.values(parts).reduce((s, x) => s + x.ok, 0);
  const res = { n, ok, pct: n ? Math.round((ok / n) * 100) : 0, types, parts, full: !!(parts.voc && parts.gram && parts.lis) };
  if (res.full) {
    res.lang = Math.round(((parts.voc.ok + parts.gram.ok) / (parts.voc.n + parts.gram.n)) * 120);
    res.lis = Math.round((parts.lis.ok / parts.lis.n) * 60);
    res.total = res.lang + res.lis;
    const P = PASS[level];
    res.pass = res.total >= P.total && res.lang >= P.lang && res.lis >= P.lis;
  }
  return res;
}

/** Lines to be spoken: [{ who: 'N' | 'M' | 'F', t }]; perm = the shown order of the options. */
export function audioLines(q, perm) {
  const it = q.item, N = t => ({ who: 'N', t }), num = ['いち', 'に', 'さん'];
  if (q.type === 'task' || q.type === 'point') return [N(it.s), N(it.q), ...it.d.map(l => ({ who: l[0], t: l.slice(2) })), N(it.q)];
  const spoken = perm.flatMap((o, i) => [N(num[i]), { who: q.type === 'quick' ? 'F' : 'M', t: it.o[o] }]);
  return [q.type === 'quick' ? { who: 'M', t: it.s } : N(it.s), ...spoken];
}
