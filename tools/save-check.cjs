// 存檔檢查：每種修改做一次，然後「馬上重新整理」「馬上關掉再打開」「存好後重新整理（網站還沒重建）」，看修改還在不在
// 用有記憶的假 GitHub（存進去的讀得回來），不會存到真的 GitHub。用法：BASE=網址 node tools/save-check.cjs
const hub = require('./studio-mock-hub.cjs'), fs = require('fs'), path = require('path'), { chromium, devices } = require('playwright');
const R = path.resolve(__dirname, '..') + '/', B = process.env.BASE || 'http://127.0.0.1:8765/ame-museum/preview/';
const wait = (p, ms) => new Promise((k) => setTimeout(k, ms));
const until = async (f, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await wait(0, 100); } return false; };
(async () => {
  const br = await chromium.launch(); let good = 0; const bad = [];
  const ok = (n, v, x = '') => { v ? good++ : bad.push(n); console.log(v ? '✓' : '✗', n, v ? '' : x); };
  const HOME = 'src/data/home.json', posts = fs.readdirSync(R + 'src/content/posts').filter((x) => x[0] !== '_'), hallOf = (n) => fs.readdirSync(R + 'src/content/halls').map((f) => 'src/content/halls/' + f).find((f) => JSON.parse(fs.readFileSync(R + f)).name === n);
  const row = (p, n) => p.locator('.ed-ptree .prow', { has: p.locator('.nm', { hasText: new RegExp(`^${n}$`) }) }).first();
  const pick = async (p, r, name) => { await r.locator('.more').click({ force: true }); await p.locator('.ed-ctx button', { hasText: new RegExp(`^${name}$`) }).click(); };
  const names = (p) => p.evaluate(() => [...document.querySelectorAll('.ed-ptree .prow')].map((r) => r.innerText.replace(/[≡▶\s]+/g, ' ').trim()));
  const unfold = (p) => p.evaluate(() => { for (let i = 0; i < 9; i++) document.querySelector('.ed-ptree button.car[aria-label="Expand"]')?.click(); });
  const turned = (S, re) => posts.some((x) => { const f = `src/content/posts/${x}/index.md`; return re.test(S.file(f)) && !re.test(S.file(f, 'c0')); }); // 這次才變成的
  const D = hallOf('dear diary');
  // 每一種：do＝做、seen＝重新整理後畫面上還在、saved＝真的存進 GitHub
  const cases = {
    'Hide 資料夾': { do: (p) => pick(p, row(p, 'dear diary'), 'Hide'), seen: async (p) => (await names(p)).includes('dear diary Hidden') && !(await p.evaluate((h) => [...document.querySelectorAll('.nav .links a')].some((a) => a.textContent === h), 'dear diary')), saved: (S) => S.json(D).nav === false && S.json(D).footer === false },
    'Rename 資料夾': { do: async (p) => { await pick(p, row(p, 'dear diary'), 'Rename'); await p.keyboard.type('my notes'); await p.keyboard.press('Enter'); }, seen: async (p) => (await names(p)).some((n) => n.startsWith('my notes')), saved: (S) => S.json(D).name === 'my notes' },
    'New folder': { do: async (p) => { await p.locator('.shd .addin').click(); await p.keyboard.type('trips'); await p.keyboard.press('Enter'); }, seen: async (p) => (await names(p))[0] === 'trips', saved: (S) => S.log.length && /halls/.test(JSON.stringify(S.json('src/data/nav.json').items[0])) },
    'Duplicate 資料夾': { do: (p) => pick(p, row(p, 'dear diary'), 'Duplicate'), seen: async (p) => (await names(p)).includes('dear diary copy'), saved: (S) => Object.values(S.commits[S.head].files).some((t) => typeof t === 'string' && t.includes('dear diary copy')) },
    'Delete 資料夾': { do: (p) => pick(p, row(p, 'dear diary'), 'Delete'), seen: async (p) => !(await names(p)).some((n) => n.startsWith('dear diary')), saved: (S) => S.file(D) === null },
    'Hide 文章': { post: 1, do: (p) => pick(p, p.locator('.qrow').first(), 'Hide'), seen: async (p) => { await unfold(p); return /Hidden/.test(await p.locator('.qrow').first().innerText()); }, saved: (S) => turned(S, /draft: true/) },
    'Pin 文章': { post: 1, do: (p) => pick(p, p.locator('.qrow').first(), 'Pin'), seen: async (p) => { await unfold(p); return /Pinned/.test(await p.locator('.qrow').first().innerText()); }, saved: (S) => turned(S, /pin: true/) },
    'Duplicate 文章': { post: 1, do: (p) => pick(p, p.locator('.qrow').first(), 'Duplicate'), seen: async (p) => { await unfold(p); return (await p.locator('.qrow .nm').allInnerTexts()).some((t) => / copy$/.test(t)); }, saved: (S) => Object.values(S.commits[S.head].files).some((t) => typeof t === 'string' && / copy/.test(t)) },
    'Delete 文章': { post: 1, do: async (p, m) => { m.n = await p.locator('.qrow').count(); await pick(p, p.locator('.qrow').first(), 'Delete'); }, seen: async (p, m) => { await unfold(p); return (await p.locator('.qrow').count()) === m.n - 1; }, saved: (S) => posts.some((x) => S.file(`src/content/posts/${x}/index.md`) === null) },
    'Cover › Dim': { do: async (p) => { await p.locator('.srow[data-key="hero"]').click(); await p.waitForSelector('.ed-dbody [aria-label="Dim"]', { state: 'attached' }); await p.evaluate(() => { const e = document.querySelector('.ed-dbody [aria-label="Dim"]'); e.value = 70; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }); }, seen: (p) => p.evaluate(() => document.querySelector('.hero').style.getPropertyValue('--hero-dim') === '0.7'), saved: (S) => S.json(HOME).hero.dim === 70 },
    "What's new! › Title": { do: async (p) => { await p.locator('.srow[data-key="sec:latest"]').click(); const i = p.locator('.ed-dbody input.ed-input').first(); await i.fill('hello'); await i.press('Enter'); }, seen: (p) => p.evaluate(() => document.querySelector('[data-ed$="home.json#latest.title"]').textContent === 'hello'), saved: (S) => S.json(HOME).latest.title === 'hello' },
    'Footer › Copyright': { do: async (p) => { await p.locator('.srow[data-key="footer:"]').click(); await p.locator('.ed-dbody [role="switch"][aria-label="Copyright"], .ed-dbody .ed-row:has(label:text-is("Copyright")) button').first().click(); }, seen: (p) => p.evaluate(() => document.querySelector('.copyright').classList.contains('ed-off')), saved: (S) => S.json('src/data/footer.json').showCopyright === false },
  };
  const one = async (name, c, how) => {
    const S = hub(), m = {}, ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(() => localStorage.setItem('ame-token', 'x'));
    await ctx.route('https://api.github.com/**', S.route);
    const go = async () => { const p = await ctx.newPage(); p.on('pageerror', (e) => ok(`${name}：程式錯誤`, false, e.message)); await p.goto(B); await p.waitForSelector('.ed-ptree li'); await wait(p, 500); return p; };
    try {
      let p = await go(); if (c.post) await unfold(p);
      await c.do(p, m);
      if (how === '存好後重新整理') { await p.mouse.click(700, 5); await until(() => c.saved(S)); await wait(p, 600); }
      if (how === '馬上關掉再打開') { await p.close(); p = await go(); } else { await p.reload(); await p.waitForSelector('.ed-ptree li'); }
      const seen = await until(() => c.seen(p, m).catch(() => false), 3000);
      const saved = await until(async () => { try { return c.saved(S); } catch { return false; } });
      let left; await until(async () => !(left = await p.evaluate(() => localStorage.getItem('ame-unsaved')))); // 存好後要清空
      ok(`${name}｜${how}`, seen && saved && !left, `畫面 ${seen}、存進去 ${saved}、剩 ${left} ${S.log}`);
    } catch (e) { ok(`${name}｜${how}`, false, e.message.split('\n')[0]); }
    await ctx.close();
  };
  if (!posts.length) console.log('○ 網站現在沒有文章：Hide／Pin／Duplicate／Delete 文章 沒檢查');
  const jobs = Object.entries(cases).filter(([, c]) => !c.post || posts.length).filter(([n]) => !process.env.ONLY || n.includes(process.env.ONLY)).flatMap(([n, c]) => ['馬上重新整理', '馬上關掉再打開', '存好後重新整理'].map((h) => () => one(n, c, h)));
  // 其他情況
  const S2 = async (f, opt = {}) => { const S = hub(), ctx = await br.newContext({ viewport: { width: 1440, height: 900 }, ...opt }); await ctx.addInitScript(() => localStorage.setItem('ame-token', 'x')); await ctx.route('https://api.github.com/**', S.route); const open = async () => { const p = await ctx.newPage(); await p.goto(B); await p.waitForSelector('.ed-ptree li', { state: 'attached' }); await wait(p, 500); return p; }; try { await f(S, open); } catch (e) { ok('其他情況', false, e.message.split('\n')[0]); } await ctx.close(); };
  if (!process.env.ONLY) jobs.push(
    () => S2(async (S, open) => { const p = await open(); await pick(p, row(p, 'dear diary'), 'Delete'); await wait(p, 1500); await p.locator('.ed-undo').click(); await wait(p, 1500); ok('Delete 後 Undo：沒有刪、沒有剩', S.file(D) !== null && (await names(p)).some((n) => n.startsWith('dear diary')) && !(await p.evaluate(() => localStorage.getItem('ame-unsaved'))), String(S.log)); }),
    () => S2(async (S, open) => { const p = await open(); S.fail = 500; await pick(p, row(p, 'dear diary'), 'Hide'); await until(async () => /Not saved/.test(await p.locator('.ed-bar').innerText())); await p.close(); S.fail = 0; const q = await open(); ok('斷線沒存成功 → 關掉 → 再打開會接著存', (await names(q)).includes('dear diary Hidden') && await until(() => S.json(D).nav === false)); }),
    () => S2(async (S, open) => { const a = await open(), b = await open(); await a.locator('.srow[data-key="hero"]').click(); await b.bringToFront(); S.commits.o = { parent: S.head, files: { ...S.commits[S.head].files, [HOME]: JSON.stringify({ ...S.json(HOME), other: 1 }) } }; await cases['Cover › Dim'].do(a); await until(() => S.json(HOME).hero.dim === 70); const k = 'z' + ++S.n; S.commits[k] = { parent: S.head, files: { ...S.commits[S.head].files, [HOME]: JSON.stringify({ ...S.json(HOME), phone: 1 }) } }; S.head = k; await cases["What's new! › Title"].do(b); await until(() => S.json(HOME).latest?.title === 'hello'); const j = S.json(HOME); ok('另一台裝置剛改的不會被蓋掉', j.phone === 1 && j.hero.dim === 70 && j.latest.title === 'hello', JSON.stringify([j.phone, j.hero.dim, j.latest.title])); }),
  );
  let i = 0; await Promise.all(Array.from({ length: 4 }, async () => { while (i < jobs.length) await jobs[i++](); }));
  await br.close(); console.log(`✓ ${good}　✗ ${bad.length}`, bad.join('、')); process.exitCode = bad.length ? 1 : 0;
})();
