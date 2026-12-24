// Studio 檢查（iPhone）：往下滑會關、滑不夠彈回去、不該關的不會關、改的設定還在
// 用法：node tools/studio-swipe-check.cjs [截圖資料夾]   BASE=網址 可檢查真網址（假登入，不會存）
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8765/preview/', OUT = process.argv[2];
let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${t}`); };
(async () => {
  const b = await chromium.launch();
  const open = async (vp = { width: 390, height: 844 }, login = true) => {
    const c = await b.newContext({ ...devices['iPhone 13'], viewport: vp }), p = await c.newPage(), s = await c.newCDPSession(p); p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => say(false, '程式錯誤 ' + e.message)); if (login) await require('./studio-mock-login.cjs')(p);
    await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(1500);
    const T = (type, x, y, timestamp) => s.send('Input.dispatchTouchEvent', { type, ...(timestamp ? { timestamp } : {}), touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    // 手指從 (x,y) 滑 dy；ms＝花多久；hold＝先按住多久；mid＝放開前做什麼
    const swipe = async (x, y, dy, { ms = 250, dx = 0, hold = 0, rest = 0, mid } = {}) => {
      if (ms < 100) { const t = Date.now() / 1000; T('touchStart', x, y, t); for (let i = 1; i <= 4; i++) T('touchMove', x, y + dy * i / 4, t + ms * i / 4000); await T('touchEnd', 0, 0, t + (ms + 8) / 1000); await p.waitForTimeout(700); return; } // 快速撥
      const n = 12; await T('touchStart', x, y); if (hold) await p.waitForTimeout(hold);
      for (let i = 1; i <= n; i++) { await T('touchMove', x + dx * i / n, y + dy * i / n); await p.waitForTimeout(ms / n); }
      if (rest) await p.waitForTimeout(rest); if (mid) await mid(); await T('touchEnd'); await p.waitForTimeout(600);
    };
    const mid = async (sel, n = 0) => { const r = await p.locator(sel).nth(n).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
    const list = async () => { await p.locator('.ed-mbar').click(); await p.waitForTimeout(500); };
    const panel = async (name) => { await list(); await p.locator('.ed-side .srow .nm').filter({ hasText: new RegExp('^' + name + '$') }).first().click(); await p.waitForSelector('.ed-pg:not([hidden]) .ed-row'); await p.waitForTimeout(700); };
    const st = () => p.evaluate(() => { const c = document.documentElement.classList, e = document.querySelector('.ed-drawer'); return { list: c.contains('ed-sheet-open'), panel: !!e, tall: !!e?.classList.contains('tall'), top: Math.round(e?.getBoundingClientRect().top ?? 0), bar: !!document.querySelector('.ed-mbar')?.offsetParent || getComputedStyle(document.querySelector('.ed-mbar')).display !== 'none' }; });
    return { p, c, swipe, mid, list, panel, st };
  };
  const shut = (x) => !x.list && !x.panel && x.bar;
  const jobs = [
    async () => { // 目錄
      const { p, swipe, mid, list, st, c } = await open(); await list(); const [x, y] = await mid('.ed-shead b');
      let deep; await swipe(x, y, 90, { rest: 200, mid: async () => { deep = await p.evaluate(() => Math.round(new DOMMatrix(getComputedStyle(document.querySelector('.ed-side')).transform).m42)); } }); say(deep > 60 && (await st()).list, `目錄：跟著手指走（${deep}px）、滑不夠彈回去`);
      await swipe(x, y, 420); say(shut(await st()), '目錄：從標題往下滑，關掉'); await list(); await swipe(...await mid('.ed-side .srow', 2), 420); say(shut(await st()), '目錄：從清單上往下滑，關掉');
      await list(); await swipe(x, y, 110, { ms: 60 }); say(shut(await st()), '目錄：快速撥一下，關掉');
      await list(); await p.evaluate(() => document.querySelectorAll('.ed-ptree .car').forEach((e) => e.click())); await p.waitForTimeout(500); const room = await p.evaluate(() => { const e = document.querySelector('.ed-sbody'); e.scrollTop = 80; return e.scrollTop; });
      if (room) { await swipe(195, 500, 60, { ms: 300 }); say((await st()).list, `目錄：捲到一半往下滑，不會關（捲了 ${room}）`); await p.evaluate(() => { document.querySelector('.ed-sbody').scrollTop = 0; }); } else console.log('○ 目錄不夠長，捲動沒試到');
      const o = () => p.evaluate(() => [...document.querySelectorAll('.ed-ptree > li, .ed-ptree > ul > li')].map((e) => e.dataset.file).join()); const o0 = await o(); const h = p.locator('.ed-ptree .hdl'); if (await h.count()) { const r = await h.first().boundingBox(); await swipe(r.x + r.width / 2, r.y + r.height / 2, 60, { hold: 400, ms: 500 }); say((await st()).list, `目錄：拖 ≡ 不會關（順序${o0 !== await o() ? '有變' : '沒變'}）`); }
      await p.locator('.ed-sclose').click(); await p.waitForTimeout(500); say(shut(await st()), '目錄：✕ 關掉'); await c.close();
    },
    async () => { // 面板：三個起點、彈回、放大
      const { p, swipe, mid, panel, st, c } = await open(); await panel('Cover'); if (OUT) await p.screenshot({ path: `${OUT}/cover.png` });
      const [x, y] = await mid('.ed-dhead b'); const t0 = (await st()).top; await swipe(x, y, 70, { rest: 200, mid: async () => { say((await st()).top - t0 > 45, 'Cover：跟著手指走'); if (OUT) await p.screenshot({ path: `${OUT}/drag.png` }); } }); let s = await st(); say(s.panel && s.top === t0, 'Cover：滑不夠彈回去');
      await swipe(x, y, 300); say(shut(await st()), 'Cover：從標題往下滑，關掉'); say(!(await p.evaluate(() => document.documentElement.classList.contains('ed-cover'))), 'Cover：關掉後封面回到原本大小');
      await panel('Cover'); await swipe(...await mid('.ed-dbody .ed-row label:visible', 1), 300); say(shut(await st()), 'Cover：從設定列往下滑，關掉');
      await panel('Cover'); const sw = await p.locator('.ed-dbody [role=radio]').nth(1).getAttribute('aria-checked'); await swipe(...await mid('.ed-dbody [role=radio]', 1), 60, { rest: 200 }); s = await st(); say(s.panel && (await p.locator('.ed-dbody [role=radio]').nth(1).getAttribute('aria-checked')) === sw, 'Cover：從選項上滑，不會誤按到');
      const g = await mid('.ed-panel > .ed-grab'); await swipe(...g, -300); s = await st(); say(s.tall, 'Cover：小橫條往上拉，放大'); await swipe(195, s.top + 10, 150, { ms: 500, rest: 200 }); s = await st(); say(s.panel && !s.tall, 'Cover：放大時滑一小段，縮回一半');
      await swipe(...await mid('.ed-panel > .ed-grab'), -300); if (!(await st()).tall) say(false, 'Cover：第二次放大'); await swipe(195, (await st()).top + 10, 600); say(shut(await st()), 'Cover：放大時滑到底，關掉');
      await panel('Cover'); await p.locator('.ed-dhead .ed-close').click(); await p.waitForTimeout(400); say(shut(await st()), 'Cover：✕ 關掉'); await panel('Cover'); await p.locator('.ed-back').click(); await p.waitForTimeout(500); s = await st(); say(s.list && !s.panel, 'Cover：‹ Studio 還是回目錄'); await c.close();
    },
    async () => { // 不能誤關；改的還在
      const { p, swipe, mid, panel, st, c } = await open(); await panel('Footer'); const into = (l) => p.locator(l).first().evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await p.locator('.ed-dbody').evaluate((e) => { e.scrollTop = 200; }); await swipe(195, 600, 60, { ms: 300 }); say((await st()).panel, 'Footer：捲到一半往下滑，不會關'); await p.locator('.ed-dbody').evaluate((e) => { e.scrollTop = 0; });
      await into('.ed-dbody .ed-range'); const v0 = await p.locator('.ed-dbody .ed-range').first().inputValue(); const [rx, ry] = await mid('.ed-dbody .ed-range'); await swipe(rx, ry, 25, { dx: 120, ms: 400 }); const v1 = await p.locator('.ed-dbody .ed-range').first().inputValue(); say((await st()).panel, `Footer：拖滑桿不會關（${v0}→${v1}）`); await p.locator('.ed-dbody').evaluate((e) => { e.scrollTop = 0; }); await swipe(...await mid('.ed-dbody .ed-range'), 40, { ms: 300 }); say((await st()).panel, 'Footer：在滑桿上往下滑不會關');
      await p.locator('.ed-dhead .ed-close').click(); await panel('Cover'); await p.locator('.ed-dbody .ed-row', { hasText: 'Title color' }).click(); await p.waitForTimeout(500); await into('.ed-picker'); const box = await p.evaluate(() => { const e = [...document.querySelectorAll('.ed-picker *')].find((x) => getComputedStyle(x).touchAction === 'none'); const r = e.getBoundingClientRect(); return [r.x + 40, r.y + 10]; }); await swipe(...box, 90); say((await st()).panel, '選色盤：往下拖不會關');
      await p.locator('.ed-dhead .ed-close').click(); await panel('Cover'); const i = p.locator('.ed-dbody .ed-input').first(); await i.scrollIntoViewIfNeeded(); await i.click(); await i.fill('swipe test'); await p.locator('.ed-dbody').evaluate((e) => { e.scrollTop = 0; }); await swipe(...await mid('.ed-dhead b'), 300); say(shut(await st()), 'Subtitle：打字到一半往下滑，關掉');
      await panel('Cover'); say((await p.locator('.ed-dbody .ed-input').first().inputValue()) === 'swipe test', 'Subtitle：再打開，剛打的字還在'); await c.close();
    },
    async () => { // 每一個面板都能滑掉
      const { p, swipe, mid, panel, list, st, c } = await open(); const ok = [], no = [];
      for (const n of ['Header', "What's new!", 'All articles', 'Footer', 'General']) { await panel(n); await swipe(...await mid('.ed-dhead b'), 300); (shut(await st()) ? ok : no).push(n); }
      for (const k of [0, 1, 2, 3]) { await list(); const r = p.locator('.ed-ptree > li > .prow .nm, .ed-ptree > ul > li > .prow .nm').nth(k); const n = await r.textContent().catch(() => ''); if (!n) { await p.locator('.ed-sclose').click(); continue; } await r.click(); await p.waitForTimeout(3500); await p.waitForSelector('.ed-pg:not([hidden]) .ed-row'); await swipe(...await mid('.ed-dhead b'), 300); (shut(await st()) ? ok : no).push(n); }
      say(!no.length && ok.length >= 9, `每個面板都能滑掉：${ok.join('、')}${no.length ? '｜不行：' + no.join('、') : ''}`); await c.close();
    },
    async () => { // 橫拿、登入卡
      const { swipe, mid, panel, st, c } = await open({ width: 844, height: 390 }); await panel('Cover'); await swipe(...await mid('.ed-dhead b'), 150); say(shut(await st()), 'iPhone 橫拿：往下滑，關掉'); await c.close();
      const q = await open(undefined, false); await q.list(); await q.p.locator('.ed-side .srow .nm').filter({ hasText: /^Cover$/ }).first().click(); await q.p.waitForSelector('.ed-sheet'); await q.p.waitForTimeout(500); if (OUT) await q.p.screenshot({ path: `${OUT}/login.png` }); await q.swipe(...await q.mid('.ed-sheet h3'), 350); say(!(await q.p.locator('.ed-sheet').count()), '登入卡：往下滑，關掉'); await q.c.close();
    },
  ];
  await Promise.all(jobs.map((j) => j().catch((e) => say(false, '中斷 ' + e.message.split('\n').slice(0, 3).join(' ')))));
  await b.close(); process.exit(bad ? 1 : 0);
})();
