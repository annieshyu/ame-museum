// 測試用：假 token＋假 GitHub（不會存到 GitHub）；log＝記下每次呼叫
const hub = require('./studio-mock-hub.cjs');
module.exports = async (p, log) => {
  const S = hub(); S.delay = 0;
  await p.addInitScript(() => localStorage.setItem('ame-token', 'test'));
  await p.route('https://api.github.com/**', (r) => { log && log.push(r.request().method() + ' ' + new URL(r.request().url()).pathname); return S.route(r); });
  return S;
};
