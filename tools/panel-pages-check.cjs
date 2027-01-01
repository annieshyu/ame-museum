// Studio 面板的下一頁（›）檢查：進出、名稱、捲動位置、打到一半的字、右邊的灰字、往下滑關閉、重畫後還在同一頁、排版（對齊、沒有換行）
// 用法：node tools/panel-pages-check.cjs [截圖資料夾]   BASE=網址 可檢查真網址（假登入，不會存）
const { chromium, devices } = require('playwright'), { goPage, path, walk } = require('./studio-pages.cjs');
const BASE = process.env.BASE || 'http://localhost:8765/preview/', OUT = process.argv[2];
let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${t}`); };
const PG = '.ed-pg:not([hidden])';
// 一頁的排版：每一列左右都離邊 16、沒有換行、沒有超出卡片
const LAYOUT = () => { const P = document.querySelector('.ed-panel').getBoundingClientRect(), out = [];
  for (const e of document.querySelectorAll('.ed-pg:not([hidden]) .ed-row')) { if (!e.offsetParent || e.closest('.ed-picker')) continue;
    const q = e.getBoundingClientRect(), n = e.textContent.trim().slice(0, 18);
    if (Math.abs(q.left - P.left - 16) > 1 || Math.abs(P.right - q.right - 16) > 1) out.push(n + ' 沒對齊');
    if (e.matches(':not(.col):not(.ed-sliderrow)') && q.height > 66) out.push(n + ' 換行');
    for (const c of e.children) { const z = c.getBoundingClientRect(); if (z.width && (z.right > q.right - 15 || z.left < q.left + 15)) out.push(n + ' 超出'); } }
  return out; };
(async () => {
  const b = await chromium.launch();
  const open = async (phone, name) => {
    const c = await b.newContext({ ...(phone ? { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } } : { viewport: { width: 1440, height: 900 } }) }), p = await c.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => say(false, '程式錯誤 ' + e.message)); await require('./studio-mock-login.cjs')(p); await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(1500);
    await into(p, phone, name); return p;
  };
  const into = async (p, phone, name) => { if (phone) { await p.locator('.ed-mbar').click(); await p.waitForTimeout(500); } await (typeof name === 'number' ? p.locator('.ed-ptree .prow .nm').nth(name) : p.locator('.ed-side .srow .nm').filter({ hasText: new RegExp(`^${name}$`) }).first()).click(); await p.waitForTimeout(2200); await p.waitForSelector(PG + ' .ed-row'); };
  const head = (p) => p.evaluate(() => [document.querySelector('.ed-back').textContent, document.querySelector('.ed-dhead b').textContent].join('｜'));
  const val = (p, k) => p.locator(`${PG} .ed-nav[data-page="${k}"] .ed-val`).textContent();
  const jobs = [];
  for (const phone of [true, false]) {
    const W = phone ? 'iPhone' : 'Mac';
    jobs.push(async () => {
      const p = await open(phone, 1), h0 = await head(p), name = h0.split('｜')[1];
      const y = await p.evaluate(() => { const e = document.querySelector('.ed-dbody'); e.scrollTop = 9999; return e.scrollTop; });
      await p.locator(`${PG} .ed-nav[data-page="look:hallName"]`).click(); await p.waitForTimeout(400); say((await head(p)) === `‹ ${name}｜Name`, `${W} 進下一頁：${await head(p)}`);
      await p.locator(`${PG} .ed-nav[data-page="Font"]`).click(); await p.waitForTimeout(400); say((await head(p)) === '‹ Name｜Font', `${W} 再下一頁：${await head(p)}`);
      await p.locator(`${PG} .ed-opt`, { hasText: 'Sora' }).click(); await p.locator('.ed-back').click(); await p.waitForTimeout(400); say((await val(p, 'Font')) === 'Sora', `${W} 選了字型，回上一頁灰字跟著換：${await val(p, 'Font')}`);
      await p.locator('.ed-back').click(); await p.waitForTimeout(400); const y1 = await p.evaluate(() => document.querySelector('.ed-dbody').scrollTop); say((await head(p)) === h0 && Math.abs(y1 - y) < 2, `${W} ‹ 回到最外層、原本的位置（${y} → ${y1}）`);
      await goPage(p, ['text:Intro']); await p.locator(`${PG} textarea`).fill('page test'); await p.locator('.ed-back').click(); await p.waitForTimeout(500);
      say((await val(p, 'text:Intro')) === 'page test' && await p.locator(`${PG} .ed-nav[data-page="look:hallIntro"]`).isVisible(), `${W} Intro 打完字按 ‹：灰字換了，Style 出現 Intro`);
      await goPage(p, ['hall:featured']); await p.locator(`${PG} .ed-sw`).first().click(); await p.waitForTimeout(300); const n = await p.locator(`${PG} .ed-row:visible`).count(); await p.locator('.ed-back').click(); await p.waitForTimeout(300); say(n === 1 && (await val(p, 'hall:featured')) === 'Off', `${W} Featured 關掉：只剩開關（${n} 列），外面寫 ${await val(p, 'hall:featured')}`);
      await goPage(p, ['Show in']); const o = p.locator(`${PG} .ed-opt`, { hasText: 'Footer' }); await o.click(); await p.locator('.ed-back').click(); await p.waitForTimeout(300); say(/^4 places$/.test(await val(p, 'Show in')), `${W} Show in 拿掉一個：${await val(p, 'Show in')}`);
      await p.waitForTimeout(3500); await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(1500); await into(p, phone, 1); say((await val(p, 'text:Intro')) === 'page test' && (await val(p, 'Show in')) === '4 places' && (await val(p, 'hall:featured')) === 'Off', `${W} 重新整理後，剛改的都還在（${await val(p, 'text:Intro')}｜${await val(p, 'Show in')}｜${await val(p, 'hall:featured')}）`);
      await goPage(p, ['Show in']); await p.locator('body').press('Escape'); await p.waitForTimeout(300); const one = (await path(p)).length === 0; await p.locator('body').press('Escape'); await p.waitForTimeout(400); say(one && !(await p.locator('.ed-dbody').count()), `${W} Esc：先回上一頁，再關掉`);
      await p.context().close();
    });
    jobs.push(async () => { // 重畫時留在同一頁：What's new! 至少要一個資料夾
      const p = await open(phone, 1); await goPage(p, ['Show in']); await p.locator(`${PG} .ed-opt`, { hasText: "What's new!" }).click(); await p.locator('.ed-back').click(); await p.locator('.ed-back').click(); await p.waitForTimeout(500); if (phone && await p.locator('.ed-sclose').isVisible()) await p.locator('.ed-sclose').click();
      await into(p, phone, 2); await goPage(p, ['Show in']); const o = p.locator(`${PG} .ed-opt`, { hasText: "What's new!" }); await o.click(); await p.waitForTimeout(900); say((await path(p)).join() === 'Show in' && (await o.getAttribute('aria-checked')) === 'true', `${W} 最後一個資料夾不能拿掉：留在 Show in，✓ 還在（${(await path(p)).join()}、${await o.getAttribute('aria-checked')}、${await p.locator('.ed-toast').textContent().catch(() => '沒有提示')}）`);
      if (phone) { const s = await p.context().newCDPSession(p), T = (type, y) => s.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 195, y }] }), r = await p.locator('.ed-dhead b').boundingBox(); await T('touchStart', r.y + 8); for (let i = 1; i <= 12; i++) { await T('touchMove', r.y + 8 + i * 27); await p.waitForTimeout(20); } await T('touchEnd'); await p.waitForTimeout(700); say(!(await p.locator('.ed-dbody').count()), 'iPhone 在下一頁往下滑：關掉 Studio'); }
      await p.context().close();
    });
    for (const n of ['Header', 'Cover', "What's new!", 'All articles', 'All photography', 'Footer', 'General', 0, 1, 2, 3]) jobs.push(async () => {
      const p = await open(phone, n), no = []; let k = 0; await walk(p, async (at) => { k++; await p.waitForFunction(() => !document.querySelector('.ed-panel').getAnimations({ subtree: true }).some((a) => a.playState === 'running')); const r = await p.evaluate(LAYOUT); if (r.length) no.push([...at, r.join('、')].join(' › ')); if (OUT) await p.screenshot({ path: `${OUT}/${W}_${n}_${at.join('_').replace(/[^\w]+/g, '-')}.png` }); });
      say(!no.length, `${W} ${typeof n === 'number' ? '第 ' + (n + 1) + ' 個資料夾' : n}：${k} 頁排版都對齊${no.length ? '　' + no.join('；') : ''}`); await p.context().close();
    });
  }
  if (process.env.ONLY) { const k = process.env.ONLY.split(',').map(Number); jobs.splice(0, jobs.length, ...k.map((i) => jobs[i])); } // 只跑第幾項
  await Promise.all([0, 1, 2, 3].map(async () => { let j; while ((j = jobs.shift())) await j().catch((e) => say(false, '中斷 ' + e.message.split('\n').slice(0, 3).join(' '))); }));
  await b.close(); process.exit(bad ? 1 : 0);
})();
