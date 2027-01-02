// Studio 自動檢查（補 studio-effect-check 看不出來的）：自動播放、秒數、預覽、平滑捲動、上傳照片、重新整理後還在
// 用法跟 studio-effect-check 一樣：node tools/studio-motion-check.cjs [mac|iphone]   BASE=網址 可檢查真網址（假登入，不會存）
const { chromium, devices } = require('playwright'), { goPage } = require('./studio-pages.cjs');
const { BASE, PHOTO: JPG, has, DEMO } = require('./check-env.cjs'), PHONE = process.argv[2] === 'iphone';
const say = (ok, t) => console.log(`${ok ? '✓' : '✗'} ${t}`);
(async () => {
  const b = await chromium.launch();
  const ctx = () => b.newContext(PHONE ? { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } } : { viewport: { width: 1440, height: 900 } });
  const start = async (c, name, url = '') => {
    const p = await c.newPage(); p.setDefaultTimeout(7000); p.on('pageerror', (e) => say(false, `${name} 程式錯誤 ${e.message}`)); await require('./studio-mock-login.cjs')(p);
    await p.goto(BASE + url, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1500); if (name) await panel(p, name); return p;
  };
  const panel = async (p, name) => {
    if (await p.locator('.ed-back').isVisible().catch(() => false)) await goPage(p, []), await p.locator('.ed-back').click(); else if (PHONE) await p.locator('.ed-mbar').click();
    await p.waitForTimeout(500);
    if (name[0] === '@') await p.locator(`.ed-ptree li[data-file$="/${name.slice(1)}.json"] > .prow .nm`).first().click();
    else if (name === 'article') await p.locator('.ed-side .srow[data-key="allart"] .nm').click(); // 名稱會跟著下面改的 Articles group 變，用固定的代號找
    else await p.locator('.ed-side .srow .nm').filter({ hasText: new RegExp('^' + name + '$', 'i') }).first().click();
    await p.waitForTimeout(1200); await p.waitForSelector('.ed-pg:not([hidden]) .ed-row'); await p.waitForTimeout(1200);
  };
  const row = (p, l) => p.locator('.ed-pg:not([hidden]) .ed-row').filter({ has: p.locator('label', { hasText: new RegExp('^' + l + '$') }) }).first();
  const sw = async (p, l, on) => { const s = row(p, l).locator('.ed-sw'); if ((await s.getAttribute('aria-checked')) !== String(on)) await s.click(); };
  const range = (p, l, v) => row(p, l).locator('.ed-range').evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
  // 幾秒內換了幾次篇
  const turns = (p, ms) => p.evaluate((ms) => new Promise((r) => { let n = 0; const f = () => n++; document.addEventListener('wheel-select', f); setTimeout(() => { document.removeEventListener('wheel-select', f); r(n); }, ms); }), ms);
  // 幾毫秒內往上換了幾篇：走的距離 ÷ 一張卡片的高度（接回開頭那一下跳很遠，不算）
  const railMove = (p, ms) => p.evaluate(async (ms) => {
    const e = [...document.querySelectorAll('.section.allart .aa-win')].find((x) => x.offsetParent), [a, b] = e.querySelectorAll('.ccard:not([hidden])'), pitch = b.offsetTop - a.offsetTop || a.offsetHeight;
    let last = e.scrollTop, sum = 0; const t = performance.now(); while (performance.now() - t < ms) { await new Promise((r) => requestAnimationFrame(r)); const d = Math.abs(e.scrollTop - last); last = e.scrollTop; if (d < pitch * 0.9) sum += d; } return Math.round(sum / pitch * 10) / 10;
  }, ms);
  const upload = async (p, l, check, what) => { const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 5000 }), row(p, l).locator('.ed-thumb').click()]); await fc.setFiles(JPG); let ok = false; for (let i = 0; i < 20 && !ok; i++) { await p.waitForTimeout(250); ok = await p.evaluate(check).catch(() => false); } say(ok, what); };
  const jobs = [
    async () => { const p = await start(await ctx(), "What's new!"); await sw(p, 'Autoplay', true); await range(p, 'Speed', 1); await p.waitForTimeout(800); const fast = await turns(p, 6000); await range(p, 'Speed', 6); await p.waitForTimeout(800); const slow = await turns(p, 6500); await sw(p, 'Autoplay', false); await p.waitForTimeout(1200); const off = await turns(p, 4000); say(fast >= 4 && slow >= 1 && slow <= 2 && off === 0, `What's new! Autoplay／Speed：1 秒→6 秒內換 ${fast} 次；6 秒→6.5 秒內換 ${slow} 次；關掉→${off} 次`); },
    async () => { const p = await start(await ctx(), 'article'); await sw(p, 'Autoplay', true); await range(p, 'Speed', 1); await p.waitForTimeout(1000); const fast = await railMove(p, 7000); await range(p, 'Speed', 6); await p.waitForTimeout(1500); const slow = await railMove(p, 7000); await sw(p, 'Autoplay', false); await p.waitForTimeout(1500); const off = await railMove(p, 4000); say(fast >= 3 && slow > 0 && slow <= 2.1 && off === 0, `All articles Autoplay／Speed：7 秒內換的篇數，1 秒→${fast}、6 秒→${slow}、關掉→${off}`); },
    async () => { const p = await start(await ctx(), 'General'); const go = async (on) => { await sw(p, 'Preview', on); await p.waitForTimeout(400); const u = p.url(); await p.evaluate(() => { const a = [...document.querySelectorAll('.section a[href*="/posts/"]')].find((x) => x.offsetParent && x.getBoundingClientRect().width > 100); a.click(); }); await p.waitForTimeout(1800); return (await p.evaluate(() => document.documentElement.classList.contains('peek-open'))) ? 'peek' : p.url() !== u ? 'page' : 'none'; }; const a = await go(true); await p.keyboard.press('Escape'); await p.waitForTimeout(900); if (a === 'peek' && await p.evaluate(() => document.documentElement.classList.contains('peek-open'))) await p.goBack(); await p.waitForTimeout(600); if (!(await p.locator('.ed-dbody .ed-row').count())) await panel(p, 'General'); const c = await go(false); say(a === 'peek' && c === 'page', `Preview：開→${a}；關→${c}`); },
    !PHONE && (async () => { const p = await start(await ctx(), 'General', 'hall/article/'); const wheel = async () => { await p.evaluate(() => { document.documentElement.classList.remove('snap'); scrollTo({ top: 0, behavior: 'instant' }); }); await p.waitForTimeout(400); await p.mouse.move(600, 400); await p.evaluate(() => { window.__ys = []; const t = performance.now(), f = () => { const y = Math.round(scrollY); if (y !== window.__ys.at(-1)) window.__ys.push(y); if (performance.now() - t < 1500) requestAnimationFrame(f); }; f(); }); await p.mouse.wheel(0, 400); await p.waitForTimeout(1600); return p.evaluate(() => [window.__ys.length - 1, window.__ys.at(-1)]); }; /* [分幾步捲到, 最後的位置]；不看時間點，電腦慢也準 */ await sw(p, 'Smooth scroll', true); const on = await wheel(); await sw(p, 'Smooth scroll', false); const off = await wheel(); say(on[0] >= 5 && on[1] > 300 && off[0] <= 2 && off[1] > 300, `Smooth scroll：開→分 ${on[0]} 步捲到 ${on[1]}；關→${off[0]} 步到 ${off[1]}`); }),
    async () => { const p = await start(await ctx(), 'Cover'); await row(p, 'Type').getByText('Photo').click(); await p.waitForTimeout(600); await upload(p, 'Photo', () => { const i = document.querySelector('.hero-img'); return /^(blob|data):/.test(i.currentSrc || i.src) && i.offsetParent && i.naturalWidth > 0; }, 'Cover 照片：選了馬上換'); },
    async () => { const p = await start(await ctx(), 'Footer'); await upload(p, 'Photo', () => /blob:|data:/.test(getComputedStyle(document.querySelector('.footer')).backgroundImage), 'Footer 照片：選了馬上換'); },
    async () => { const p = await start(await ctx(), 'General'); await upload(p, 'Favicon', () => /^(blob|data):/.test(document.querySelector('link[rel=icon]').href), 'Favicon：選了馬上換（分頁上的小圖）'); },
    // 重新整理後還在（網站還沒重建好的那一分鐘）
    async () => {
      const p = await start(await ctx(), 'Header'); const pick = async (l, v, op) => { await row(p, l).click(); await p.locator('.ed-picker .ed-hex').fill(v); await p.locator('.ed-picker .ed-hex').press('Enter'); if (op) await p.locator('.ed-picker .ed-range').evaluate((e, n) => { e.value = n; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, op); await p.locator('.ed-picker .ed-done').click(); };
      await range(p, 'Height', 130); await row(p, 'Articles group').locator('input').fill('words'); await row(p, 'Articles group').locator('input').blur();
      await panel(p, 'Cover'); await row(p, 'Title layout').getByText('Centered').click(); await pick('Title color', '#ff00aa', 50);
      await panel(p, "What's new!"); await row(p, 'View').getByText('Grid').click(); await panel(p, 'article'); await pick('Color', '#335577');
      await panel(p, 'Footer'); await range(p, 'Size', 140); await panel(p, 'General'); await goPage(p, ['Date format']); await p.locator('.ed-pg:not([hidden]) .ed-opt').nth(1).click();
      for (let i = 0; i < 3 && await p.locator('.ed-back').isVisible(); i++) { await p.locator('.ed-back').click(); await p.waitForTimeout(500); } /* iPhone 要退回 Studio 的第一頁 */ await p.locator('.ed-side .shopen').click(); await p.locator('.ed-ftr[data-file$="/article.json"] [data-place=Home]').click(); await p.waitForTimeout(3500);
      await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(2500);
      const r = await p.evaluate(() => ({ height: /77px|62px|57px/.test(document.getElementById('ed-look').textContent), group: [...document.querySelectorAll('[data-group=article]')].every((x) => x.textContent === 'words'), layout: document.querySelector('.hero').dataset.layout === 'center', title: document.querySelector('.hero').style.getPropertyValue('--hero-text'), view: document.querySelector('[data-sec=latest]').dataset.view, aa: document.querySelector('.section.allart').style.getPropertyValue('--aa-bg'), size: document.querySelector('.footer').style.getPropertyValue('--footer-size'), strip: document.querySelector('[data-sec=s-article]').classList.contains('ed-off') }));
      say(r.height && r.group && r.layout && r.title === '#ff00aa80' && r.view === 'grid' && r.aa === '#335577' && r.size === '1.4' && r.strip, '重新整理後還在：' + JSON.stringify(r));
    },
  ].filter(Boolean);
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) { const j = jobs.shift(); await j().catch((e) => say(false, '中斷 ' + e.message.split('\n').slice(0, 3).join(' ').slice(0, 300))); } }));
  await b.close();
})();
