// «Числа й лічильники» — pure logic (tests: tools/test-counters.mjs): readings of numbers with counters, days, months,
// times and prices. The first reading is the usual one, the others are accepted too.
const N = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう', 'じゅう'];
const reg = s => Object.fromEntries(N.slice(1).map((x, i) => [i + 1, [x + s]]));
const TEN = s => [`じゅっ${s}`, `じっ${s}`];
const SEVEN = s => [`なな${s}`, `しち${s}`];
const kRow = (s, three = s) => ({ ...reg(s), 1: [`いっ${s}`], 3: [...new Set([`さん${three}`, ...(three !== s && s === 'かい' ? [`さん${s}`] : [])])], 6: [`ろっ${s}`], 8: [`はっ${s}`, `はち${s}`], 10: TEN(s) });
const sRow = (s, three = s) => ({ ...reg(s), 1: [`いっ${s}`], 3: [`さん${three}`], 8: [`はっ${s}`], 10: TEN(s) });
const hRow = (s, p, b) => ({ ...reg(s), 1: [`いっ${p}`], 3: [`さん${b}`], 6: [`ろっ${p}`], 8: [`はっ${p}`, `はち${s}`], 10: TEN(p) });
const DAYS = ['', 'ついたち', 'ふつか', 'みっか', 'よっか', 'いつか', 'むいか', 'なのか', 'ようか', 'ここのか', 'とおか'];

/** Counters: w = written, l = lesson, uk = what it counts, r = readings of 1–10, q = the question word, th = things [Japanese, Ukrainian]. */
export const COUNTERS = {
  tsu: { w: 'つ', l: 11, uk: 'речі загалом', q: 'いくつ', r: Object.fromEntries(['ひとつ', 'ふたつ', 'みっつ', 'よっつ', 'いつつ', 'むっつ', 'ななつ', 'やっつ', 'ここのつ', 'とお'].map((x, i) => [i + 1, [x]])), th: [] },
  nin: { w: '人', l: 11, uk: 'люди', q: 'なんにん', r: { ...reg('にん'), 1: ['ひとり'], 2: ['ふたり'], 4: ['よにん'], 7: ['しちにん', 'ななにん'], 9: ['きゅうにん', 'くにん'] }, th: [['{学生|がくせい}', 'студенти'], ['{子|こ}ども', 'діти'], ['{先生|せんせい}', 'викладачі']] },
  mai: { w: '枚', l: 11, uk: 'пласкі предмети', q: 'なんまい', r: { ...reg('まい'), 7: SEVEN('まい') }, th: [['{切手|きって}', 'марки'], ['{紙|かみ}', 'аркуші паперу'], ['シャツ', 'сорочки'], ['お{皿|さら}', 'тарілки']] },
  dai: { w: '台', l: 11, uk: 'машини й техніка', q: 'なんだい', r: { ...reg('だい'), 7: SEVEN('だい') }, th: [['{車|くるま}', 'автомобілі'], ['パソコン', 'комп’ютери'], ['{自転車|じてんしゃ}', 'велосипеди']] },
  hon: { w: '本', l: 11, uk: 'довгі тонкі предмети', q: 'なんぼん', r: { ...hRow('ほん', 'ぽん', 'ぼん'), 7: SEVEN('ほん') }, th: [['{鉛筆|えんぴつ}', 'олівці'], ['{傘|かさ}', 'парасольки'], ['{木|き}', 'дерева'], ['ボールペン', 'кулькові ручки']] },
  hiki: { w: '匹', l: 11, uk: 'маленькі тварини', q: 'なんびき', r: { ...hRow('ひき', 'ぴき', 'びき'), 7: SEVEN('ひき') }, th: [['{猫|ねこ}', 'коти'], ['{犬|いぬ}', 'собаки'], ['{魚|さかな}', 'рибки']] },
  hai: { w: '杯', l: 11, uk: 'напої в чашках і склянках', q: 'なんばい', r: { ...hRow('はい', 'ぱい', 'ばい'), 7: SEVEN('はい') }, th: [['コーヒー', 'чашки кави'], ['お{茶|ちゃ}', 'чашки чаю'], ['{水|みず}', 'склянки води']] },
  satsu: { w: '冊', l: 11, uk: 'книжки й зошити', q: 'なんさつ', r: { ...sRow('さつ'), 7: SEVEN('さつ') }, th: [['{本|ほん}', 'книжки'], ['{辞書|じしょ}', 'словники'], ['ノート', 'зошити']] },
  soku: { w: '足', l: 11, uk: 'пари взуття й шкарпеток', q: 'なんぞく', r: { ...sRow('そく', 'ぞく'), 7: SEVEN('そく') }, th: [['{靴|くつ}', 'пари взуття'], ['{靴下|くつした}', 'пари шкарпеток']] },
  chaku: { w: '着', l: 11, uk: 'одяг: костюми, сукні, пальта', q: 'なんちゃく', r: { ...sRow('ちゃく'), 7: SEVEN('ちゃく') }, th: [['スーツ', 'костюми'], ['コート', 'пальта']] },
  ken: { w: '軒', l: 11, uk: 'будинки', q: 'なんげん', r: { ...kRow('けん', 'げん'), 7: SEVEN('けん') }, th: [['{家|いえ}', 'будинки']] },
  kai: { w: '回', l: 11, uk: 'скільки разів', q: 'なんかい', r: { ...kRow('かい'), 7: SEVEN('かい') }, th: [] },
  fl: { w: '階', l: 3, uk: 'поверхи', q: 'なんがい', r: { ...kRow('かい', 'がい'), 7: SEVEN('かい') }, th: [] },
  sai: { w: '歳', l: 1, uk: 'вік', q: 'なんさい', r: { ...sRow('さい'), 7: SEVEN('さい'), 20: ['はたち', 'にじゅっさい', 'にじっさい'] }, th: [] },
};
export const GROUPS = { count: 'Лічильники', day: 'Дні місяця', time: 'Час', price: 'Ціни' };
export const MODES = { read: 'Напишіть читання', listen: 'Послухайте й запишіть цифрами', which: 'Який лічильник?' };

/** 1–9999 → kana (hundreds and thousands with their sound changes). */
export function numKana(n) {
  let s = '';
  const man = Math.floor(n / 1e4), k = Math.floor(n / 1000) % 10, h = Math.floor(n / 100) % 10, d = Math.floor(n / 10) % 10, u = n % 10;
  if (man) s += numKana(man) + 'まん';
  if (k) s += k === 1 ? (man ? 'いっせん' : 'せん') : k === 3 ? 'さんぜん' : k === 8 ? 'はっせん' : N[k] + 'せん';
  if (h) s += h === 1 ? 'ひゃく' : h === 3 ? 'さんびゃく' : h === 6 ? 'ろっぴゃく' : h === 8 ? 'はっぴゃく' : N[h] + 'ひゃく';
  if (d) s += (d === 1 ? '' : N[d]) + 'じゅう';
  return s + (u ? N[u] : '');
}
export function yen(n) {
  const a = [numKana(n) + 'えん'], alt = [];
  if (n % 10 === 4) a[0] = numKana(n - 4) + 'よえん', alt.push(numKana(n) + 'えん');
  if (Math.floor(n / 1000) % 10 === 1 && n > 1e4) alt.push(a[0].replace('まんいっせん', 'まんせん'));
  if (n % 10 === 7) alt.push(numKana(n - 7) + 'しちえん');
  return [...a, ...alt];
}
const HOURS = ['', 'いちじ', 'にじ', 'さんじ', 'よじ', 'ごじ', 'ろくじ', 'しちじ', 'はちじ', 'くじ', 'じゅうじ', 'じゅういちじ', 'じゅうにじ'];
const MONTHS = ['', 'いちがつ', 'にがつ', 'さんがつ', 'しがつ', 'ごがつ', 'ろくがつ', 'しちがつ', 'はちがつ', 'くがつ', 'じゅうがつ', 'じゅういちがつ', 'じゅうにがつ'];
export function minutes(m) {
  const t = Math.floor(m / 10), u = m % 10, tens = t ? (t === 1 ? '' : N[t]) + 'じゅう' : '';
  if (!u) return [tens.replace(/じゅう$/, 'じゅっぷん'), tens.replace(/じゅう$/, 'じっぷん')];
  return { 1: ['いっぷん'], 2: ['にふん'], 3: ['さんぷん'], 4: ['よんぷん', 'よんふん'], 5: ['ごふん'], 6: ['ろっぷん'], 7: ['ななふん', 'しちふん'], 8: ['はっぷん', 'はちふん'], 9: ['きゅうふん'] }[u].map(x => tens + x);
}
export const clock = (h, m) => (m ? [...minutes(m).map(x => HOURS[h] + x), ...(m === 30 ? [HOURS[h] + 'はん'] : [])] : [HOURS[h]]);
export function dayKana(d) {
  if (d <= 10) return [DAYS[d]];
  if (d === 20) return ['はつか'];
  const tens = (d >= 30 ? 'さん' : d >= 20 ? 'に' : '') + 'じゅう', u = d % 10;
  if (u === 4) return [tens + 'よっか'];
  return [tens + (u === 7 ? 'しち' : u === 9 ? 'く' : N[u]) + 'にち', ...(u === 7 ? [tens + 'ななにち'] : [])];
}
export const dateKana = (mo, d) => dayKana(d).map(x => MONTHS[mo] + x);

const int = (a, b, rnd) => a + Math.floor(rnd() * (b - a + 1));
const mix = (a, rnd) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** One value of a group: w written, all readings, d the digits in order (for listening). */
export function value(group, off, rnd) {
  if (group === 'day') { const mo = int(1, 12, rnd), d = int(1, rnd() < 0.6 ? 10 : [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1], rnd); return { w: `${mo}月${d}日`, all: dateKana(mo, d), d: [mo, d], sub: `d${d}` }; }
  if (group === 'time') { const h = int(1, 12, rnd), m = rnd() < 0.5 ? int(0, 11, rnd) * 5 : int(1, 59, rnd); return { w: m ? `${h}時${m}分` : `${h}時`, all: clock(h, m), d: m ? [h, m] : [h], sub: 'time' }; }
  if (group === 'price') { const n = rnd() < 0.5 ? int(1, 99, rnd) * 100 : rnd() < 0.6 ? int(10, 999, rnd) * 10 : int(100, 9999, rnd); return { w: `${n}円`, all: yen(n), d: [n], sub: 'price' }; }
  const ids = Object.keys(COUNTERS).filter(k => !off.includes(k));
  if (!ids.length) return null;
  const c = ids[int(0, ids.length - 1, rnd)], C = COUNTERS[c], hard = [1, 3, 6, 8, 10], n = c === 'sai' && rnd() < 0.15 ? 20 : rnd() < 0.6 ? hard[int(0, 4, rnd)] : int(1, 10, rnd);
  return { w: `${n}${C.w}`, all: C.r[n], d: [n], c, sub: c };
}
export function makeCounters({ groups, modes, off = [], n }, rnd = Math.random) {
  const qs = [], used = new Set();
  groups = groups.filter(g => GROUPS[g]); modes = modes.filter(m => MODES[m]);
  if (!groups.includes('count')) modes = modes.filter(m => m !== 'which');
  for (let tries = 0; groups.length && modes.length && qs.length < n && tries < n * 100; tries++) {
    const m = modes[qs.length % modes.length];
    if (m === 'which') {
      const ids = Object.keys(COUNTERS).filter(k => COUNTERS[k].th.length), c = ids[int(0, ids.length - 1, rnd)], C = COUNTERS[c], th = C.th[int(0, C.th.length - 1, rnd)], key = 'w' + th[0];
      if (off.includes(c) || used.has(key)) continue;
      used.add(key);
      qs.push({ m, key, c, th, k: int(1, 10, rnd), a: C.w, opts: mix([C.w, ...mix(ids.filter(x => x !== c), rnd).slice(0, 3).map(x => COUNTERS[x].w)], rnd), sub: c });
      continue;
    }
    const v = value(groups[int(0, groups.length - 1, rnd)], off, rnd);
    if (!v || used.has(m + v.w)) continue;
    used.add(m + v.w);
    qs.push({ m, key: m + v.w, ...v });
  }
  return qs;
}
export const toDigits = s => String(s || '').normalize('NFKC').replace(/半/g, ':30').replace(/(\d)[ ,](?=\d{3}(\D|$))/g, '$1');
/** Listening: the same numbers in the same order; «7:00» = 7時. */
export function rightDigits(q, given) {
  const g = (toDigits(given).match(/\d+/g) || []).map(Number);
  if (q.sub === 'time' && q.d.length === 1 && g.length === 2 && g[1] === 0) g.pop();
  return g.length === q.d.length && g.every((x, i) => x === q.d[i]);
}
