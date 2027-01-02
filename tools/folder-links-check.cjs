// 選單、頁尾的資料夾連結檢查：封面、頁首、頁尾、搜尋一致；文章刪光、隱藏後資料夾還在；資料夾 Hide、Show 三個地方一起變。用法：BASE=網址 node tools/folder-links-check.cjs
const hub = require('./studio-mock-hub.cjs'), { chromium, devices } = require('playwright');
const { BASE: B } = require('./check-env.cjs');
(async () => {
  const b = await chromium.launch(); let bad = 0;
  // 首頁各區（Site › Home）：沒有內容也出現；每一區 ⋯ 的 Hide、Show、Rename 都有用，重新整理後還在（Ann 1/2）
  const inside = async (phone) => {
    const who = phone ? 'iPhone' : 'Mac', ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? '✓' : '✗', who, 'Home', n, v ? '' : x); };
    const S = hub(), c = await b.newContext(phone ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 } });
    await c.addInitScript(() => localStorage.setItem('ame-token', 'x')); await c.route('https://api.github.com/**', S.route);
    const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => ok('程式錯誤', false, e.message));
    const load = async () => { await p.goto(B); await p.waitForTimeout(2200); if (phone) { await p.locator('.ed-mbar').tap(); await p.waitForTimeout(700); } };
    const tap = (l) => (phone ? l.tap() : l.click());
    const P = { 'sec:latest': '.sec-latest', allart: '.section.allart', allphoto: '.section.allphoto', shelf: '.section.allshelf' };
    const see = () => p.evaluate((P) => Object.fromEntries(Object.entries(P).map(([k, q]) => { const s = document.querySelector(q), r = document.querySelector(`.ed-side .srow[data-key="${k}"]`); return [k, { h: s?.offsetHeight || 0, t: [...(s?.querySelectorAll('h2') || [])].map((e) => e.textContent), n: r?.querySelector('.nm')?.textContent, off: !!r?.classList.contains('off') }]; })), P);
    const act = async (k, name) => { await tap(p.locator(`.ed-side .srow[data-key="${k}"] .more`)); await tap(p.locator('.ed-ctx button', { hasText: new RegExp(`^${name}$`) })); await p.waitForTimeout(300); };
    await load(); let r = await see();
    ok('四區都出現在首頁', Object.values(r).every((x) => x.h > 300 && !x.off), JSON.stringify(r));
    for (const k in P) await act(k, 'Hide');
    r = await see(); ok('Hide 後四區都不見、列寫 Hidden', Object.values(r).every((x) => !x.h && x.off), JSON.stringify(r));
    ok('Hide 只動首頁，選單還在', (await p.locator('.nav .links > li').count()) >= 4);
    await p.waitForTimeout(3500); await load(); r = await see(); ok('重新整理後還是 Hide', Object.values(r).every((x) => !x.h && x.off), JSON.stringify(r));
    for (const k in P) await act(k, 'Show');
    r = await see(); ok('Show 都回來', Object.values(r).every((x) => x.h > 300 && !x.off), JSON.stringify(r));
    for (const k in P) { await act(k, 'Rename'); await p.keyboard.press('Control+A'); await p.keyboard.type('zz ' + k); await p.keyboard.press('Enter'); await p.waitForTimeout(300); }
    const named = (r) => Object.entries(r).every(([k, x]) => x.n === 'zz ' + k && x.t.every((t) => t.includes('zz ' + k)));
    r = await see(); ok('Rename：列和首頁標題一起變', named(r), JSON.stringify(r));
    await p.waitForTimeout(3500); await load(); r = await see(); ok('重新整理後名字還在、四區都在', named(r) && Object.values(r).every((x) => x.h > 300), JSON.stringify(r));
    await c.close();
  };
  // Folders 那張表：每一顆開關只動那個地方、改名全站變，跟 Home 的 ⋯ 互相連動，重新整理後還在（Ann 1/2）
  const table = async (phone) => {
    const who = phone ? 'iPhone' : 'Mac', ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? '✓' : '✗', who, 'Folders 表', n, v ? '' : x); };
    const S = hub(), c = await b.newContext(phone ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 } });
    await c.addInitScript(() => localStorage.setItem('ame-token', 'x')); await c.route('https://api.github.com/**', S.route);
    const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => ok('程式錯誤', false, e.message));
    const tap = (l) => (phone ? l.tap() : l.click());
    const side = async () => { if (phone) { await tap(p.locator('.ed-mbar')); await p.waitForTimeout(700); } };
    const openIt = async () => { await p.goto(B); await p.waitForTimeout(2200); await side(); await tap(p.locator('.ed-side .shopen')); await p.waitForSelector('.ed-ftr[data-file]'); await p.waitForTimeout(600); };
    // 網站上現在真的有沒有 ↔ 表上的開關
    const see = () => p.evaluate(() => {
      const t = (q) => [...document.querySelectorAll(q)].map((a) => a.textContent.trim()), info = JSON.parse(document.getElementById('ed-config').textContent).hallInfo, secOf = (file) => { const i = info.find((x) => x.file === file); return document.querySelector(!i ? '.sec-latest' : i.album ? '.section.allphoto' : i.shelf ? '.section.allshelf' : '.section.allart'); }, on = { Cover: t('.cover-nav a'), Header: t('.nav .links a'), Footer: t('.footer-links a') };
      return [...document.querySelectorAll('.ed-ftr[data-file]')].map((r) => { const n = r.querySelector('input').value; return { n, k: Object.fromEntries([...r.querySelectorAll('.ed-sw')].map((s) => [s.dataset.place, [s.getAttribute('aria-checked') === 'true', s.dataset.place === 'Home' ? (secOf(r.dataset.file)?.offsetHeight || 0) > 100 : on[s.dataset.place].includes(n)]])) }; });
    });
    const agree = (r) => r.every((x) => Object.values(x.k).every(([a, z]) => a === z)), all = (r, v) => r.every((x) => Object.values(x.k).every(([a]) => a === v));
    await openIt(); let r = await see(); ok('一列一個資料夾，開關跟網站一樣', r.length >= 2 && agree(r), JSON.stringify(r));
    const sws = p.locator('.ed-ftr .ed-sw'), n = await sws.count(), base = await see(); let only = true;
    for (let i = 0; i < n; i++) { await tap(sws.nth(i)); await p.waitForTimeout(250); r = await see(); const diff = r.flatMap((x, a) => Object.keys(x.k).filter((q) => x.k[q][1] !== base[a].k[q][1])).length; if (!agree(r) || diff !== 1) { only = false; console.log(i, JSON.stringify(r)); } await tap(sws.nth(i)); await p.waitForTimeout(250); }
    ok(`${n} 顆開關：每一顆只動自己那個地方`, only); r = await see(); ok('再按一次都回來', agree(r) && JSON.stringify(r) === JSON.stringify(base), JSON.stringify(r));
    for (let i = 0; i < n; i++) { await tap(sws.nth(i)); await p.waitForTimeout(80); } await p.waitForTimeout(300); r = await see(); ok('全部關掉', agree(r) && all(r, false), JSON.stringify(r));
    await p.waitForTimeout(3500); await openIt(); r = await see(); ok('重新整理後還是關的', agree(r) && all(r, false), JSON.stringify(r));
    for (let i = 0; i < n; i++) { await tap(sws.nth(i)); await p.waitForTimeout(80); } await p.waitForTimeout(300); r = await see(); ok('全部打開', agree(r) && all(r, true), JSON.stringify(r));
    const ins = p.locator('.ed-ftr input'), m = await ins.count();
    for (let i = 0; i < m; i++) { await ins.nth(i).fill('yy' + i); await ins.nth(i).press('Enter'); await p.waitForTimeout(200); }
    r = await see(); const names = (r) => r.every((x, i) => x.n === 'yy' + i); ok('改名全站一起變', names(r) && agree(r), JSON.stringify(r));
    const rows = () => p.evaluate(() => [...document.querySelectorAll('.ed-side .sindent .srow .nm, .ed-ptree .prow .nm')].map((e) => e.textContent)); ok('左邊清單也是新名字', (await rows()).every((t) => /^yy/.test(t)), JSON.stringify(await rows()));
    await ins.nth(1).fill(''); await ins.nth(1).press('Enter'); ok('名稱清空：變回原本的', (await ins.nth(1).inputValue()) === 'yy1');
    await p.waitForTimeout(3500); await openIt(); r = await see(); ok('重新整理後名字還在', names(r) && agree(r) && all(r, true), JSON.stringify(r));
    if (!phone) { await p.locator('.ed-side .srow[data-key="allart"] .more').click(); await p.locator('.ed-ctx button', { hasText: /^Hide$/ }).click(); await p.waitForTimeout(300); r = await see(); ok('Home 的 ⋯ Hide：表上那一顆跟著關', agree(r) && r.flatMap((x) => Object.values(x.k)).filter(([a]) => !a).length === 1, JSON.stringify(r)); }
    const fit = await p.evaluate(() => { const P = document.querySelector('.ed-panel').getBoundingClientRect(); return [...document.querySelectorAll('.ed-ftr *')].every((e) => { const q = e.getBoundingClientRect(); return q.right <= P.right - 12 && q.left >= P.left + 12; }); }); ok('沒有超出卡片', fit);
    await c.close();
  };
  await Promise.all([false, true].map(async (phone) => {
    const who = phone ? 'iPhone' : 'Mac', ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? '✓' : '✗', who, n, x); };
    const S = hub(), c = await b.newContext(phone ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 } });
    await c.addInitScript(() => localStorage.setItem('ame-token', 'x')); await c.route('https://api.github.com/**', S.route);
    const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => ok('程式錯誤', false, e.message));
    // 應該出現的＝Header／Footer 有開的文章資料夾，不管有沒有文章（Ann 1/2）
    const look = () => p.evaluate(() => {
      const kids = (q) => [...document.querySelectorAll(q)].map((a) => a.textContent.trim()).sort().join('/'), tops = (q) => [...document.querySelectorAll(q)].filter((a) => !a.hidden).map((a) => a.textContent.trim()).join('/');
      return { menu: kids('.nav .links li:has(> [data-group="article"]) .drop a'), side: kids('.pd-g:has([data-group="article"]) .pd-c'), foot: kids('.footer-links li:has(> [data-group="article"]) .fsub a'), cover: tops('.cover-nav a'), head: tops('.nav .links > li > a'), top: [...document.querySelectorAll('.footer-links > li > a')].map((a) => a.textContent.trim()).join('/') };
    });
    const cfg = await (await p.goto(B), p.evaluate(() => JSON.parse(document.getElementById('ed-config').textContent)));
    await p.waitForTimeout(1500);
    const want = () => cfg.nav.filter((x) => { const i = cfg.hallInfo.find((h) => h.file === x.file); return i && !i.book && !i.album; });
    const group = want().length > 1; // 兩個以上文章資料夾才收成一組
    const same = async (n, posts) => { const r = await look(); if (!group) { ok(n + '：沒有多一層', !r.menu && !r.side && !r.foot, JSON.stringify(r)); return; } const w = want(posts), m = w.filter((x) => !x.off).map((x) => x.label).sort().join('/'), f = w.filter((x) => x.foot !== false).map((x) => x.label).sort().join('/'); ok(n, r.menu === m && r.side === m && r.foot === f, JSON.stringify(r)); };
    await same('一打開', cfg.posts);
    // 封面、頁首、頁尾的大項：同一份清單、同順序；沒有文章也要有 article（Ann 1/2）。資料夾在 Folders 那張表分開設定時才會不同
    const three = async (n) => { const r = await look(); ok(n, r.cover === r.head && r.head === r.top && !!r.cover, `${r.cover}｜${r.head}｜${r.top}`); };
    await three('封面＝頁首＝頁尾');
    { const r = await look(), q = await p.evaluate(async (u) => (await (await fetch(u)).json()).links.map((l) => l.t), B + 'search.json'); const tops = q.filter((t) => r.head.split('/').includes(t)).join('/'); ok('搜尋的 Quick links＝頁首', tops === r.head && q.every((t) => r.head.split('/').includes(t) || r.menu.split('/').includes(t)), q.join('/')); }
    for (const u of ['posts/', 'hall/article/']) { await p.goto(B + u); await p.waitForTimeout(1200); await same(u, cfg.posts); }
    await p.goto(B); await p.waitForTimeout(1500);
    if (phone) { await p.locator('.ed-mbar').tap(); await p.waitForTimeout(800); }
    const flip = async (file, name) => { const m = p.locator(`.ed-ptree li[data-file="${file}"] .more`).first(); await m.scrollIntoViewIfNeeded(); await (phone ? m.tap() : m.click()); const i = p.locator('.ed-ctx button', { hasText: new RegExp(`^${name}$`) }); await (phone ? i.tap() : i.click()); await p.waitForTimeout(300); };
    const arts = cfg.nav.filter((x) => { const i = cfg.hallInfo.find((h) => h.file === x.file); return i && !i.book && !i.album && !(x.off && x.foot === false); });
    for (const x of arts) await flip(x.file, 'Hide');
    if (arts.length) { await three('文章資料夾全部 Hide'); ok('article 三個地方都不見', !(await look()).cover.includes('article')); await p.reload(); await p.waitForTimeout(2500); await three('重新整理後還是一致');
      if (phone) { await p.locator('.ed-mbar').tap(); await p.waitForTimeout(800); }
      await flip(arts[0].file, 'Show'); await three('Show 回來'); ok('article 三個地方都回來', (await look()).cover.includes('article')); await p.reload(); await p.waitForTimeout(2500); }
    const first = want(cfg.posts).find((x) => x.foot !== false && !x.off); if (!first) { console.log('○', who, '網站現在沒有公開文章：刪除、隱藏沒檢查'); return c.close(); }
    const key = cfg.hallInfo.find((h) => h.file === first.file).key, mine = cfg.posts.filter((q) => q.hall === key && !q.draft); let left = cfg.posts;
    if (phone) { await p.locator('.ed-mbar').tap(); await p.waitForTimeout(800); }
    await p.evaluate(() => { for (let i = 0; i < 9; i++) document.querySelector('.ed-ptree button.car[aria-label="Expand"]')?.click(); });
    const tap = (l) => (phone ? l.tap() : l.click());
    const act = async (id, name) => { const more = p.locator(`li[data-post="${id}"] .more`).first(); await more.scrollIntoViewIfNeeded(); await tap(more); await tap(p.locator('.ed-ctx button', { hasText: new RegExp(`^${name}$`) })); await p.waitForTimeout(250); };
    for (const [i, q] of mine.entries()) { await act(q.id, i ? 'Delete' : 'Hide'); left = i ? left.filter((x) => x !== q) : left.map((x) => (x === q ? { ...x, draft: true } : x)); }
    await same(`${first.label} 的文章都藏起來或刪掉：資料夾還在`, left);
    if (mine.length > 1) { await tap(p.locator('.ed-undo')); await p.waitForTimeout(300); await same('Undo 後一樣', [...left, mine.at(-1)]); await act(mine.at(-1).id, 'Delete'); }
    await p.reload(); await p.waitForTimeout(2500); await same('重新整理後一樣', left);
    // 改一次名：選單、封面、頁尾、首頁那一區、Studio 的 Home 一起變；重新整理後也一樣（Ann 1/2）
    if (!group) {
      await p.evaluate(() => 0); if (phone) { await p.locator('.ed-mbar').tap(); await p.waitForTimeout(800); }
      for (const [x, k, sel] of [[first, 'allart', '.section.allart h2'], [cfg.nav.find((y) => cfg.hallInfo.find((h) => h.file === y.file)?.album), 'allphoto', '.section.allphoto h2'], [cfg.nav.find((y) => cfg.hallInfo.find((h) => h.file === y.file)?.shelf), 'shelf', '.section.allshelf h2']]) {
        await flip(x.file, 'Rename'); await p.keyboard.press('Control+A'); await p.keyboard.type('zz ' + k); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
        const see = async (n) => { const r = await look(), h2 = await p.evaluate((q) => [...document.querySelectorAll(q)].map((e) => e.textContent), sel), side = await p.locator(`.ed-side .srow[data-key="${k}"] .nm`).textContent(); ok(n, [r.cover, r.head, r.top].every((t) => t.split('/').includes('zz ' + k)) && h2.every((t) => t.includes('zz ' + k)) && side === 'zz ' + k, JSON.stringify([r.cover, r.head, r.top, h2, side])); };
        await see(`${x.label} 改名全部一起變`); await p.waitForTimeout(1200); await p.reload(); await p.waitForTimeout(2500); await see(`${x.label} 改名重新整理後`); if (phone) { await p.locator('.ed-mbar').tap(); await p.waitForTimeout(800); }
      }
      await p.locator('.shd .addin').click(); await p.keyboard.type('trips'); await p.keyboard.press('Enter'); await p.waitForTimeout(500); ok('加第二個文章資料夾：收成一組', /trips/.test((await look()).foot), JSON.stringify(await look()));
    }
    await c.close(); await inside(phone); await table(phone);
  }));
  await b.close(); console.log(bad ? `✗ ${bad} 項沒過` : '✓ 全部通過'); process.exitCode = bad ? 1 : 0;
})();
