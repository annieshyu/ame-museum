// Studio 自動檢查：每個設定改一次，看網站上「不該跟著變」的外觀（顏色、字型、透明度、圓角…）有沒有變。用法：npm run check:studio；單獨跑：node tools/studio-isolation-check.cjs "Header,Cover"
// 每個面板的每個設定：改一次，看網站（不含 Studio）有沒有變
const { chromium } = require('playwright'), { walk, goPage } = require('./studio-pages.cjs');
const sharp = require('sharp');
// 畫面截圖（藏起 Studio、藍框），回傳像素
const HIDE = '[class^="ed-"]:not(.ed-off){visibility:hidden!important}.ed-target{outline:0!important;box-shadow:none!important}html.ed-side-on body{margin-left:0!important}*{caret-color:transparent!important}';
async function shot(p) {
  await p.evaluate((css) => { let s = document.getElementById('aud'); if (!s) { s = document.createElement('style'); s.id = 'aud'; document.head.append(s); } s.textContent = css; }, HIDE);
  const png = await p.screenshot({ fullPage: true, animations: 'disabled' });
  await p.evaluate(() => document.getElementById('aud').textContent = '');
  return sharp(png).resize(360).raw().toBuffer({ resolveWithObject: true });
}
const px = (a, b, i) => Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) > 30;
// 不算一直在動的地方（輪播、霧）：mask＝前兩張本來就不一樣的點
function diff(a, b, masks = []) {
  if (a.info.height !== b.info.height) return 1e9;
  let n = 0; for (let i = 0; i < a.data.length; i += 3) if (px(a, b, i) && !masks.some(([x, y]) => x.info.height === a.info.height && px(x, y, i))) n++;
  return n;
}
const PANELS = (process.argv[2] || 'Header,Cover,What\'s new!,article,photography,Footer,General,@article,@album,@diary').split(',');
// PART=1/3：只跑第 1 份（共 3 份），可以同時跑；BASE＝網址；ONLY=文字：只跑名稱有這個字的
const { BASE: ROOT, add } = require('./check-env.cjs'), [PI, PN] = (process.env.PART || '1/1').split('/').map(Number);
const W = +(process.argv[3] || 1440), H = +(process.argv[4] || 900);
const SIG = () => {
  const P = ['color', 'background-color', 'opacity', 'font-family', 'font-weight', 'font-style', 'letter-spacing', 'border-radius', 'backdrop-filter', 'filter', 'text-transform', '-webkit-text-fill-color'];
  const out = {};
  const key = (e) => { const k = []; for (let x = e; x && x !== document.body; x = x.parentElement) k.unshift(x.tagName + '.' + [...x.classList].filter((c) => !c.startsWith('ed-') && !/^(is-|in|on|show|active|cur|reveal|visible|past)/.test(c)).sort().join('.') + ':' + [...x.parentElement.children].indexOf(x)); return k.join('>'); };
  for (const e of document.querySelectorAll('body *')) {
    if (e.closest('[class^="ed-"]') || e.matches('script,style,canvas') || !e.getClientRects().length) continue;
    const c = getComputedStyle(e); if (c.visibility === 'hidden') continue;
    const k = key(e); P.forEach((p) => (out[k + '|' + p] = p === 'letter-spacing' ? (parseFloat(c.letterSpacing) / parseFloat(c.fontSize) || 0).toFixed(3) : c.getPropertyValue(p)));
    const pc = getComputedStyle(e, '::before'); if (pc.content !== 'none') out[k + '::before|background-color'] = pc.backgroundColor;
  }
  return out;
};
// 一直在變的（輪播位置等）不算：前後兩次本來就不一樣的那幾格
const diffs = (a, b, noisy) => { const d = {}; for (const k in a) if (k in b && a[k] !== b[k] && !noisy.has(k) && !AUTO(k)) { const p = k.split('|').pop(); (d[p] ||= []).push(k.split('|')[0].split('>').slice(-2).join('>') + ` ${a[k]} → ${b[k]}`); } return d; };
// 每種設定可以動到的外觀屬性；其他的動了＝沒切乾淨
const allow = (c) => { const l = (c.lab || '') + ' ' + c.kind; const A = new Set();
  if (c.kind === 'color' || /Color|Background|顏色|底色/.test(l)) ['color', 'background-color', '-webkit-text-fill-color'].forEach((x) => A.add(x));
  if (/font|字型/i.test(l)) ['font-family', 'font-weight', 'font-style', 'letter-spacing'].forEach((x) => A.add(x));
  if (/Opacity|透明/.test(l)) ['opacity', 'background-color'].forEach((x) => A.add(x));
  if (/corners|圓角/i.test(l)) A.add('border-radius');
  if (/Blur|毛玻璃/.test(l)) ['backdrop-filter', 'background-color'].forEach((x) => A.add(x));
  if (/Photo (color|tone)|照片/.test(l)) A.add('filter');
  if (/Mist|Dim|暗/.test(l)) ['opacity', 'filter', 'background-color'].forEach((x) => A.add(x));
  if (/^Photo text/.test(l)) ['color', '-webkit-text-fill-color', 'font-family', 'font-weight', 'font-style', 'letter-spacing'].forEach((x) => A.add(x)); // 整組樣子一起換（theme-css.ts 的 PHOTO_TEXT）
  if (/^Featured/.test(l)) A.add('opacity'); // 關掉的區塊在 Studio 裡會變淡
  if (/^Background Color/.test([c.cat, c.lab].join(' '))) A.add('backdrop-filter'); // 底色變淺色時，頁首會改成實心（aa-lit）
  return A; };
// 相簿名單：輪播換到哪本，那本的名字就變亮（自己在動，不是設定帶的）→ 只有這裡的文字顏色不比
const AUTO = (k) => (/\.ap-name/.test(k) && /\|(color|-webkit-text-fill-color)$/.test(k)) || /\.totop.*\|opacity$/.test(k); // totop＝回到最上面的鍵，捲動才出現
// 這一頁的每個設定（藏起來的條件選項也算）
const LIST = () => {
  const out = []; let cat = '';
  for (const e of document.querySelectorAll('.ed-pg:not([hidden]) :is(.ed-dh, .ed-row, .ed-opts)')) {
    if (e.matches('.ed-dh')) { cat = e.textContent.trim(); continue; }
    if (e.matches('.ed-nav, .ed-opt') || e.closest('.ed-picker') || !(e.querySelector('.ed-sw,.ed-step,.ed-seg,.ed-range,textarea,input.ed-input,.ed-lays,.ed-opt') || e.matches('.ed-colorrow'))) continue;
    const q = (s) => e.querySelector(s), kind = q('.ed-sw') ? 'sw' : q('.ed-step') ? 'step' : e.matches('.ed-opts[role=group]') ? 'multi' : q('.ed-seg,.ed-lays,.ed-opt') ? 'seg' : e.matches('.ed-colorrow') ? 'color' : q('.ed-range') ? 'range' : 'text';
    e.dataset.n = out.length; out.push({ n: out.length, cat, lab: e.dataset.lab || e.getAttribute('aria-label') || q('label')?.textContent.trim(), kind });
  }
  return out;
};
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: W, height: H } }); const gh = await require('./studio-mock-login.cjs')(p); await p.addInitScript(() => { if (!sessionStorage.getItem('ame-open')) for (const k of ['ame-recent', 'ame-unsaved', 'ame-base']) localStorage.removeItem(k); });
  const open = async (name) => {
    const hall = name.startsWith('@') ? name.slice(1) : '';
    gh.head = 'c0'; await p.goto(hall ? `${ROOT}hall/${hall}/` : ['Header', 'Footer', 'General'].includes(name) ? ROOT + 'hall/article/' : ROOT, { waitUntil: 'load' });
    await p.evaluate(() => sessionStorage.clear()); await p.waitForTimeout(1200);
    if (hall) await p.locator(`.ed-ptree li[data-file*="${hall}"] > .prow .nm`).first().click();
    else if (name === 'Footer') await p.locator('.ed-side .srow[data-key="footer:"]').first().click();
    else await p.locator('.ed-side .srow .nm').filter({ hasText: new RegExp('^' + name + '$', 'i') }).first().click();
    await p.waitForTimeout(2200);
  };
  const show = () => p.evaluate(() => document.querySelectorAll('.ed-pg:not([hidden]) :is(.ed-sub, [hidden])').forEach((e) => (e.hidden = false)));
  for (const name of PANELS) {
    await open(name);
    const ctrls = [];
    await walk(p, async (at) => { await show(); for (const c of await p.evaluate(LIST)) ctrls.push({ ...c, at }); }); // 每一頁（› 進去的也算）
    console.log(`== ${name}: ${ctrls.length} 個設定`);
    for (let i = 0; i < ctrls.length; i++) {
      if (i % PN !== PI - 1 || !`${ctrls[i].cat} ${ctrls[i].lab}`.includes(process.env.ONLY || '')) continue;
      if (i) await open(name);
      const c = ctrls[i];
      await show(); await goPage(p, c.at); await show(); // 先把藏起來的列打開，不然沒填 Subtitle 時進不去它的下一頁
      await p.evaluate(LIST);
      const row = await p.evaluateHandle((n) => document.querySelector(`.ed-pg:not([hidden]) [data-n="${n}"]`), c.n);
      if (!(await row.evaluate((e) => !!e))) { add(0, 1); console.log('✗	找不到這一列 ' + c.lab); continue; } await row.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      let before, noisy; const look = async () => { const n0 = await p.evaluate(SIG); await p.waitForTimeout(1500); before = await p.evaluate(SIG); noisy = new Set(); for (const k in n0) if (n0[k] !== before[k]) noisy.add(k); }; await look();
      let note = '';
      try {
        if (c.kind === 'sw') await row.evaluate((e) => e.querySelector('.ed-sw').click());
        else if (c.kind === 'step') await row.evaluate((e) => e.querySelectorAll('.ed-step button')[1].click());
        else if (c.kind === 'seg') note = await row.evaluate((e) => { const bs = [...e.querySelectorAll('.ed-seg button,.ed-lays button,.ed-opt')]; const t = bs.reverse().find((x) => x.getAttribute('aria-checked') !== 'true'); t?.click(); return t?.textContent; });
        else if (c.kind === 'multi') note = await row.evaluate((e) => { const t = e.querySelector('.ed-opt'); t.click(); return t.textContent; });
        else if (c.kind === 'range') note = await row.evaluate((e) => { const r = e.querySelector('.ed-range'); r.value = Number(r.value) >= (Number(r.min) + Number(r.max)) / 2 ? r.min : r.max; r.dispatchEvent(new Event('input')); r.dispatchEvent(new Event('change')); return r.value; });
        else if (c.kind === 'color') {
          await row.evaluate((e) => e.click()); await p.waitForTimeout(200);
          if (!(await p.locator('.ed-picker .ed-hex').count())) { // 這一頁看不到效果的，Studio 會先換到看得到的那一頁：到了再記一次、再點
            await p.waitForTimeout(3500); await goPage(p, c.at); await look();
            await p.locator('.ed-pg:not([hidden]) .ed-colorrow').filter({ hasText: c.lab }).first().evaluate((e) => e.click()); await p.waitForTimeout(200);
          }
          await p.evaluate(() => { const x = document.querySelector('.ed-picker .ed-hex'); x.value = '#ff00aa'; x.dispatchEvent(new Event('change')); }); }
        else if (c.kind === 'text') await row.evaluate((e) => { const x = e.querySelector('textarea,input.ed-input'); x.value = (x.value || '') + ' Zq'; x.dispatchEvent(new Event('input', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); x.dispatchEvent(new Event('blur')); });
      } catch (err) { note = 'ERR ' + err.message.slice(0, 60); }
      await p.waitForTimeout(1500);
      const after = await p.evaluate(SIG);
      const d = diffs(before, after, noisy), A = allow(c); const bad = Object.keys(d).filter((x) => !A.has(x));
      const err = /^ERR /.test(note); add(+!(err || bad.length), +!!(err || bad.length));
      console.log(`${err || bad.length ? '✗' : '·'}\t${[c.cat, ...c.at, c.lab].join(' › ')} [${c.kind}${note ? ' → ' + note : ''}]${bad.length ? '：別的地方也跟著變（' + bad.join('、') + '）' : ''}` + (bad.length ? '\n' + bad.map((x) => `    ${x}: ${d[x].length} 處，例 ${d[x].slice(0, 2).join(' ; ')}`).join('\n') : ''));
    }
  }
  await b.close();
})();
