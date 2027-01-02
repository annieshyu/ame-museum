// 一個指令跑完一組檢查，印白話總表（package.json 的 check:*）。*-check.cjs 各自檢查，這裡負責叫它們、算總分
// 用法：npm run check:cover   在暫存資料夾建一份「現在的程式＋示範內容」來檢查（tools/fixtures/；不碰 src/）
//   npm run check:all         全部跑完；npm run check:serve 只把那一份開在 http://localhost:8765/preview/（自己看、或單獨跑一支）
//   BASE=網址                  檢查別的網址，例如預覽網址（沒有文章時，文章的項目寫「沒檢查到」）
//   REAL=1                    不放示範內容，用現在真的內容；PANEL=Header 只檢查一個面板
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), site = require('./check-site.cjs');
const ROOT = path.join(__dirname, '..'), P = process.env.PANEL;
// 每組：[檢查, 參數, 白話說明, 選項]。local＝只能檢查暫存的那一份；two＝用有兩個文章資料夾的那一份；parts＝拆成幾份同時跑；size＝佔幾格（一共 4 格，滿了就排隊，免得太擠而假失敗）
const GROUPS = {
  cover: [['cover', [], '封面的名稱、細線、選單對齊']],
  views: [['views', [], '首頁文章區的五種排法']],
  links: [['folder-links', [], '選單、頁尾、Folders 表、改名互相一致']],
  shelf: [['bookshelf', [], '書櫃：篩選、抽書、轉面、首頁入口']],
  save: [['save', [], '每種修改存檔後還在'], ['save-button', [], 'Save 鍵'], ['publish', [], 'Publish 提示（假的，不會發佈）']],
  panel: [['panel-pages', [], '設定面板每一頁的進出、對齊'], ['slider', [], 'iPhone 滑桿不會誤拖'], ['studio-swipe', [], 'iPhone 往下滑關閉']],
  buttons: [['buttons', ['mac', 'site'], 'Mac 網站每個按鈕', { size: 4 }], ['buttons', ['mac', 'studio'], 'Mac Studio 每個按鈕', { size: 4 }], ['buttons', ['iphone', 'site'], 'iPhone 網站每個按鈕', { size: 4 }], ['buttons', ['iphone', 'studio'], 'iPhone Studio 每個按鈕', { size: 4 }]],
  compose: [['compose', [], '寫文章、發照片、改舊文章', { parts: 3 }]],
  studio: [
    ['studio-effect', [P || 'all', 'mac'], 'Mac 每個設定改了馬上變', { size: 4 }], ['studio-effect', [P || 'all', 'iphone'], 'iPhone 每個設定改了馬上變', { size: 4 }],
    ['studio-isolation', P ? [P] : [], '改一個設定，別的不跟著變', { local: 1, parts: 4 }],
    ['studio-motion', ['mac'], 'Mac 自動播放、換照片、重新整理後還在', { two: 1 }], ['studio-motion', ['iphone'], 'iPhone 自動播放、換照片、重新整理後還在', { two: 1 }],
    ['look-keep', [], '字型、顏色存了，重建後還在'],
  ],
};
// 測不到、只能用真 iPhone 看的：清單的正本在 ame-verify
const phone = () => (fs.readFileSync(path.join(ROOT, '.claude/skills/ame-verify/SKILL.md'), 'utf8').split('## 真 iPhone 快檢清單')[1] || '').split('\n## ')[0].split('\n').filter((l) => /^\d+\. /.test(l));
const one = ([name, args, title], env, show = true) => new Promise((done) => {
  let out = ''; const t = Date.now(), c = spawn('node', [path.join(__dirname, `${name}-check.cjs`), ...args], { cwd: ROOT, env: { ...process.env, ...env } });
  c.stdout.on('data', (d) => (out += d)); c.stderr.on('data', (d) => (out += d));
  c.on('close', (code) => {
    const m = out.match(/^#計分 (\d+) (\d+) (\d+) (\d+)$/m), [good, bad, skip, look] = m ? m.slice(1).map(Number) : [0, 0, 0, 0];
    const fails = [...out.matchAll(/^\s*✗ ?(.*)$/gm)].map((x) => x[1]).filter((x) => !/^\d+ 項沒過/.test(x));
    if (show) console.log(`\n──── ${name} ${args.join(' ')}（${Math.round((Date.now() - t) / 1000)} 秒）\n${out.replace(/^#計分.*\n?/m, '').trim()}`);
    done({ id: `${name} ${args.join(' ')}`.trim(), title, good, bad: bad || +(code !== 0), skip, look, fails, out, broke: !m || (code !== 0 && !bad) });
  });
});
// 可以拆的拆成幾份同時跑，分數加起來
const run = async (x, env, show = true) => {
  const n = x[3]?.parts || 1; if (n === 1) return one(x, env, show);
  const all = await Promise.all(Array.from({ length: n }, (_, i) => one(x, { ...env, PART: `${i + 1}/${n}` }, show)));
  const some = all.filter((r) => !/^#計分 0 0 0 0$/m.test(r.out)), rs = some.length ? some : all /* 項目太少時，有的份是空的 */, add = (k) => rs.reduce((t, r) => t + r[k], 0);
  return { ...rs[0], good: add('good'), bad: add('bad'), skip: add('skip'), look: add('look'), fails: rs.flatMap((r) => r.fails), out: rs.map((r) => r.out).join('\n'), broke: rs.some((r) => r.broke) };
};
module.exports = { GROUPS, run };
if (require.main === module) (async () => {
  const what = process.argv[2], list = what === 'all' ? Object.values(GROUPS).flat() : GROUPS[what];
  if (what === 'serve') { const s = await site.open({ port: +process.env.PORT || 8765, demo: !process.env.REAL }); console.log(`開好了：${s.url}（Ctrl+C 關掉）`); const end = () => { s.stop(); process.exit(0); }; process.on('SIGINT', end); process.on('SIGTERM', end); return; }
  if (!list) { console.error('用法：node tools/check.cjs ' + ['all', 'serve', ...Object.keys(GROUPS)].join('|')); process.exit(2); }
  const far = process.env.BASE, demo = !process.env.REAL, sites = {}, res = [], T = Date.now();
  const at = async (o = {}) => { if (far && !o.local) return { BASE: far }; const k = o.two && demo ? 2 : 1; sites[k] ||= await site.open({ demo, folders: k }); return { BASE: sites[k].url, SITE: sites[k].dir }; };
  console.log(`檢查：${far || (demo ? '現在的程式＋示範內容（暫存）' : '現在的程式和內容（暫存）')}`);
  // 一共 4 格，輪到的先跑；沒過的最後自己單獨再跑一次，還是沒過才算真的
  const SLOTS = 4, cost = (x) => Math.min(SLOTS, x[3]?.size || x[3]?.parts || 1), again = []; let used = 0, wake = () => {};
  try {
    const envs = []; for (const x of list) envs.push(await at(x[3])); // 先把要用的網站建好
    await Promise.all(await list.reduce(async (p, x, i) => {
      const all = await p; while (used + cost(x) > SLOTS) await new Promise((r) => (wake = r));
      used += cost(x); all.push(run(x, envs[i]).then((r) => { res[i] = r; if (r.bad) again.push(i); used -= cost(x); wake(); })); return all;
    }, Promise.resolve([])));
    for (const i of again) { const a = await run(list[i], envs[i]); res[i] = a.bad ? a : { ...a, again: res[i].fails }; }
  } finally { Object.values(sites).forEach((s) => s.stop()); }
  const sum = (k) => res.reduce((n, r) => n + r[k], 0);
  console.log(`\n════ 總表（${Math.round((Date.now() - T) / 60000)} 分鐘）\n過了 ${sum('good')} 項｜沒過 ${sum('bad')} 項｜沒檢查到 ${sum('skip')} 項｜要人看一下 ${sum('look')} 項\n`);
  for (const r of res) {
    console.log(`${r.bad ? '✗' : '✓'} ${r.title}：過 ${r.good}${r.bad ? `、沒過 ${r.bad}` : ''}${r.skip ? `、沒檢查到 ${r.skip}` : ''}${r.look ? `、要看 ${r.look}` : ''}${r.broke ? '（檢查中途停掉）' : ''}${r.again ? `（第一次沒過、重跑過了：${r.again.slice(0, 3).join('；').slice(0, 160)}）` : ''}　${r.id}`);
    if (r.bad) r.fails.slice(0, 12).forEach((f) => console.log(`    ・${f.slice(0, 180)}`));
  }
  const p = phone(); if (p.length) console.log(`\n只能用真 iPhone 驗（${p.length} 項，這裡測不到）\n${p.join('\n')}`);
  process.exitCode = res.some((r) => r.bad) ? 1 : 0;
})().catch((e) => { console.error('✗ 跑不起來：' + e.message); process.exit(1); });
