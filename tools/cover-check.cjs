// 封面檢查：AME museum 有沒有對準封面標題的位置、有沒有壓到細線（含 iPhone 狀態列晚一步出現、轉向、捲動後回來、字型慢、重新整理）
// 用法：node tools/cover-check.cjs [截圖資料夾]   BASE=網址 可檢查真網址
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8765/preview/', OUT = process.argv[2];
const UP = { width: 393, height: 852 }, SIDE = { width: 852, height: 393 }, MAC = { width: 1440, height: 900 };
const A = { top: 59, bottom: 34, left: 0, right: 0 }, L = { top: 0, bottom: 21, left: 59, right: 59 }, NO = { top: 0, bottom: 0, left: 0, right: 0 };
let bad = 0;
(async () => {
  const b = await chromium.launch();
  const run = async (lab, vp, first, go, slow) => {
    const c = await b.newContext(vp === MAC ? { viewport: vp } : { ...devices['iPhone 13'], viewport: vp, deviceScaleFactor: 2 }), p = await c.newPage(), s = await c.newCDPSession(p);
    const bar = (i) => s.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: i.top, topMax: i.top, bottom: i.bottom, bottomMax: i.bottom, left: i.left, leftMax: i.left, right: i.right, rightMax: i.right } });
    if (slow) await p.route(/\.woff2/, async (r) => { await new Promise((f) => setTimeout(f, 2500)); await r.continue(); });
    await require('./studio-mock-login.cjs')(p); await bar(first);
    await p.goto(BASE, { waitUntil: slow ? 'domcontentloaded' : 'load' }); await p.waitForTimeout(slow ? 5000 : 2200);
    const to = async (y) => { await p.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y); await p.waitForTimeout(1000); };
    if (go) await go({ p, bar, to, size: (v) => p.setViewportSize(v) }); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => {
      const box = (e) => { const k = document.createRange(); k.selectNodeContents(e); return k.getBoundingClientRect(); };
      const n = box(document.querySelector('.nav .brand')), h = box(document.querySelector('.hero h1')), l = document.querySelector('.cover-rule').getBoundingClientRect(), m = document.querySelector('.cover-nav').getBoundingClientRect();
      return { dx: n.left + n.width / 2 - h.left - h.width / 2, dy: n.top + n.height / 2 - h.top - h.height / 2, line: l.top - n.bottom, menu: m.top - l.bottom, y: scrollY };
    });
    // 往下捲：縮回 Header 時要在頁首裡
    if (OUT) await p.screenshot({ path: `${OUT}/${lab}.png` });
    await to(vp.height * 1.0 + 200); const end = await p.evaluate(() => { const n = document.querySelector('.nav .brand').getBoundingClientRect(), v = document.querySelector('.nav').getBoundingClientRect(); return n.top >= v.top - 1 && n.bottom <= v.bottom + 1 && n.left >= 0; });
    const ok = Math.abs(r.dx) < 1.5 && Math.abs(r.dy) < 1.5 && r.line > 0 && r.menu > 0 && r.y === 0 && end; if (!ok) bad++;
    console.log(`${ok ? '✓' : '✗'} ${lab}　偏 ${r.dx.toFixed(1)}, ${r.dy.toFixed(1)}　離細線 ${r.line.toFixed(0)}　細線到連結 ${r.menu.toFixed(0)}　回 Header ${end ? '✓' : '✗'}`); await c.close();
  };
  const jobs = [
    ['iPhone 直拿', UP, A], ['iPhone 狀態列晚出現', UP, NO, ({ bar }) => bar(A)], ['iPhone 畫面變高', { width: 393, height: 760 }, A, ({ size }) => size(UP)],
    ['iPhone 直拿轉橫拿', UP, A, async ({ bar, size }) => { await size(SIDE); await bar(L); }], ['iPhone 橫拿', SIDE, L], ['iPhone 橫拿轉直拿', SIDE, L, async ({ bar, size }) => { await size(UP); await bar(A); }],
    ['iPhone 捲動中狀態列變', UP, NO, async ({ to, bar }) => { await to(900); await bar(A); await to(0); }], ['iPhone 重新整理', UP, A, async ({ p, to }) => { await to(900); await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(1500); await to(0); }],
    ['iPhone 字型慢', UP, A, null, true], ['iPhone 小', { width: 375, height: 667 }, NO],
    ['Mac', MAC, NO], ['Mac 視窗變大', { width: 1100, height: 700 }, NO, ({ size }) => size(MAC)], ['Mac 只變高', MAC, NO, ({ size }) => size({ width: 1440, height: 1000 })], ['Mac 字型慢', MAC, NO, null, true], ['Mac 重新整理', MAC, NO, async ({ p }) => { await p.reload({ waitUntil: 'load' }); }],
  ];
  await Promise.all([0, 1, 2, 3].map(async (k) => { for (let j; (j = jobs.shift());) await run(...j).catch((e) => { bad++; console.log('✗', j[0], e.message.split('\n')[0]); }); }));
  await b.close(); process.exit(bad ? 1 : 0);
})();
