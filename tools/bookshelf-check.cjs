// 書櫃檢查：書都在架上、沒有疊到、圖都有；篩選；點書抽出來、轉四面、關掉放回去；首頁入口點哪本就開哪本
// 用法：node tools/bookshelf-check.cjs   BASE=網址 可檢查真網址。書名、數量、精選都讀網頁上現在的資料，Ann 改書單也不用改這裡
const { chromium, devices } = require('playwright'), { BASE } = require('./check-env.cjs');
const ip = devices['iPhone 13'];
(async () => {
  const b = await chromium.launch();
  await Promise.all([['Mac', { viewport: { width: 1440, height: 900 } }], ['iPhone', { ...ip, viewport: { width: 393, height: 852 } }], ['iPhone 橫拿', { ...ip, viewport: { width: 852, height: 393 } }]].map(async ([who, o]) => {
    const say = (ok, t) => console.log(`${ok ? '✓' : '✗'} ${who} ${t}`), c = await b.newContext(o), p = await c.newPage(), tap = (l) => (o.hasTouch ? l.tap() : l.click());
    p.setDefaultTimeout(8000); p.on('pageerror', (e) => /ViewTransition|Transition was/.test(e.message) || say(false, '程式錯誤 ' + e.message));
    try {
      await p.goto(BASE + 'hall/bookshelf/', { waitUntil: 'load' }); await p.waitForSelector('.bks-wall .spine'); await p.waitForTimeout(800);
      const B = await p.evaluate(() => JSON.parse(document.querySelector('[data-books]').textContent));
      const r = await p.evaluate(async () => {
        const s = [...document.querySelectorAll('.bks-wall .spine')], q = s.map((e) => e.getBoundingClientRect()); await Promise.all(s.flatMap((e) => [...e.querySelectorAll('img')]).map((i) => i.decode().catch(() => 0)));
        return { n: s.length, lost: s.filter((e) => [...e.querySelectorAll('img')].some((i) => !i.naturalWidth)).map((e) => e.getAttribute('aria-label')), hit: q.filter((a, i) => q.some((z, j) => j > i && Math.min(a.right, z.right) - Math.max(a.left, z.left) > 1 && Math.min(a.bottom, z.bottom) - Math.max(a.top, z.top) > 1)).length, out: q.filter((a) => a.left < 0 || a.right > innerWidth).length, wide: document.documentElement.scrollWidth > innerWidth };
      });
      say(r.n === B.length && B.length > 0, `架上 ${r.n} 本，書單 ${B.length} 本`); say(!r.lost.length, `書背的圖都有${r.lost.length ? '，少 ' + r.lost.join('、') : ''}`); say(!r.hit && !r.out && !r.wide, `書沒有疊到（${r.hit}）、沒有超出畫面（${r.out}）`);
      // 篩選
      const want = { all: () => true, featured: (x) => !!x.featured, read: (x) => x.status === 'read', unread: (x) => x.status !== 'read' };
      for (const f of ['featured', 'read', 'unread', 'all']) { await tap(p.locator(`.bks-filter [data-f=${f}]`)); await p.waitForTimeout(150); const on = await p.evaluate(() => [...document.querySelectorAll('.spine:not(.off)')].map((e) => +e.dataset.i)), is = B.map((x, i) => (want[f](x) ? i : -1)).filter((i) => i >= 0); say(on.join() === is.join() && (await p.locator(`.bks-filter [data-f=${f}]`).getAttribute('aria-pressed')) === 'true', `篩選 ${f}：亮 ${on.length} 本，應該 ${is.length} 本`); }
      // 抽一本四面都有照片的：打開、四個面、拖、關
      const at = B.findIndex((x) => x.back), book = p.locator(`.spine[data-i="${at}"]`), open = () => p.locator('.bkv.open').count(), pose = () => p.locator('.bkv .box').evaluate((e) => getComputedStyle(e).transform), side = () => p.locator('.bkv .turn [aria-pressed=true]').textContent();
      const pull = async () => { await book.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await p.waitForTimeout(300); await tap(book); await p.waitForFunction(() => document.activeElement?.matches('.bkv .x')); };
      await pull(); say(await open() === 1 && (await p.locator('.bkv h2').textContent()).includes(B[at].title), `點書抽出來：${B[at].title}`);
      const seen = new Set([await pose()]), no = []; for (const v of ['Spine', 'Back', 'Pages', 'Front']) { await tap(p.locator('.bkv .turn button', { hasText: v })); await p.waitForTimeout(1900); if (await side() !== v) no.push(v); seen.add(await pose()); } say(!no.length && seen.size >= 4, `Front、Spine、Back、Pages 都轉得到${no.length ? '，不行：' + no : ''}（${seen.size} 種角度）`);
      const g = await p.locator('.bkv .grab').boundingBox(), a0 = await pose(), s = await c.newCDPSession(p), x = g.x + g.width / 2, y = g.y + g.height / 2; // 左右拖
      if (o.hasTouch) { const T = (type, x) => s.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); await T('touchStart', x); for (let i = 1; i <= 8; i++) await T('touchMove', x + i * 10); await T('touchEnd'); } else { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 80, y, { steps: 8 }); await p.mouse.up(); }
      await p.waitForTimeout(900); say(await pose() !== a0, '左右拖，書跟著轉');
      if (who === 'Mac') { const a = await pose(), z = await p.locator('.bkv .orb').boundingBox(); await p.mouse.click(z.x + z.width * .8, z.y + z.height / 2); await p.waitForTimeout(1900); say(await pose() !== a, '按立體球，書轉到隔壁一面'); }
      const gone = () => p.waitForFunction(() => !document.querySelector('.bkv.open') && !document.querySelector('.spine.out') && !document.querySelector('main').inert, null, { timeout: 4000 }).then(() => true, () => false);
      await tap(p.locator('.bkv .x')); say(await gone(), '✕：書放回去，頁面又能點'); await p.waitForTimeout(300); await pull(); if (o.hasTouch) await p.touchscreen.tap(4, 300); else await p.keyboard.press('Escape'); say(await gone(), o.hasTouch ? '點旁邊：書放回去' : 'Esc：書放回去');
      // 首頁入口
      await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(1200); const sec = p.locator('.section.allshelf'); await sec.evaluate((e) => e.scrollIntoView({ behavior: 'instant' })); await p.waitForTimeout(1200);
      const h = await p.evaluate(async () => { const i = [...document.querySelectorAll('.hb-book img')]; await Promise.all(i.map((x) => x.decode().catch(() => 0))); return { n: i.length, bad: i.filter((x) => !x.naturalWidth).length, lit: document.documentElement.classList.contains('shelf-lit') }; }); say(h.n > 0 && !h.bad && h.lit, `首頁入口：${h.n} 本封面都有圖、頁首換成木色`);
      const i = await p.evaluate(() => [...document.querySelectorAll('.hb-book')].findIndex((e) => { const q = e.getBoundingClientRect(), x = q.x + q.width / 2; return x > 0 && x < innerWidth; })), bk = p.locator('.hb-book').nth(i), id = +(await bk.getAttribute('href')).split('#book-')[1]; await tap(bk);
      await p.waitForURL(/hall\/bookshelf/); await p.waitForSelector('.bkv.open', { timeout: 8000 }); say((await p.locator('.bkv h2').textContent()).includes(B.find((x) => x.id === id).title), `首頁點 ${B.find((x) => x.id === id).title}：進書櫃、抽出同一本`);
      await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(800); await sec.evaluate((e) => e.scrollIntoView({ behavior: 'instant' })); await p.waitForTimeout(1000); await tap(p.locator('.allshelf .longgo')); await p.waitForURL(/hall\/bookshelf/); say(await p.locator('.bks-filter').count() === 1, '首頁箭頭：進書櫃');
    } catch (e) { say(false, '沒跑完：' + e.message.split('\n').slice(0, 3).join(' ')); }
    await c.close();
  }));
  await b.close();
})();
