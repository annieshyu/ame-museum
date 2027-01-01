// 容量檢查：repo 的檔案、git 紀錄、建好的網站，任何一項超過 800 MB 就提醒（GitHub 的上限約 1 GB）。用法：npm run check:size
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), MAX = 800, git = (...a) => execFileSync('git', a, { cwd: ROOT, maxBuffer: 1 << 28 }).toString();
const dir = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => { const f = path.join(d, e.name); return n + (e.isDirectory() ? dir(f) : e.isFile() ? fs.statSync(f).size : 0); }, 0);
const files = git('ls-files', '-z').split('\0').filter((f) => f && fs.existsSync(path.join(ROOT, f))).reduce((n, f) => n + fs.statSync(path.join(ROOT, f)).size, 0);
const pack = git('count-objects', '-v').split('\n').reduce((n, l) => n + (/^size(-pack)?: (\d+)/.test(l) ? +l.split(': ')[1] * 1024 : 0), 0);
const dist = path.join(ROOT, 'dist'), rows = [['repo 的檔案', files], ['git 紀錄', pack]];
if (fs.existsSync(dist)) rows.push(['建好的網站（正式＋預覽，用 dist 乘 2 估）', dir(dist) * 2]); else console.log('沒有 dist，先 npm run build 才量得到建好的網站');
let over = 0;
for (const [n, b] of rows) { const mb = b / 1048576; if (mb > MAX) over++; console.log(`${mb > MAX ? '✗' : '✓'} ${n}：${mb.toFixed(1)} MB`); }
console.log(over ? `✗ 超過 ${MAX} MB，要提醒 Ann` : `✓ 都在 ${MAX} MB 以內`); process.exitCode = over ? 1 : 0;
