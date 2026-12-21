// 測試用：假 token＋把 GitHub API 換成讀本機 repo（不會存到 GitHub）
const fs = require('fs'); const R = require('path').resolve(__dirname, '..') + '/';
module.exports = async (p, log) => {
  await p.addInitScript(() => localStorage.setItem('ame-token', 'test'));
  await p.route('https://api.github.com/**', async (r) => {
    const u = new URL(r.request().url()); const m = u.pathname.match(/\/contents\/(.+)$/);
    log && log.push(r.request().method() + ' ' + u.pathname);
    if (m) { const f = R + decodeURIComponent(m[1]); if (fs.existsSync(f) && fs.statSync(f).isFile()) return r.fulfill({ status: 200, body: fs.readFileSync(f) }); return r.fulfill({ status: 404, body: '{}' }); }
    if (/\/git\/ref/.test(u.pathname)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ object: { sha: 'abc' } }) });
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: 'abc', tree: [], object: { sha: 'abc' }, commit: { sha: 'abc' } }) });
  });
};
