// ===== 文章頁：到底再往下拉＝下一篇，到頂再往下拉＝上一篇（Ann 2026-12-13，參考 Goodnotes 的拉頁）=====
//   拉的時候文章跟著手指移動（頁首、頁尾固定不動，Ann 定案）、越拉越重；圓圈中間是實心箭頭，外圈跟著畫滿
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
  // 圓圈和 Top 鈕搬到最外層（頁面被拉動時它們不能跟著動）
  document.querySelectorAll('.pull-ring, .totop').forEach((el) => document.body.append(el));
  const band = document.querySelector<HTMLElement>('.endband');
  const page = document.querySelector<HTMLElement>('.post-page');
  const top = document.querySelector<HTMLButtonElement>('.totop');
  initTop(top, band);
  if (!page || window.self !== window.top) return; // 文章預覽（小視窗）裡不拉
  const nextUrl = band?.dataset.next;
  const prevUrl = band?.dataset.prev;
  const ringB = document.querySelector<HTMLElement>('.pull-next');
  const ringT = document.querySelector<HTMLElement>('.pull-prev');
  const els = [document.querySelector<HTMLElement>('main')].filter(Boolean) as HTMLElement[]; // 只拉文章，頁首頁尾不動
  const foot = document.querySelector<HTMLElement>('.footer');
  const lastEl = document.querySelector<HTMLElement>('.endband .next-img') || document.querySelector<HTMLElement>('.endband .pn');
  // 下一篇照片下緣在整頁的位置（用 offsetTop 量，不受拉動影響）
  const docBottom = (el: HTMLElement) => { let y = el.offsetHeight, n: HTMLElement | null = el; while (n) { y += n.offsetTop; n = n.offsetParent as HTMLElement | null; } return y; };
  // 拉開後露出來的地方：上面米白、下面頁尾的顏色
  const cs = getComputedStyle(page);
  document.documentElement.style.setProperty('--post-bg', cs.getPropertyValue('--post-bg')); // Top 鈕在深色區用
  document.documentElement.style.background = `linear-gradient(${cs.getPropertyValue('--post-bg')} 50%, ${cs.getPropertyValue('--end-bg')} 50%)`;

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
    // 下面的圓圈：放在文章和頁尾之間拉開的空白正中間
    if (ringB) {
      const ft = foot ? foot.getBoundingClientRect().top : innerHeight;
      ringB.style.transition = spring ? 'opacity .2s, top .45s' : 'opacity .2s';
      // 空白＝下一篇照片下緣到頁尾上緣（文章被拉上去後）；圓圈放正中間
      const above = (lastEl ? docBottom(lastEl) - scrollY : Math.min(ft, innerHeight)) - db;
      // 圓圈＋下面的 NEXT 字一起置中，而且整組不會跑出畫面
      ringB.style.top = `${Math.min((above + Math.min(ft, innerHeight)) / 2 - 42, innerHeight - 100)}px`;
    }
    // 上面的圓圈：頁首下面拉開的空白正中間
    if (ringT) {
      ringT.style.transition = spring ? 'opacity .2s, transform .45s' : 'opacity .2s';
      // 上面的 PREVIOUS 字＋圓圈一起置中，字不會被頁首蓋住
      ringT.style.transform = dt ? `translateY(${Math.max(dt / 2 - 18, 34)}px)` : '';
    }
    ring(ringB, pb / NEED);
    ring(ringT, pt / NEED);
  };
  const release = () => { if (busy) return; pb = pt = 0; draw(true); };
  const go = (href?: string) => {
    if (!href) return release();
    busy = true;
    sessionStorage.setItem(SKIP, '1');
    addEventListener('pageswap', (e: any) => e.viewTransition?.skipTransition(), { once: true });
    setTimeout(() => { location.href = href; }, 200); // 圓圈滿了停一下再換
  };
  // 正在編輯、搜尋、選單打開時不拉
  const blocked = () => !!document.querySelector('[contenteditable="true"],[contenteditable="plaintext-only"]') || /search-open|peek-open|menu-open/.test(document.documentElement.className);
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
