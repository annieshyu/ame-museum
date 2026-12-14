// ===== 文章頁：到底再往下拉＝下一篇，到頂再往下拉＝上一篇（Ann 2026-12-13，參考 Goodnotes 的拉頁）=====
//   拉的時候文章跟著手指移動（頁首、頁尾固定不動，Ann 定案）、越拉越重；圓圈中間是實心箭頭，外圈跟著畫滿
//   圓圈就在 PREVIOUS（文章最上面）、NEXT（尾頁）正上方，平常看不到（Ann 2026-12-14 上下對稱）
//   拉一半放開會彈回去；圓圈接成完整的圓就直接換篇（不做滑動、不做換頁動畫）
//   也處理右下角的 Top 鈕（深色區上變米白）
const NEED = 900; // 拉多少（手指或觸控板的移動量）才算滿
const MAXD = 170;
// Mac 觸控板：一次滑動大約只有 300，以前每次停下 0.22 秒就彈回、永遠拉不滿（Ann：電腦版不好滑）
//   → 觸控板的量放大 1.6 倍，停 0.6 秒內再滑一次會接著拉；大約兩下就換篇
const WHEEL_GAIN = 1.6;
const WHEEL_REST = 600;
// iPhone：手指拉大約 200 像素（約四分之一個畫面）就滿，往上拉、往下拉一樣（Ann：手機要拉太長）
const TOUCH_GAIN = NEED / 200;
const C = 170; // 圓圈周長（SVG 用）
const SKIP = 'ame-pull'; // 換篇時跳過換頁動畫的記號

// 換篇後的新頁面：也跳過進場動畫，並從最上面開始（剛才拉的餘力不讓它往下捲）
let arrived = 0;
if (sessionStorage.getItem(SKIP)) {
  sessionStorage.removeItem(SKIP);
  arrived = performance.now();

  addEventListener('pagereveal', (e: any) => e.viewTransition?.skipTransition(), { once: true });
}

export function initPull() {
  // Top 鈕搬到最外層（頁面被拉動時它不能跟著動）
  document.querySelectorAll('.totop').forEach((el) => document.body.append(el));
  const band = document.querySelector<HTMLElement>('.endband');
  const page = document.querySelector<HTMLElement>('.post-page');
  const top = document.querySelector<HTMLButtonElement>('.totop');
  initTop(top, band);
  if (!page) return;
  // 文章預覽（小視窗）裡不拉；預覽放大成滿版後（peek-max）就跟一般文章頁一樣可以拉
  const html = document.documentElement;
  const inPeek = window.self !== window.top;
  if (inPeek && !html.classList.contains('in-peek')) return;
  const off = () => inPeek && !html.classList.contains('peek-max');
  const nextUrl = band?.dataset.next;
  const prevUrl = band?.dataset.prev;
  const ringB = document.querySelector<HTMLElement>('.endband .next .ring');
  const ringT = document.querySelector<HTMLElement>('.pv .ring');
  const els = [document.querySelector<HTMLElement>('main')].filter(Boolean) as HTMLElement[]; // 只拉文章，頁首頁尾不動
  // 文章一直放在自己的一層：以前拉的時候才臨時分層、放開又拆掉，iPhone 每次都要重畫整篇，照片會空白一下、畫面跳一下（Ann 2026-12-14「會閃」）
  for (const e of els) e.style.willChange = 'transform';
  const lastEl = document.querySelector<HTMLElement>('.endband .ring') || document.querySelector<HTMLElement>('.endband .pn'); // 看到圓圈就可以開始拉
  // 拉開後露出來的地方：上面米白、下面頁尾的顏色
  const cs = getComputedStyle(page);
  document.documentElement.style.setProperty('--post-bg', cs.getPropertyValue('--post-bg')); // Top 鈕在深色區用
  document.documentElement.style.background = `linear-gradient(${cs.getPropertyValue('--post-bg')} 50%, ${cs.getPropertyValue('--end-bg')} 50%)`;

  const pv = document.querySelector<HTMLElement>('.pv');
  // 半透明頁首下面別透出上一篇的字：上一篇快被頁首蓋住時淡掉
  if (pv) {
    const nav = document.querySelector('.nav');
    const fade = () => {
      const gap = pv.getBoundingClientRect().bottom - (nav ? nav.getBoundingClientRect().bottom : 0);
      pv.style.opacity = String(Math.max(0, Math.min(1, (gap - 24) / 96)));
    };
    addEventListener('scroll', fade, { passive: true });
    fade();
    (window as any).__pvFade = fade;
  }
  const want = (window as any).__pvTop as number | undefined;
  if (pv && want) document.fonts?.ready.then(() => {
    if (Math.abs(scrollY - want) > 2) return; // 讀者已經自己捲了
    const nav = document.querySelector('.nav');
    const y = pv.getBoundingClientRect().bottom + scrollY - (nav ? nav.getBoundingClientRect().bottom : 0);
    const lenis = (window as any).__lenis;
    if (lenis) lenis.scrollTo(y, { immediate: true }); else scrollTo({ top: y, behavior: 'instant' as ScrollBehavior });
  });

  let pb = 0, pt = 0, busy = false, idle = 0;
  const dist = (v: number) => MAXD * (1 - Math.exp(-2.2 * Math.min(v, NEED) / NEED)) / (1 - Math.exp(-2.2)); // 橡皮筋：越拉越重
  const ring = (el: HTMLElement | null, v: number) => {
    if (!el) return;
    el.classList.toggle('on', v > 0.03);
    el.classList.toggle('full', v >= 1);
    el.querySelector('circle')!.style.strokeDashoffset = String(C * (1 - Math.min(v, 1)));
  };
  const draw = (spring = false) => {
    const db = dist(pb), dt = dist(pt), y = db ? -db : dt;
    for (const e of els) {
      e.style.transition = spring ? 'transform .45s cubic-bezier(.2,.9,.25,1.15)' : 'none';
      e.style.transform = y ? `translateY(${Math.round(y)}px)` : '';
    }
    (window as any).__pvFade?.();
    ring(ringB, pb / NEED);
    ring(ringT, pt / NEED);
  };
  const release = () => { if (busy) return; pb = pt = 0; draw(true); };
  // 拉到下一篇換頁後，按上一頁（iPhone 往右滑）回來：瀏覽器把離開前的畫面原樣還回來，文章還停在「拉滿」的位置、卡住不動
  //   → 回來時把拉的狀態歸零（Ann 2026-12-14 截圖）
  const unstick = () => { busy = false; pb = pt = 0; draw(); };
  addEventListener('pageshow', (e) => { if (e.persisted) unstick(); });
  (window as any).__pullReset = unstick;
  const go = (href?: string) => {
    if (!href) return release();
    busy = true;
    sessionStorage.setItem(SKIP, '1');
    (window.top || window).addEventListener('pageswap', (e: any) => e.viewTransition?.skipTransition(), { once: true });
    setTimeout(() => { (window.top || window).location.href = href; }, 200); // 圓圈滿了停一下再換（滿版預覽裡：整個網站換過去）
  };
  // 正在編輯、搜尋、選單打開時不拉
  const blocked = () => off() || !!document.querySelector('[contenteditable="true"],[contenteditable="plaintext-only"]') || /search-open|peek-open|menu-open/.test(document.documentElement.className);
  // 看到下一篇照片的底邊就算到底，可以開始拉（Ann：滑到這邊就可以開始拉）
  const atBottom = () => (lastEl ? lastEl.getBoundingClientRect().bottom <= innerHeight + 1 : false) || scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  const atTop = () => scrollY <= 0;

  const feed = (dy: number, touch: boolean) => {
    if (busy) return true;
    if (blocked()) return false;
    if ((dy > 0 && atBottom() && nextUrl) || pb > 0) {
      pb = Math.max(0, Math.min(pb + dy, NEED));
      draw();
      if (pb >= NEED) go(nextUrl);
      else if (!touch) { clearTimeout(idle); idle = window.setTimeout(release, WHEEL_REST); }
      return true;
    }
    if ((dy < 0 && atTop() && prevUrl) || pt > 0) {
      pt = Math.max(0, Math.min(pt - dy, NEED));
      draw();
      if (pt >= NEED) go(prevUrl);
      else if (!touch) { clearTimeout(idle); idle = window.setTimeout(release, WHEEL_REST); }
      return true;
    }
    return false;
  };

  // Mac 觸控板／滑鼠：捲到底時的慣性不算拉；停一下、再滑一次才開始拉
  let last = 0, armed = false;
  addEventListener('scroll', () => { if (!atBottom() && !atTop()) armed = false; }, { passive: true });
  addEventListener('wheel', (e) => {
    const now = performance.now();
    if (arrived && now - arrived < 900) { last = now; return; }
    const gap = now - last;
    last = now;
    const edge = (e.deltaY > 0 && atBottom()) || (e.deltaY < 0 && atTop());
    if (!armed && edge && gap > 150) armed = true;
    if (!armed && !pb && !pt) return;
    if (feed(e.deltaY * WHEEL_GAIN, false)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, { passive: false, capture: true });

  // iPhone：手指拖
  let y0: number | null = null;
  // 手指放下時已經在頂端或底部才拉；一路滑過來的不拉（這樣還滑得到頁尾）
  let edgeStart = false;
  addEventListener('touchstart', (e) => { y0 = e.touches[0].clientY; edgeStart = atBottom() || atTop(); }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    const y = e.touches[0].clientY;
    const dy = (y0 - y) * TOUCH_GAIN;
    y0 = y;
    if (!edgeStart && !pb && !pt) return;
    if (feed(dy, true) && e.cancelable) e.preventDefault();
  }, { passive: false });
  const end = () => { y0 = null; if (pb < NEED && pt < NEED) release(); };
  addEventListener('touchend', end);
  addEventListener('touchcancel', end);
}

// 右下角 Top 鈕：捲過一個畫面才出現；到尾頁（頁尾顏色那區）收起來
function initTop(btn: HTMLButtonElement | null, band: HTMLElement | null) {
  if (!btn) return;
  const foot = document.querySelector<HTMLElement>('.footer');
  const update = () => {
    btn.classList.toggle('on', scrollY > innerHeight * 0.9);
    // 鈕底下是深色區（尾頁、頁尾）時改成米白圓、深色箭頭（Ann 2026-12-14）
    const r = btn.getBoundingClientRect(), y = r.top + r.height / 2;
    const dark = [band, foot].some((el) => { if (!el) return false; const b = el.getBoundingClientRect(); return y >= b.top && y <= b.bottom; });
    btn.classList.toggle('lit', dark);
  };
  addEventListener('scroll', update, { passive: true });
  update();
  btn.addEventListener('click', () => {
    const lenis = (window as any).__lenis;
    if (lenis) lenis.scrollTo(0);
    else scrollTo({ top: 0, behavior: 'smooth' });
  });
}
