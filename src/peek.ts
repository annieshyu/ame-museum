// ===== 點文章：卡片放大成預覽（從卡片的位置長出來），點旁邊或 ✕ 縮回原位 =====
// 預覽裡是整篇文章（同一個網址加 ?peek，不顯示導覽列和頁尾）；↗ 打開完整頁面
// 後台「設計 → 版型 → 整頁」可以關掉，關掉＝點文章直接換頁
const EASE = 'cubic-bezier(.2,.8,.2,1)';
const POST = /\/posts\/[^/]+\/?$/;

export function initPeek() {
  const found = document.querySelector<HTMLElement>('[data-peek]');
  if (!found || window.self !== window.top) return;
  const peek = found;
  const sheet = peek.querySelector<HTMLElement>('.peek-sheet')!;
  const dim = peek.querySelector<HTMLElement>('.peek-dim')!;
  const frame = peek.querySelector<HTMLIFrameElement>('.peek-frame')!;
  const ph = peek.querySelector<HTMLImageElement>('.peek-ph')!;
  const openLink = peek.querySelector<HTMLAnchorElement>('.peek-full')!;
  let from: HTMLElement | null = null; // 從哪張卡片打開的（縮回去用）
  let pushed = false, busy = false;

  // 預覽換內容：不留瀏覽紀錄，iPhone 從左邊往回滑（上一頁）才會直接關掉預覽、回到清單
  const go = (url: string) => { try { frame.contentWindow!.location.replace(url); } catch { frame.src = url; } };

  // 卡片的位置 → 預覽的位置：用縮放＋位移從卡片長出來
  const fromRect = (el: HTMLElement | null) => {
    const s = sheet.getBoundingClientRect();
    const r = el?.getBoundingClientRect();
    if (!r || !r.width) return 'translateY(100%)';
    return `translate(${r.left - s.left}px, ${r.top - s.top}px) scale(${r.width / s.width}, ${r.height / s.height})`;
  };

  async function open(a: HTMLAnchorElement) {
    if (busy) return;
    busy = true;
    from = a.closest<HTMLElement>('.wcard a, .card, .res') || a;
    const img = from.querySelector('img');
    ph.src = img?.currentSrc || img?.src || '';
    ph.hidden = !ph.src;
    frame.style.opacity = '0';
    go(a.href + (a.href.includes('?') ? '&' : '?') + 'peek');
    openLink.href = a.href;
    peek.hidden = false;
    document.documentElement.classList.add('peek-open');
    dispatchEvent(new Event('ame:lock'));
    if (!pushed) { history.pushState({ peek: 1 }, '', a.href); pushed = true; }
    from.style.visibility = 'hidden';
    const r = sheet.animate([{ transform: fromRect(from), borderRadius: '22px' }, { transform: 'none' }], { duration: 520, easing: EASE });
    dim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: 'ease' });
    await r.finished.catch(() => {});
    if (from) from.style.visibility = '';
    busy = false;
  }
  // 文章載好了：淡入（照片墊底先擋著）
  frame.addEventListener('load', () => {
    if (peek.hidden) return;
    frame.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, fill: 'forwards' }).finished.then(() => (frame.style.opacity = '1'));
    // 預覽裡點到別的文章：網址跟著換（↗ 打開的是現在這篇）
    try { const u = frame.contentWindow!.location.href.replace(/[?&]peek\b/, ''); openLink.href = u; history.replaceState({ peek: 1 }, '', u); } catch {}
  });

  async function close(fromHistory = false) {
    if (peek.hidden || busy) return;
    busy = true;
    // 縮回卡片：卡片一直在下面，預覽一邊縮小一邊淡掉，到定點時剛好只剩卡片（不會到了才突然換畫面）
    dim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease', fill: 'forwards' });
    const target = from && from.isConnected && from.getBoundingClientRect().width ? from : null;
    const at = sheet.style.translate.split(' '); // 手指拖到哪，就從哪裡接著縮回去
    sheet.style.translate = '';
    const start = at[0] ? `translate(${at[0]}, ${at[1] || '0px'})` : 'none';
    sheet.style.willChange = 'transform, opacity';
    sheet.style.pointerEvents = 'none';
    await sheet.animate(
      [{ transform: start, opacity: 1 }, { opacity: 1, offset: 0.25 }, { transform: fromRect(target), borderRadius: '22px', opacity: 0 }],
      { duration: 380, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' },
    ).finished.catch(() => {});
    sheet.style.willChange = sheet.style.pointerEvents = '';
    peek.hidden = true;
    sheet.getAnimations().forEach((x) => x.cancel());
    dim.getAnimations().forEach((x) => x.cancel());
    if (from) from.style.visibility = '';
    go('about:blank');
    document.documentElement.classList.remove('peek-open');
    dispatchEvent(new Event('ame:unlock'));
    busy = false;
    if (pushed && !fromHistory) { pushed = false; history.back(); }
    pushed = false;
  }

  // 只有在首頁點文章才先跳出預覽（Ann 2026-12-13）；其他頁（文章頁、分類頁、搜尋）直接進文章頁
  const brand = document.querySelector<HTMLAnchorElement>('.nav .brand');
  const onHome = () => !!brand && location.pathname.replace(/\/?$/, '/') === new URL(brand.href).pathname.replace(/\/?$/, '/');
  document.addEventListener('click', (e) => {
    if (!peek.hasAttribute('data-on') || !onHome() || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href]');
    if (!a || a.target || a.closest('[data-peek], .ed-panel, [contenteditable="true"]') || a.origin !== location.origin || !POST.test(a.pathname)) return;
    if (document.documentElement.classList.contains('ed-dragmode') || document.querySelector('[contenteditable="true"]')) return;
    e.preventDefault();
    open(a);
  });
  dim.addEventListener('click', () => close());
  peek.querySelector('.peek-x')!.addEventListener('click', () => close());
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !peek.hidden) close(); });
  addEventListener('popstate', () => { if (!peek.hidden) close(true); });

  // 手機：把上面的小橫條往下拉＝關掉
  const bar = peek.querySelector<HTMLElement>('.peek-bar')!;
  let y0 = 0;
  bar.addEventListener('pointerdown', (e) => { if ((e.target as HTMLElement).closest('a, button')) return; y0 = e.clientY; bar.setPointerCapture(e.pointerId); });
  bar.addEventListener('pointermove', (e) => { if (y0 && e.clientY > y0) sheet.style.translate = `0 ${e.clientY - y0}px`; });
  bar.addEventListener('pointerup', (e) => {
    const d = y0 ? e.clientY - y0 : 0;
    y0 = 0;
    sheet.style.translate = '';
    if (d > 90) close();
  });

  // 在文章上用滑的關掉：往右滑，或已經在最上面再往下拉（手勢由預覽裡的文章傳出來）
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.source !== frame.contentWindow || peek.hidden || busy) return;
    const m = e.data || {};
    if (m.peek === 'drag') { sheet.style.transition = ''; sheet.style.translate = `${m.x}px ${m.y}px`; }
    if (m.peek === 'end') {
      if (m.close) return void close();
      sheet.style.transition = 'translate .25s ease'; // 沒拉夠：彈回原位
      sheet.style.translate = '';
    }
  });
}

// 預覽裡面（iframe）：點到不是文章的連結，整個網站換過去
if (document.documentElement.classList.contains('in-peek')) {
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href]');
    if (!a || a.target || e.defaultPrevented) return;
    if (a.origin === location.origin && POST.test(a.pathname)) { e.preventDefault(); location.href = a.pathname + '?peek'; return; }
    if (a.getAttribute('href')!.startsWith('#')) return;
    e.preventDefault();
    window.top!.location.href = a.href;
  });
}

// 預覽裡面：往右滑、或在最上面往下拉，把預覽拖走關掉（跟 iPhone 的卡片一樣）
if (document.documentElement.classList.contains('in-peek')) {
  let x0 = 0, y0 = 0, dir = '', top = false;
  const say = (m: object) => window.parent.postMessage(m, location.origin);
  // 手指在整個畫面上的位置（加上預覽框自己的位置：預覽被拖著走，算出來的距離才不會亂跳）
  const at = (t: Touch) => { const r = window.frameElement!.getBoundingClientRect(); return { x: t.clientX + r.left, y: t.clientY + r.top }; };
  addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return void (dir = 'no');
    const p = at(e.touches[0]);
    x0 = p.x; y0 = p.y; dir = ''; top = scrollY <= 0;
  }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (dir === 'no') return;
    const p = at(e.touches[0]), dx = p.x - x0, dy = p.y - y0;
    if (!dir) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      dir = dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.5 ? 'x' : top && dy > 0 && dy > Math.abs(dx) * 1.5 ? 'y' : 'no';
      if (dir === 'no') return;
    }
    e.preventDefault(); // 拖預覽的時候，文章本身不要跟著捲
    say({ peek: 'drag', x: dir === 'x' ? Math.max(0, dx) : 0, y: dir === 'y' ? Math.max(0, dy) : 0 });
  }, { passive: false });
  const end = (e: TouchEvent) => {
    if (dir !== 'x' && dir !== 'y') return;
    const p = at(e.changedTouches[0]), d = dir === 'x' ? p.x - x0 : p.y - y0;
    dir = '';
    say({ peek: 'end', close: d > 90 });
  };
  addEventListener('touchend', end);
  addEventListener('touchcancel', end);
}
