// Studio 面板的「下一頁」（› 那幾列）：檢查工具共用
const path = (p) => p.evaluate(() => JSON.parse(document.querySelector('.ed-dbody')?.dataset.path || '[]'));
// 到某一頁：to＝一路點進去的列（data-page）；有些列會先換到看得到效果的網頁，再自己打開
async function goPage(p, to) {
  for (let i = 0; i < 12; i++) {
    const now = await path(p).catch(() => null);
    if (!now) { await p.waitForTimeout(500); continue; }
    if (JSON.stringify(now) === JSON.stringify(to)) return true;
    const url = p.url();
    if (now.length > to.length || now.some((k, j) => k !== to[j])) await p.locator('.ed-back').click();
    else if (!(await p.evaluate((k) => { const r = [...document.querySelectorAll('.ed-pg:not([hidden]) .ed-nav')].find((x) => x.dataset.page === k && x.offsetParent); r?.scrollIntoView({ block: 'center' }); r?.click(); return !!r; }, to[now.length]))) return false;
    await p.waitForTimeout(350);
    if (await p.locator('.ed-toast', { hasText: 'Opening the page' }).count().catch(() => 1) || p.url() !== url) { await p.waitForFunction((u) => location.href !== u, url, { timeout: 8000 }).catch(() => {}); await p.waitForSelector('.ed-pg:not([hidden]) .ed-row', { timeout: 15000 }); await p.waitForTimeout(1300); }
  }
  return false;
}
// 這一頁看得到的 ›
const navs = (p) => p.evaluate(() => [...document.querySelectorAll('.ed-pg:not([hidden]) .ed-nav')].filter((x) => x.offsetParent).map((x) => x.dataset.page));
// 每一頁都走一次：fn(這一頁的路徑)
async function walk(p, fn, at = []) {
  if (!(await goPage(p, at))) return;
  await fn(at);
  await goPage(p, at);
  for (const k of await navs(p)) await walk(p, fn, [...at, k]);
}
module.exports = { path, goPage, navs, walk };
