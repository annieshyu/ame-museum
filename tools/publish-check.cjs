// 檢查 Publish 狀態列：有沒發佈的修改要提示、沒有就不提示；已是最新時不重複發佈；文章 ⋯ 沒有重複的 Post
// 用法：BASE=網址 node tools/publish-check.cjs（假登入，GitHub 的呼叫全部換成假的，不會真的發佈）
const { chromium, devices } = require('playwright');
const { BASE: B } = require('./check-env.cjs');
let bad = 0;
const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? '✓' : '✗', n, x); };
(async () => {
  const b = await chromium.launch();
  await Promise.all([['Mac', { viewport: { width: 1440, height: 900 } }], ['iPhone', { ...devices['iPhone 13'] }]].map(async ([n, o]) => {
    const p = await (await b.newContext({ ...o, colorScheme: 'dark' })).newPage();
    p.setDefaultTimeout(9000);
    p.on('pageerror', (e) => ok(n + ' 沒有程式錯誤', false, e.message));
    const log = [];
    const gh = await require('./studio-mock-login.cjs')(p, log);
    let live = 'old', liveBuild = '1';
    await p.route('**/version.txt*', (r) => r.fulfill({ status: 200, body: r.request().url().includes('/preview/') ? `9\n${gh.head}` : `${liveBuild}\n${live}` })); // gh.head＝假 GitHub 的 main 最新版
    const text = () => p.locator('.ed-st span').textContent();
    const sent = () => log.filter((x) => x.includes('dispatches')).length;
    await p.goto(B, { waitUntil: 'load' }); await p.waitForTimeout(1500);
    await p.waitForFunction(() => document.querySelector('.ed-st span')?.textContent === 'Changes not published', null, { timeout: 6000 }).catch(() => {}); // 等它問完版本
    ok(n + ' 有修改沒發佈：有提示', (await text()) === 'Changes not published' && await p.locator('.ed-st .ed-dot.new').count() === 1, await text());
    if (n === 'iPhone') {
      ok('iPhone Studio 鈕也有藍點', await p.locator('.ed-mbar .ed-dot.new').count() === 1);
      await p.locator('.ed-mbar').click(); await p.waitForTimeout(600);
    }
    if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/pub_${n}.png` });
    // 真的按一次 Publish（假的）：發佈完提示要消失
    await p.locator('.ed-pub').click(); await p.locator('.ed-pub').click(); await p.waitForTimeout(800);
    ok(n + ' 按兩下有發佈', sent() === 1, await text());
    live = gh.head; liveBuild = '2';
    await p.waitForTimeout(8500);
    ok(n + ' 發佈完成', /Live site updated/.test(await text()), await text());
    await p.waitForTimeout(6800);
    ok(n + ' 發佈後提示消失', (await text()) === 'Up to date', await text());
    // 已經是最新：再按不會重複發佈
    await p.locator('.ed-pub').click(); await p.locator('.ed-pub').click(); await p.waitForTimeout(1200);
    ok(n + ' 已是最新：不重複發佈', sent() === 1 && (await text()) === 'Already up to date', await text());
    // 文章 ⋯：隱藏的文章只有 Show，沒有 Post；按了變 Hide
    const posts = await p.evaluate(() => JSON.parse(document.getElementById('ed-config').textContent).posts.filter((x) => x.draft && x.file).map((x) => [x.title, x.hall]));
    if (!posts.length) return console.log('－', n, '沒有隱藏的文章，略過 ⋯');
    for (const c of await p.locator('.ed-side button.car[aria-label="Expand"]').all().then((l) => l.map((_, i) => i).reverse())) await p.locator('.ed-side button.car').nth(c).click().catch(() => {}); // 全部展開
    await p.waitForTimeout(500);
    const row = p.locator('.ed-side .qrow', { hasText: posts[0][0] }).first();
    await row.hover(); await row.locator('.more').click(); await p.waitForTimeout(300);
    const items = await p.locator('.ed-ctx button').allTextContents();
    ok(n + ' ⋯ 只有 Show，沒有 Post', items.includes('Show') && !items.includes('Post'), items.join(' / '));
    await p.locator('.ed-ctx button', { hasText: 'Show' }).click(); await p.waitForTimeout(400);
    await row.hover(); await row.locator('.more').click(); await p.waitForTimeout(300);
    ok(n + ' 按 Show 後變成 Hide', (await p.locator('.ed-ctx button').allTextContents()).includes('Hide'));
  }));
  await b.close();
  console.log(bad ? `${bad} 項沒過` : '全部通過'); process.exit(bad ? 1 : 0);
})();
