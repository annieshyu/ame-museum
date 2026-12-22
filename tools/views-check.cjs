// What's new! 四種 View 檢查：照片沒有被壓扁、沒有重疊、沒有超出畫面、標題沒有壓到照片；Studio 的選項圖看得出差別
// 用法：node tools/views-check.cjs [截圖資料夾]   BASE=網址 可檢查真網址（假登入，不會存）
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8765/preview/', OUT = process.argv[2]; let bad = 0;
(async () => {
  const b = await chromium.launch();
  const one = async (k, o) => {
    const c = await b.newContext(o), p = await c.newPage(); p.on('pageerror', (e) => { bad++; console.log('✗', k, e.message); }); await require('./studio-mock-login.cjs')(p);
    await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(1500); if (k !== 'Mac') { await p.locator('.ed-mbar').click(); await p.waitForTimeout(500); }
    await p.locator('.ed-side .srow .nm').filter({ hasText: /^What's new!$/ }).first().click(); await p.waitForSelector('.ed-dbody .ed-sk'); await p.waitForTimeout(900);
    const pics = await p.locator('.ed-lays .ed-sk').evaluateAll((e) => e.map((x) => x.querySelector('svg')?.innerHTML || getComputedStyle(x, '::before').width + x.dataset.pic));
    const uniq = new Set(pics).size === pics.length && pics.length === 4; if (!uniq) bad++; console.log(`${uniq ? '✓' : '✗'} ${k}　View 選項圖 ${pics.length} 張都不一樣`); if (OUT) await p.screenshot({ path: `${OUT}/${k}_panel.png` });
    for (const v of ['Staggered', 'Wheel', 'Grid', 'Gallery']) {
      await p.locator('.ed-dbody [role=radio]', { hasText: v }).first().click(); const s = await p.addStyleTag({ content: '.ed-panel{visibility:hidden}' });
      await p.waitForTimeout(500); await p.evaluate(() => document.querySelector('[data-sec="latest"]').scrollIntoView({ behavior: 'instant' })); await p.waitForTimeout(900);
      const r = await p.evaluate(() => {
        const sec = document.querySelector('[data-sec="latest"]'), W = innerWidth, vis = (e) => e.offsetParent && e.offsetWidth;
        const im = [...sec.querySelectorAll('img')].filter(vis).map((e) => (e.closest('.thumb') || e.parentElement).getBoundingClientRect()).filter((r) => r.right > 5 && r.left < W - 5);
        const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
        const tr = [...sec.querySelectorAll('h2')].find(vis).getBoundingClientRect(); // 行高壓到剛好是字的高度
        return { n: im.length, flat: im.filter((r) => r.height < 60 || r.height < r.width * 0.4).length, over: im.some((a, i) => im.some((x, j) => j > i && hit(a, x))), title: im.some((r) => hit(r, tr)), wide: document.documentElement.scrollWidth > W };
      });
      const ok = r.n > 0 && !r.flat && !r.over && !r.title && !r.wide; if (!ok) bad++;
      console.log(`${ok ? '✓' : '✗'} ${k} ${v}　照片 ${r.n}${r.flat ? `　壓扁 ${r.flat}` : ''}${r.over ? '　照片重疊' : ''}${r.title ? '　標題壓到照片' : ''}${r.wide ? '　超出畫面' : ''}`);
      if (OUT) await p.screenshot({ path: `${OUT}/${k}_${v}.png` }); await s.evaluate((e) => e.remove());
    } await c.close();
  };
  const ip = devices['iPhone 13'];
  await Promise.all([one('iPhone', { ...ip, viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 }), one('iPhone橫拿', { ...ip, viewport: { width: 852, height: 393 }, deviceScaleFactor: 2 }), one('Mac', { viewport: { width: 1440, height: 900 } })]);
  await b.close(); process.exit(bad ? 1 : 0);
})();
