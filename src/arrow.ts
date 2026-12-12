// ===== 文章卡片的游標：黑色圓形箭頭（照 Ann 給的錄影） =====
// 只在有滑鼠的電腦上；滑到有 data-arrow 的東西上，游標變成一顆黑色圓形 →，跟著滑鼠走
// ===== 點文章：照片放大成文章頁 =====
// 用瀏覽器內建的換頁動畫（View Transitions）：點的那張照片和文章頁最上面的大照片取同一個名字，
// 瀏覽器就會把照片從原本的位置順順地放大到文章頁的位置；不支援的瀏覽器照常換頁
export function initArrow() {
  // 點文章：把點到的那張照片標成「post-photo」
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href*="/posts/"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
    document.querySelectorAll<HTMLElement>('[style*="post-photo"]').forEach((x) => (x.style.viewTransitionName = ''));
    const img = a.querySelector<HTMLElement>('img');
    if (img) img.style.viewTransitionName = 'post-photo';
  });
  // 按上一頁回來（頁面從快取拿出來）：拿掉標記
  addEventListener('pageshow', () => document.querySelectorAll<HTMLElement>('[style*="post-photo"]').forEach((x) => (x.style.viewTransitionName = '')));

  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const dot = document.createElement('div');
  dot.className = 'arrow-cursor';
  dot.setAttribute('aria-hidden', 'true');
  dot.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  document.body.append(dot);
  let x = 0, y = 0, cx = 0, cy = 0, on = false, raf = 0;
  const loop = () => {
    cx += (x - cx) * 0.22; cy += (y - cy) * 0.22; // 稍微慢半拍跟上，比較柔
    dot.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
    dot.classList.toggle('on', on); // 出現、消失用 CSS 慢慢放大縮小
    raf = Math.abs(x - cx) + Math.abs(y - cy) > 0.3 ? requestAnimationFrame(loop) : 0;
  };
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    x = e.clientX; y = e.clientY;
    if (!on) { cx = x; cy = y; }
    on = !!(e.target as HTMLElement).closest?.('[data-arrow]') && !document.documentElement.classList.contains('ed-dragmode');
    dot.classList.toggle('on', on);
    if (!raf) raf = requestAnimationFrame(loop);
  }, { passive: true });
  document.addEventListener('pointerleave', () => { on = false; dot.classList.remove('on'); });
}
