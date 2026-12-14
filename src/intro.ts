// ===== 首頁開場動畫（Ann 2026-12-14 選定「12 星雲停滯加速聚字」）=====
// 光點 → 往上下拉成直線 → 尾端亮成星芒 → 拉成一條淡淡的橫線 → 碎成一團星雲（看不出字形）
// → 停滯（慢慢飄）→ 加速收緊（帶拖尾）→ 在字裡長大、融成實字（就是網站名稱的字型）→ 停一下 → 回到封面上的位置
// → museum 一個個淡入、細線畫出來、三項淡入、霧光亮起來。
// 全部畫在一張 canvas 上，時間軸自己算（不用套件）。點一下、捲動、按鍵＝直接跳到結尾。同一次瀏覽只播一次。
// 名字的每個字母照頁首名字實際的位置畫（同一種字型、大小、顏色），換回真的文字時看不出差別。

type Tw = { o: any; to: Record<string, number>; at: number; d: number; e: (u: number) => number; from?: Record<string, number> };
// 速度曲線（名稱照 GSAP：power1＝二次方、power2＝三次方）
const E = {
  lin: (u: number) => u,
  q1o: (u: number) => 1 - (1 - u) ** 2, // power1.out
  q1i: (u: number) => u * u, // power1.in
  q2o: (u: number) => 1 - (1 - u) ** 3, // power2.out
  q2i: (u: number) => u ** 3, // power2.in
  expo: (u: number) => (u >= 1 ? 1 : 1 - 2 ** (-10 * u)), // expo.out
  expoIO: (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u < 0.5 ? 2 ** (20 * u - 10) / 2 : (2 - 2 ** (-20 * u + 10)) / 2),
  sineIO: (u: number) => -(Math.cos(Math.PI * u) - 1) / 2,
  back3: (u: number) => 1 + 4 * (u - 1) ** 3 + 3 * (u - 1) ** 2, // back.out(3)：稍微彈一下
};
const cl = (v: number) => Math.max(0, Math.min(1, v));

export function initIntro() {
  const html = document.documentElement;
  if (!html.classList.contains('intro')) return; // index.astro 開頭的小程式已經判斷過要不要播
  const hero = document.querySelector<HTMLElement>('.hero[data-intro]');
  const brand = document.querySelector<HTMLElement>('.nav .brand');
  let done = false, canvas: HTMLCanvasElement | null = null, cover: HTMLElement | null = null, raf = 0;
  const orig = brand?.textContent ?? '';
  const anims: Animation[] = [];
  // 結束（或被跳過）：全部回到平常的樣子
  const finish = () => {
    if (done) return; done = true;
    cancelAnimationFrame(raf);
    canvas?.remove(); cover?.remove();
    anims.forEach((a) => a.cancel());
    if (brand) { if (brand.textContent === orig) brand.textContent = orig; brand.style.visibility = ''; } // 拆成一個個字母的名字合回一段文字
    const links = document.querySelector<HTMLElement>('.nav .links'); if (links) links.style.visibility = '';
    html.classList.remove('intro');
    try { sessionStorage.setItem('ame-intro', '1'); } catch {}
    ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((t) => removeEventListener(t, finish));
  };
  if (!hero || !brand) return finish();
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((t) => addEventListener(t, finish, { passive: true }));
  setTimeout(finish, 12000); // 保險：無論如何 12 秒後一定結束
  const go = () => {
    // 名字要從封面縮回頁首（封面標題＝網站名稱）才播
    if (done || !html.classList.contains('brand-one')) return finish();
    try { run(); } catch { finish(); }
  };
  (document.fonts?.ready ?? Promise.resolve()).then(() => requestAnimationFrame(() => requestAnimationFrame(go)));

  function run() {
    const W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
    const text = brand!.firstChild as Text | null;
    if (!text || text.nodeType !== 3) return finish();
    const word = orig.split(' ')[0]; // 第一個字（AME）跑動畫，後面（museum）淡入
    if (!word) return finish();
    // 量頁首名字（現在是封面上的大字）每個字母的位置
    const bs = getComputedStyle(brand!);
    const font = `${bs.fontWeight} ${bs.fontSize} ${bs.fontFamily}`, color = bs.color;
    const letters = () => [...word].map((ch, i) => { const r = document.createRange(); r.setStart(text, i); r.setEnd(text, i + 1); return { ch, x: r.getBoundingClientRect().left }; });
    const wordRect = () => { const r = document.createRange(); r.setStart(text, 0); r.setEnd(text, word.length); return r.getBoundingClientRect(); };
    const mc = document.createElement('canvas').getContext('2d')!; mc.font = font;
    const m = mc.measureText(word), asc = m.fontBoundingBoxAscent, capH = m.actualBoundingBoxAscent;
    const R0 = wordRect(), L0 = letters();
    const aw = R0.width, hc = capH / 2, fs = parseFloat(bs.fontSize), k = fs / 1000, z = capH / 136; // z：以電腦版大小為準的比例
    // 動畫時名字在封面正中間（字高的中線在畫面 48% 高；後台側欄打開時也是封面的中間）
    const hr = hero!.getBoundingClientRect(), cxp = hr.left + hr.width / 2, cyp = H * 0.48;
    const ox = cxp - (R0.left + aw / 2), base = cyp + capH / 2; // 中間那份的基線
    const L = L0.map((l) => ({ ch: l.ch, x: l.x + ox }));
    const drawWord = (c: CanvasRenderingContext2D, dx: number, by: number) => { c.font = font; c.fillStyle = color; c.textBaseline = 'alphabetic'; for (const l of L) c.fillText(l.ch, l.x + dx, by); };

    // 畫布：蓋滿畫面，在頁首上面，不擋點擊
    canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:300;pointer-events:none';
    canvas.width = W * dpr; canvas.height = H * dpr; document.body.append(canvas);
    const cx = canvas.getContext('2d')!; cx.scale(dpr, dpr);
    // 霧光（或封面底色）一開始暗著，之後慢慢亮起來
    cover = document.createElement('div');
    cover.style.cssText = 'position:absolute;inset:0;z-index:1;background:var(--bg);pointer-events:none';
    hero!.querySelector('.hero-text')?.before(cover);

    // 星光的光點：預先畫好的小光暈圖，疊加發亮
    const spr = document.createElement('canvas'); spr.width = spr.height = 32;
    { const g = spr.getContext('2d')!, r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,.85)'); r.addColorStop(0.45, 'rgba(220,230,255,.18)'); r.addColorStop(1, 'rgba(220,230,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, 32, 32); }
    // 每顆星光的終點：在字裡隨機取點（用同一個字型畫在小畫布上，取有顏色的像素）
    const pad = Math.ceil(fs * 0.3), bx0 = Math.floor(L[0].x - pad), by0 = Math.floor(base - capH - pad);
    const sw = Math.ceil(aw + pad * 2), sh = Math.ceil(capH + pad * 2);
    const sc = document.createElement('canvas'); sc.width = sw; sc.height = sh;
    const sx = sc.getContext('2d', { willReadFrequently: true })!; drawWord(sx, -bx0, base - by0);
    const px = sx.getImageData(0, 0, sw, sh).data, inside: number[] = [];
    for (let i = 3; i < px.length; i += 4) if (px[i] > 128) inside.push((i - 3) / 4);
    const N = Math.round(Math.max(160, Math.min(1, z) * 520) * word.length);
    const Wd = hc * 3.2, lx = cxp, ly = cyp; // 星雲大小只跟字高有關，跟字形無關
    const P: any[] = [];
    for (let n = 0; n < N && inside.length; n++) {
      const q = inside[(Math.random() * inside.length) | 0], tx = bx0 + (q % sw) + Math.random(), ty = by0 + Math.floor(q / sw) + Math.random();
      const sx0 = lx + (Math.random() - 0.5) * aw, ang = Math.random() * 6.2832, rr = Math.random() ** 0.6; // 從橫線上隨機一點出發，往四面八方
      const bx = sx0 + Math.cos(ang) * rr * Wd * 0.5, by = ly + Math.sin(ang) * rr * Wd * 0.5;
      P.push({ sx: sx0, tx, ty, bx, by, dx: bx + (bx - sx0) * 0.12, dy: by + (by - ly) * 0.12, dl: Math.random() * 0.06, ph: Math.random() * 6.28, s: (1.6 + Math.random() * 2.4) * Math.max(0.7, Math.min(1.2, z)), a: 0.45 + Math.random() * 0.55, x: 0, y: 0 });
    }
    // 融合用的畫布：星光在字裡長大，只留字形裡面的部分（沒有邊框）
    const fu = document.createElement('canvas'); fu.width = W * dpr; fu.height = H * dpr;
    const fx = fu.getContext('2d')!; fx.scale(dpr, dpr);
    // 字形遮罩（整個字一次畫好；一個字母一個字母用 destination-in 會把前一個字母擦掉）
    const mk = document.createElement('canvas'); mk.width = W * dpr; mk.height = H * dpr;
    { const m2 = mk.getContext('2d')!; m2.scale(dpr, dpr); drawWord(m2, 0, base); }

    // ---- 時間軸（秒）----
    const S = { vh: 0, vw: 1.6, hw: 0, hh: 1.2, tp: 1 }, D = { r: 0 }, Gl = { s: 0 }, Sg = { o: 1 }, G = { T: 0, grow: 0 }, Mv = { u: 0 };
    const tws: Tw[] = [], tw = (o: any, to: Record<string, number>, at: number, d: number, e: (u: number) => number) => tws.push({ o, to, at, d, e });
    tw(D, { r: 3.2 }, 0.25, 0.3, E.back3); tw(Gl, { s: 2.2 }, 0.25, 0.3, E.q2o); // 快：一個光點
    tw(S, { vh: hc * 0.8 }, 0.63, 0.38, E.expo); // 往上下延伸
    tw(S, { hw: capH * 0.3, hh: 1.3 }, 0.73, 0.38, E.expo); tw(D, { r: 2 }, 0.73, 0.3, E.q1o); // 橫的光同步拉開
    tw(S, { vh: hc, hw: capH * 0.4, vw: 2.4, hh: 1.6 }, 1.11, 0.9, E.sineIO); tw(Gl, { s: 3.4 }, 1.11, 0.9, E.sineIO); // 慢：尾端亮成星芒
    tw(S, { hw: aw / 2 + k * 20, tp: 0.12, hh: 1.3, vh: 0, vw: 0.6 }, 2.01, 0.35, E.expo); tw(Sg, { o: 0.45 }, 2.01, 0.3, E.q1o); tw(D, { r: 0 }, 2.01, 0.25, E.q1o); // 快：拉成淡淡的橫線
    tw(S, { hw: aw * 0.62 }, 2.36, 0.32, E.q2o); // 橫線再多延伸一點
    tw(G, { T: 1.75 }, 2.68, 1.75, E.lin); tw(S, { hh: 0 }, 2.68, 0.18, E.q2i); tw(Sg, { o: 0 }, 2.68, 0.18, E.q1o); // 快：碎成星雲 → 停滯 → 加速收緊
    tw(G, { grow: 1 }, 4.05, 0.38, E.q1i); // 最後一刻融成實字
    const tMove = 5.53, tEnd = 7.75; // 慢：停住展示；快：歸位
    tw(Mv, { u: 1 }, tMove, 0.6, E.expoIO);
    tws.sort((a, b) => a.at - b.at);
    const step = (t: number) => { for (const w of tws) { if (t < w.at) continue; if (!w.from) { w.from = {}; for (const key in w.to) w.from[key] = w.o[key]; } const u = w.e(cl((t - w.at) / w.d)); for (const key in w.to) w.o[key] = w.from[key] + (w.to[key] - w.from[key]) * u; } };

    // 星芒（直的菱形＋橫的六邊形＋中間的光點），外面一圈柔光
    const star = () => {
      const q = S.hw * (1 - S.tp);
      const path = new Path2D();
      path.moveTo(cxp, cyp - S.vh); path.lineTo(cxp + S.vw, cyp); path.lineTo(cxp, cyp + S.vh); path.lineTo(cxp - S.vw, cyp); path.closePath();
      if (S.hw > 0 && S.hh > 0) { path.moveTo(cxp - S.hw, cyp); path.lineTo(cxp - q, cyp - S.hh); path.lineTo(cxp + q, cyp - S.hh); path.lineTo(cxp + S.hw, cyp); path.lineTo(cxp + q, cyp + S.hh); path.lineTo(cxp - q, cyp + S.hh); path.closePath(); }
      if (D.r > 0) { path.moveTo(cxp + D.r, cyp); path.arc(cxp, cyp, D.r, 0, 6.2832); }
      cx.save(); cx.globalCompositeOperation = 'lighter'; cx.fillStyle = '#fff';
      const g = Math.min(1, Gl.s / 3.4);
      if (g > 0) { cx.globalAlpha = Sg.o * g * 0.9; cx.shadowColor = '#fff'; cx.shadowBlur = 14; cx.fill(path); cx.globalAlpha = Sg.o * g * 0.5; cx.shadowBlur = 34; cx.fill(path); }
      cx.shadowBlur = 0; cx.globalAlpha = Sg.o; cx.fill(path); cx.restore();
    };
    // 星光：爆開 0–0.3、停滯 0.3–0.8、加速收緊 0.8–1.4（各自差一點點出發）
    const dust = () => {
      const fast = G.T > 1 && G.T < 1.42; // 收緊的快段：留一點殘影＝拖尾
      cx.globalCompositeOperation = 'destination-out'; cx.fillStyle = `rgba(0,0,0,${fast ? 0.38 : 1})`; cx.fillRect(0, 0, W, H);
      cx.globalCompositeOperation = 'lighter';
      for (const p of P) {
        const t = G.T - p.dl; let x, y;
        if (t <= 0) { x = p.sx; y = ly; }
        else if (t < 0.3) { const u = E.expo(t / 0.3); x = p.sx + (p.bx - p.sx) * u; y = ly + (p.by - ly) * u; }
        else if (t < 0.8) { const u = Math.sin(((t - 0.3) / 0.5) * Math.PI / 2); x = p.bx + (p.dx - p.bx) * u; y = p.by + (p.dy - p.by) * u; }
        else { const u = cl((t - 0.8) / 0.6) ** 2.4; x = p.dx + (p.tx - p.dx) * u; y = p.dy + (p.ty - p.dy) * u; }
        p.x = x; p.y = y;
        cx.globalAlpha = p.a * (0.75 + 0.25 * Math.sin(G.T * 18 + p.ph)) * (1 - G.grow * 0.9); // 微微閃爍
        cx.drawImage(spr, x - p.s, y - p.s, p.s * 2, p.s * 2);
      }
      cx.globalAlpha = 1;
      if (G.grow > 0) { // 星光在字裡長大、彼此融成一整塊
        fx.globalCompositeOperation = 'source-over'; fx.clearRect(0, 0, W, H); fx.fillStyle = color; fx.beginPath();
        const r = (0.5 + G.grow * G.grow * 15) * z;
        for (const p of P) { fx.moveTo(p.x + r, p.y); fx.arc(p.x, p.y, r, 0, 6.2832); }
        fx.fill(); fx.globalCompositeOperation = 'destination-in'; fx.setTransform(1, 0, 0, 1, 0, 0); fx.drawImage(mk, 0, 0); fx.setTransform(dpr, 0, 0, dpr, 0, 0);
        cx.globalCompositeOperation = 'source-over'; cx.setTransform(1, 0, 0, 1, 0, 0); cx.drawImage(fu, 0, 0); cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    // 歸位之後：museum、細線、三項、霧光（用瀏覽器的動畫跑）
    let shown = false, landed = false;
    const tail = () => {
      shown = true;
      const rest = orig.slice(word.length);
      brand!.textContent = '';
      const a = document.createElement('span'); a.textContent = word; a.style.opacity = '0'; brand!.append(a);
      [...rest].forEach((ch, i) => { const s = document.createElement('span'); s.textContent = ch; brand!.append(s);
        anims.push(s.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: 350 + i * 50, easing: 'ease-out', fill: 'backwards' })); });
      brand!.style.visibility = 'visible';
      const rule = hero!.querySelector<HTMLElement>('.cover-rule');
      if (rule) anims.push(rule.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 1000, delay: 750, easing: 'cubic-bezier(.87,0,.13,1)', fill: 'both' }));
      const links = document.querySelector<HTMLElement>('.nav .links');
      if (links) { links.style.visibility = 'visible'; links.querySelectorAll('li > a').forEach((l, i) => anims.push(l.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 800, delay: 1250 + i * 80, easing: 'ease-out', fill: 'backwards' }))); }
      return a;
    };
    let wordSpan: HTMLElement | null = null, RT: DOMRect | null = null;
    // 霧光亮起來（2.75 秒開始，2.8 秒）
    anims.push(cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 2800, delay: 2750, easing: 'ease-in-out', fill: 'forwards' }));

    const t0 = performance.now();
    const frame = (now: number) => {
      if (done) return;
      const t = (now - t0) / 1000;
      step(t);
      if (t < 2.68) { cx.clearRect(0, 0, W, H); star(); }
      else if (t < tMove) { dust(); if (t < 2.88) star(); } // 橫線碎掉的那一瞬間，線和星光疊在一起
      if (t >= tMove - 0.25 && !shown) { RT = wordRect(); wordSpan = tail(); } // 先量好終點（名字等一下會拆成一個個字母），museum 在名字快到位時就開始淡入
      if (t >= tMove && !landed) {
        // 從畫面中間移回頁首名字（封面上的大字）的位置
        const R = RT!, tx = R.left - L0[0].x, tb = R.top + asc;
        cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = 1; cx.clearRect(0, 0, W, H);
        drawWord(cx, (tx - ox) * Mv.u, base + (tb - base) * Mv.u);
        if (Mv.u >= 1) { landed = true; if (wordSpan) wordSpan.style.opacity = '1'; canvas?.remove(); }
      }
      if (t >= tEnd) return finish();
      raf = requestAnimationFrame(frame);
    };
    brand!.style.visibility = 'hidden';
    raf = requestAnimationFrame(frame);
  }
}
