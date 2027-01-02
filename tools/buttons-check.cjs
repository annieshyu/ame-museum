// 每個按鍵都按一次：網站每一頁＋Studio，看按了有沒有反應、多快、有沒有被別的東西蓋住；連結看打得開嗎
// 用法：node tools/buttons-check.cjs [mac|iphone] [site|studio]   BASE=網址 可檢查真網址（假登入，不會存、不會發佈）
const { chromium, devices } = require('playwright');
const { BASE, DEMO, has, add } = require('./check-env.cjs'), PHONE = process.argv[2] === 'iphone', WHAT = process.argv[3] || 'site';
const JOBS = +process.env.JOBS || 4; let bad = 0, good = 0; const slow = [];
const say = (ok, t) => { ok ? good++ : bad++; if (!ok || process.env.FULL) console.log(`${ok ? '✓' : '✗'} ${t}`); };
const links = new Map(); let none = 0; const skip = (t) => { none++; console.log(`○ ${t}：這個網址沒有示範內容，沒檢查`); };
// 頁面裡：列出看得到、按得到的東西（同一種只留前兩個）
const LIST = (root) => {
  const seen = {}, out = [];
  for (const e of document.querySelectorAll(`${root} a[href], ${root} button, ${root} [role=button], ${root} [role=switch], ${root} summary`)) {
    if (e.closest('[aria-hidden=true]:not(.ap-stage), [inert]') || e.disabled) continue;
    if (e.matches('.ap-name') && getComputedStyle(e.closest('.ap-list')).clipPath !== 'none') continue; // iPhone：相簿名單只給讀螢幕用，畫面上是點照片
    if (e.closest('.ed-dbody .ed-row:not(.ed-nav), .ed-dbody .ed-sub')) continue; // 面板裡的設定：studio-effect-check.cjs 每個選項都點過，這裡只按面板自己的鈕
    if (e.closest('.wcard') && (e.getBoundingClientRect().left < 0 || e.getBoundingClientRect().right > innerWidth)) continue; // 輪播：排在畫面外的那幾張，輪到時才按得到
    const c = getComputedStyle(e), r = e.getBoundingClientRect(); if (!r.width || !r.height || c.visibility === 'hidden' || c.pointerEvents === 'none' || !e.checkVisibility({ opacityProperty: true })) continue;
    const name = (e.getAttribute('aria-label') || e.textContent || e.className || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    const kind = e.tagName + '.' + [...e.classList].filter((x) => !/^(is-|on|sel|astro)/.test(x)).join('.') + (e.closest('.card, .ccard, .wcard, .res, .tile') ? '' : name);
    seen[kind] = (seen[kind] || 0) + 1; if (seen[kind] > 1) continue;
    const id = String(out.length); e.dataset.bk = id; out.push({ id, name: name || kind, href: e.tagName === 'A' ? e.href : '', cur: e.matches('.ed-cmp-tabs .on') || e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-checked') === 'true' || e.getAttribute('aria-current') != null });
  }
  return out;
};
// 按下去之後，畫面多久有變（class、內容、捲動、換頁、輸入框焦點都算）
// Bold、Italic 還沒打字時畫面不會變：看「接下來打的字會不會變粗、變斜」（2027-01 查過，之前誤報成按了沒反應）
const WATCH = () => { window.__cmd = () => ['bold', 'italic'].map((c) => document.queryCommandState(c)).join(); window.__t = 0; window.__at = 0; window.__f = document.activeElement; window.__q = window.__cmd(); const hit = () => { if (window.__at && !window.__t) window.__t = performance.now() - window.__at; };
  window.__mo?.disconnect(); window.__mo = new MutationObserver((l) => { if (l.some((m) => !m.target.closest?.('.hero-mist,.wtrack,.rail,.ed-cmp-pv') && m.attributeName !== 'data-bk')) hit(); }); window.__mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
  addEventListener('click', () => { window.__at ||= performance.now(); }, { capture: true, once: true }); addEventListener('scroll', hit, { capture: true, once: true }); };
async function press(p, where, it, say) {
  const el = p.locator(`[data-bk="${it.id}"]`).first();
  if (!(await el.count())) return;
  // 會自己輪播的那幾排：換成現在輪到、看得到的那一張來按
  const wheel = await el.evaluate((e) => { const w = e.closest('.aa-win, .ap-win'); w?.scrollIntoView({ block: 'center', behavior: 'instant' }); return !!w; });
  if (wheel) { await p.waitForTimeout(700); const u = await p.evaluate((id) => { const w = document.querySelector(`[data-bk="${id}"]`).closest('.aa-win, .ap-win'), r = w.getBoundingClientRect(); for (const y of [.5, .25, .75]) { const a = document.elementFromPoint(r.left + r.width / 2, r.top + r.height * y)?.closest('a'); if (a && w.contains(a)) return a.href; } return ''; }, it.id); if (!u) return say(false, `${where}　${it.name}：按不到（輪播的照片被蓋住）`); links.set(u.split('#')[0], `${where}　輪播的照片`); return 'link'; }
  // 頁首的東西：回到最上面按（往下捲時頁首會收起來）；其他（被最下面 Save 鍵擋住的也算）捲到畫面中間，等捲動停好
  await el.evaluate((e) => { if (e.closest('.nav')) scrollTo({ top: 0, behavior: 'instant' }); else if (e.closest('.footer')) scrollTo({ top: 1e6, behavior: 'instant' }); else { const r = e.getBoundingClientRect(); if (r.left < 0 || r.right > innerWidth) e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); else if (r.top < 60 || (r.bottom > innerHeight - 90 && !e.closest('.ed-save'))) e.scrollIntoView({ block: 'center', behavior: 'instant' }); } }); await p.waitForTimeout(250);
  const cover = await el.evaluate((e) => { const r = e.getBoundingClientRect(); for (const [x, y] of [[.5, .5], [.2, .5], [.8, .5]]) { const t = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y); if (t && (e.contains(t) || t.contains(e) || t.closest('label')?.contains(e))) return ''; } const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t ? t.tagName + '.' + t.className : '畫面外'; }).catch(() => '');
  if (cover) return say(false, `${where}　${it.name}：按不到（被 ${String(cover).slice(0, 50)} 蓋住）`);
  if (it.href) { const u = it.href.split('#')[0]; if (!links.has(u)) links.set(u, `${where}　${it.name}`); return 'link'; }
  if (it.cur) return; // 現在已經選著的
  const url = p.url(); let ev = ''; const on = (x) => (ev ||= x); const f = () => on('選檔案'), pop = () => on('新視窗'); p.on('filechooser', f); p.on('popup', pop);
  await p.evaluate(WATCH); const t0 = Date.now();
  try { PHONE ? await el.tap({ timeout: 2500 }) : await el.click({ timeout: 2500 }); } catch (e) { p.off('filechooser', f); return say(false, `${where}　${it.name}：按不下去（${e.message.split('\n')[0].slice(0, 70)}）`); }
  if (/^(Bold|Italic)$/.test(it.name)) { const ok = await p.evaluate(() => window.__cmd() !== window.__q); p.off('filechooser', f); p.off('popup', pop); return say(ok, `${where}　${it.name}　${ok ? '接下來打的字會變' : '按了沒有反應'}`), true; }
  let ms = 0; for (let i = 0; i < 16 && !ms && !ev; i++) { ms = await p.evaluate(() => window.__t || (document.activeElement !== window.__f && document.activeElement?.matches('input,textarea') ? 1 : 0)).catch(() => 1); if (p.url() !== url) ms ||= Date.now() - t0; if (!ms) await p.waitForTimeout(60); }
  p.off('filechooser', f); p.off('popup', pop);
  say(!!(ms || ev), `${where}　${it.name}　${ms ? Math.round(ms) + 'ms' : ev || '按了沒有反應'}`); if (ms > 200) slow.push(`${where}　${it.name} ${Math.round(ms)}ms`);
  return true;
}
(async () => {
  const b = await chromium.launch(); const jobs = [];
  const open = async (login) => { const c = await b.newContext(PHONE ? { ...devices['iPhone 13'], viewport: { width: 393, height: 852 } } : { viewport: { width: 1440, height: 900 } }), p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => { if (!/ViewTransition|Transition was|localStorage/.test(e.message)) say(false, '程式錯誤 ' + e.message.slice(0, 120)); }); p.on('dialog', (d) => d.dismiss()); if (login) await require('./studio-mock-login.cjs')(p); return p; };
  // 一個情境：打開 → 列出 → 每按一個就重新打開
  const scene = (name, login, go, root) => (!process.env.ONLY || new RegExp(process.env.ONLY).test(name)) && jobs.push(async () => {
    const p = await open(login); await go(p); const items = await p.evaluate(LIST, root); let dirty = false;
    if (!items.length) say(false, `${name}：找不到按鍵`);
    for (const it of items) { if (dirty) { await go(p).catch(() => {}); await p.evaluate(LIST, root); }       let res; for (let t = 0; t < 2; t++) { // 不行就重新打開再試一次，兩次都不行才算壞
        res = null; if (t) { await go(p).catch(() => {}); await p.evaluate(LIST, root); }
        dirty = (await press(p, name, it, (ok, x) => (res = [ok, x])).catch((e) => { res = [false, `${name}　${it.name}：${e.message.split('\n')[0].slice(0, 90)}`]; return true; })) === true;
        if (!res || res[0]) break; dirty = true;
      }
      if (res) say(...res);
    }
    await p.context().close();
  });
  const at = (u) => async (p) => { await p.goto('about:blank'); await p.goto(BASE + u, { waitUntil: 'load' }); await p.waitForTimeout(900); };
  if (WHAT === 'site') {
    const pages = { '首頁': '', '全部文章': 'posts/', 'about AME': 'hall/diary/', 'article': 'hall/article/', 'album': 'hall/album/', 'bookshelf': 'hall/bookshelf/', '一本相冊': has(DEMO.album) && `album/${DEMO.album}/`, '文章': has(DEMO.photos) && `posts/${DEMO.photos}/`, '404': '404.html' };
    for (const [n, u] of Object.entries(pages)) if (u === false) skip(n); else scene(n, false, at(u), 'body > :not([class^="ed-"])');
    const nav = PHONE ? '[data-pd-btn]' : '.search-btn';
    scene(PHONE ? '選單' : '搜尋', false, async (p) => { await at('posts/')(p); await p.locator(nav).first().click(); await p.waitForTimeout(700); }, PHONE ? '[data-pdraw], .pdraw' : '.search');
    if (!has(DEMO.photos)) skip('文章預覽'); else scene('文章預覽', false, async (p) => { await at('')(p); await p.evaluate(() => document.querySelector('.psec').scrollIntoView({ behavior: 'instant' })); await p.waitForTimeout(700); await p.locator('.look-g .wcard a').first().click(); await p.waitForTimeout(1300); }, '.peek');
  } else {
    const side = async (p, u = '') => { await at(u)(p); if (PHONE) { await p.locator('.ed-mbar').click(); await p.waitForTimeout(450); } };
    scene('Studio 目錄', true, side, '.ed-side');
    const panel = (n, folder) => async (p) => { await side(p); await (folder ? p.locator('.ed-ptree .prow .nm').nth(n) : p.locator('.ed-side .srow .nm').filter({ hasText: new RegExp(`^${n}$`, 'i') }).first()).click(); await p.waitForSelector('.ed-pg:not([hidden]) .ed-row'); await p.waitForTimeout(700); await p.waitForTimeout(250); };
    for (const n of ['Header', 'Cover', "What's new!", 'article', 'photography', 'Footer', 'General']) scene(n, true, panel(n), '.ed-panel');
    for (const n of [0, 1, 2, 3]) scene(`第 ${n + 1} 個資料夾`, true, panel(n, true), '.ed-panel'); // 名稱 Ann 會改，照順序找
    // ⋯ 選單：資料夾、文章
    const more = (li, name) => scene(`⋯ ${name}`, true, async (p) => { await side(p); if (/文章/.test(name)) { await p.evaluate(() => document.querySelector('.ed-ptree li[data-file$="/article.json"] .car').click()); await p.waitForTimeout(500); } const m = p.locator(li).first(); await (PHONE ? m.tap() : m.click()); await p.waitForTimeout(350); }, '.ed-ctx');
    more('.ed-ptree .prow .more, .ed-ptree .prow [aria-label*="More"]', '資料夾');
    if (has(DEMO.photos)) more('.ed-ptree .qrow .more', '文章'); else skip('⋯ 文章');
    // 發文畫面
    scene('發文畫面', true, async (p) => { await side(p); await p.locator('.ed-ptree [aria-label^="New post"], .ed-ptree .addin').first().click(); await p.waitForTimeout(900); }, '.ed-cmp');
  }
  let i = 0; const T = Date.now(); const list = jobs;
  await Promise.all(Array.from({ length: JOBS }, async () => { while (i < list.length) { const j = list[i++]; await j().catch((e) => say(false, '中斷 ' + e.message.split('\n')[0])); } }));
  // 連結：每一個都打得開
  const c = await b.newContext(); const ls = [...links].filter(([u]) => /^https?:/.test(u));
  await Promise.all(ls.map(async ([u, w]) => { if (!u.startsWith(new URL(BASE).origin)) return say(true, `${w}　外部 ${u}`); const r = await c.request.get(u).catch(() => null); say(r && r.ok(), `${w}　${u} → ${r ? r.status() : '打不開'}`); }));
  console.log(`${PHONE ? 'iPhone' : 'Mac'} ${WHAT}：✓ ${good}　✗ ${bad}　${Math.round((Date.now() - T) / 1000)} 秒`); if (slow.length) console.log('慢（超過 0.2 秒）：\n' + slow.join('\n'));
  add(good, bad, none); await b.close(); process.exit(bad ? 1 : 0);
})();
