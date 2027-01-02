// Studio 自動檢查：每個設定的每個選項都真的點一次，看網站上「看得到的地方」有沒有馬上變。
// 用法：npm run check:studio；單獨跑：node tools/studio-effect-check.cjs [面板,面板…|all] [mac|iphone] [從哪一頁打開，例如 hall/article/]
// BASE=網址 可以改成檢查真網址（一樣用假登入，不會存到 GitHub）
// ≠＝顯示的值跟畫面不一致：把每個設定改掉、再設回它原本顯示的值，畫面要跟一開始一模一樣（沒存過的預設值也查得到）
// ✓＝馬上變而且畫面上看得到；✗＝沒變，或變的地方不在畫面上；○＝只有動作才看得出來（要另外試）
// 只照網站現在真的看得到的設定檢查：選項打開後才出現的，會在那個選項開著的時候一起試
const { chromium, devices } = require('playwright'), { goPage, path } = require('./studio-pages.cjs');
const { BASE, add } = require('./check-env.cjs');
const ALL = ["Header", 'Cover', "What's new!", 'article', 'photography', 'Footer', 'General', '@diary', '@article', '@album', '@bookshelf'];
const PANELS = !process.argv[2] || process.argv[2] === 'all' ? ALL : process.argv[2].split(',');
const PHONE = process.argv[3] === 'iphone', START = process.argv[4] || '';
const MOTION = /^(Autoplay|Speed|Autoplay videos|Preview|Smooth scroll)$/, UNSEEN = /^(Description|GoatCounter code)$/;

// 網站上每個東西的樣子（不含 Studio）；位置用 offset，輪播自己在動不算
const SNAP = () => {
  const P = ['display', 'visibility', 'color', 'background-color', 'background-image', 'opacity', 'font-family', 'font-size', 'zoom', 'border-radius', 'backdrop-filter', 'filter', 'border-top-width', 'aspect-ratio', 'justify-content'];
  const cover = [...document.querySelectorAll('.ed-panel,.ed-side,.ed-mbar')].filter((e) => e.offsetParent || getComputedStyle(e).position === 'fixed').map((e) => e.getBoundingClientRect());
  const vis = (r) => { for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) { const x = r.left + (r.width * i) / 8, y = r.top + (r.height * j) / 8; if (x > 0 && y > 0 && x < innerWidth && y < innerHeight && !cover.some((c) => x > c.left && x < c.right && y > c.top && y < c.bottom)) return true; } return false; };
  const ids = (window.__ids ||= new WeakMap()); window.__n ||= 0;
  const out = {};
  for (const e of document.querySelectorAll('html, body, body *')) {
    if (e.closest('[class^="ed-"]:not(html):not(body):not(.ed-empty):not(.ed-off), [class^="ed-"].ed-toast') || e.matches('script,style,link,template')) continue;
    if (!ids.has(e)) ids.set(e, ++window.__n);
    const r = e.getBoundingClientRect(), c = getComputedStyle(e), shown = r.width > 0 && r.height > 0 && c.visibility !== 'hidden';
    const o = { shown };
    if (shown) {
      for (const p of P) o[p] = c.getPropertyValue(p);
      if (e.closest('.hero-mist,.wtrack,.rail')) { delete o.opacity; if (!e.matches('img,video')) delete o.filter; }
      if (e.offsetWidth !== undefined && r.width * r.height < innerWidth * innerHeight * 0.6) { o.box = [e.offsetLeft, e.matches('.nav') ? 0 : e.offsetTop, e.offsetWidth, e.offsetHeight].join(); /* Header 會跟著捲，不算上下位置 */ }
      o.text = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data.trim()).join('') + (e.placeholder || '') + (e.currentSrc || '');
      for (const ps of ['::before', '::after']) { const q = getComputedStyle(e, ps); if (q.content !== 'none' && q.content !== 'normal') o[ps] = q.backgroundColor + q.backgroundImage + q.color + q.content + q.height; }
      const line = parseFloat(c.borderTopWidth); if (line) o.line = c.borderTopColor;
      if (e.matches('.nav .brand, .nav .links > li > a')) o.nav = [r.left > -2, r.right < innerWidth + 2, r.top > -40, r.bottom < 260].every(Boolean) ? 'in' : 'out'; // 名稱、連結跑出畫面＝壞了
      o.vis = vis(r) && !e.matches('main,.sections');
    }
    out[ids.get(e)] = { n: e.tagName.toLowerCase() + '.' + [...e.classList].slice(0, 2).join('.'), o };
  }
  return out;
};
const same = (a, b) => { const d = []; for (const k in { ...a, ...b }) if (k !== 'vis' && a[k] !== b[k]) d.push(k); return d; };
function diff(a, b, noisy) {
  const seen = [], hid = [];
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[id]?.o || { shown: false }, y = b[id]?.o || { shown: false }; if (!x.shown && !y.shown) continue;
    const d = same(x, y).filter((k) => !noisy?.has(id + k)); if (!d.length) continue;
    (x.vis || y.vis ? seen : hid).push(`${(b[id] || a[id]).n} ${d.slice(0, 2).join(',')}`);
  }
  return { seen, hid };
}

async function run(browser, name) {
  const lines = [], ok = [], errs = [];
  const say = (m, t) => { (m === '✓' ? ok : lines).push(`${m} ${t}`); };
  const ctx = await browser.newContext(PHONE ? { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } } : { viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
  await require('./studio-mock-login.cjs')(p);
  // 封面的霧一直在畫，很吃電腦：檢查時停住（不影響設定有沒有反應）
  await p.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a); }; addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: '.hero-mist *{animation:none!important}' }))); });
  const hall = name[0] === '@' ? name.slice(1) : '';
  await p.goto(BASE + START, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1500);
  if (PHONE) { await p.locator('.ed-mbar').click(); await p.waitForTimeout(500); }
  if (hall) await p.locator(`.ed-ptree li[data-file$="/${hall}.json"] > .prow .nm`).first().click();
  else await p.locator('.ed-side .srow').filter({ has: p.locator('.nm', { hasText: new RegExp('^' + name.replace('!', '!') + '$', 'i') }) }).first().click();
  const ready = async () => { await p.waitForSelector('.ed-pg:not([hidden]) .ed-row', { timeout: 15000 }); await p.waitForTimeout(1300); };
  await p.waitForTimeout(800); await ready();
  const only = process.env.ONLY && new RegExp(process.env.ONLY); // ONLY="Layout|Content"：只檢查這幾項（分開跑比較快）
  let cur = []; // 現在檢查的是哪一頁（› 進去的）
  const groups = () => goPage(p, cur);
  // 這一頁現在看得到的設定；kind 'nav'＝可以再進去的下一頁
  let names = {}; // 每一頁的全名，例如 Posts › Featured
  const list = () => p.evaluate((pre) => {
    const out = []; let cat = '', cnt = {};
    for (const e of document.querySelectorAll('.ed-pg:not([hidden]) :is(.ed-dh, .ed-row, .ed-opts)')) {
      if (e.matches('.ed-dh')) { cat = e.offsetParent ? e.textContent.trim() : ''; continue; }
      if (!e.offsetParent || e.matches('.ed-opt') || e.closest('.ed-picker')) continue;
      const lab = e.dataset.title || e.dataset.lab || (e.matches('.ed-opts') ? e.getAttribute('aria-label') : e.querySelector('label')?.textContent.trim()); if (!lab) continue;
      const q = (s) => e.querySelector(s);
      const kind = e.matches('.ed-nav') ? 'nav' : e.matches('.ed-opts') ? (e.getAttribute('role') === 'group' ? 'multi' : 'radio') : e.matches('.ed-colorrow') ? 'color' : q('.ed-sw') ? 'sw' : q('.ed-step') ? 'step' : q('[role=radio]') ? 'radio' : q('.ed-range') ? 'range' : q('.ed-photo') ? 'photo' : q('.ed-list') && q('input') ? 'list' : q('.ed-list') ? 'order' : q('input,textarea') ? 'text' : '';
      if (!kind) continue;
      let key = [pre, e.closest('.ed-drawer2')?.querySelector('.ed-dh') ? cat : '', pre.split(' › ').pop() === lab ? '選項' : lab].filter(Boolean).join(' › '); cnt[key] = (cnt[key] || 0) + 1; if (cnt[key] > 1) key += ' #' + cnt[key];
      e.dataset.k = key; out.push({ key, lab, kind, page: e.dataset.page });
    }
    return out;
  }, names[JSON.stringify(cur)] || '');
  const row = (k) => p.locator(`.ed-pg:not([hidden]) [data-k="${k.replace(/"/g, '\\"')}"]`);
  const done = new Set();
  // 碰一下這一列（有些設定會先帶到看得到的那一頁、或打開搜尋框）
  async function touch(c) {
    const url = p.url();
    await row(c.key).evaluate((e) => { e.scrollIntoView({ block: 'center' }); (e.querySelector('.ed-opt') || e).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); if ((e.dataset.see || e.closest('[data-see]')) && !e.matches('.ed-colorrow')) e.querySelector('label')?.click(); });
    await p.waitForTimeout(450);
    if (await p.locator('.ed-toast', { hasText: 'Opening the page' }).count().catch(() => 1)) { await p.waitForFunction((u) => location.href !== u, url, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(600); }
    if (p.url() !== url || !(await p.locator('.ed-dbody .ed-row').count())) { await ready(); await groups(); await list(); return touch(c); }
  }
  let before = [];
  async function act(c, what, go) {
    await touch(c); before = (await list()).map((x) => x.key);
    const s0 = await p.evaluate(SNAP); await p.waitForTimeout(150); const a = await p.evaluate(SNAP);
    const noisy = new Set(); for (const id in a) if (s0[id]) same(s0[id].o, a[id].o).forEach((k) => noisy.add(id + k));
    let r, last, link = 0; // link：提示 3 秒就收掉，出現過就記下來
    try { await go(); } catch (e) { return say('✗', `${c.key} ${what}：點不到（${e.message.split('\n')[0].slice(0, 80)}）`); }
    for (const w of [120, 250, 500, 900, 1200]) { await p.waitForTimeout(w); link ||= await p.locator('.ed-toastlink').count(); last = await p.evaluate(SNAP); r = diff(a, last, noisy); if (r.seen.length) break; }
    if (MOTION.test(c.lab)) return say('○', `${c.key} ${what}（動作，另外試）`);
    if (/→ Custom/.test(what) && !r.seen.length) return say('○', `${c.key} ${what}（打開 Order 清單；拖曳後才換順序，另外試）`);
    if (UNSEEN.test(c.lab)) return say('○', `${c.key} ${what}（不會顯示在頁面上）`);
    const bad = Object.values(last).filter((x) => x.o.nav === 'out').map((x) => x.n);
    const atCover = await p.evaluate(() => { const c = document.documentElement.classList; return c.contains('brand-one') && !c.contains('brand-past'); }); // 在封面上：名稱本來就放大在封面的位置
    if (bad.length && !atCover && !/^(Fade in|Title layout)$/.test(c.lab) && !/^Cover/.test(name)) return say('✗', `${c.key} ${what}：Header 的字跑出畫面（${bad.join('、')}）`);
    r.seen.length ? say('✓', `${c.key} ${what}　← ${r.seen.length} 處，例 ${r.seen[0]}`) : link ? say('△', `${c.key} ${what}（在首頁，這裡跳出提示和連結）`) : say('✗', `${c.key} ${what}：${r.hid.length ? '變了但畫面上看不到（' + r.hid.slice(0, 2).join('；') + '）' : '網站沒有變'}`);
  }
  // 這個選項開著時才出現的設定，也一起試
  async function fresh(depth) { const seen = before; if (depth < 3) for (const c of await list()) if (!done.has(c.key) && !seen.includes(c.key)) await (c.kind === 'nav' ? into(c) : test(c, depth + 1)); }
  // 這一刻看得到的東西長什麼樣子（顏色、字、大小、圓角；不管位置）
  const LOOK = () => p.evaluate((hdr) => {
    const P = ['color', 'background-color', 'font-family', 'font-size', 'zoom', 'border-radius', 'backdrop-filter', 'filter', 'aspect-ratio', 'justify-content', 'display'], o = {};
    const cv = (window.__cv ||= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }));
    const col = (v) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = v; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data].map((x) => Math.round(x / 4)).join(); }; // 同一個顏色的不同寫法算一樣
    for (const e of document.querySelectorAll('body, .nav, .nav *, main, main *, .footer, .footer *')) {
      if (e.closest('.ap-list, .hero-mist, .rail .set ~ .set, [class^="ed-"]:not(.ed-off):not(.ed-empty)') || !e.offsetWidth) continue;
      if (e.matches('.nav .links a') && !hdr) continue; // 首頁的連結跟著捲動變大變小：只在 Header 面板比
      const c = getComputedStyle(e), k = (e.matches('.nav, .nav *') && document.documentElement.classList.contains('brand-past') ? 'past ' : '') + e.tagName.toLowerCase() + '.' + [...e.classList].filter((x) => !/^(in|on|is-|ed-)/.test(x)).slice(0, 2).join('.') + '#' + (e.dataset.id || e.dataset.k || e.closest('[data-id],[data-k]')?.dataset.id || '');
      (o[k] ||= []).push(P.map((x) => (e.closest('.wtrack,.rail') && x === 'filter' ? '' : /color/.test(x) ? col(c.getPropertyValue(x)) : c.getPropertyValue(x))).join('|') + (e.matches('.nav,.footer,.hero') ? '|' + e.offsetHeight : ''));
    }
    for (const k in o) o[k] = [...new Set(o[k])].sort().join('\n');
    return o;
  }, name === 'Header');
  async function test(c, depth = 0) {
    if (done.has(c.key)) return; done.add(c.key);
    await touch(c);
    let l0 = await LOOK(), l1; // 等捲動停好
    for (let i = 0; i < 8; i++) { await p.waitForTimeout(300); l1 = await LOOK(); if (JSON.stringify(l0) === JSON.stringify(l1)) break; l0 = l1; }
    const url0 = p.url();
    if (c.kind === 'color' && (await row(c.key).locator('.ed-chip').evaluate((e) => e.classList.contains('none')))) say('≠', `${c.key}：色塊是空的，看不出現在的顏色`);
    if ((await tryAll(c, depth)) || c.kind === 'order') return; // 這一項做完就回不到原本（清單、照片）
    if (p.url() !== url0) return;
    let bad; // 動畫要一點時間
    for (const w of [500, 900, 1500]) { await p.waitForTimeout(w); const l2 = await LOOK(); bad = Object.keys(l0).filter((k) => l0[k] === l1[k] && k in l2 && l2[k] !== l0[k]); if (!bad.length) return; bad = bad.map((k) => { const a = l0[k].split('\n'), b = l2[k].split('\n'); return `${k}：${a.find((x) => !b.includes(x)) || '-'} → ${b.find((x) => !a.includes(x)) || '-'}`; }); }
    say('≠', `${c.key}：設回顯示的值，畫面跟一開始不一樣（${bad.length} 處，例 ${bad[0].slice(0, 260)}）`);
  }
  // 進下一頁，裡面每個設定都試，再回來
  async function into(c) {
    if (done.has(c.key)) return; done.add(c.key);
    const back = cur, seen = before; cur = [...back, c.page]; names[JSON.stringify(cur)] = c.key;
    if (await goPage(p, cur)) await all(); else say('✗', `${c.key}：點了打不開下一頁`);
    cur = back; before = seen; if (!(await goPage(p, cur))) say('✗', `${c.key}：‹ 回不到上一頁`);
  }
  async function all() {
    for (let c; (c = (await list()).find((x) => !done.has(x.key))); ) {
      if (c.kind === 'nav') await into(c);
      else if (only && !only.test(c.key)) done.add(c.key); // 不檢查這一項
      else await test(c);
    }
  }
  async function tryAll(c, depth) {
    const R = row(c.key);
    if (c.kind === 'sw') { const s = R.locator('.ed-sw'), was = await s.getAttribute('aria-checked'); for (const n of [was === 'true' ? 'off' : 'on', was === 'true' ? 'on' : 'off']) { await act(c, n, () => s.click({ timeout: 4000 })); await groups(); await fresh(depth); } }
    else if (c.kind === 'radio') {
      const n = await R.locator('[role=radio]').count(), cur = await R.locator('[role=radio]').evaluateAll((x) => x.findIndex((b) => b.getAttribute('aria-checked') === 'true'));
      for (const i of [...Array(n).keys()].filter((i) => i !== cur).concat(cur < 0 ? [] : [cur])) { const b = R.locator('[role=radio]').nth(i); if (!(await b.isVisible())) continue; await act(c, '→ ' + (await b.textContent()).replace(/^(Aa|文)|✓$/g, ''), () => b.click({ timeout: 4000 })); if (i !== cur) { await groups(); await fresh(depth); } }
    } else if (c.kind === 'multi') { const n = await R.locator('.ed-opt').count(); for (let i = 0; i < n; i++) for (let z = 0; z < 2; z++) { const b = R.locator('.ed-opt').nth(i); await act(c, `${(await b.textContent()).replace('✓', '')} ${(await b.getAttribute('aria-checked')) === 'true' ? '拿掉' : '選'}`, () => b.click({ timeout: 4000 })); } }
    else if (c.kind === 'step') { const top = await R.locator('.ed-step button').nth(1).isDisabled(); for (const [i, t] of top ? [[0, '－'], [1, '＋']] : [[1, '＋'], [0, '－']]) if (!(await R.locator('.ed-step button').nth(i).isDisabled())) await act(c, t, () => R.locator('.ed-step button').nth(i).click({ timeout: 4000 })); }
    else if (c.kind === 'range') {
      const r = R.locator('.ed-range'), v = await r.evaluate((e) => [+e.value, +e.min, +e.max]);
      for (const x of [v[1], v[2], v[0]].filter((x, i, a) => a[(i + 2) % 3] !== x || i === 1)) await act(c, `拖到 ${x}`, () => r.evaluate((e, x) => { e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); }, x));
      await r.evaluate((e) => e.dispatchEvent(new Event('change', { bubbles: true })));
    } else if (c.kind === 'text') {
      const i = R.locator('input,textarea').first(), was = await i.inputValue();
      await act(c, '打字中', () => i.fill(was + ' Zq')); await i.fill(was); await i.blur(); await groups(); if (!was) { await i.fill('Zq'); await p.waitForTimeout(200); await groups(); await fresh(depth); await i.fill(''); await i.blur(); }
    } else if (c.kind === 'color') {
      const u0 = p.url(); await touch(c); await R.click(); await p.waitForTimeout(1200); if (p.url() !== u0) { await ready(); await groups(); await list(); await R.click(); } const pk = p.locator('.ed-picker'), was = await pk.locator('.ed-hex').inputValue(), def = (await R.locator('.ed-chip').getAttribute('title')) === 'Default';
      const hex = (v) => async () => { await pk.locator('.ed-hex').fill(v); await pk.locator('.ed-hex').press('Enter'); };
      await act(c, '#ff00aa', hex('#ff00aa'));
      if (await pk.locator('.ed-range').count()) await act(c, 'Opacity 40%', () => pk.locator('.ed-range').evaluate((e) => { e.value = 40; e.dispatchEvent(new Event('input', { bubbles: true })); }));
      await act(c, 'Reset', () => pk.locator('.ed-link').click());
      if (was) await hex(was)(); await pk.locator('.ed-done').click();
    } else if (c.kind === 'list') {
      await act(c, '加一個', async () => { await R.locator('input').fill('Instagram https://instagram.com/x'); await R.locator('input').press('Enter'); }); await fresh(depth);
      await act(c, '刪掉', () => R.locator('.ed-item-del').first().click()); return true;
    } else if (c.kind === 'order') await act(c, '拖曳換順序', async () => { const it = R.locator('.ed-item'), a = await it.nth(0).boundingBox(), b = await it.nth(1).boundingBox(); await p.mouse.move(a.x + 12, a.y + a.height / 2); await p.mouse.down(); await p.waitForTimeout(500); await p.mouse.move(b.x + 12, b.y + b.height, { steps: 8 }); await p.waitForTimeout(200); await p.mouse.up(); });
    else if (c.kind === 'photo') say('○', `${c.key}（上傳照片，另外試）`);
  }
  await groups();
  // PRE="Arrangement=Centered"：先換到這個選項，再檢查其他設定
  for (const x of (process.env.PRE || '').split(';').filter(Boolean)) { const [l, o] = x.split('='); await list(); const w = p.locator('.ed-dbody .ed-row').filter({ has: p.locator('label', { hasText: new RegExp('^' + l + '$') }) }).first(); await (o === 'toggle' ? w.locator('.ed-sw') : w.locator('[role=radio]', { hasText: o })).click(); await p.waitForTimeout(500); done.add((await w.getAttribute('data-k'))); await groups(); }
  try { await all(); } catch (e) { say('✗', `檢查中斷：${e.message.split('\n')[0]}`); }
  await ctx.close(); const no = (m) => lines.filter((x) => x[0] === m).length; add(ok.length, no('✗') + new Set(errs).size, no('○'), no('≠'));
  return `== ${name}：✓ ${ok.length}　✗ ${lines.filter((x) => x[0] === '✗').length}　≠ ${lines.filter((x) => x[0] === '≠').length}　○ ${lines.filter((x) => x[0] === '○').length}　設定 ${done.size} 個${errs.length ? '\n程式錯誤：' + [...new Set(errs)].join(' | ') : ''}\n${lines.join('\n')}${process.env.FULL ? '\n' + ok.join('\n') : ''}`;
}
(async () => {
  const b = await chromium.launch(); const q = [...PANELS];
  await Promise.all(Array.from({ length: +process.env.JOBS || 4 }, async () => { while (q.length) { const n = q.shift(); console.log(await run(b, n).catch((e) => (add(0, 1), `✗ ${n}：開不起來 ${e.message.slice(0, 200)}`))); } }));
  await b.close();
})();
