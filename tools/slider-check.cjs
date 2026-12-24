// Studio 滑桿檢查（iPhone 手指）：每個面板的每條滑桿 → 上下滑、斜滑、點線、按住圓鈕都不改；按住圓鈕左右拖才會改，而且小點在圓鈕正中間
// 用法：node tools/slider-check.cjs   BASE=網址 可檢查真網址（假登入，不會存）
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8765/preview/';
let bad = 0, n = 0; const say = (ok, t) => { if (!ok) bad++; if (!ok || process.env.FULL) console.log(`${ok ? '✓' : '✗'} ${t}`); };
(async () => {
  const b = await chromium.launch();
  // '#1'＝第 2 個資料夾（名稱 Ann 會改，所以照順序找）
  const jobs = ['Header', 'Cover', "What's new!", 'All articles', 'All photograph', 'Footer', 'General', '#1', '#2', '#3'];
  await Promise.all([0, 1, 2, 3].map(async () => { let name; while ((name = jobs.shift())) {
    const c = await b.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }), p = await c.newPage(), s = await c.newCDPSession(p);
    p.on('pageerror', (e) => say(false, `${name} 程式錯誤 ${e.message}`)); await require('./studio-mock-login.cjs')(p);
    await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(1200); await p.locator('.ed-mbar').click(); await p.waitForTimeout(500);
    const row = name[0] === '#' ? p.locator('.ed-ptree .prow .nm').nth(+name[1]) : p.locator('.ed-side .srow .nm').filter({ hasText: new RegExp('^' + name + '$') }).first();
    name = await row.textContent(); await row.click(); await p.waitForSelector('.ed-dbody .ed-row'); await p.waitForTimeout(900);
    for (let i = 0; i < 6; i++) if (!(await p.evaluate(() => { const g = [...document.querySelectorAll('.ed-dbody .ed-grp')].find((e) => e.offsetParent && !e.dataset.seen); if (!g) return false; g.dataset.seen = 1; g.click(); return true; }))) break; // 收合的組打開
    await p.waitForTimeout(400);
    const T = (type, x, y) => s.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const go = async (x, y, dx, dy, hold = 0) => { await T('touchStart', x, y); if (hold) await p.waitForTimeout(hold); for (let i = 1; i <= 8; i++) { await T('touchMove', x + dx * i / 8, y + dy * i / 8); await p.waitForTimeout(12); } await T('touchEnd'); await p.waitForTimeout(90); };
    const R = p.locator('.ed-dbody .ed-range');
    for (let i = 0; i < await R.count(); i++) {
      const r = R.nth(i); if (!(await r.isVisible())) continue; n++;
      const g = async () => { await r.evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(150); return r.evaluate((e) => { const q = e.getBoundingClientRect(), t = e.parentElement.querySelector('.ed-detent').getBoundingClientRect(), f = (e.value - e.min) / (e.max - e.min); return { x: q.left + 14 + f * (q.width - 28), y: q.top + q.height / 2, off: t.top + t.height / 2 - (q.top + q.height / 2), l: q.left, w: q.width, f, v: e.closest('.ed-row').querySelector('.ed-pct').textContent, lab: e.getAttribute('aria-label') }; }); };
      let q = await g(); const id = `${name} › ${q.lab}`, v0 = q.v, same = async (t) => { const z = await g(); say(z.v === v0, `${id}：${t} ${v0} → ${z.v}`); return z; };
      say(Math.abs(q.off) < 0.6, `${id}：小點離正中間 ${q.off.toFixed(1)}px`);
      await go(q.x, q.y, 0, -70); q = await same('從圓鈕往上捲');
      await go(q.x, q.y, 24, -60); q = await same('從圓鈕斜斜地捲');
      await go(q.x, q.y, 5, 2, 300); q = await same('按住抖一下');
      const far = q.f < 0.5 ? q.l + q.w * 0.85 : q.l + q.w * 0.15; await go(far, q.y, 0, 0); q = await same('點線的另一邊'); await go(far, q.y, q.f < 0.5 ? -60 : 60, 0); q = await same('從線上拖');
      if (!(await p.locator('.ed-dbody').count())) { say(false, `${id}：面板被關掉`); break; }
      await go(q.x, q.y, q.f < 0.5 ? 110 : -110, 6); const z = await g(); say(z.v !== v0, `${id}：從圓鈕左右拖 ${v0} → ${z.v}`);
    }
    await c.close();
  } }));
  await b.close(); console.log(`滑桿 ${n} 條　不對 ${bad} 項`); process.exitCode = bad || !n ? 1 : 0;
})();
