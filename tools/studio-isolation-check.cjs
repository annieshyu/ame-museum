// Studio 自動檢查：每個設定改一次，看網站上「不該跟著變」的外觀（顏色、字型、透明度、圓角…）有沒有變。用法：先 SITE_BASE=/preview npm run build，dist 放在 http://localhost:8765/preview/，再 node tools/studio-isolation-check.cjs "Header,Cover"
// 每個面板的每個設定：改一次，看網站（不含 Studio）有沒有變
const { chromium } = require('playwright');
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
const PANELS = (process.argv[2] || 'Header,Cover,What\'s new!,All articles,Footer,General,@photo,@diary').split(',');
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
const diffs = (a, b, noisy) => { const d = {}; for (const k in a) if (k in b && a[k] !== b[k] && !noisy.has(k)) { const p = k.split('|').pop(); (d[p] ||= []).push(k.split('|')[0].split('>').slice(-2).join('>') + ` ${a[k]} → ${b[k]}`); } return d; };
// 每種設定可以動到的外觀屬性；其他的動了＝沒切乾淨
const allow = (c) => { const l = (c.lab || '') + ' ' + c.kind; const A = new Set();
  if (c.kind === 'color' || /Color|Background|顏色|底色/.test(l)) ['color', 'background-color', '-webkit-text-fill-color'].forEach((x) => A.add(x));
  if (/font|字型/i.test(l)) ['font-family', 'font-weight', 'font-style', 'letter-spacing'].forEach((x) => A.add(x));
  if (/Opacity|透明/.test(l)) ['opacity', 'background-color'].forEach((x) => A.add(x));
  if (/corners|圓角/i.test(l)) A.add('border-radius');
  if (/Blur|毛玻璃/.test(l)) ['backdrop-filter', 'background-color'].forEach((x) => A.add(x));
  if (/Photo (color|tone)|照片/.test(l)) A.add('filter');
  if (/Mist|Dim|暗/.test(l)) ['opacity', 'filter', 'background-color'].forEach((x) => A.add(x));
  return A; };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: W, height: H } }); await require('./studio-mock-login.cjs')(p); await p.addInitScript(() => { if (!sessionStorage.getItem('ame-open')) sessionStorage.removeItem('ame-recent-docs'); });
  const open = async (name) => {
    const hall = name.startsWith('@') ? name.slice(1) : '';
    await p.goto(hall ? `http://localhost:8765/preview/hall/${hall}/` : ['Header', 'Footer', 'General'].includes(name) ? 'http://localhost:8765/preview/hall/photo/' : 'http://localhost:8765/preview/', { waitUntil: 'load' });
    await p.evaluate(() => sessionStorage.clear()); await p.waitForTimeout(1200);
    if (hall) await p.locator(`.ed-ptree li[data-file*="${hall}"] > .prow .nm`).first().click();
    else if (name === 'Footer') await p.locator('.ed-side .srow[data-key="footer:"]').first().click();
    else await p.locator('.ed-side').getByText(name, { exact: true }).first().click();
    await p.waitForTimeout(2200);
    // 條件選項、小組全部打開（每個設定都要檢查到）
    await p.evaluate(() => document.querySelectorAll('.ed-panel .ed-dbody .ed-sub, .ed-panel .ed-dbody [hidden]').forEach((e) => (e.hidden = false)));
  };
  for (const name of PANELS) {
    await open(name);
    const ctrls = await p.evaluate(() => {
      const out = []; let cat = '', sec = '';
      const body = document.querySelector('.ed-panel .ed-dbody');
      for (const e of body.querySelectorAll('.ed-dh, .ed-grp, .ed-row')) {
        if (e.matches('.ed-dh')) { cat = e.textContent.trim(); sec = ''; continue; }
        if (e.matches('.ed-grp')) { sec = e.textContent.replace('▶', '').trim(); continue; }
        if (!(e.querySelector('.ed-sw,.ed-step,.ed-seg,.ed-chips,.ed-range,textarea,input.ed-input,.ed-multi,.ed-lays,.ed-fontcards') || e.matches('.ed-colorrow'))) continue;
        const lab = e.querySelector('label')?.textContent.trim();
        const kind = e.querySelector('.ed-sw') ? 'sw' : e.querySelector('.ed-step') ? 'step' : e.querySelector('.ed-multi') ? 'multi' : e.querySelector('.ed-seg,.ed-chips,.ed-lays,.ed-fontcards') ? 'seg' : e.matches('.ed-colorrow') ? 'color' : e.querySelector('.ed-range') ? 'range' : 'text';
        out.push({ cat, sec, lab, kind });
      }
      return out;
    });
    console.log(`== ${name}: ${ctrls.length} 個設定`);
    for (let i = 0; i < ctrls.length; i++) {
      if (i) await open(name);
      const c = ctrls[i];
      const rows = p.locator('.ed-panel .ed-dbody .ed-row');
      // 第 i 個有控制項的列
      const row = await p.evaluateHandle((i) => [...document.querySelectorAll('.ed-panel .ed-dbody .ed-row')].filter((e) => e.matches('.ed-row')).filter((e) => e.querySelector('.ed-sw,.ed-step,.ed-seg,.ed-chips,.ed-range,textarea,input.ed-input,.ed-multi,.ed-lays,.ed-fontcards') || e.matches('.ed-colorrow'))[i], i);
      if (!(await row.evaluate((e) => !!e))) { console.log('?	找不到這一列 ' + c.lab); continue; } await row.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      const n0 = await p.evaluate(SIG); await p.waitForTimeout(1500); const before = await p.evaluate(SIG); const noisy = new Set(); for (const k in n0) if (n0[k] !== before[k]) noisy.add(k);
      let note = '';
      try {
        if (c.kind === 'sw') await row.evaluate((e) => e.querySelector('.ed-sw').click());
        else if (c.kind === 'step') await row.evaluate((e) => e.querySelectorAll('.ed-step button')[1].click());
        else if (c.kind === 'seg') note = await row.evaluate((e) => { const bs = [...e.querySelectorAll('.ed-seg button,.ed-chips button,.ed-lays button,.ed-fontcards button')]; const t = bs.reverse().find((x) => x.getAttribute('aria-checked') !== 'true'); t?.click(); return t?.textContent; });
        else if (c.kind === 'multi') note = await row.evaluate((e) => { const t = e.querySelector('.ed-multi button'); t.click(); return t.textContent; });
        else if (c.kind === 'range') note = await row.evaluate((e) => { const r = e.querySelector('.ed-range'); r.value = Number(r.value) >= (Number(r.min) + Number(r.max)) / 2 ? r.min : r.max; r.dispatchEvent(new Event('input')); r.dispatchEvent(new Event('change')); return r.value; });
        else if (c.kind === 'color') { await row.evaluate((e) => e.click()); await p.waitForTimeout(200); await p.evaluate(() => { const x = document.querySelector('.ed-picker .ed-hex'); x.value = '#ff00aa'; x.dispatchEvent(new Event('change')); }); }
        else if (c.kind === 'text') await row.evaluate((e) => { const x = e.querySelector('textarea,input.ed-input'); x.value = (x.value || '') + ' Zq'; x.dispatchEvent(new Event('input', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); x.dispatchEvent(new Event('blur')); });
      } catch (err) { note = 'ERR ' + err.message.slice(0, 60); }
      await p.waitForTimeout(1500);
      const after = await p.evaluate(SIG);
      const d = diffs(before, after, noisy), A = allow(c); const bad = Object.keys(d).filter((x) => !A.has(x));
      console.log(`${bad.length ? '⚠' : '·'}\t${c.cat} › ${c.sec} › ${c.lab} [${c.kind}${note ? ' → ' + note : ''}]` + (bad.length ? '\n' + bad.map((x) => `    ${x}: ${d[x].length} 處，例 ${d[x].slice(0, 2).join(' ; ')}`).join('\n') : ''));
    }
  }
  await b.close();
})();
