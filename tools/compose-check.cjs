// 發文畫面檢查：開著時不自動重新整理、改舊文章和舊相冊不掉照片、GPS 會刪掉、地點排隊查、裁過的照片都有傳
// 用法：node tools/compose-check.cjs   PART=1/3 只跑三分之一（分開同時跑比較快）、ONLY=字 只跑有這個字的；BASE=網址 可檢查真網址（假登入，不會存）；要先有 Pillow（做測試照片）
const { BASE, DEMO, SITE: ROOT, has } = require('./check-env.cjs');
const ALBUM = JSON.parse(require('fs').readFileSync(ROOT + 'src/content/halls/album.json', 'utf8')).name; // 相簿資料夾現在的名字（Ann 會改名）
const { chromium, devices } = require('playwright'); const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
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
const back = (s, r) => { const x = s.blobs[Number(r.request().url().match(/blobs\/b(\d+)/)[1]) - 1]; return Buffer.from(x.content, x.encoding === 'base64' ? 'base64' : 'utf8'); }; // 傳過的檔案拿得回來
(async () => {
  const b = await chromium.launch();
  const start = async (sub = '', phone = false, side = true) => {
    const c = await b.newContext(phone ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 } }), p = await c.newPage(); p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => say(false, '程式錯誤 ' + e.message));
    const s = { p, c, gh: await require('./studio-mock-login.cjs')(p), blobs: [], geo: [], ver: null, navs: 0 };
    await p.route('**/git/blobs/b*', (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: back(s, r) }));
    await p.route('**/git/blobs', async (r) => { s.blobs.push(JSON.parse(r.request().postData())); const n = s.blobs.length; await new Promise((x) => setTimeout(x, 100)); await r.fulfill({ status: 200, contentType: 'application/json', body: `{"sha":"b${n}"}` }); });
    await p.route('https://raw.githubusercontent.com/**', (r) => { const f = ROOT + decodeURIComponent(new URL(r.request().url()).pathname.split('/main/')[1]); return fs.existsSync(f) ? r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(f), contentType: 'image/jpeg' }) : r.fulfill({ status: 404 }); });
    await p.route('https://nominatim.openstreetmap.org/**', (r) => { s.geo.push(Date.now()); return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"address":{"city":"Taipei","country":"Taiwan"}}' }); });
    await p.route('**/version.txt**', (r) => (s.ver ? r.fulfill({ status: 200, body: s.ver }) : r.continue()));
    p.on('framenavigated', (f) => { if (f === p.mainFrame()) s.navs++; });
    await p.goto(BASE + sub, { waitUntil: 'load' }); await p.waitForTimeout(1500);
    if (phone && side) { await p.locator('.ed-mbar').click(); await p.waitForTimeout(500); }
    return s;
  };
  const edit = async (s, id) => { // 目錄裡找到那一篇 → ⋯ → Edit
    await s.p.evaluate(() => document.querySelectorAll('.ed-ptree .car').forEach((e) => e.click())); await s.p.waitForTimeout(400);
    const title = fs.readFileSync(`${ROOT}src/content/posts/${id}/index.md`, 'utf8').match(/^title: ["']?(.*?)["']?$/m)[1];
    await s.p.locator('.ed-side li, .ed-side .prow').filter({ hasText: title }).last().locator('button.more').last().evaluate((e) => e.click());
    await s.p.locator('.ed-ctx button', { hasText: /^Edit$/ }).click(); await s.p.waitForTimeout(1500);
  };
  const newPost = async (s, files, hall = ALBUM) => { const r = s.p.locator('.ed-side .prow').filter({ hasText: hall }).first(); const plus = () => r.locator('button[title="New post"], button[aria-label="New post"]').first().evaluate((e) => e.click()); if (hall !== ALBUM) { await plus(); await s.p.waitForTimeout(900); } /* 文章：先開始寫，照片從格式列放 */ const [f] = await Promise.all([s.p.waitForEvent('filechooser'), hall === ALBUM ? plus() : s.p.locator('.ed-art-bar button[title="Photo"]').click()]); await f.setFiles(files); await s.p.waitForTimeout(1500); };
  const saved = async (s) => { await s.p.locator('.ed-cmp-foot .sv').click(); await s.p.waitForTimeout(150); await s.p.waitForFunction(() => !document.querySelector('.ed-cmp-foot')?.classList.contains('busy'), null, { timeout: 30000 }); await s.p.waitForTimeout(300); return s.blobs.filter((x) => x.encoding === 'utf-8').map((x) => x.content).pop() || ''; };
  const imgs = (t) => (t.match(/!\[[^\]]*\]\([^)\s]+/g) || []).map((x) => x.split('](')[1]).join();
  const cover = (t) => (t.match(/^cover: (.*)$/m) || [])[1];
  const orig = (id) => fs.readFileSync(`${ROOT}src/content/posts/${id}/index.md`, 'utf8');
  const tab = (s, t) => s.p.locator('.ed-cmp-edit > .of button', { hasText: t }).click();
  const F = '.ed-cmp-form ', th = (s) => s.p.locator('.ed-cmp-th[data-i]');
  const body = (x) => x.split(/^---$/m).slice(2).join('---').trim();
  const shot = async (s, n) => { if (process.env.SHOT) await s.p.screenshot({ path: `${process.env.SHOT}/${n}.png` }); };
  const chip = (s, t) => s.p.locator('.ed-cmp-chips > button', { hasText: new RegExp(`^${t}$`) }).click();
  const box = (s) => s.p.locator('.ed-cmp-frame').boundingBox();
  const see = async (s, phone, v) => { if (phone) await s.p.locator('.ed-cmp-head button', { hasText: v }).click(); if (v === 'Preview') await s.p.waitForSelector('.ed-cmp-pv.on'); await s.p.waitForTimeout(800); };
  const pv = (s) => s.p.frameLocator('.ed-cmp-pv iframe');
  const field = (s, k) => s.p.locator('.ed-cmp-f', { has: s.p.locator('.k', { hasText: new RegExp(`^${k}$`) }) });
  const choose = async (s, go, files) => { const [f] = await Promise.all([s.p.waitForEvent('filechooser'), go()]); await f.setFiles(files); await s.p.waitForTimeout(1200); };
  // 名稱：文章＝最上面的標題框；Photo 那一頁＝Name；相冊＝Album 列（點開 → ＋ New album 或鉛筆 → 打字 → return）
  const at = async (s) => (await s.p.locator(F + '> .t').count() ? 'post' : await field(s, 'Name').count() ? 'photo' : 'album');
  const setName = async (s, v) => { const k = await at(s); if (k !== 'album') return (k === 'post' ? s.p.locator(F + '> .t') : field(s, 'Name').locator('input')).fill(v);
    const i = s.p.locator('.nmr input, .als input'); await s.p.locator('.nmr button.v').click(); if (!await i.count()) await s.p.locator(await s.p.locator('.als .pen').count() ? '.als .pen' : '.als .t').first().click(); await i.fill(v); await i.press('Enter'); await s.p.waitForTimeout(150); };
  const getName = async (s) => { const k = await at(s); return k === 'album' ? (await s.p.locator('.nmr button.v').innerText()).trim() : (k === 'post' ? s.p.locator(F + '> .t') : field(s, 'Name').locator('input')).inputValue(); };
  const cap = (s) => field(s, 'Caption').locator('textarea');
  const joinTo = async (s, t) => { await s.p.locator('.nmr button.v').click(); await s.p.locator('.als .t').filter({ hasText: t }).first().click(); await s.p.waitForTimeout(1500); };
  const jobs = [];
  // 改舊的，只動標題：封面、照片、內文一個字都不能變（切到 Photo 再回來也一樣）
  for (const phone of [false, true]) for (const id of Object.values(DEMO)) jobs.push(async () => {
    const s = await start('', phone); await edit(s, id); await setName(s, 'New title'); if (imgs(orig(id))) { await tab(s, 'Photo'); await s.p.locator('.ed-cmp-edit > .of button').first().click(); } else say(!await s.p.locator('.ed-cmp-edit > .of').count(), `${id} 沒有照片：沒有 Photo 切換`); const t = await saved(s), o = orig(id);
    say(/^title: New title$/m.test(t) && cover(t) === cover(o) && imgs(t) === imgs(o) && body(t) === body(o), `${phone ? 'iPhone' : 'Mac'} 改舊的 ${id}：封面 ${cover(t)}、照片 ${imgs(t).split(',').filter(Boolean).length} 張、內文都一樣`); await s.c.close();
  });
  jobs.push(async () => { // 舊相冊：裁一張、拿掉一張，其他留著
    const s = await start(); await edit(s, DEMO.album); await th(s).nth(1).click(); await chip(s, '1:1'); await tab(s, 'Album'); await th(s).nth(3).locator('.x').click();
    const t = await saved(s), m = imgs(t).split(','); const crop = s.blobs.find((x) => x.encoding === 'base64');
    const q = crop && meta(crop.content); say(m.length === 3 && m[0] === './cover.jpg' && m[1].startsWith('/uploads/') && m[2] === './light-2.jpg' && q.w === q.h && q.w > 1000, `舊相冊裁一張、刪一張：${m.join(' ')}（裁成 ${q?.w}×${q?.h}）`); await s.c.close();
  });
  jobs.push(async () => { // 新相冊：5 張、裁 2 張；地點；Save 後繼續寫，網站更新也不能整理
    const s = await start(); await newPost(s, [0, 1, 2, 3, 4].map((i) => `${T}p${i}.jpg`));
    for (const i of [0, 1]) { await tab(s, 'Album'); await th(s).nth(i).click(); await s.p.waitForTimeout(100); await chip(s, '1:1'); }
    await tab(s, 'Album'); const t = await saved(s), up = s.blobs.filter((x) => x.encoding === 'base64');
    say(imgs(t).split(',').length === 5 && up.length === 7, `新相冊 5 張裁 2 張：傳 ${up.length} 次`); say(up.every((x) => !meta(x.content).gps), '照片都沒有 GPS');
    say(s.geo.length === 2 && s.geo[1] - s.geo[0] >= 1000 && (t.match(/Taipei, Taiwan/g) || []).length === 5, `5 張、2 個地方：查 ${s.geo.length} 次，隔 ${s.geo[1] - s.geo[0]}ms，5 張都有地點`);
    await cap(s).fill('still writing'); const n = s.navs; s.ver = 'zzz\n' + s.gh.head; await s.p.waitForTimeout(12000); await s.p.evaluate(() => { document.activeElement.blur(); document.dispatchEvent(new Event('visibilitychange')); }); await s.p.waitForTimeout(1500);
    say(s.navs === n && (await cap(s).inputValue()) === 'still writing', 'Save 後繼續寫：網站更新了也不會整理，字還在');
    await s.p.locator('.ed-cmp-head .l').click(); await s.p.getByText("Don't Save").click(); await s.p.waitForTimeout(11500); say(s.navs > n, '關掉編輯頁後，才自動整理'); await s.c.close();
  });
  jobs.push(async () => { // 切到別的 App 再回來
    const s = await start(); await newPost(s, [T + 'p0.jpg']); const n = s.navs; s.ver = 'zzz\nother'; await s.p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await s.p.waitForTimeout(2500); say(s.navs === n && await s.p.locator('.ed-cmp').count() === 1, '寫到一半切走再回來：還在'); await s.c.close();
  });
  jobs.push(async () => { // 文章插照片：GPS 拿掉、方向和大小不變
    for (const [f, o] of [['p0.jpg', 1], ['p1.jpg', 6], ['p.png', 1]]) { const s = await start(`posts/${DEMO.short}/`); await s.p.locator('.post-body p').first().click(); await s.p.waitForSelector('.ed-art-body'); await choose(s, () => s.p.locator('.ed-art-bar button[title="Photo"]').click(), T + f); await saved(s); const m = meta(s.blobs.find((x) => x.encoding === 'base64').content); say(!m.gps && [1, o].includes(m.o) && Math.max(m.w, m.h) === (f === 'p.png' ? 300 : 2000), `文章插 ${f}：沒有 GPS、方向 ${m.o}、${m.w}×${m.h}`); await s.c.close(); }
  });
  for (const phone of [false, true]) { const who = phone ? 'iPhone' : 'Mac';
    jobs.push(async () => { // 網頁上點文字＝打開編輯頁，不能直接在網頁上打字；存好後網頁的標題跟著變
      for (const [u, sel] of [[`posts/${DEMO.photos}/`, '.post-body p'], [`posts/${DEMO.photos}/`, 'h1 [data-tap], h1[data-tap]'], [`album/${DEMO.album}/`, 'h1 [data-tap], h1[data-tap]']]) {
        const s = await start(u, phone, false), n = s.navs; await s.p.locator(sel).first().click(); await s.p.waitForSelector('.ed-cmp'); const page = await s.p.locator('[contenteditable="true"]:not(.ed-art-body)').count(); await s.p.waitForTimeout(700); await setName(s, 'Tapped'); await saved(s); await s.p.locator('.ed-cmp-head .l').click(); await s.p.waitForTimeout(400);
        say(page === 0 && s.navs === n && /Tapped/.test(await s.p.locator('h1').first().innerText()) && await s.p.locator('.ed-cmp').count() === 0, `${who} 點網頁 ${u} ${sel.split(' ')[0]}：打開編輯頁，存好網頁跟著變`); await s.c.close();
      }
    });
    jobs.push(async () => { // 相冊：兩頁設定不一樣、換照片、裁切、標籤、預覽跟著切、存
      const s = await start('', phone); await newPost(s, [0, 1, 2].map((i) => `${T}p${i}.jpg`)); await shot(s, `${who}_相冊`);
      const keys = () => s.p.locator('.ed-cmp-f .k').allTextContents(), a = await keys(); const order = await th(s).count();
      await tab(s, 'Photo'); const b2 = await keys();
      say(a.join() === 'Folder,Album,Date,Caption,Tags,Show places,Slideshow' && b2.join() === 'Name,Caption,Place,Date' && order === 3 && await s.p.locator('.ed-cmp-chips').count() === 1 && await th(s).count() === 0, `${who} 兩頁設定不一樣：Album＝${a}；Photo＝${b2}`);
      const n = () => s.p.locator('.ed-cmp-area .n').textContent(), seen = [await n()]; for (let i = 0; i < 3; i++) { await s.p.locator('.ed-cmp-area .rb.r').click(); seen.push(await n()); } await s.p.locator('.ed-cmp-area .rb.l').click(); seen.push(await n());
      say(seen.map((x) => x.replace(/\s/g, '')).join() === '1/3,2/3,3/3,1/3,3/3', `${who} ‹ › 換照片：${seen.join('、')}`); await s.p.locator('.ed-cmp-area .rb.r').click();
      await chip(s, '4:3'); await s.p.waitForTimeout(100); const hh = await box(s); await s.p.locator('.ed-cmp-chips .v').click(); await s.p.waitForTimeout(100); const v = await box(s);
      say(Math.abs(hh.width / hh.height - 4 / 3) < .02 && Math.abs(v.width / v.height - 3 / 4) < .02, `${who} 4:3 橫、直：${(hh.width / hh.height).toFixed(2)}、${(v.width / v.height).toFixed(2)}`);
      await s.p.locator('.ed-cmp-chips .h').click(); await s.p.locator('.ed-cmp-sw input').click(); await s.p.waitForTimeout(150); await tab(s, 'Album');
      const r = await th(s).evaluateAll((e) => e.map((x) => +(x.offsetWidth / x.offsetHeight).toFixed(2))); say(Math.abs(r[0] - 1.33) < .03 && Math.abs(r[1] - .75) < .03, `${who} Same ratio：橫的維持橫、直的維持直 ${r}`);
      await th(s).first().click(); say(await s.p.locator('.ed-cmp-edit > .of [aria-checked=true]').innerText() === 'Photo', `${who} 點照片列＝到 Photo 那一頁`);
      await chip(s, '1:1'); say(await s.p.locator('.ed-cmp-chips .v').isDisabled(), `${who} 1:1 時橫／直不能按`); await chip(s, 'Original');
      const f = s.p.locator('.ed-cmp-form'); await setName(s, 'Rainy window'); await cap(s).fill('A quiet day'); const lv = await f.locator('select').inputValue(); await f.locator('select').selectOption('city'); say(lv === 'cc' && await field(s, 'Place').locator('input').inputValue() === 'Taipei', `${who} 地點自動帶，可改成只有城市`);
      await f.locator('input[type=date]').fill('2026-12-20'); await shot(s, `${who}_照片`);
      await s.p.locator('.ed-cmp-area .rb.r').click(); const e2 = await getName(s); await s.p.locator('.ed-cmp-area .rb.l').click(); say(e2 === '' && await getName(s) === 'Rainy window' && await cap(s).inputValue() === 'A quiet day', `${who} 換照片：每張各自的字`);
      await see(s, phone, 'Preview'); await shot(s, `${who}_照片預覽`); const one = await pv(s).locator('.lb-t').innerHTML(), vis = await pv(s).locator('.lb').isVisible(); await see(s, phone, 'Edit');
      await tab(s, 'Album'); await setName(s, 'Three days'); await cap(s).fill('Rain all week'); await see(s, phone, 'Preview'); await shot(s, `${who}_相冊預覽`);
      say((phone || (one === '<i>Rainy window</i>, 2026' && vis)) && !(await pv(s).locator('.lb').isVisible()) && await pv(s).locator('h1').first().innerText() === 'Three days' && await pv(s).locator('.tile').count() === 3 && /Rain all week/.test(await pv(s).locator('.head').innerText()), `${who} 預覽跟著切：Photo 看單張、Album 看整本`);
      if (!phone) { await pv(s).locator('body').evaluate(() => (window.__same = 1)); await setName(s, 'Four days'); await s.p.waitForTimeout(700); say(await pv(s).locator('h1').first().innerText() === 'Four days' && await pv(s).locator('body').evaluate(() => window.__same === 1), 'Mac 打字，左邊馬上變，網頁沒有重新載入'); }
      await see(s, phone, 'Edit'); await s.p.locator('.ed-cmp-share:not(.sv)').click(); await s.p.waitForSelector('.ed-cmp-done'); const t = s.blobs.filter((x) => x.encoding === 'utf-8').pop().content;
      say(/^draft: false$/m.test(t) && /^summary: Rain all week$/m.test(t) && t.includes('![Rainy window](') && t.includes('"Taipei|2026-12-20")') && t.includes('*A quiet day*') && imgs(t).split(',').length === 3, `${who} Share：公開，字、地點、日期都在`); await s.c.close();
    });
    jobs.push(async () => { // Album 欄：放進已有的相冊；改回 New album 字還在
      const s = await start('', phone); await newPost(s, [T + 'p0.jpg', T + 'p1.jpg']); await setName(s, 'Mine');
      await s.p.locator('.nmr button.v').click(); const names = await s.p.locator('.als .t').allInnerTexts(); await s.p.locator('.nmr button.v').click();
      const o = orig(DEMO.album), title = o.match(/^title: ["']?(.*?)["']?$/m)[1]; await joinTo(s, title); const c1 = await th(s).count(), t1 = await getName(s);
      await joinTo(s, 'Mine'); const c2 = await th(s).count(), t2 = await getName(s);
      await joinTo(s, title); await shot(s, `${who}_放進相冊`); const t = await saved(s), was = imgs(o).split(',');
      say(names[0] === 'Mine\nNew album' && c1 === was.length + 2 && t1 === title && c2 === 2 && t2 === 'Mine' && imgs(t).startsWith(imgs(o)) && imgs(t).split(',').length === was.length + 2 && cover(t) === cover(o), `${who} 放進已有的相冊：${was.length} → ${imgs(t).split(',').length} 張，原本的沒動；改回 New album 字還在`); await s.c.close();
    });
    jobs.push(async () => { // 文章：照片夾在文字中間、並排、格式、說明、預覽、存
      const s = await start('', phone); await newPost(s, [T + 'p0.jpg'], 'article'); const A = s.p.locator('.ed-art-body'), tool = (t) => s.p.locator(`.ed-art-bar button[title^="${t}"]`); await shot(s, `${who}_文章新`);
      await A.locator('.ed-pic .ph').first().click(); await A.locator('.mn button', { hasText: 'Delete' }).click(); await setName(s, 'Rainy walk'); await A.click(); await s.p.keyboard.type('First words'); await s.p.keyboard.press('Enter'); 
      await choose(s, () => tool('Photo').click(), T + 'p0.jpg'); await s.p.keyboard.type('Middle words'); await s.p.keyboard.press('Enter'); await tool('Heading').click(); await s.p.keyboard.type('A heading'); await s.p.keyboard.press('Enter'); await tool('Bold').click(); await s.p.keyboard.type('strong'); await tool('Bold').click(); await s.p.keyboard.type(' last'); await s.p.keyboard.press('Enter');
      await choose(s, () => tool('Side').click(), [T + 'p1.jpg', T + 'p2.jpg']); await s.p.waitForTimeout(1500);
      await A.locator('.ed-pic .ph').first().click(); await shot(s, `${who}_文章`); await A.locator('.mn button', { hasText: 'Edit' }).click(); say(await s.p.locator('.ed-cmp-edit > .of [aria-checked=true]').innerText() === 'Photo', `${who} 點內文照片 → Edit：到 Photo 那一頁`); await setName(s, 'Barn'); await s.p.locator('.ed-cmp-area .rb.r').click(); await setName(s, 'Left one'); await tab(s, 'Article');
      await see(s, phone, 'Preview'); await shot(s, `${who}_文章預覽`); const seq = await pv(s).locator('.post-body').evaluate((e) => [...e.children].map((x) => x.querySelectorAll('img').length ? x.className + 'img' + x.querySelectorAll('img').length : x.className || x.textContent.trim()).filter(Boolean).join('|').replace(/\u00a0/g, ' ')); await see(s, phone, 'Edit');
      const t = await saved(s), md = body(t).replace(/\/uploads\/[^ )]+/g, 'U'); say(seq === 'First words|img1|plabel|Middle words|A heading|strong last|sideimg2', `${who} 預覽順序：${seq}`);
      say(/^First words\n\n!\[Barn\]\(U "Taipei, Taiwan\|[^"]*"\)\n\nMiddle words\n\n## A heading\n\n\*\*strong\*\* last\n\n!\[Left one\]\(U "[^"]*"\)!\[\]\(U "[^"]*"\)$/.test(md), `${who} 存檔：照片在原本的位置、並排在同一段${/^First/.test(md) ? '' : '\n' + md}`); if (process.env.V) console.log(md);
      if (!(await A.locator('.mn').count())) await A.locator('.ed-pic').first().locator('.ph').click(); await A.locator('.mn button[aria-label="Move down"]').click(); const t3 = body(await saved(s)); say(t3.indexOf('Middle words') < t3.indexOf('![Barn]'), `${who} ↓ 照片往下移`);
      await s.p.locator('.ed-cmp-form select').first().selectOption({ label: ALBUM }); await s.p.waitForTimeout(400); const c = await th(s).count(), words = await cap(s).inputValue(); await s.p.locator('.ed-cmp-form select').first().selectOption({ label: 'article' }); await s.p.waitForTimeout(400); say(c === 3 && /First words/.test(words) && /Middle words/.test(await A.innerText()) && await A.locator('.ph').count() === 3, `${who} 文章換成相冊再換回來：字和照片都在`); await s.c.close();
    });
    jobs.push(async () => { // 改到一半離開：新的、改舊的、文章都接得回來；存好、選不存就不再出現；照片本來就是那個比例不重傳
      const s = await start('', phone), again = async () => { await s.p.waitForTimeout(900); await s.p.goto(BASE); await s.p.waitForTimeout(2500); }, up = () => s.blobs.filter((x) => x.encoding === 'base64').length;
      await newPost(s, [0, 1, 2].map((i) => `${T}p${i}.jpg`)); await cap(s).fill('Half way'); await tab(s, 'Photo'); await setName(s, 'Kept name'); await chip(s, '4:3'); await s.p.locator('.ed-cmp-sw input').click(); await s.p.waitForTimeout(3500); const n1 = up();
      await again(); const ok1 = await s.p.locator('.ed-cmp').count() === 1 && await getName(s).catch(() => '') === 'Kept name'; await tab(s, 'Album'); const ok2 = await th(s).count() === 3 && await cap(s).inputValue() === 'Half way';
      say(n1 === 3 && ok1 && ok2, `${who} 改到一半離開：回來 3 張照片和字都在（4:3 的照片選 4:3 沒有重傳：共傳 ${n1} 次）`);
      await tab(s, 'Photo'); const seen = await s.p.locator('.ed-cmp-frame img').evaluate((i) => i.naturalWidth); await tab(s, 'Album'); say(seen === 2000, `${who} 接回來的照片看得到（寬 ${seen}）`);
      const t = await saved(s); await again(); say(imgs(t).split(',').length === 3 && t.includes('![Kept name]') && up() === 3 && await s.p.locator('.ed-cmp').count() === 0, `${who} 接著存：3 張都在、照片沒有再傳；存好後不再跳出來`); await s.c.close();
      const z = await start(`posts/${DEMO.photos}/`, phone, false); await z.p.locator('.post-body p').first().click(); await z.p.waitForSelector('.ed-art-body'); await z.p.waitForTimeout(700); await z.p.locator('.ed-art-body p').first().click(); await z.p.keyboard.press('End'); await z.p.keyboard.type('Added'); await z.p.waitForTimeout(900); await z.p.goto(BASE); await z.p.waitForSelector('.ed-art-body'); await z.p.waitForTimeout(700);
      const t2 = await saved(z), o = orig(DEMO.photos); say(/Added/.test(t2) && body(t2).replace('Added', '') === body(o) && cover(t2) === cover(o), `${who} 改舊文章到一半離開：回來接著存，其他內容一個字都沒變`);
      await setName(z, 'No'); await z.p.waitForTimeout(700); await z.p.locator('.ed-cmp-head .l').click(); await z.p.getByText("Don't Save").click(); await z.p.waitForTimeout(1500); await z.p.goto(BASE); await z.p.waitForTimeout(2000); say(await z.p.locator('.ed-cmp').count() === 0, `${who} 選 Don't Save：不再跳出來`); await z.c.close();
    });
    jobs.push(async () => { // 正在存就關掉：後面會存完
      const s = await start('', phone); await newPost(s, [T + 'p0.jpg']); await s.p.locator('.ed-cmp-foot .sv').click(); await s.p.locator('.ed-cmp-head .l').click(); await s.p.waitForTimeout(3500); const n = s.blobs.filter((x) => x.encoding === 'utf-8').length; await s.p.goto(BASE); await s.p.waitForTimeout(2000);
      say(n === 1 && await s.p.locator('.ed-cmp').count() === 0, `${who} 正在存就關掉：有存完，回來不用再存`); await s.c.close();
    });
    jobs.push(async () => { // 一張：地點、Share
      const s = await start('', phone); await newPost(s, [T + 'p0.jpg']); await setName(s, 'One'); await s.p.locator('.ed-cmp-share:not(.sv)').click(); await s.p.waitForSelector('.ed-cmp-done'); const t = s.blobs.filter((x) => x.encoding === 'utf-8').pop().content;
      say(/^title: One$/m.test(t) && /^draft: false$/m.test(t) && imgs(t).split(',').length === 1 && /Taipei, Taiwan/.test(t), `${who} 一張 Share：公開、有照片、有地點`); await s.c.close();
    });
    jobs.push(async () => { // 從 iPhone 分享：網址帶著照片和文字 → 直接打開編輯頁
      const sha = (c) => c.repeat(40), html = '<style>p.p1{font: 28.0px Helvetica} p.p2{font: 17.0px Helvetica}</style><p class="p1">My walk</p><p class="p2">Before photo text here</p><p class="p2"><img src="file:///a.jpg"></p><p class="p2">After photo text goes here</p>';
      for (const [n, hash] of [['Photos', `xnone.none.${sha('a')}_2026-12-01.${sha('b')}_none.end`], ['Notes', `x${sha('c')}.none.${sha('a')}_none.end`]]) {
        const c = await b.newContext(phone ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 } }), p = await c.newPage(); p.setDefaultTimeout(10000); p.on('pageerror', (e) => say(false, '程式錯誤 ' + e.message)); await require('./studio-mock-login.cjs')(p); const s = { p, c, blobs: [], navs: 0 };
        await p.route('https://nominatim.openstreetmap.org/**', (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"address":{"city":"Taipei","country":"Taiwan"}}' }));
        await p.route(/git\/blobs/, async (r) => { const m = r.request().url().match(/blobs\/([0-9a-f]{40})/); if (r.request().method() === 'POST') { s.blobs.push(JSON.parse(r.request().postData())); return r.fulfill({ status: 200, contentType: 'application/json', body: `{"sha":"b${s.blobs.length}"}` }); } const d = !m ? back(s, r) : m[1][0] === 'c' ? Buffer.from(html) : fs.readFileSync(`${T}p${m[1][0] === 'a' ? 0 : 2}.jpg`); const raw = /raw/.test(r.request().headers().accept || ''); return r.fulfill(raw ? { status: 200, headers: { 'access-control-allow-origin': '*' }, body: d } : { status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ content: d.toString('base64'), encoding: 'base64' }) }); });
        await p.goto(`${BASE}#share=${hash}`); await p.waitForSelector('.ed-cmp', { timeout: 15000 }); await p.waitForTimeout(1500); await shot(s, `${who}_分享_${n}`);
        if (n === 'Photos') { const k = await th(s).count(), d = await field(s, 'Date').locator('input').inputValue(); await p.reload(); await p.waitForSelector('.ed-cmp'); await p.waitForTimeout(800); say(k === 2 && d === '2026-12-01' && await th(s).count() === 2 && !p.url().includes('share='), `${who} 分享 2 張照片：打開相冊編輯頁、日期對，重新整理還在`); }
        else say(await getName(s) === 'My walk' && /^Before photo text here[\s\S]*After photo text goes here/.test((await p.locator('.ed-art-body').innerText()).trim()) && await p.locator('.ed-art-body').evaluate((e) => [...e.children].findIndex((x) => x.classList.contains('ed-pic'))) === 1, `${who} 分享筆記：標題、文字、照片夾在中間`);
        await p.locator('.ed-cmp-head .l').click(); await p.getByText("Don't Save").click().catch(() => {}); await p.waitForTimeout(300); await p.reload(); await p.waitForTimeout(1500); say(await p.locator('.ed-cmp').count() === 0 && s.blobs.every((x) => x.encoding !== 'utf-8'), `${who} 分享 ${n}：不存就關掉，網站什麼都沒多`); await c.close();
      }
    });
  }
  for (const phone of [false, true]) { const who = phone ? 'iPhone' : 'Mac';
    jobs.push(async () => { // 封面 ☆、tag、排法、輪播、地點：存得進去；取消就不寫；沒名字不能 Share
      const s = await start('', phone); await newPost(s, [0, 1, 2].map((i) => `${T}p${i}.jpg`)); await s.p.waitForTimeout(1200);
      await s.p.locator('.ed-cmp-share:not(.sv)').click(); await s.p.waitForTimeout(400); say(await s.p.locator('.als input').count() === 1 && !s.blobs.some((x) => x.encoding === 'utf-8'), `${who} 沒名字按 Share：先取名，沒有存出去`);
      await s.p.locator('.als input').fill('Set'); await s.p.locator('.als input').press('Enter'); const star = (i) => th(s).nth(i).locator('.cov'), on = () => s.p.locator('.ed-cmp-th .cov').evaluateAll((e) => e.findIndex((x) => x.classList.contains('on')));
      await star(1).click(); const c1 = await on(); await star(1).click(); const c2 = await on(); await star(2).click(); say(c1 === 1 && c2 === 0 && await on() === 2, `${who} ☆：第 2 張 → 再按一次回到第 1 張 → 選第 3 張`);
      const tg = field(s, 'Tags').locator('input'); for (const t of ['window', '#rain', 'window', 'oops']) { await field(s, 'Tags').locator('input').fill(t); await field(s, 'Tags').locator('input').press('Enter'); } await tg.count(); await field(s, 'Tags').locator('button', { hasText: 'oops' }).click();
      await s.p.locator('.ed-seg button', { hasText: 'Square' }).click(); await field(s, 'Show places').locator('input').click(); await field(s, 'Slideshow').locator('input').click(); await s.p.waitForTimeout(1500); await shot(s, `${who}_輪播示範`);
      const demo = await pv(s).locator('.lb').isVisible(), n1 = await pv(s).locator('.lb-n').innerText(); await s.p.waitForTimeout(3300); const n2 = await pv(s).locator('.lb-n').innerText(); say(demo && n1 !== n2 && await s.p.locator('.ed-cmp-edit > .of [aria-checked=true]').innerText() === 'Album', `${who} 開 Slideshow：Preview 自己播（${n1} → ${n2}），編輯頁不會跳走`);
      const r = s.p.locator('.ed-cmp-form input[type=range]'); await r.evaluate((e) => { e.value = 6; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }); await s.p.waitForTimeout(500);
      const t = await saved(s); await s.p.waitForTimeout(400); const look = await pv(s).locator('[data-album]').getAttribute('class'), tags = await pv(s).locator('.tags').innerText();
      say(cover(t) === imgs(t).split(',')[2] && /^tags:\n +- window\n +- rain\n(?! +-)/m.test(t) && /^look: square$/m.test(t) && /^slideshow: 6$/m.test(t) && /^hidePlaces: true$/m.test(t) && /Taipei/.test(t) && /square/.test(look) && /#window\s*#rain/.test(tags), `${who} 存檔：封面第 3 張、tag、Square、6 秒、不顯示地點；Preview 有 tag`);
      await star(2).click(); await s.p.locator('.ed-seg button', { hasText: 'Rows' }).click(); await field(s, 'Show places').locator('input').click(); await field(s, 'Slideshow').locator('input').click(); for (const x of ['window', 'rain']) await field(s, 'Tags').locator('button', { hasText: x }).click();
      const t2 = await saved(s); say(cover(t2) === imgs(t2).split(',')[0] && !/^(tags|look|slideshow|hidePlaces):/m.test(t2), `${who} 全部改回來：檔案裡就沒有這些設定`); await s.c.close();
    });
  }
  jobs.push(async () => { // Mac：改到一半點左邊的 Studio → 先問；Cancel 留著、Don't Save 就做點的那件事
    const s = await start(); await newPost(s, [T + 'p0.jpg']); await setName(s, 'Side'); const g = s.p.locator('.ed-side .srow[data-key=general]'); await g.click(); const ask = await s.p.locator('.ed-cmp-ask').count(); await s.p.locator('.ed-cmp-ask .cancel').click(); const stay = await getName(s);
    await g.click(); await s.p.getByText("Don't Save").click(); await s.p.waitForTimeout(700); say(ask === 1 && stay === 'Side' && await s.p.locator('.ed-cmp').count() === 0 && await s.p.locator('.ed-dh, .ed-panel').count() > 0, 'Mac 改到一半點 Studio 的 General：先問，Cancel 留著，不存就打開 General'); await s.c.close();
  });
  jobs.push(async () => { // Studio 的 ＋ Article、＋ Photos；iPhone 往下拖看整頁、往上拖回來
    for (const phone of [false, true]) { const s = await start('', phone); const [f] = await Promise.all([s.p.waitForEvent('filechooser'), s.p.locator('.ed-quick button', { hasText: 'Photos' }).click()]); await f.setFiles(T + 'p0.jpg'); await s.p.waitForTimeout(1000); const a = await at(s);
      let ok = true; if (phone) { const drag = (d) => s.p.locator('.ed-cmp-head').evaluate((e, d) => { const y = e.getBoundingClientRect().top + 30, ev = (n, y) => { const t = new Touch({ identifier: 1, target: e, clientX: 100, clientY: y }); e.dispatchEvent(new TouchEvent(n, { bubbles: true, cancelable: true, touches: n === 'touchend' ? [] : [t], changedTouches: [t] })); }; ev('touchstart', y); ev('touchmove', y + d / 2); ev('touchmove', y + d); ev('touchend', y + d); }, d); await drag(60); await s.p.waitForTimeout(300); const x = await s.p.locator('.ed-cmp-box.pvon').count(); await drag(-60); await s.p.waitForTimeout(300); ok = x === 1 && await s.p.locator('.ed-cmp-box.pvon').count() === 0; }
      await s.c.close(); const z = await start('', phone); z.p.on('filechooser', () => {}); await z.p.locator('.ed-quick button', { hasText: 'Article' }).click(); await z.p.waitForTimeout(1000); say(a === 'album' && ok && await at(z) === 'post', `${phone ? 'iPhone' : 'Mac'} ＋ Photos 開相冊、＋ Article 開文章${phone ? '；拖把手看整頁、拉回來' : ''}`); await z.c.close(); }
  });
  jobs.push(async () => { // ＋ Article 不叫出選照片；沒有照片就沒有 Photo 切換
    for (const phone of [false, true]) { const s = await start('', phone); let asked = 0; s.p.on('filechooser', () => asked++); await s.p.locator('.ed-quick button', { hasText: 'Article' }).click(); await s.p.waitForTimeout(900);
      const of = s.p.locator('.ed-cmp-edit > .of'), n0 = await of.count(); await s.p.locator('.ed-art-body').click(); await s.p.keyboard.type('Before'); s.p.removeAllListeners('filechooser');
      await choose(s, () => s.p.locator('.ed-art-bar button[title="Photo"]').click(), T + 'p0.jpg'); const n1 = await of.count(); await tab(s, 'Photo'); const a = await at(s); await tab(s, 'Article');
      say(asked === 0 && n0 === 0 && n1 === 1 && a === 'photo' && (await s.p.locator('.ed-art-body').innerText()).includes('Before'), `${phone ? 'iPhone' : 'Mac'} ＋ Article 直接寫字、不跳出選照片；放了照片才有 Photo 切換`); await s.c.close(); }
  });
  jobs.push(async () => { // iPhone 打字：用假的鍵盤高度，面板剛好在鍵盤上面、格式列不移位、打的那行看得到
    const s = await start('', true, false); await s.p.addInitScript(() => { const v = Object.assign(new EventTarget(), { scale: 1, offsetTop: 0, offsetLeft: 0 }); Object.defineProperty(v, 'height', { get: () => innerHeight - (window.__kb || 0) }); Object.defineProperty(v, 'width', { get: () => innerWidth }); Object.defineProperty(window, 'visualViewport', { get: () => v }); });
    await s.p.reload(); await s.p.waitForTimeout(1500); await s.p.locator('.ed-mbar').click(); await s.p.waitForTimeout(500); await s.p.locator('.ed-quick button', { hasText: 'Article' }).click(); await s.p.waitForTimeout(900);
    const kb = async (n, top = 0) => { await s.p.evaluate(([n, top]) => { window.__kb = n; visualViewport.offsetTop = top; visualViewport.dispatchEvent(new Event('resize')); }, [n, top]); await s.p.waitForTimeout(450); };
    const y = (q) => s.p.locator(q).evaluate((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; });
    const H = await s.p.evaluate(() => innerHeight), pv0 = await y('.ed-cmp-pv'); await s.p.locator('.ed-art-body').click(); await kb(300, 40); const box1 = await y('.ed-cmp-box'), bars = new Set();
    for (let i = 0; i < 14; i++) { await s.p.keyboard.type('Line ' + i); await s.p.keyboard.press('Enter'); if (i > 4) bars.add((await y('.ed-art-bar'))[0]); }
    await s.p.keyboard.type('Last'); await s.p.waitForTimeout(400); const last = await y('.ed-art-body > :last-child'), form = await y('.ed-cmp-edit'); await shot(s, 'iPhone_打字');
    await kb(0); const pv1 = await y('.ed-cmp-pv');
    say(box1[0] === 40 && box1[1] === H - 260 && bars.size === 1 && last[1] <= form[1] && last[0] >= form[0] && pv1.join() === pv0.join(), `iPhone 打字：面板 ${box1}（鍵盤上緣 ${H - 260}）、格式列位置 ${[...bars]} 不動、最後一行 ${last} 在 ${form} 裡；收鍵盤回原樣`); await s.c.close();
  });
  jobs.push(async () => { // 地點晚回來：正在打的字不會不見
    const s = await start(); await s.p.route('https://nominatim.openstreetmap.org/**', async (r) => { await new Promise((x) => setTimeout(x, 4000)); return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"address":{"city":"Taipei","country":"Taiwan"}}' }); });
    await newPost(s, [T + 'p0.jpg']); await tab(s, 'Photo'); await field(s, 'Name').locator('input').click(); await s.p.keyboard.type('Slow typing goes on and on', { delay: 180 }); await s.p.waitForTimeout(1500);
    say(await getName(s) === 'Slow typing goes on and on' && await field(s, 'Place').locator('input').inputValue() === 'Taipei, Taiwan', '打字中地點回來：字沒斷，地點也填好'); await s.c.close();
  });
  if (!has(DEMO.album)) { const a = jobs.length; jobs.splice(0, a, ...jobs.filter((j) => !/DEMO|orig\(id\)/.test(String(j)))); console.log(`○ 這個網址沒有示範內容：改舊文章、舊相冊 ${a - jobs.length} 組沒檢查`); }
  const only = process.env.ONLY; if (only) jobs.splice(0, jobs.length, ...jobs.filter((j) => String(j).includes(only)));
  const [pn, pt] = (process.env.PART || '1/1').split('/').map(Number); jobs.splice(0, jobs.length, ...jobs.filter((_, i) => i % pt === pn - 1));
  const q = jobs.slice(); await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) { const j = q.shift(); try { await j(); } catch (e) { say(false, '沒跑完：' + e.message.split('\n').slice(0, 4).join(' ')); } } }));
  await b.close(); console.log(bad ? `✗ ${bad} 項沒過` : '全部通過'); process.exit(bad ? 1 : 0);
})();
