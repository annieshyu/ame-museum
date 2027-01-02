// 所有 *-check.cjs 共用：網址、檔案位置、示範內容的名字、計分。網址和環境變數只在這裡定
//   BASE＝要檢查的網址（沒給＝http://localhost:PORT/preview/，PORT 沒給＝8765）
//   SITE＝那個網站的原始檔在哪個資料夾（沒給＝這個 repo；check.cjs 會給暫存的那一份）
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..') + '/', SITE = path.resolve(process.env.SITE || ROOT) + '/';
const BASE = (process.env.BASE || `http://localhost:${process.env.PORT || 8765}/preview/`).replace(/\/*$/, '/');
// 示範內容（tools/fixtures/posts/ 的資料夾名）
const DEMO = { words: 'demo-words', photos: 'demo-photos', short: 'demo-short', album: 'demo-album', album2: 'demo-album-uploads' };
const PHOTO = path.join(__dirname, 'fixtures/uploads/demo-1.jpg'); // 測試上傳用的照片
const has = (id) => fs.existsSync(`${SITE}src/content/posts/${id}/index.md`);

// 計分：照每一行開頭數（✓ 過、✗ 沒過、○ 沒檢查到、≠ ⚠ 要人看）。只印沒過的檢查，自己呼叫 add
// 結束時印一行給 check.cjs 讀；有沒過的、或一項都沒檢查到，一律算沒過，不會假過關
const n = { good: 0, bad: 0, skip: 0, look: 0 }; let own = false;
const add = (good, bad = 0, skip = 0, look = 0) => { if (!own) Object.assign(n, { good: 0, bad: 0, skip: 0, look: 0 }); own = true; n.good += good; n.bad += bad; n.skip += skip; n.look += look; };
const log = console.log;
console.log = (...a) => {
  log(...a); if (own) return; const t = String(a[0] ?? '').trimStart();
  if (/^[✓✗] (\d+　|\d+ 項|全部通過)/.test(a.join(' '))) return; // 各支自己的小結
  if (t[0] === '✓') n.good++; else if (t[0] === '✗') n.bad++; else if (/^[○－]/.test(t)) n.skip++; else if (/^[≠⚠]/.test(t)) n.look++;
};
process.on('exit', () => { log(`#計分 ${n.good} ${n.bad} ${n.skip} ${n.look}`); if (n.bad || !n.good) process.exitCode = 1; });
module.exports = { ROOT, SITE, BASE, DEMO, PHOTO, has, add };
