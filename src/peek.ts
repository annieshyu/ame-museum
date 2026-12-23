import { isPhone } from './phone';
// ===== 首頁點文章：預覽（Ann 2026-12-14 看過試做頁 OK）=====
//   預覽＝完整文章頁整頁縮小（Mac 80%、iPhone 左右各留 22px），兩旁露出上一篇、下一篇
//   左右滑（Mac：觸控板、滑鼠拖、‹ ›、方向鍵、點旁邊那篇）換篇，一直循環；順序跟文章頁的上下篇一樣
//   往下滑：預覽跟著放大，滑到畫面高度 1/4 就自動打開成完整文章頁（固定距離，文章長短都一樣）；不到就彈回
//   關掉：✕、點暗的地方、Esc、iPhone 在最上面往下拉、拉上面的小橫條；上一頁也會關
//   後台「設計 → 版型 → 整頁」可以關掉，關掉＝點文章直接換頁
const EASE = 'cubic-bezier(.2,.8,.2,1)';
const POST = /\/posts\/[^/]+\/?$/;
const OPEN_AT = 'ame-peek-at'; // 打開成完整頁面時，標題在畫面上的位置（新頁面接著停在同一個地方）

const ease = (t: number) => 1 - Math.pow(1 - t, 3);
// 數字從 a 慢慢變到 b（每一格畫面呼叫 step）
const tween = (a: number, b: number, ms: number, step: (v: number) => void) =>
  new Promise<void>((res) => {
    const t0 = performance.now();
    const f = (t: number) => { const k = Math.min(1, (t - t0) / ms); step(a + (b - a) * ease(k)); k < 1 ? requestAnimationFrame(f) : res(); };
    requestAnimationFrame(f);
  });
const path = (u: string) => new URL(u, location.href).pathname.replace(/\/?$/, '/');

export function initPeek() {
  const found = document.querySelector<HTMLElement>('[data-peek]');
  if (!found || window.self !== window.top) return;
  const peek = found;
  const dim = peek.querySelector<HTMLElement>('.peek-dim')!;
  const tools = peek.querySelector<HTMLElement>('.peek-tools')!;
  const grab = peek.querySelector<HTMLElement>('.peek-grab')!;
  const openLink = peek.querySelector<HTMLAnchorElement>('.peek-full')!;
  const arrows = [...peek.querySelectorAll<HTMLElement>('.peek-arrow')];
  const track = peek.querySelector<HTMLElement>('.peek-track')!;
  // 文章的順序＝首頁 What's new! 輪播的順序（跟文章頁的 PREVIOUS／NEXT 一樣）
  const order: string[] = JSON.parse(peek.dataset.order || '[]').map(path);
  const N = order.length;
  const mod = (n: number) => ((n % N) + N) % N;

  // 五格：每格一個文章頁（iframe）；pos＝-2…2，0 是中間。左右各多讀一篇放在畫面外：換篇時下一篇早就讀好，不會空白閃一下
  //   iframe 不搬動（搬了會重新讀取），只換位置
  const slots = [...peek.querySelectorAll<HTMLElement>('.peek-slot')].map((el, j) => ({
    el, frame: el.querySelector<HTMLIFrameElement>('.peek-frame')!, ph: el.querySelector<HTMLImageElement>('.peek-ph')!, pos: j - 2, url: '', base: 0, ready: false,
  }));
  type Slot = (typeof slots)[number];
  const at = (pos: number) => slots.find((s) => s.pos === pos)!;
  const win = (s: Slot) => s.frame.contentWindow as (Window & { __pvTop?: number; __lenis?: any }) | null;

  let W = 0, H = 0, S = 1, GAP = 0, R = 0, T = 0, phone = false;
  const measure = () => {
    const r = peek.getBoundingClientRect();
    W = r.width; H = r.height; phone = isPhone(); // iPhone 橫拿用電腦的樣子（Ann 12/22）
    S = phone ? (W - 44) / W : 0.8; // 預覽的大小：Mac 是完整頁面的 80%，iPhone 左右各留 22px
    GAP = phone ? 8 : 32;
    R = phone ? 18 : 22;
    T = H / 4; // 往下滑「畫面高度的 1/4」就打開
  };

  let cur = 0, p = 0, dx = 0, state: 'off' | 'preview' | 'opening' | 'full' = 'off', busy = false, touching = false;
  let from: HTMLElement | null = null, fromUrl = ''; // 從哪張卡片打開的（縮回去用）
  let pushed = false, backUrl = ''; // backUrl＝打開預覽前的那一頁
  const homeTitle = document.title;

  // 排好三格的位置：p＝打開了多少（0 預覽～1 完整頁面），dx＝左右拖了多少
  function layout() {
    const sc = S + (1 - S) * p, step = W * S + GAP;
    for (const s of slots) {
      const k = s.pos, scale = k === 0 ? sc : S;
      s.el.style.transform = `translateX(${k * (step + p * W * 0.5) + dx}px) scale(${scale})`; // 打開時旁邊兩篇往外退
      s.el.style.opacity = k === 0 ? '1' : String(1 - p);
      s.el.style.borderRadius = `${(R * (1 - p)) / scale}px`;
      s.el.style.zIndex = k === 0 ? '2' : '1';
      s.el.classList.toggle('cur', k === 0);
    }
    // 按鈕跟著預覽的右上角；往下滑開始打開就淡掉
    const top = (H * (1 - S)) / 2, side = (W * (1 - S)) / 2;
    tools.style.top = `${top + 12}px`;
    tools.style.right = `${side + 12}px`;
    grab.style.top = `${top + 7}px`; // 小橫條在預覽最上面（iPhone）
    const fade = String(Math.max(0, 1 - p * 3));
    // 左右換篇的時候 ↗ ✕ 先淡掉，停好再出現（不會留在別篇上）
    tools.style.opacity = grab.style.opacity = String(Math.max(0, 1 - p * 3) * Math.max(0, 1 - Math.abs(dx) / 60));
    for (const a of arrows) a.style.opacity = N > 1 ? fade : '0';
    dim.style.opacity = '';
  }

  // 每格讀文章：同一個網址加 ?peek（不顯示頁首、頁尾）；不留瀏覽紀錄
  function load(s: Slot, url: string) {
    if (s.url === url) return;
    s.url = url; s.base = 0; s.ready = false;
    s.el.style.setProperty('--peek-bg', JSON.parse(peek.dataset.bgs || '[]')[order.indexOf(url)] || ''); // 讀好之前先墊這篇的底色
    s.frame.style.opacity = '0';
    const src = url === 'about:blank' ? url : url + (url.includes('?') ? '&' : '?') + 'peek';
    try { s.frame.contentWindow!.location.replace(src); } catch { s.frame.src = src; }
  }
  // 旁邊先讀近的、再讀遠的
  const neighbors = () => { if (N > 1) for (const k of [1, -1, 2, -2]) load(at(k), order[mod(cur + k)]); };

  for (const s of slots) {
    s.frame.addEventListener('load', () => {
      const w = win(s);
      if (!w || w.location.href === 'about:blank') return;
      s.base = w.__pvTop || 0; // 打開時藏在上面的「上一篇」高度：這裡當作最上面
      s.ready = true;
      w.addEventListener('scroll', () => s.pos === 0 && onScroll(), { passive: true });
      if (peek.hidden) { s.frame.style.opacity = '1'; return; } // 手指一按下就先讀，打開時已經好了
      s.frame.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, fill: 'forwards' }).finished.then(() => { s.frame.style.opacity = '1'; s.ph.hidden = true; });
      // 預覽裡點到別篇文章：這篇變成中間那篇，兩旁也跟著換
      const now = path(w.location.href);
      if (s.pos === 0) {
        if (now !== s.url) { s.url = now; cur = Math.max(0, order.indexOf(now)); }
        openLink.href = now;
        history.replaceState({ peek: 1 }, '', now);
        neighbors();
      }
    });
  }

  // 卡片的位置 → 中間那格的位置：從卡片長出來、縮回卡片
  const cardTo = (el: HTMLElement | null) => {
    const r = el?.getBoundingClientRect(), o = peek.getBoundingClientRect();
    if (!r || !r.width || r.right < o.left || r.left > o.right || r.bottom < 0 || r.top > innerHeight) return '';
    return `translate(${r.left - o.left + r.width / 2 - W / 2}px, ${r.top - o.top + r.height / 2 - H / 2}px) scale(${r.width / W}, ${r.height / H})`;
  };

  function open(a: HTMLAnchorElement) {
    if (busy) return;
    busy = true;
    peek.hidden = false; // 先顯示才量得到大小
    measure();
    from = a.closest<HTMLElement>('.wcard a, .card, .res') || a;
    const now = path(a.href);
    fromUrl = now;
    cur = Math.max(0, order.indexOf(now));
    p = 0; dx = 0; state = 'preview';
    slots.forEach((s, j) => { s.pos = j - 2; });
    const c = at(0);
    const img = from.querySelector('img');
    load(c, now);
    // 還沒讀好：先放卡片的照片墊著（讀好就淡出）
    c.ph.src = c.ready ? '' : img?.currentSrc || img?.src || '';
    c.ph.hidden = !c.ph.src;
    openLink.href = now;
    document.documentElement.classList.add('peek-open');
    dispatchEvent(new Event('ame:lock'));
    if (!pushed) { backUrl = location.href; history.pushState({ peek: 1 }, '', now); pushed = true; }
    layout();
    from.style.visibility = 'hidden';
    const start = cardTo(from) || `translateY(${H}px) scale(${S})`;
    const r = c.el.animate([{ transform: start, opacity: 0, borderRadius: `${R / S}px` }, { opacity: 1, offset: 0.3 }, { transform: c.el.style.transform, opacity: 1 }], { duration: 560, easing: EASE });
    for (const s of slots.filter((x) => x.pos)) s.el.animate([{ opacity: 0, transform: s.el.style.transform + ' translateY(40px)' }, { opacity: 0, offset: 0.4 }, { opacity: N > 1 ? 1 : 0, transform: s.el.style.transform }], { duration: 640, easing: 'ease-out' });
    dim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: 'ease' });
    r.finished.catch(() => {}).then(() => {
      if (from) from.style.visibility = '';
      busy = false;
      neighbors(); // 中間那篇先讀，旁邊兩篇後讀
    });
  }

  async function close(fromHistory = false) {
    if (peek.hidden || busy) return;
    busy = true; state = 'off';
    // 縮回首頁那張卡片（換過篇、卡片不在畫面上時就原地縮小淡掉）
    const c = at(0);
    const same = !!from && from.isConnected && fromUrl === c.url;
    const end = (same && cardTo(from)) || `${c.el.style.transform} scale(.92)`;
    const lift = track.style.translate; // 手指拖到哪，就從哪裡接著縮回去
    track.style.translate = '';
    dim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 360, easing: 'ease', fill: 'forwards' });
    for (const s of slots.filter((x) => x.pos)) s.el.animate([{ opacity: s.el.style.opacity }, { opacity: 0 }], { duration: 200, fill: 'forwards' });
    await c.el.animate(
      [{ transform: (lift ? `translate(${lift.split(' ').join(',')}) ` : '') + c.el.style.transform, opacity: 1 }, { opacity: 1, offset: 0.4 }, { transform: end, opacity: 0, borderRadius: `${R / S}px` }],
      { duration: 400, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' },
    ).finished.catch(() => {});
    peek.hidden = true;
    peek.classList.remove('full'); document.title = homeTitle;
    for (const s of slots) { s.el.getAnimations().forEach((x) => x.cancel()); load(s, 'about:blank'); s.url = ''; s.ph.hidden = true; }
    dim.getAnimations().forEach((x) => x.cancel());
    if (from) from.style.visibility = '';
    document.documentElement.classList.remove('peek-open');
    dispatchEvent(new Event('ame:unlock'));
    busy = false;
    if (pushed && !fromHistory) { pushed = false; history.back(); }
    pushed = false;
  }

  // ===== 往下滑＝打開成完整頁面 =====
  let settle = 0;
  function onScroll() {
    if (state !== 'preview' || busy) return;
    const c = at(0), w = win(c);
    if (!w) return;
    p = Math.max(0, Math.min(1, (w.scrollY - c.base) / T));
    layout();
    if (p >= 1) return void finish();
    clearTimeout(settle);
    settle = window.setTimeout(() => { if (!touching && state === 'preview' && p > 0 && p < 1) springBack(); }, 160);
  }
  // 不到 1/4 就放手：彈回預覽
  function springBack() {
    const c = at(0), w = win(c);
    if (!w) return;
    busy = true;
    const lenis = w.__lenis, html = c.frame.contentDocument!.documentElement;
    lenis?.stop(); html.style.overflow = 'hidden'; // 先停住慣性
    tween(w.scrollY, c.base, 380, (v) => { w.scrollTo(0, v); p = Math.max(0, (v - c.base) / T); layout(); }).then(() => {
      html.style.overflow = ''; lenis?.start(); lenis?.scrollTo(c.base, { immediate: true });
      p = 0; layout(); busy = false;
    });
  }
  // 打開：放大到滿版，預覽那一頁直接就是完整的文章頁（Ann 2026-12-14 第三次「會閃」後改做法）
  //   以前放大後再重新載入真的文章頁：載入那段時間畫面停住、新頁面接手時整篇跳一下、照片空白、頁首冒出來
  //   現在不換頁：放大到滿版後，網址換成文章網址，文章照樣跟著手指捲（慣性也不斷）；
  //   頁首、頁尾在預覽那一頁裡打開，上一頁＝收起來回到原本那頁（輪播停在原本那篇）
  function finish() {
    if (state !== 'preview') return;
    state = 'opening'; busy = true;
    const c = at(0);
    tween(p, 1, Math.max(220, 420 * (1 - p) + 120), (v) => { p = v; layout(); }).then(() => {
      state = 'full'; busy = false;
      const w = win(c) as any, d = c.frame.contentDocument;
      history.replaceState({ peek: 'full' }, '', c.url);
      if (d?.title) document.title = d.title;
      w?.__peekFull?.(); // 文章那一頁：打開頁首（先藏著，快到底才跟著捲動滑下來）、頁尾、到底拉換篇
      peek.classList.add('full');
    });
  }
  // 後台：文章的編輯工具要在真的文章頁才有 → 打開滿版後一碰後台的東西，才換成真的文章頁（停在同一個位置）
  function toRealPage() {
    const c = at(0);
    const h1 = c.frame.contentDocument?.querySelector('.post-page h1');
    if (h1) sessionStorage.setItem(OPEN_AT, String(Math.round(h1.getBoundingClientRect().top)));
    sessionStorage.setItem('ame-pull', '1');
    addEventListener('pageswap', (e: any) => e.viewTransition?.skipTransition(), { once: true });
    // 網址先改回原本那頁再換：網址一樣時，瀏覽器會把「上一頁」也算成這篇文章
    if (pushed && backUrl) history.replaceState(null, '', backUrl);
    pushed = false;
    location.replace(c.url);
  }
  document.addEventListener('pointerdown', (e) => {
    if (state !== 'full') return;
    for (let el = e.target as Element | null; el && el !== document.body; el = el.parentElement) {
      if ([...el.classList].some((k) => k.startsWith('ed-'))) { toRealPage(); return; }
    }
  }, true);

  // ===== 左右換篇（一直循環） =====
  function go(dir: number) {
    if (busy || state !== 'preview' || N < 2) return;
    busy = true;
    const step = W * S + GAP;
    tween(dx, -dir * step, 420, (v) => { dx = v; layout(); }).then(() => {
      const leaving = at(0), far = at(-2 * dir);
      cur = mod(cur + dir);
      for (const s of slots) s.pos = s === far ? 2 * dir : s.pos - dir; // 最遠那格繞到另一頭，讀新的那篇
      dx = 0;
      const w = win(leaving); // 離開中間的那篇回到最上面
      if (w) w.scrollTo(0, leaving.base);
      const c = at(0);
      openLink.href = c.url;
      history.replaceState({ peek: 1 }, '', c.url);
      neighbors();
      layout();
      busy = false;
    });
  }
  // 左右拖的距離沒到就彈回
  function settleX(v = 0) {
    const step = W * S + GAP;
    if (Math.abs(dx) > step * 0.18 || (Math.abs(v) > 0.5 && Math.abs(dx) > 30)) return go(dx < 0 ? 1 : -1);
    busy = true;
    tween(dx, 0, 300, (x) => { dx = x; layout(); }).then(() => (busy = false));
  }

  // 點文章＝打開預覽：首頁、各資料夾頁（dear diary、reviews…）、搜尋都一樣；已經在文章頁裡就直接換頁（Ann 2026-12-14）
  const postLink = (e: MouseEvent | PointerEvent) => {
    if (!peek.hasAttribute('data-on') || !peek.hidden || POST.test(location.pathname) || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href]');
    if (!a || a.target || a.closest('[data-peek], .ed-panel, [contenteditable="true"]') || a.origin !== location.origin || !POST.test(a.pathname)) return null;
    if (document.documentElement.classList.contains('ed-dragmode') || document.querySelector('[contenteditable="true"]')) return null;
    return a;
  };
  // 手指一按下就先讀那篇（點下去時多半已經讀好，打開不會先空白）
  document.addEventListener('pointerdown', (e) => { const a = postLink(e); if (a && !busy) load(slots[2], path(a.href)); }, true);
  document.addEventListener('click', (e) => {
    const a = postLink(e);
    if (!a) return;
    e.preventDefault();
    open(a);
  });
  dim.addEventListener('click', () => close());
  peek.querySelector('.peek-x')!.addEventListener('click', () => close());
  // ↗：直接打開成完整頁面
  openLink.addEventListener('click', (e) => { if (state === 'preview' && !busy) { e.preventDefault(); finish(); } });
  arrows.forEach((b) => b.addEventListener('click', () => go(b.classList.contains('r') ? 1 : -1)));
  // 點旁邊那篇＝換過去
  peek.querySelectorAll('.peek-hit').forEach((h) => h.addEventListener('click', () => { const s = slots.find((x) => x.el === h.parentElement)!; if (s.pos) go(Math.sign(s.pos)); }));
  const key = (k: string) => {
    if (peek.hidden || state !== 'preview') return;
    if (k === 'Escape') close();
    if (k === 'ArrowRight') go(1);
    if (k === 'ArrowLeft') go(-1);
  };
  addEventListener('keydown', (e) => key(e.key));
  addEventListener('popstate', () => { if (state === 'full') reset(); else if (!peek.hidden) close(true); }); // 滿版時按上一頁：直接收掉（iPhone 往右滑已經把原本那頁滑進來了，再做縮回動畫會閃）
  // 打開成完整頁面後按上一頁（iPhone 從左邊往右滑）：瀏覽器會把離開前的畫面原樣還回來，
  //   那時預覽還停在放大到滿版的樣子 → 回到資料夾頁一下又變回文章（閃）。離開時就直接收掉預覽，不做動畫
  const reset = () => {
    if (peek.hidden) return;
    peek.hidden = true;
    for (const s of slots) { s.el.getAnimations().forEach((x) => x.cancel()); load(s, 'about:blank'); s.url = ''; s.ph.hidden = true; }
    dim.getAnimations().forEach((x) => x.cancel());
    track.style.translate = '';
    if (from) from.style.visibility = '';
    document.documentElement.classList.remove('peek-open');
    dispatchEvent(new Event('ame:unlock'));
    state = 'off'; busy = false; pushed = false; p = 0; dx = 0;
    peek.classList.remove('full'); document.title = homeTitle;
  };
  addEventListener('pagehide', () => { if (state === 'opening') reset(); });
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    if (state === 'opening') reset();
    if (state === 'full') (win(at(0)) as any)?.__pullReset?.(); // 滿版文章裡拉到下一篇、再按上一頁回來：文章不要卡在拉滿的位置
  });
  addEventListener('resize', () => { if (!peek.hidden) { measure(); layout(); } });

  // Mac 觸控板在暗的地方、旁邊那篇上：左右滑換篇，上下滑捲中間那篇
  let wAxis = '', wTimer = 0;
  const wheelX = (ddx: number) => {
    clearTimeout(wTimer);
    wTimer = window.setTimeout(() => { if (wAxis === 'x') settleX(); wAxis = ''; }, 140);
    dx = Math.max(-W * S, Math.min(W * S, dx - ddx));
    layout();
  };
  peek.addEventListener('wheel', (e) => {
    if (state !== 'preview') return;
    e.preventDefault();
    if (!wAxis) wAxis = Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.2 ? 'x' : 'y';
    if (wAxis === 'x') { if (!busy) wheelX(e.deltaX); return; }
    clearTimeout(wTimer);
    wTimer = window.setTimeout(() => (wAxis = ''), 140);
    const w = win(at(0));
    if (w) w.scrollBy(0, e.deltaY);
  }, { passive: false });

  // 手機：把上面的小橫條往下拉＝關掉
  let y0 = 0;
  grab.addEventListener('pointerdown', (e) => { y0 = e.clientY; grab.setPointerCapture(e.pointerId); });
  grab.addEventListener('pointermove', (e) => { if (y0 && e.clientY > y0) track.style.translate = `0 ${e.clientY - y0}px`; });
  grab.addEventListener('pointerup', (e) => {
    const d = y0 ? e.clientY - y0 : 0;
    y0 = 0;
    if (d > 90) return void close();
    track.style.translate = '';
  });

  // 預覽裡的文章傳出來的手勢：左右拖、在最上面往下拉、觸控板左右滑、方向鍵
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || peek.hidden) return;
    const c = at(0);
    if (e.source !== c.frame.contentWindow) return;
    const m = e.data || {};
    if (m.peek === 'down') touching = true;
    if (m.peek === 'key') key(m.key);
    if (state !== 'preview') return;
    if (m.peek === 'sx' && !busy && N > 1) { dx = m.x; layout(); }
    if (m.peek === 'wx' && (!busy || wAxis)) { wAxis = 'x'; wheelX(m.dx); }
    if (m.peek === 'drag') { track.style.transition = ''; track.style.translate = `0 ${m.y}px`; }
    if (m.peek === 'up') {
      touching = false;
      if (m.axis === 'x' && !busy) settleX(m.v);
      if (m.axis === 'pull') {
        if (m.d > 90) return void close();
        track.style.transition = 'translate .25s ease'; // 沒拉夠：彈回原位
        track.style.translate = '';
      }
      if (m.axis === 'y') onScroll(); // 放手後還沒到 1/4：等慣性停了就彈回
    }
  });
}

// ===== 預覽裡面（iframe）=====
if (document.documentElement.classList.contains('in-peek')) {
  // 預覽裡換文章不做換頁動畫
  const skip = (e: any) => { const vt = e.viewTransition; if (!vt) return; vt.ready.catch(() => {}); vt.finished.catch(() => {}); vt.skipTransition(); };
  addEventListener('pageswap', skip);
  addEventListener('pagereveal', skip);
  const say = (m: object) => window.parent.postMessage(m, location.origin);
  const base = () => (window as any).__pvTop || 0;
  const html = document.documentElement;
  const full = () => html.classList.contains('peek-max');
  // 外面放大到滿版了：這一頁就當完整的文章頁用（頁首先藏著、快到底跟著捲動滑下來；頁尾；到底拉換篇）
  (window as any).__peekFull = () => {
    html.classList.add('peek-max', 'peek-arrive', 'nav-away');
    (window as any).__navReveal?.();
    dispatchEvent(new Event('ame:peek-full'));
  };

  // 點到不是文章的連結：整個網站換過去；點到文章：在預覽裡換這篇
  let dragged = false;
  document.addEventListener('click', (e) => {
    if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; return; }
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href]');
    if (!a || a.target || e.defaultPrevented) return;
    if (a.origin === location.origin && POST.test(a.pathname) && !full()) { e.preventDefault(); location.replace(a.pathname + '?peek'); return; }
    if (a.getAttribute('href')!.startsWith('#')) return;
    e.preventDefault();
    window.top!.location.href = a.href;
  }, true);

  // 手指（iPhone）、滑鼠拖（Mac）：左右＝換篇；在最上面往下拉＝關掉；上下＝照常捲
  let x0 = 0, y0 = 0, t0 = 0, axis = '', top = false, mouse = false;
  const down = (x: number, y: number) => { if (full()) { axis = 'no'; return; } x0 = x; y0 = y; t0 = performance.now(); axis = ''; top = scrollY <= base() + 1; say({ peek: 'down' }); }; // 滿版後就是一般文章頁：不再左右換篇、下拉關掉
  const move = (x: number, y: number, e: Event) => {
    const dx = x - x0, dy = y - y0;
    if (!axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      axis = Math.abs(dx) > Math.abs(dy) ? 'x' : top && dy > 0 ? 'pull' : 'y';
    }
    if (axis === 'x') { e.cancelable && e.preventDefault(); say({ peek: 'sx', x: dx }); }
    if (axis === 'pull') { e.cancelable && e.preventDefault(); say({ peek: 'drag', y: Math.max(0, dy) * 0.6 }); }
  };
  const up = (x: number, y: number) => {
    if (axis === 'no') { axis = ''; return; }
    say({ peek: 'up', axis, d: y - y0, v: (x - x0) / Math.max(1, performance.now() - t0) });
    if (axis === 'x') dragged = mouse; // 滑鼠拖完放開，不算點到連結
    axis = '';
  };
  // 用螢幕上的座標：預覽框會跟著手指移動、而且是縮小的，用框裡的座標算，距離會一直被抵掉、畫面抖動閃爍
  addEventListener('touchstart', (e) => { if (e.touches.length === 1) down(e.touches[0].screenX, e.touches[0].screenY); else axis = 'no'; }, { passive: true });
  addEventListener('touchmove', (e) => { if (axis !== 'no') move(e.touches[0].screenX, e.touches[0].screenY, e); }, { passive: false });
  addEventListener('touchend', (e) => up(e.changedTouches[0].screenX, e.changedTouches[0].screenY));
  addEventListener('touchcancel', (e) => up(e.changedTouches[0].screenX, e.changedTouches[0].screenY));
  addEventListener('mousedown', (e) => { if (e.button === 0) { mouse = true; down(e.screenX, e.screenY); } });
  addEventListener('mousemove', (e) => { if (mouse && e.buttons === 1) { move(e.screenX, e.screenY, e); if (axis === 'x') e.preventDefault(); } });
  addEventListener('mouseup', (e) => { if (mouse) { mouse = false; if (axis === 'y' || axis === 'pull') axis = ''; up(e.screenX, e.screenY); } });
  addEventListener('dragstart', (e) => { if (axis === 'x') e.preventDefault(); });

  // Mac 觸控板左右滑：交給外面換篇（文章不跟著左右動）
  let wx = false, wt = 0;
  addEventListener('wheel', (e) => {
    if (full()) return;
    if (!wx && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.2) wx = true;
    if (!wx) return;
    clearTimeout(wt);
    wt = window.setTimeout(() => (wx = false), 140);
    e.preventDefault(); e.stopImmediatePropagation();
    say({ peek: 'wx', dx: e.deltaX });
  }, { passive: false, capture: true });

  addEventListener('keydown', (e) => { if (['ArrowLeft', 'ArrowRight', 'Escape'].includes(e.key)) say({ peek: 'key', key: e.key }); });
}
