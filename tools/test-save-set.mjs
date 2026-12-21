// Save API (site/api/save-set.js) with a fake GitHub — nothing is sent anywhere.
// A saved lesson keeps the word sources "textbook", "table" and "my"; any other source becomes "my".
//   node tools/test-save-set.mjs
import { createRequire } from 'module';
process.env.GITHUB_TOKEN = 'test-token';
process.env.APP_PASSWORD = 'test-password';
const handler = createRequire(import.meta.url)('../site/api/save-set.js');

let failed = 0, passed = 0;
const ok = (name, cond, extra = '') => { if (cond) passed++; else { failed++; console.log('FAIL', name, extra); } };
const card = (n, source, over = {}) => ({ id: `mnn-01-${n}`, kanji: '', kana: 'テスト', ukrainian: 'тест', verbGroup: '', hint: '', section: 'main', ...(source === undefined ? {} : { source }), ...over });
const other = { id: 'mnn-02', title: 'Урок 2', dateCreated: '2026-10-31', source: 'textbook', cards: [card(1, 'table', { id: 'mnn-02-1' })] };
const repo = { sets: [{ id: 'mnn-01', title: 'Урок 1', dateCreated: '2026-10-31', source: 'textbook', cards: [card(1, 'textbook'), card(2, 'table')] }, other] };

let written = null;
globalThis.fetch = async (url, opts = {}) => {
  const reply = (status, body) => ({ ok: status < 300, status, json: async () => body });
  if (!String(url).includes('/contents/site/data/sets.json')) return reply(404, {});
  if (opts.method === 'PUT') { written = JSON.parse(Buffer.from(JSON.parse(opts.body).content, 'base64').toString('utf8')); return reply(200, {}); }
  return reply(200, { sha: 'abc', content: Buffer.from(JSON.stringify(repo), 'utf8').toString('base64') });
};
async function save(cards) {
  written = null;
  const res = { code: 0, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ method: 'POST', body: { password: 'test-password', action: 'upsert', set: { id: 'mnn-01', title: 'Урок 1', dateCreated: '2026-10-31', source: 'textbook', cards } } }, res);
  return { res, set: written?.sets.find(s => s.id === 'mnn-01') };
}

const { res, set } = await save([card(1, 'textbook'), card(2, 'table', { ukrainian: 'змінено' }), card(3, 'my'), card(4, 'evil'), card(5, undefined), card(6, 'Table'), card(7, ['table'])]);
ok('saved', res.code === 200, JSON.stringify(res.body));
ok('all words written', set?.cards.length === 7);
const src = set.cards.map(c => c.source);
ok('textbook kept', src[0] === 'textbook', src[0]);
ok('table kept', src[1] === 'table', src[1]);
ok('edited text of the table word saved', set.cards[1].ukrainian === 'змінено');
ok('my kept', src[2] === 'my', src[2]);
ok('unknown sources → my', src.slice(3).every(s => s === 'my'), src.slice(3).join());
ok('lesson itself stays textbook', set.source === 'textbook');
ok('other lessons untouched', JSON.stringify(written.sets.find(s => s.id === 'mnn-02')) === JSON.stringify(other));

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
