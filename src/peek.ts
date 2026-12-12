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
    frame.src = a.href + (a.href.includes('?') ? '&' : '?') + 'peek';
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
    if (from) from.style.visibility = 'hidden';
    dim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: 'ease', fill: 'forwards' });
    const target = from && from.isConnected && from.getBoundingClientRect().width ? from : null;
    await sheet.animate([{ transform: 'none' }, { transform: fromRect(target), borderRadius: '22px', opacity: target ? 1 : 0 }], { duration: 440, easing: EASE, fill: 'forwards' }).finished.catch(() => {});
    peek.hidden = true;
    sheet.getAnimations().forEach((x) => x.cancel());
    dim.getAnimations().forEach((x) => x.cancel());
    if (from) from.style.visibility = '';
    frame.src = 'about:blank';
    document.documentElement.classList.remove('peek-open');
    dispatchEvent(new Event('ame:unlock'));
    busy = false;
    if (pushed && !fromHistory) { pushed = false; history.back(); }
    pushed = false;
  }

  // 點任何文章連結（首頁輪盤、格子、分類頁、搜尋結果）
  document.addEventListener('click', (e) => {
    if (!peek.hasAttribute('data-on') || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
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
