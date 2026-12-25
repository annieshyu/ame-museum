// ===== iPhone 直拿、橫拿互換時，停在原本看的地方 =====
// 每一區的高度跟著螢幕變，瀏覽器卻留在原來的捲動距離，所以轉過去會跑到別區（Ann 12/26 遇到）
// 平常停下來就記住「現在看的是哪裡」；寬度變了再捲回去
export function initRotate() {
  if (!matchMedia('(pointer: coarse)').matches) return;
  const html = document.documentElement;
  const max = () => html.scrollHeight - innerHeight;
  let width = html.clientWidth, t = 0, busy = 0; // busy：正在捲回去（到這個時間點之前不記位置）
  let back: (() => number) | null = null;         // 算出「剛剛看的地方」現在該捲到哪

  const remember = () => {
    if (html.clientWidth !== width || performance.now() < busy) return;
    if (html.classList.contains('snap')) { // 首頁：一區一個畫面，記住是哪一區；最下面＝頁尾
      if (scrollY > 2 && scrollY >= max() - 2) { back = max; return; }
      const mid = innerHeight / 2, s = [...document.querySelectorAll<HTMLElement>('.hero, .sections > .section')].find((e) => { const r = e.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
      back = s ? () => s.getBoundingClientRect().top + scrollY : null;
      return;
    }
    // 其他頁：記住畫面中間那個東西，和看到它的哪裡；最上面就留在最上面
    if (scrollY < 2) { back = () => 0; return; }
    const y = innerHeight / 2, e = document.elementFromPoint(innerWidth / 2, y);
    for (let p = e; p; p = p.parentElement) if (getComputedStyle(p).position === 'fixed') return; // 上面蓋著別的（看照片、選單）：沿用上次記的
    if (!e) return;
    const r = e.getBoundingClientRect(), at = r.height ? (y - r.top) / r.height : 0;
    back = () => { const n = e.getBoundingClientRect(); return n.top + scrollY + n.height * at - innerHeight / 2; };
  };
  const go = () => { if (back && performance.now() < busy) scrollTo({ top: Math.min(Math.max(0, back()), max()), behavior: 'instant' }); };

  addEventListener('scroll', () => { clearTimeout(t); t = window.setTimeout(remember, 150); }, { passive: true });
  addEventListener('touchstart', () => { busy = 0; }, { passive: true }); // 手指已經在滑了：不搶
  addEventListener('resize', () => {
    if (html.clientWidth === width) return; // 只有高度變（網址列、鍵盤）：不動
    width = html.clientWidth; clearTimeout(t); busy = performance.now() + 700;
    go(); requestAnimationFrame(go);
    [80, 200, 400, 650].forEach((ms) => setTimeout(go, ms)); // Safari 轉完還會再排一兩次版
    t = window.setTimeout(remember, 800);
  });
  addEventListener('load', remember); remember();
}
