// What's new!、All articles 五種 View 檢查（兩區的設定項目也要一模一樣）：照片沒有被壓扁、沒有重疊、沒有超出畫面、標題沒有壓到照片；Studio 的選項圖看得出差別
// 用法：node tools/views-check.cjs [截圖資料夾]   BASE=網址 可檢查真網址（假登入，不會存）
const { chromium, devices } = require('playwright');
const { BASE } = require('./check-env.cjs'), OUT = process.argv[2]; let bad = 0;
(async () => {
  const b = await chromium.launch();
  const one = async (k, o) => {
    const c = await b.newContext(o), p = await c.newPage(); p.on('pageerror', (e) => { bad++; console.log('✗', k, e.message); }); await require('./studio-mock-login.cjs')(p);
    await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(1500); if (k !== 'Mac') { await p.locator('.ed-mbar').click(); await p.waitForTimeout(500); }
    const rows = {}, none = await p.evaluate(() => !JSON.parse(document.getElementById('ed-config').textContent).posts.some((x) => !x.draft)); if (none) console.log(`○ ${k}：這個網址沒有公開文章，照片的排法沒檢查`);
    for (const [name, sel] of [["What's new!", '.sec-latest'], ['article', '.section.allart']]) {
      const K = `${k} ${name}`, file = `${k}_${sel.slice(-6)}`;
      if (await p.locator('.ed-back').count()) { await p.locator('.ed-back').click(); await p.waitForTimeout(500); }
      await p.locator('.ed-side .srow .nm').filter({ hasText: new RegExp(`^${name}$`, 'i') }).first().click(); await p.waitForSelector('.ed-dbody .ed-sk'); await p.waitForTimeout(900);
      const pics = await p.locator('.ed-lays .ed-sk').evaluateAll((e) => e.map((x) => x.querySelector('svg')?.innerHTML || getComputedStyle(x, '::before').width + x.dataset.pic));
      const uniq = new Set(pics).size === pics.length && pics.length === 5; if (!uniq) bad++; console.log(`${uniq ? '✓' : '✗'} ${K}　View 選項圖 ${pics.length} 張都不一樣`); if (OUT) await p.screenshot({ path: `${OUT}/${file}_panel.png` });
      const now = await p.locator('.ed-lays [aria-checked=true]').textContent();
      for (const v of ['Gallery', 'Staggered', 'Wheel', 'Grid', 'Columns'].filter((x) => x !== now).concat(now)) {
        await p.locator('.ed-dbody [role=radio]', { hasText: v }).first().click(); const s = await p.addStyleTag({ content: '.ed-panel{visibility:hidden}' });
        await p.waitForTimeout(500);
        (rows[v] ||= []).push(await p.locator('.ed-dbody').evaluate((e) => [...e.querySelectorAll('.ed-dh, .ed-row')].filter((x) => x.offsetParent && x.getClientRects().length).map((x) => x.matches('.ed-dh') ? x.textContent : x.querySelector('label, .ed-lab')?.textContent).join('｜')));
        await p.evaluate((q) => document.querySelector(q).scrollIntoView({ behavior: 'instant' }), sel); await p.waitForTimeout(900);
        const r = await p.evaluate((q) => {
          const sec = document.querySelector(q), W = innerWidth, vis = (e) => e.offsetParent && e.offsetWidth, S = sec.getBoundingClientRect();
          const box = (e) => { const w = e.closest('.aa-win')?.getBoundingClientRect(), r = (e.closest('.thumb, .cthumb') || e.parentElement).getBoundingClientRect(); return w ? { left: r.left, right: r.right, width: r.width, height: r.height, top: Math.max(r.top, w.top), bottom: Math.min(r.bottom, w.bottom) } : r; };
          const im = [...sec.querySelectorAll('img')].filter(vis).map(box).filter((r) => r.right > 5 && r.left < W - 5 && r.bottom > r.top);
          const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
          const h = [...sec.querySelectorAll('h2')].find(vis), t = h.getBoundingClientRect(), nav = document.querySelector('.nav').getBoundingClientRect().bottom;
          const lum = (c) => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return (d[0] * 3 + d[1] * 6 + d[2]) / 2550; };
          return { n: im.length, flat: im.filter((r) => r.height < 60 || r.height < r.width * 0.3).length, over: im.some((a, i) => im.some((x, j) => j > i && hit(a, x))), title: im.some((r) => hit(r, t)), nav: t.top < nav, wide: document.documentElement.scrollWidth > W, read: Math.abs(lum(getComputedStyle(h).color) - lum(getComputedStyle(document.body).backgroundColor)) };
        }, sel);
        if (none) { await s.evaluate((e) => e.remove()); continue; } const ok = r.n > 0 && !r.flat && !r.over && !r.title && !r.wide && !r.nav && r.read > 0.4; if (!ok) bad++;
        console.log(`${ok ? '✓' : '✗'} ${K} ${v}　照片 ${r.n}${r.flat ? `　壓扁 ${r.flat}` : ''}${r.over ? '　照片重疊' : ''}${r.title ? '　標題壓到照片' : ''}${r.nav ? '　標題被頁首蓋住' : ''}${r.wide ? '　超出畫面' : ''}${r.read > 0.4 ? '' : '　字看不清楚'}`);
        if (OUT) await p.screenshot({ path: `${OUT}/${file}_${v}.png` }); await s.evaluate((e) => e.remove());
      }
    }
    for (const [v, [x, y]] of Object.entries(rows)) { if (x !== y) bad++; console.log(`${x === y ? '✓' : '✗'} ${k} ${v}：兩區的設定項目一樣${x === y ? '' : `\n   ${x}\n   ${y}`}`); }
    await c.close();
  };
  const ip = devices['iPhone 13'];
  await Promise.all([one('iPhone', { ...ip, viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 }), one('iPhone橫拿', { ...ip, viewport: { width: 852, height: 393 }, deviceScaleFactor: 2 }), one('Mac', { viewport: { width: 1440, height: 900 } })]);
  await b.close(); process.exit(bad ? 1 : 0);
})();
