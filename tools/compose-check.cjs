// 發文畫面檢查：開著時不自動重新整理、改舊文章和舊相冊不掉照片、GPS 會刪掉、地點排隊查、裁過的照片都有傳
// 用法：node tools/compose-check.cjs   BASE=網址 可檢查真網址（假登入，不會存）；要先有 Pillow（做測試照片）
const ALBUM = JSON.parse(require('fs').readFileSync(__dirname + '/../src/content/halls/album.json', 'utf8')).name; // 相簿資料夾現在的名字（Ann 會改名）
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
  const saved = async (s) => { await s.p.locator('.ed-cmp-head .sv').click(); await s.p.waitForFunction(() => document.querySelector('.ed-cmp-head .sv')?.textContent === 'Save', null, { timeout: 30000 }); await s.p.waitForTimeout(300); return s.blobs.filter((x) => x.encoding === 'utf-8').map((x) => x.content).pop() || ''; };
  const imgs = (t) => (t.match(/!\[[^\]]*\]\([^)\s]+/g) || []).map((x) => x.split('](')[1]).join();
  const cover = (t) => (t.match(/^cover: (.*)$/m) || [])[1];
  const orig = (id) => fs.readFileSync(`${ROOT}src/content/posts/${id}/index.md`, 'utf8');
  const jobs = [];
  for (const phone of [false, true]) for (const id of ['hello-museum', 'test-barn', 'test-album-light', 'test-album-windows']) jobs.push(async () => {
    const s = await start('', phone); await edit(s, id); await s.p.locator('.ed-cmp-form > .t').fill('New title'); const t = await saved(s), o = orig(id);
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
    const t = await saved(s), up = s.blobs.filter((x) => x.encoding === 'base64');
    say(imgs(t).split(',').length === 5 && up.length === 7, `新文章 5 張裁 2 張：傳 ${up.length} 次`); say(up.every((x) => !meta(x.content).gps), '發文畫面：照片都沒有 GPS');
    say(s.geo.length === 2 && s.geo[1] - s.geo[0] >= 1000 && (t.match(/Taipei, Taiwan/g) || []).length === 5, `5 張、2 個地方：查 ${s.geo.length} 次，隔 ${s.geo[1] - s.geo[0]}ms，5 張都有地點`);
    await s.p.locator('.ed-cmp-form > .cap').fill('still writing'); const n = s.navs; s.ver = 'zzz\nabc'; await s.p.waitForTimeout(12000); await s.p.evaluate(() => { document.activeElement.blur(); document.dispatchEvent(new Event('visibilitychange')); }); await s.p.waitForTimeout(1500);
    say(s.navs === n && (await s.p.locator('.ed-cmp-form > .cap').inputValue()) === 'still writing', 'Save 後繼續寫：網站更新了也不會整理，字還在');
    await s.p.locator('.ed-cmp-head .l').click(); await s.p.getByText("Don't Save").click(); await s.p.waitForTimeout(11500); say(s.navs > n, '關掉發文畫面後，才自動整理'); await s.c.close();
  });
  jobs.push(async () => { // 切到別的 App 再回來
    const s = await start(); await newPost(s, [T + 'p0.jpg']); const n = s.navs; s.ver = 'zzz\nother'; await s.p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await s.p.waitForTimeout(2500); say(s.navs === n && await s.p.locator('.ed-cmp').count() === 1, '寫到一半切走再回來：還在'); await s.c.close();
  });
  jobs.push(async () => { // 文章頁直接插照片：GPS 拿掉、方向和大小不變
    for (const [f, o] of [['p0.jpg', 1], ['p1.jpg', 6], ['p.png', 1]]) { const s = await start('posts/test-barn/'); await s.p.locator('[data-ed$="#body"]').click(); await s.p.waitForTimeout(400); const [c] = await Promise.all([s.p.waitForEvent('filechooser'), s.p.locator('button[title="Insert photo"]').click()]); await c.setFiles(T + f); await s.p.waitForTimeout(2500); const m = meta(s.blobs.find((x) => x.encoding === 'base64').content); say(!m.gps && m.o === o && m.w === (f === 'p.png' ? 300 : 2000), `文章頁插 ${f}：沒有 GPS、方向 ${m.o}、${m.w}×${m.h}`); await s.c.close(); }
  });
  jobs.push(async () => { // 面板的 Edit photos：存好不會馬上整理，面板跟著更新
    const s = await start('album/test-album-windows/'); await s.p.evaluate(() => sessionStorage.setItem('ame-open', 'post')); await s.p.reload({ waitUntil: 'load' }); await s.p.locator('.ed-dbody button', { hasText: 'Edit photos' }).click(); await s.p.waitForSelector('.ed-cmp'); await s.p.waitForTimeout(800);
    await s.p.locator('.ed-cmp-form > .t').fill('Panel title'); const n = s.navs; await saved(s); await s.p.waitForTimeout(2500);
    say(s.navs === n && await s.p.locator('.ed-cmp').count() === 1 && await s.p.locator('.ed-dbody input').first().inputValue() === 'Panel title', '面板 Edit photos：存好不會馬上整理，面板的字跟著更新'); await s.c.close();
  });
  // ---- 一頁發照片（12/23）----
  const shot = async (s, n) => { if (process.env.SHOT) await s.p.screenshot({ path: `${process.env.SHOT}/${n}.png` }); };
  const chip = (s, t) => s.p.locator('.ed-cmp-chips > button', { hasText: new RegExp(`^${t}$`) }).click();
  const box = (s) => s.p.locator('.ed-cmp-frame').boundingBox();
  for (const phone of [false, true]) { const who = phone ? 'iPhone' : 'Mac';
    jobs.push(async () => { // 多張：箭頭、橫／直、Same ratio、標籤、打字不會被打斷、Preview
      const s = await start('', phone); await newPost(s, [0, 1, 2].map((i) => `${T}p${i}.jpg`)); const n = () => s.p.locator('.ed-cmp-area .n').textContent();
      await shot(s, `${who}_多張`);
      const seen = [await n()]; for (let i = 0; i < 3; i++) { await s.p.locator('.ed-cmp-area .rb.r').click(); seen.push(await n()); } await s.p.locator('.ed-cmp-area .rb.l').click(); seen.push(await n());
      say(seen.join() === '1 / 3,2 / 3,3 / 3,1 / 3,3 / 3', `${who} ‹ › 換照片：${seen.join('、')}`);
      await s.p.locator('.ed-cmp-th[data-i]').first().click(); await chip(s, '4:3'); await s.p.waitForTimeout(100); const h = await box(s); await s.p.locator('.ed-cmp-chips .v').click(); await s.p.waitForTimeout(100); const v = await box(s);
      say(Math.abs(h.width / h.height - 4 / 3) < .02 && Math.abs(v.width / v.height - 3 / 4) < .02, `${who} 4:3 橫、直：${(h.width / h.height).toFixed(2)}、${(v.width / v.height).toFixed(2)}`);
      await s.p.locator('.ed-cmp-chips .h').click(); await s.p.locator('.ed-cmp-sw input').click(); await s.p.waitForTimeout(150);
      const th = await s.p.locator('.ed-cmp-th[data-i]').evaluateAll((e) => e.map((x) => +(x.offsetWidth / x.offsetHeight).toFixed(2))); say(Math.abs(th[0] - 1.33) < .03 && Math.abs(th[1] - .75) < .03, `${who} Same ratio：橫的維持橫、直的維持直 ${th}`);
      await chip(s, '1:1'); say(await s.p.locator('.ed-cmp-chips .v').isDisabled(), `${who} 1:1 時橫／直不能按`); await chip(s, 'Original');
      // 只有一個編輯區：This photo／Post 切換
      const pv = s.p.frameLocator('.ed-cmp-pv iframe'), tab = (t) => s.p.locator('.ed-cmp-form .of button', { hasText: t }).click(), see = async (v) => { if (phone) await s.p.locator('.ed-cmp-head button', { hasText: v }).click(); await s.p.waitForTimeout(700); };
      await tab('This photo'); const f = s.p.locator('.ed-cmp-form'); await f.locator('.t').fill('Rainy window'); await f.locator('.cap').fill('A quiet day');
      const lv = await f.locator('select').inputValue(); await f.locator('select').selectOption('city'); say(lv === 'cc' && await f.locator('.ed-cmp-f input').first().inputValue() === 'Taipei', `${who} 地點自動帶，可改成只有城市`);
      await f.locator('input[type=date]').fill('2026-12-20'); await shot(s, `${who}_照片`);
      say(await s.p.locator('.ed-cmp-form').count() === 1 && await s.p.locator('.ed-cmp input[type=date]').count() === 1, `${who} 一次只有一組欄位`);
      await s.p.locator('.ed-cmp-area .rb.r').click(); const e2 = await f.locator('.t').inputValue(); await s.p.locator('.ed-cmp-area .rb.l').click(); say(e2 === '' && await f.locator('.t').inputValue() === 'Rainy window' && await f.locator('.cap').inputValue() === 'A quiet day', `${who} 換照片：每張各自的字`);
      await tab('Post'); await f.locator('.t').fill('Three days'); await f.locator('.cap').fill('First line **bold**'); await see('Preview'); await s.p.waitForSelector(".ed-cmp-pv.on"); await shot(s, `${who}_預覽文章`);
      say(await pv.locator('h1').first().innerText() === 'Three days' && await pv.locator('.post-body img').count() === 3 && await pv.locator('.plabel cite').first().innerHTML() === '<i>Rainy window</i>, 2026' && /^Taipei$/.test(await pv.locator('.plabel .pl-m').first().innerText()) && await pv.locator('.post-body strong').innerText() === 'bold', `${who} 預覽（文章）：標題、3 張、標籤、粗體都對`);
      if (!phone) { // Mac：邊改邊變、網頁不重新載入、換照片會捲過去、裁切也看得到
        await pv.locator('body').evaluate(() => (window.__same = 1)); const top = () => pv.locator('body').evaluate(() => scrollY);
        await f.locator('.t').fill('Four days'); await s.p.waitForTimeout(600); const t1 = await pv.locator('h1').first().innerText();
        const y0 = await top(); await s.p.locator('.ed-cmp-area .rb.l').click(); await s.p.waitForTimeout(1300); const y1 = await top(); await shot(s, `${who}_換照片`);
        const im = pv.locator('.post-body img').nth(2), r0 = await im.evaluate((e) => e.naturalWidth / e.naturalHeight); const c0 = Date.now(); await chip(s, '16:9'); let r1 = 0; while (Date.now() - c0 < 8000 && Math.abs(r1 - 16 / 9) > .03) { await s.p.waitForTimeout(200); r1 = await im.evaluate((e) => e.naturalWidth / e.naturalHeight); } const ms = Date.now() - c0; await chip(s, 'Original');
        say(t1 === 'Four days' && await pv.locator('body').evaluate(() => window.__same === 1), 'Mac 打字，左邊馬上變，網頁沒有重新載入'); say(y1 > y0 + 100, `Mac 換照片，預覽捲到那一張（${Math.round(y0)} → ${Math.round(y1)}）`); say(Math.abs(r0 - 4 / 3) < .02 && Math.abs(r1 - 16 / 9) < .03, `Mac 裁切，左邊照片跟著變（${r0.toFixed(2)} → ${r1.toFixed(2)}，${ms}ms）`);
        await f.locator('.t').fill('Three days'); await s.p.locator('.ed-cmp-th[data-i]').first().click();
      }
      await see('Edit'); await s.p.locator('.ed-cmp-form select').selectOption({ label: ALBUM }); await see('Preview'); await s.p.waitForSelector('.ed-cmp-pv.on'); await s.p.waitForTimeout(500); await shot(s, `${who}_預覽相冊`); await pv.locator('.tile').first().click(); await s.p.waitForTimeout(600); await shot(s, `${who}_預覽全螢幕`);
      say(await pv.locator('.tile').count() === 3 && !/photo/i.test(await pv.locator('.head .meta').innerText()) && await pv.locator('.lb-t').innerHTML() === '<i>Rainy window</i>, 2026', `${who} 預覽（相冊）：3 張、點照片全螢幕有標籤`);
      await see('Edit'); say(await s.p.locator('.ed-cmp-form > .t').inputValue() === 'Three days', `${who} 回到 Edit：字還在`); await s.c.close();
    });
    jobs.push(async () => { // 一張：一組欄位；正在打字時地點回來，字和游標都在；Share
      const s = await start('', phone); await newPost(s, [T + 'p0.jpg']); await shot(s, `${who}_一張`);
      say(await s.p.locator('.ed-cmp-label, .ed-cmp-area .rb, .ed-cmp-sw').count() === 0 && await s.p.locator('.ed-cmp-form input.t').count() === 1, `${who} 一張：只有一組欄位、沒有箭頭`);
      await s.p.locator('.ed-cmp-form > .t').fill('One'); await s.p.locator('.ed-cmp-share').click(); await s.p.waitForSelector('.ed-cmp-done'); const t = s.blobs.filter((x) => x.encoding === 'utf-8').pop().content;
      say(/^title: One$/m.test(t) && /^draft: false$/m.test(t) && imgs(t).split(',').length === 1 && /Taipei, Taiwan/.test(t), `${who} 一張 Share：公開、有照片、有地點`); await s.c.close();
    });
  }
  jobs.push(async () => { // 地點晚回來：正在打的字不會不見
    const s = await start(); await s.p.route('https://nominatim.openstreetmap.org/**', async (r) => { await new Promise((x) => setTimeout(x, 4000)); return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"address":{"city":"Taipei","country":"Taiwan"}}' }); });
    await newPost(s, [T + 'p0.jpg']); await s.p.locator('.ed-cmp-form > .t').click(); await s.p.keyboard.type('Slow typing goes on and on', { delay: 180 }); await s.p.waitForTimeout(1500);
    say(await s.p.locator('.ed-cmp-form > .t').inputValue() === 'Slow typing goes on and on' && await s.p.locator('.ed-cmp-f input').first().inputValue() === 'Taipei, Taiwan', '打字中地點回來：字沒斷，地點也填好'); await s.c.close();
  });
  const only = process.env.ONLY; if (only) jobs.splice(0, jobs.length, ...jobs.filter((j) => String(j).includes(only)));
  const q = jobs.slice(); await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) { const j = q.shift(); try { await j(); } catch (e) { say(false, '沒跑完：' + e.message.split('\n').slice(0, 4).join(' ')); } } }));
  await b.close(); console.log(bad ? `✗ ${bad} 項沒過` : '全部通過'); process.exit(bad ? 1 : 0);
})();
