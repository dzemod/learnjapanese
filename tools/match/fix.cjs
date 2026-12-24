// node tools/match/fix.cjs <L-file> < lines  — replaces the lines of the same items
const fs = require('fs'), f = 'tools/match/' + process.argv[2], s = fs.readFileSync(f, 'utf8').split('\n');
for (const l of fs.readFileSync(0, 'utf8').split('\n').filter(Boolean)) { const i = s.findIndex(x => x.startsWith(l.split(' ')[0] + ' ')); if (i < 0) s.push(l); else s[i] = l; }
fs.writeFileSync(f, s.filter(Boolean).join('\n') + '\n');
