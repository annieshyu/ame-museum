// 反測試：每支檢查都在暫存的網站「故意弄壞一處」，要真的亮紅燈、而且是那一項；再換回沒弄壞的那一份，要回到全綠
// 用法：npm run check:self；ONLY=cover 只試這一支。修改或新增檢查時一定要跑，新檢查要在這裡加一列
// 弄壞的只有暫存資料夾裡那一份（check-site.cjs），repo 的 src/ 不動
const fs = require('fs'), path = require('path'), site = require('./check-site.cjs'), { run, GROUPS } = require('./check.cjs');
const CSS = 'src/styles/global.css', ED = 'src/editor/editor.css';
// [檢查, 弄壞什麼, 檔案, 原本的字（null＝加在最後）, 換成, 應該亮紅燈的那一行, { args 參數, env 只跑相關的那幾項 }]
const CASES = [
  ['cover', '封面上的名稱歪掉 12px', CSS, null, '.nav .brand{translate:12px 0!important}', /偏 /],
  ['views', '照片被壓扁', CSS, null, '.sec-latest .thumb,.sec-latest .cthumb{height:30px!important;min-height:0!important;aspect-ratio:auto!important}', /What's new!.*壓扁/],
  ['folder-links', 'Footer 開關沒有存進去', 'src/editor/folders.ts', "saveField(x.file, 'footer', on, '資料夾');", '', /Folders 表 重新整理後還是關的/],
  ['bookshelf', '篩選 Unread 亮錯書', 'src/bookshelf.ts', "unread: (b) => b.status !== 'read'", "unread: (b) => b.status === 'read'", /篩選 unread/],
  ['save', 'Copyright 開關存錯欄位', 'src/editor/panels.ts', "put('showCopyright', on)", "put('showCopyrigh', on)", /Footer › Copyright/, { env: { ONLY: 'Footer' } }],
  ['save-button', '沒存到卻寫 Saved', 'src/editor/ui.ts', "'Not saved. Tap to retry'", "'Saved'", /沒存到：變紅/],
  ['publish', '有修改卻說是最新的', 'src/editor/ui.ts', "setBarText('Changes not published', 'new')", "setBarText('Up to date')", /有修改沒發佈/],
  ['panel-pages', '面板的列沒對齊', ED, null, '.ed-pg .ed-row{margin-right:8px!important}', /沒對齊/, { env: { ONLY: '2,3,4' } }],
  ['slider', '手指碰到線就會改值', 'src/editor/controls.ts', 'if (Math.abs(t.clientX - knob) <= NEAR) s =', 's =', /從線上拖/],
  ['studio-swipe', '往下滑關不掉', 'src/editor/swipe.ts', 'if (busy || !phone() ||', 'if (phone() ||', /往下滑，關掉/],
  ['buttons', 'Bold 按了沒反應', 'src/editor/article.ts', "() => cmd('bold')", '() => {}', /Bold　按了沒有反應/, { args: ['iphone', 'studio'], env: { ONLY: '發文' } }],
  ['compose', '照片的地點資料（GPS）沒刪掉', 'src/editor/exif.ts', 'if (!drop) parts.push(', 'parts.push(', /GPS/, { env: { ONLY: '文章插 ' } }],
  ['studio-effect', 'Footer 的字級滑桿沒有作用', 'src/editor/live.ts', "set('--footer-size', String(num(j.size, 100) / 100));", '', /Size .*網站沒有變/, { args: ['Footer', 'mac'], env: { ONLY: 'Size' } }],
  ['studio-isolation', '改 Footer 字級，頁首跟著變淡', 'src/editor/live.ts', "set('--footer-size', String(num(j.size, 100) / 100));", "set('--footer-size', String(num(j.size, 100) / 100)); document.querySelector<HTMLElement>('.nav')!.style.opacity = num(j.size, 100) === 100 ? '' : '.5';", /Size/, { args: ['Footer'], env: { ONLY: 'Size' } }],
  ['studio-motion', 'Speed 改了還是一樣快', 'src/components/AllArticles.astro', '(Number(rail.dataset.speed) || 4)', '4', /All articles Autoplay/, { args: ['mac'] }],
  ['look-keep', '圓角存了，重建後不見', 'src/theme-css.ts', 'out.push(`${sel}{--radius:${radiusCss(c)}}`)', 'void 0', /Corners 存了，重建後不見/],
];
(async () => {
  const list = CASES.filter(([n]) => !process.env.ONLY || process.env.ONLY.split(',').includes(n)), clean = {}, res = [];
  const two = (n) => Object.values(GROUPS).flat().some((g) => g[0] === n && g[3]?.two), q = [...list];
  const one = async ([name, what, file, from, to, want, o = {}]) => {
    const folders = two(name) ? 2 : 1, x = [name, o.args || []];
    const change = (dir) => { const f = path.join(dir, file), s = fs.readFileSync(f, 'utf8'); if (from !== null && s.split(from).length !== 2) throw new Error(`${file} 裡找不到要弄壞的那一行（程式改過了，請更新這一列）`); fs.writeFileSync(f, from === null ? s + '\n' + to + '\n' : s.replace(from, () => to)); };
    let red, green, note = '';
    try {
      const bad = await site.open({ folders, change });
      try { red = await run(x, { ...o.env, BASE: bad.url, SITE: bad.dir }, false); } finally { bad.stop(); }
      const ok = await (clean[folders] ||= site.open({ folders })); green = await run(x, { ...o.env, BASE: ok.url, SITE: ok.dir }, false);
    } catch (e) { note = e.message.slice(0, 200); }
    const hit = red?.fails.find((f) => want.test(f)), pass = !!hit && green && !green.bad; res.push(pass);
    console.log(`${pass ? '✓' : '✗'} ${name}｜弄壞：${what}｜${hit ? `亮紅燈：${hit.slice(0, 90)}` : `沒抓到 ${note || red?.fails.slice(0, 2).join('；').slice(0, 300) || ''}`}｜${green ? (green.bad ? `復原後還有 ${green.bad} 項沒過：${green.fails.slice(0, 2).join('；').slice(0, 300)}` : `復原後全綠（${green.good} 項）`) : '復原沒跑'}`);
  };
  for (const n of new Set(list.map(([n]) => (two(n) ? 2 : 1)))) clean[n] = site.open({ folders: n });
  try { await Promise.all([0, 1].map(async () => { while (q.length) await one(q.shift()); })); } finally { for (const s of Object.values(clean)) (await s.catch(() => null))?.stop(); }
  const miss = Object.values(GROUPS).flat().map((g) => g[0]).filter((n) => !CASES.some((c) => c[0] === n)); if (miss.length) console.log(`✗ 還沒有反測試：${miss.join('、')}`);
  const no = res.filter((r) => !r).length; console.log(`\n反測試：${res.length - no}／${res.length} 支抓得到`); process.exitCode = no || miss.length ? 1 : 0;
})();
