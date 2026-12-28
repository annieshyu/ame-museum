// Save 鍵檢查：側欄、設定面板最下面都有；改了變藍、按了馬上存、存好變 Saved、沒存到變紅再按會存；不按也會自動存。用法：BASE=網址 node tools/save-button-check.cjs
const hub = require('./studio-mock-hub.cjs'), { chromium, devices } = require('playwright');
const B = process.env.BASE || 'http://127.0.0.1:8765/ame-museum/preview/', SHOT = process.env.SHOT; // SHOT=資料夾：順便截圖
const HOME = 'src/data/home.json', wait = (ms) => new Promise((k) => setTimeout(k, ms));
(async () => {
  const b = await chromium.launch(); let bad = 0;
  await Promise.all([false, true].map(async (phone) => {
    const who = phone ? 'iPhone' : 'Mac', ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? '✓' : '✗', who, n, v ? '' : x); };
    const S = hub(), c = await b.newContext(phone ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await c.addInitScript(() => localStorage.setItem('ame-token', 'x')); await c.route('https://api.github.com/**', S.route);
    const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => ok('程式錯誤', false, e.message));
    const btn = () => p.locator('.ed-save button:visible'), text = () => btn().innerText(), tap = (l) => (phone ? l.tap() : l.click());
    const is = async (t, ms = 5000) => { const e = Date.now() + ms; while (Date.now() < e) { if ((await text().catch(() => '')) === t) return true; await wait(30); } return false; };
    const shot = (n) => SHOT && p.screenshot({ path: `${SHOT}/${who} ${n}.png` });
    const dim = (v) => p.locator('.ed-dbody [aria-label="Title size"], .ed-dbody [aria-label="Dim"]').first().evaluate((e, v) => { e.value = v; for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); }, v);
    try {
      await p.goto(B); await wait(1500); if (phone) { await tap(p.locator('.ed-mbar')); await wait(700); }
      ok('側欄有一顆，沒改時是 Saved', await btn().count() === 1 && await is('Saved')); await shot('side');
      const box = await btn().boundingBox(), vh = p.viewportSize().height; ok('在最下面、按得到', box.height >= 44 && box.y + box.height <= vh && vh - box.y - box.height < 40, JSON.stringify(box));
      // 刪資料夾有 Undo 等著：按 Save 就馬上存
      const r = p.locator('.ed-ptree .prow', { has: p.locator('.nm', { hasText: /^dear diary$/ }) }).first();
      await tap(r.locator('.more')); await tap(p.locator('.ed-ctx button', { hasText: /^Delete$/ })); ok('刪除後變 Save', await is('Save')); await shot('side changed');
      ok('Undo 看得到、按得到', await p.locator('.ed-undo').evaluate((e) => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }));
      await tap(btn()); ok('按了就存好', await is('Saved') && S.log.length === 1, String(S.log));
      // 設定面板
      await tap(p.locator('.srow[data-key="hero"]')); await p.locator('.ed-dbody .ed-row').first().waitFor(); await wait(700);
      ok('面板開著時只有一顆', await btn().count() === 1); 
      const seg = (n) => p.locator('.ed-dbody').getByText(n, { exact: true }).first();
      const last = await p.evaluate(() => { const e = document.querySelector('.ed-dbody'); e.scrollTop = 1e5; const rows = [...e.querySelectorAll('.ed-row')].filter((x) => x.offsetParent), a = rows.at(-1).getBoundingClientRect(), s = document.querySelector('.ed-drawer .ed-save').getBoundingClientRect(); e.scrollTop = 0; return a.bottom <= s.top; }); ok('最後一項不會被 Save 蓋住', last);
      let n = S.log.length; const other = JSON.stringify(S.json(HOME).hero);
      await tap(seg('Centered')); ok('改了變 Save', await is('Save')); await shot('panel changed');
      await tap(btn()); ok('按了：Saving…', await is('Saving…', 800)); ok('存好：Saved', await is('Saved') && S.log.length === n + 1 && JSON.stringify(S.json(HOME).hero) !== other, String(S.log)); await shot('panel saved');
      n = S.log.length; await tap(seg('Left large')); ok('不按也會自動存', await is('Saving…') && await is('Saved') && S.log.length === n + 1);
      S.fail = 500; await tap(seg('Centered')); await tap(btn()); ok('沒存到：變紅、寫明', await is('Not saved. Tap to retry', 15000), await text()); await shot('panel failed');
      S.fail = 0; await tap(btn()); ok('再按一次就存好', await is('Saved'), await text());
      // 打字打到一半直接按 Save
      if (phone) { await tap(p.locator('.ed-drawer .ed-back')); await wait(700); } await tap(p.locator('.srow[data-key="sec:latest"]')); const i = p.locator('.ed-dbody input.ed-input:visible').first(); await i.waitFor(); await wait(500);
      await i.fill('typing'); ok('打字中就變 Save', await is('Save')); await tap(btn()); ok('打到一半按 Save：字有存到', await is('Saved') && S.json(HOME).latest.title === 'typing', S.json(HOME).latest.title);
      await p.reload(); await wait(1500); ok('重新整理後還在', await p.evaluate(() => document.querySelector('[data-ed$="home.json#latest.title"]').textContent === 'typing'));
    } catch (e) { ok('沒跑完', false, e.message.split('\n').slice(0, 4).join(' ')); }
    await c.close();
  }));
  await b.close(); console.log(bad ? `✗ ${bad} 項沒過` : '✓ 全部通過'); process.exitCode = bad ? 1 : 0;
})();
