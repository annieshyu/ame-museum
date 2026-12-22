// 發文畫面檢查：開著時不自動重新整理、改舊文章和舊相冊不掉照片、GPS 會刪掉、地點排隊查、裁過的照片都有傳
// 用法：node tools/compose-check.cjs   BASE=網址 可檢查真網址（假登入，不會存）；要先有 Pillow（做測試照片）
const { chromium, devices } = require('playwright'); const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const BASE = process.env.BASE || 'http://localhost:8765/preview/', ROOT = path.resolve(__dirname, '..') + '/';
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'ame-')) + '/';
execFileSync('python3', ['-I', '-c', `
from PIL import Image
for i in range(5):
    e=Image.Exif(); g=e.get_ifd(0x8825); g.update({1:'N',2:(25.0+(i//3),2.0,1.0),3:'E',4:(121.0,33.0,1.0)}); e[0x8825]=g; e[0x0112]=6 if i==1 else 1
    Image.new('RGB',(2000,1500),(40*i,90,120)).save('${T}p%d.jpg'%i,exif=e,quality=90)
e=Image.Exif(); g=e.get_ifd(0x8825); g.update({1:'N',2:(25.0,2.0,1.0)}); Image.new('RGB',(300,200)).save('${T}p.png',exif=e)`]);
let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${t}`); };
const meta = (b64) => { const f = T + Math.random() + '.img'; fs.writeFileSync(f, Buffer.from(b64, 'base64')); return JSON.parse(execFileSync('python3', ['-I', '-c', `
import sys,json
from PIL import Image
i=Image.open(sys.argv[1]); i.load(); e=i.getexif(); print(json.dumps({'gps':bool(e.get_ifd(0x8825)),'o':e.get(0x0112,1),'w':i.width,'h':i.height}))`, f])); };
(async () => {
  const b = await chromium.launch();
  const start = async (sub = '', phone = false) => {
    const c = await b.newContext(phone ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 } }), p = await c.newPage(); p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => say(false, '程式錯誤 ' + e.message));
    await require('./studio-mock-login.cjs')(p);
    const s = { p, c, blobs: [], geo: [], ver: null, navs: 0 };
    await p.route('**/git/blobs', async (r) => { s.blobs.push(JSON.parse(r.request().postData())); const n = s.blobs.length; await new Promise((x) => setTimeout(x, 100)); await r.fulfill({ status: 200, contentType: 'application/json', body: `{"sha":"b${n}"}` }); });
    await p.route('https://raw.githubusercontent.com/**', (r) => { const f = ROOT + decodeURIComponent(new URL(r.request().url()).pathname.split('/main/')[1]); return fs.existsSync(f) ? r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(f), contentType: 'image/jpeg' }) : r.fulfill({ status: 404 }); });
    await p.route('https://nominatim.openstreetmap.org/**', (r) => { s.geo.push(Date.now()); return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"address":{"city":"Taipei","country":"Taiwan"}}' }); });
    await p.route('**/version.txt**', (r) => (s.ver ? r.fulfill({ status: 200, body: s.ver }) : r.continue()));
    p.on('framenavigated', (f) => { if (f === p.mainFrame()) s.navs++; });
    await p.goto(BASE + sub, { waitUntil: 'load' }); await p.waitForTimeout(1500);
    if (phone) { await p.locator('.ed-mbar').click(); await p.waitForTimeout(500); }
    return s;
  };
  const edit = async (s, id) => { // 目錄裡找到那一篇 → ⋯ → Edit
    await s.p.evaluate(() => document.querySelectorAll('.ed-ptree .car').forEach((e) => e.click())); await s.p.waitForTimeout(400);
    const title = fs.readFileSync(`${ROOT}src/content/posts/${id}/index.md`, 'utf8').match(/^title: ["']?(.*?)["']?$/m)[1];
    await s.p.locator('.ed-side li, .ed-side .prow').filter({ hasText: title }).last().locator('button.more').last().evaluate((e) => e.click());
    await s.p.locator('.ed-ctx button', { hasText: /^Edit$/ }).click(); await s.p.waitForTimeout(1500);
  };
  const newPost = async (s, files) => { const r = s.p.locator('.ed-side .prow').filter({ hasText: 'dear diary' }).first(); const [f] = await Promise.all([s.p.waitForEvent('filechooser'), r.locator('button[title="New post"], button[aria-label="New post"]').first().evaluate((e) => e.click())]); await f.setFiles(files); await s.p.waitForTimeout(1500); };
  const toEnd = async (s) => { if (await s.p.getByText('Text only').count()) await s.p.getByText('Text only').click(); let i = 0; while (!(await s.p.locator('.ed-cmp-share').count()) && i++ < 30) await s.p.locator('.ed-cmp-head .r').click(); };
  const saved = async (s) => { await s.p.locator('.ed-cmp-head .sv').click(); await s.p.waitForFunction(() => document.querySelector('.ed-cmp-head .sv')?.textContent === 'Save', null, { timeout: 30000 }); await s.p.waitForTimeout(300); return s.blobs.filter((x) => x.encoding === 'utf-8').map((x) => x.content).pop() || ''; };
  const imgs = (t) => (t.match(/!\[[^\]]*\]\([^)\s]+/g) || []).map((x) => x.split('](')[1]).join();
  const cover = (t) => (t.match(/^cover: (.*)$/m) || [])[1];
  const orig = (id) => fs.readFileSync(`${ROOT}src/content/posts/${id}/index.md`, 'utf8');
  const jobs = [];
  for (const phone of [false, true]) for (const id of ['hello-museum', 'test-barn', 'test-album-light', 'test-album-windows']) jobs.push(async () => {
    const s = await start('', phone); await edit(s, id); await toEnd(s); await s.p.locator('.ed-cmp-cap input.t').fill('New title'); const t = await saved(s), o = orig(id);
    const body = (x) => x.split(/^---$/m).slice(2).join('---').trim();
    say(/^title: New title$/m.test(t) && cover(t) === cover(o) && imgs(t) === imgs(o) && body(t) === body(o), `${phone ? 'iPhone' : 'Mac'} 改舊的 ${id}：封面 ${cover(t)}、照片 ${imgs(t).split(',').filter(Boolean).length} 張、內文都一樣`); await s.c.close();
  });
  jobs.push(async () => { // 舊相冊：寫標籤、裁一張、拿掉一張，其他留著
    const s = await start(); await edit(s, 'test-album-light'); await s.p.locator('.ed-cmp-th[data-i]').nth(1).click(); await s.p.locator('.ed-cmp-chips button', { hasText: /^1:1$/ }).click(); await s.p.locator('.ed-cmp-th[data-i] .x').nth(3).click();
    const t = await saved(s), m = imgs(t).split(','); const crop = s.blobs.find((x) => x.encoding === 'base64');
    const q = crop && meta(crop.content); say(m.length === 3 && m[0] === './cover.jpg' && m[1].startsWith('/uploads/') && m[2] === './light-2.jpg' && q.w === q.h && q.w > 1000, `舊相冊裁一張、刪一張：${m.join(' ')}（裁成 ${q?.w}×${q?.h}）`); await s.c.close();
  });
  jobs.push(async () => { // 新文章：5 張、裁 2 張；地點；Save 後繼續寫，網站更新也不能整理
    const s = await start(); await newPost(s, [0, 1, 2, 3, 4].map((i) => `${T}p${i}.jpg`));
    for (const i of [0, 1]) { await s.p.locator('.ed-cmp-th[data-i]').nth(i).click(); await s.p.waitForTimeout(100); await s.p.locator('.ed-cmp-chips button', { hasText: /^1:1$/ }).click(); await s.p.waitForTimeout(100); }
    await toEnd(s); const t = await saved(s), up = s.blobs.filter((x) => x.encoding === 'base64');
    say(imgs(t).split(',').length === 5 && up.length === 7, `新文章 5 張裁 2 張：傳 ${up.length} 次`); say(up.every((x) => !meta(x.content).gps), '發文畫面：照片都沒有 GPS');
    say(s.geo.length === 2 && s.geo[1] - s.geo[0] >= 1000 && (t.match(/Taipei, Taiwan/g) || []).length === 5, `5 張、2 個地方：查 ${s.geo.length} 次，隔 ${s.geo[1] - s.geo[0]}ms，5 張都有地點`);
    await s.p.locator('.ed-cmp-cap textarea').fill('still writing'); const n = s.navs; s.ver = 'zzz\nabc'; await s.p.waitForTimeout(12000); await s.p.evaluate(() => { document.activeElement.blur(); document.dispatchEvent(new Event('visibilitychange')); }); await s.p.waitForTimeout(1500);
    say(s.navs === n && (await s.p.locator('.ed-cmp-cap textarea').inputValue()) === 'still writing', 'Save 後繼續寫：網站更新了也不會整理，字還在');
    await s.p.locator('.ed-cmp-head .l').click(); while (!(await s.p.locator('.ed-cmp-ask').count())) await s.p.locator('.ed-cmp-head .l').click(); await s.p.getByText("Don't Save").click(); await s.p.waitForTimeout(11500); say(s.navs > n, '關掉發文畫面後，才自動整理'); await s.c.close();
  });
  jobs.push(async () => { // 切到別的 App 再回來
    const s = await start(); await newPost(s, [T + 'p0.jpg']); const n = s.navs; s.ver = 'zzz\nother'; await s.p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await s.p.waitForTimeout(2500); say(s.navs === n && await s.p.locator('.ed-cmp').count() === 1, '寫到一半切走再回來：還在'); await s.c.close();
  });
  jobs.push(async () => { // 文章頁直接插照片：GPS 拿掉、方向和大小不變
    for (const [f, o] of [['p0.jpg', 1], ['p1.jpg', 6], ['p.png', 1]]) { const s = await start('posts/test-barn/'); await s.p.locator('[data-ed$="#body"]').click(); await s.p.waitForTimeout(400); const [c] = await Promise.all([s.p.waitForEvent('filechooser'), s.p.locator('button[title="Insert photo"]').click()]); await c.setFiles(T + f); await s.p.waitForTimeout(2500); const m = meta(s.blobs.find((x) => x.encoding === 'base64').content); say(!m.gps && m.o === o && m.w === (f === 'p.png' ? 300 : 2000), `文章頁插 ${f}：沒有 GPS、方向 ${m.o}、${m.w}×${m.h}`); await s.c.close(); }
  });
  jobs.push(async () => { // 面板的 Edit photos：存好不會馬上整理，面板跟著更新
    const s = await start('album/test-album-windows/'); await s.p.evaluate(() => sessionStorage.setItem('ame-open', 'post')); await s.p.reload({ waitUntil: 'load' }); await s.p.locator('.ed-dbody button', { hasText: 'Edit photos' }).click(); await s.p.waitForSelector('.ed-cmp'); await s.p.waitForTimeout(800);
    await toEnd(s); await s.p.locator('.ed-cmp-cap input.t').fill('Panel title'); const n = s.navs; await saved(s); await s.p.waitForTimeout(2500);
    say(s.navs === n && await s.p.locator('.ed-cmp').count() === 1 && await s.p.locator('.ed-dbody input').first().inputValue() === 'Panel title', '面板 Edit photos：存好不會馬上整理，面板的字跟著更新'); await s.c.close();
  });
  const only = process.env.ONLY; if (only) jobs.splice(0, jobs.length, ...jobs.filter((j) => String(j).includes(only)));
  const q = jobs.slice(); await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) { const j = q.shift(); try { await j(); } catch (e) { say(false, '沒跑完：' + e.message.split('\n').slice(0, 4).join(' ')); } } }));
  await b.close(); console.log(bad ? `✗ ${bad} 項沒過` : '全部通過'); process.exit(bad ? 1 : 0);
})();
