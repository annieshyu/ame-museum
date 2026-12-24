// ===== 首頁一區一個畫面：電腦上滾輪／觸控板滑一下＝換到上一區或下一區 =====
// 手機用瀏覽器自己的吸附（CSS scroll-snap）就夠；滑鼠滾輪一格太短會彈回原位，所以電腦上自己換區
export function initSnap() {
  const html = document.documentElement;
  if (!html.classList.contains('snap') || !matchMedia('(pointer: fine)').matches) return;
  let busy = 0; // 換區動畫中（到這個時間點之前）不再接新的滾動
  let last = 0, lastT = 0; // 觸控板放手後還會慢慢送出越來越小的滾動：那是同一下的尾巴，不算新的一下
  addEventListener('wheel', (e) => {
    if (!html.classList.contains('snap') || e.ctrlKey || e.defaultPrevented) return; // 輪盤已經接手的左右滑，不換區
    const t = e.target as HTMLElement;
    if (t.closest?.('.menu, .search, .peek, .ed-panel, .ed-drawer, .ed-side, .aa-win:not(.x), .ap-win:not(.single):not(.x)')) return; // 這些地方自己捲（.aa-win＝All articles 的直欄、.ap-win＝All photograph 的大封面；.x＝左右走的，上下滾照樣換區）
    const names = t.closest?.('.ap-list'); if (names && names.scrollHeight > names.clientHeight + 2) return; // All photograph 的名單：放不下時自己捲
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // 左右滑＝滑輪盤
    const stops = [...document.querySelectorAll<HTMLElement>('.hero, .sections > .section')].filter((s) => s.offsetParent);
    if (!stops.length) return;
    const y = scrollY, vh = innerHeight, down = e.deltaY > 0;
    const tops = stops.map((s) => s.getBoundingClientRect().top + y);
    const max = html.scrollHeight - vh;
    // 現在在哪一區（最上面那條線落在哪一區裡）
    let i = tops.findIndex((top, k) => y + 2 >= top && y + 2 < top + stops[k].offsetHeight);
    if (i < 0) i = y < tops[0] ? 0 : stops.length - 1;
    // 這一區比螢幕高：先在區裡正常捲，捲到邊才換區
    const top = tops[i], bottom = top + stops[i].offsetHeight;
    if (down ? y + vh < bottom - 2 : y > top + 2) { if (stops[i].offsetHeight > vh + 2) return; }
    e.preventDefault();
    const now = Date.now(), d = Math.abs(e.deltaY);
    const tail = now - lastT < 150 && d <= last;
    last = d; lastT = now;
    if (now < busy || d < 4 || tail) return;
    let to: number;
    if (down) to = i + 1 < stops.length ? tops[i + 1] : max; // 最後一區再往下＝頁尾
    else to = y > top + 2 ? top : i > 0 ? tops[i - 1] : 0;
    to = Math.min(Math.max(0, to), max);
    if (Math.abs(to - y) < 2) return;
    busy = Date.now() + 750;
    scrollTo({ top: to, behavior: 'smooth' });
  }, { passive: false });
}
