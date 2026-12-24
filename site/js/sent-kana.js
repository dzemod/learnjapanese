// A typed Japanese sentence → kana for sentcheck.js (exam «Переклад речень», «Диктант»): kanji of the model answer get the model's
// readings, all other kanji Kuromoji readings (Web Worker; loaded only when needed). onWait(text) = progress while it loads.
import { preKana, normJa, KANJI_RE } from './sentcheck.js';
import { tokenize, onTokProgress, tokProgressText } from './tokenizer.js';
export async function typedKana(given, models, onWait = () => {}) {
  const pre = preKana(given, models);
  if (!pre.kanjiLeft) return pre.text;
  onWait('Перевіряю…');
  const off = onTokProgress(st => { if (st.phase === 'download' || st.phase === 'build') onWait(tokProgressText(st).text); });
  try {
    const toks = await Promise.race([tokenize(pre.text), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 60000))]);
    return normJa(toks.map(t => (KANJI_RE.test(t.surface_form) ? t.reading || t.surface_form : t.surface_form)).join(''));
  } catch { return pre.text; /* compare without readings of unknown kanji */ } finally { off(); }
}
/** Latin letters → kana (toKana of wanakana): only an answer without any Japanese is romaji; Latin words of the model (IMC, CD) keep
 *  their own reading. */
export function latinToKana(given, model, toKana) {
  if (!/[a-z]/i.test(given) || /[぀-ヿ㐀-鿿]/.test(given)) return given;
  const s = given.normalize('NFKC').toLowerCase();
  const own = new Map(model.filter(t => /[a-zａ-ｚ]/i.test(t[0])).map(t => [t[0].normalize('NFKC').toLowerCase(), t[1] || t[0]]));
  if (!own.size) return toKana(s);
  const words = [...own.keys()].sort((a, b) => b.length - a.length).map(w => w.replace(/[^a-z0-9]/g, '\\$&')).join('|');
  return s.split(new RegExp(`(?<![a-z])(${words})(?![a-z])`)).map((x, n) => (n % 2 ? own.get(x) : x && toKana(x))).join('');
}
