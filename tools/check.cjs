// 一個指令跑完一組檢查（package.json 的 check:*）。原本的 *-check.cjs 都不改，這裡只負責叫它們、讀結果
// 用法：npm run check:studio   預設檢查預覽網址；BASE=網址 檢查別的；LOCAL=1 先在本機建一份再檢查（合併前用）；PANEL=Header 只檢查一個面板
const { spawn, execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..'), P = process.env.PANEL;
// 每組：[檢查, 參數, 選項]。read＝它發現問題時也回報成功，要讀印出來的 ✗；local＝只能檢查本機；self＝自己會建網站
const GROUPS = {
  studio: [
    ['studio-effect', [P || 'all', 'mac'], { read: 1 }], ['studio-effect', [P || 'all', 'iphone'], { read: 1 }],
    ['studio-isolation', P ? [P] : [], { read: 1, local: 1 }],
    ['studio-motion', ['mac'], { read: 1 }], ['studio-motion', ['iphone'], { read: 1 }],
    ['look-keep', [], { self: 1 }],
  ],
  panel: [['panel-pages', []], ['slider', []], ['studio-swipe', []]],
  buttons: [['buttons', ['mac', 'site']], ['buttons', ['mac', 'studio']], ['buttons', ['iphone', 'site']], ['buttons', ['iphone', 'studio']]],
  save: [['save', []], ['save-button', []], ['publish', []]],
  compose: [['compose', []]],
  cover: [['cover', []]],
  views: [['views', []]],
  links: [['folder-links', []]],
};
const list = GROUPS[process.argv[2]];
if (!list) { console.error('用法：node tools/check.cjs ' + Object.keys(GROUPS).join('|')); process.exit(2); }

// 在本機建一份網站，開在 /preview/
const TYPE = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', txt: 'text/plain; charset=utf-8', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', avif: 'image/avif', woff2: 'font/woff2' };
async function local() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ame-site-')), dir = path.join(tmp, 'dist'); // 複製一份再建，同時跑兩組也不會互相蓋掉
  console.log('先在本機建一份網站…');
  for (const f of ['src', 'public', 'astro.config.mjs', 'package.json', 'tsconfig.json']) if (fs.existsSync(path.join(ROOT, f))) fs.cpSync(path.join(ROOT, f), path.join(tmp, f), { recursive: true });
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(tmp, 'node_modules'));
  execFileSync('npx', ['astro', 'build'], { cwd: tmp, stdio: 'pipe', env: { ...process.env, SITE_BASE: '/preview' } });
  const srv = http.createServer((q, r) => {
    const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); let f = path.join(dir, u.replace(/^\/preview/, ''));
    if (!u.startsWith('/preview') || !f.startsWith(dir)) return r.writeHead(404).end();
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f)) return r.writeHead(404).end();
    r.writeHead(200, { 'content-type': TYPE[path.extname(f).slice(1)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise((k) => srv.listen(0, k));
  return { port: srv.address().port, stop: () => { srv.close(); srv.closeAllConnections?.(); fs.rmSync(tmp, { recursive: true, force: true }); } }; // 只刪自己剛建的那一份
}
const run = (name, args, o, env) => new Promise((done) => {
  let out = ''; const t = Date.now(), c = spawn('node', [path.join(__dirname, `${name}-check.cjs`), ...args], { cwd: ROOT, env });
  c.stdout.on('data', (d) => (out += d)); c.stderr.on('data', (d) => (out += d));
  c.on('close', (code) => {
    const bad = code !== 0 || (o.read && (!out.trim() || /^\s*✗|開不起來|程式錯誤|檢查中斷|ERR /m.test(out)));
    const look = o.read ? (out.match(/^\s*[≠⚠?]/gm) || []).length : 0;
    console.log(`\n──── ${name} ${args.join(' ')}（${Math.round((Date.now() - t) / 1000)} 秒）\n${out.trim()}`);
    done({ name: `${name} ${args.join(' ')}`.trim(), bad, look });
  });
});
(async () => {
  const need = process.env.LOCAL || list.some(([, , o]) => o?.local), site = need ? await local() : null, res = [];
  const here = site && `http://localhost:${site.port}/preview/`;
  const BASE = process.env.LOCAL ? here : process.env.BASE || 'https://annieshyu.github.io/ame-museum/preview/';
  console.log(`檢查：${BASE}`);
  try { // 一個一個跑：同時跑太多會假失敗
    for (const [name, args, o = {}] of list) res.push(await run(name, args, o, { ...process.env, BASE: o.local ? here : BASE, ...(site ? { PORT: site.port } : {}) }));
  } finally { site?.stop(); }
  console.log('\n════ 結果');
  for (const r of res) console.log(`${r.bad ? '✗' : '✓'} ${r.name}${r.look ? `（另有 ${r.look} 項要看一下：≠、⚠）` : ''}`);
  process.exitCode = res.some((r) => r.bad) ? 1 : 0;
})().catch((e) => { console.error('✗ 跑不起來：' + (e.stderr?.toString() || e.message).slice(0, 800)); process.exit(1); });
