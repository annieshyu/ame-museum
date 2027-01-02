// 檢查用的暫存網站：複製一份 repo 到暫存資料夾，放進示範內容（tools/fixtures/）再建、再開。repo 裡的 src/ 完全不碰
//   demo＝放示範內容；folders: 2＝再多一個文章資料夾（選單會多一層）；change＝建之前改暫存那一份（反測試用）
const { execFile } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const ROOT = path.resolve(__dirname, '..'), FIX = path.join(__dirname, 'fixtures');
const TYPE = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', txt: 'text/plain; charset=utf-8', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', avif: 'image/avif', woff2: 'font/woff2' };
function copy({ demo = true, folders = 1, from = ROOT } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ame-site-'));
  for (const f of ['src', 'public', 'astro.config.mjs', 'package.json', 'tsconfig.json']) if (fs.existsSync(path.join(from, f))) fs.cpSync(path.join(from, f), path.join(tmp, f), { recursive: true });
  // 套件用連結；建置的快取各自一份，同時建兩份也不會混到內容
  fs.mkdirSync(path.join(tmp, 'node_modules')); for (const f of fs.readdirSync(path.join(ROOT, 'node_modules'))) if (!['.astro', '.vite'].includes(f)) fs.symlinkSync(fs.realpathSync(path.join(ROOT, 'node_modules', f)), path.join(tmp, 'node_modules', f));
  if (demo) {
    const posts = path.join(tmp, 'src/content/posts');
    for (const f of fs.readdirSync(posts)) if (f[0] !== '_') fs.rmSync(path.join(posts, f), { recursive: true }); // 暫存那一份只留示範內容，結果才不會跟著真的文章變
    fs.cpSync(path.join(FIX, 'posts'), posts, { recursive: true });
    fs.cpSync(path.join(FIX, 'uploads'), path.join(tmp, 'src/assets/uploads'), { recursive: true });
    // 書櫃：現在 75 本都是 read、沒有精選，篩選會測不出來 → 暫存那一份挑幾本改成精選、未讀
    const bf = path.join(tmp, 'src/data/books.json'), books = JSON.parse(fs.readFileSync(bf, 'utf8'));
    books.forEach((b, i) => { if (i % 9 === 4) b.status = 'unread'; }); books.filter((b) => b.cover).forEach((b, i) => { if (i % 15 === 2) b.featured = true; }); fs.writeFileSync(bf, JSON.stringify(books));
    if (folders > 1) {
      fs.cpSync(path.join(FIX, 'halls'), path.join(tmp, 'src/content/halls'), { recursive: true });
      for (const id of ['demo-tea', 'demo-sea']) { const f = path.join(posts, id, 'index.md'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('hall: article', 'hall: demo-notes')); }
    }
  }
  return tmp;
}
const clean = (tmp) => fs.rmSync(tmp, { recursive: true, force: true }); // 只刪 copy() 自己建的那一份
const build = (tmp) => new Promise((ok, no) => execFile(process.execPath, [path.join(ROOT, 'node_modules/astro/bin/astro.mjs'), 'build'], { cwd: tmp, maxBuffer: 1 << 26, env: { ...process.env, SITE_BASE: '/preview' } }, (e, out, err) => (e ? no(new Error('網站建不起來：' + (err || out).slice(-800))) : ok())));
async function open(opt = {}) {
  const tmp = copy(opt), dir = path.join(tmp, 'dist');
  try { opt.change?.(tmp); await build(tmp); } catch (e) { clean(tmp); throw e; }
  const srv = http.createServer((q, r) => {
    const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); let f = path.join(dir, u.replace(/^\/preview/, ''));
    if (u === '/') return r.writeHead(200, { 'content-type': TYPE.html }).end('live'); // 正式網站的位置：View site 連得到就好
    if (!u.startsWith('/preview') || !f.startsWith(dir)) return r.writeHead(404).end();
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f)) return r.writeHead(404).end();
    r.writeHead(200, { 'content-type': TYPE[path.extname(f).slice(1)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise((k) => srv.listen(opt.port || 0, k));
  return { dir: tmp, url: `http://localhost:${srv.address().port}/preview/`, stop: () => { srv.close(); srv.closeAllConnections?.(); clean(tmp); } };
}
module.exports = { copy, build, open, clean };
