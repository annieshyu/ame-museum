// ===== 導覽列排法「只有 Logo」=====
// 平常只看到中間的網站名稱（Logo）；分類連結藏在它下面：
//   電腦：滑鼠移到上面、或往上捲時出現；往下捲收起
//   手機：點 Logo 出現（再點一次＝回首頁）、往上捲時出現
// 首頁有封面時（任何排法都一樣）：往下捲，封面的大標題一路縮小、飛到導覽列的網站名稱位置變成 Logo
export function initLogoNav() {
  const nav = document.querySelector<HTMLElement>('.nav');
  const brand = nav?.querySelector<HTMLElement>('.brand');
  if (!nav || !brand) return;
  const isLogo = () => nav.dataset.layout === 'logo';
  const show = (on: boolean) => nav.classList.toggle('show-links', on);
  let hideT = 0;
  const later = () => { clearTimeout(hideT); hideT = window.setTimeout(() => show(false), 350); };

  // 電腦：滑鼠靠近上方就出現，離開就收起
  addEventListener('pointermove', (e) => {
    if (!isLogo() || e.pointerType !== 'mouse') return; // 手指點的時候不算（手機點一下也會假裝滑鼠移過去）
    const links = nav.querySelector('.links')!.getBoundingClientRect();
    const bottom = nav.classList.contains('show-links') ? links.bottom : nav.getBoundingClientRect().bottom;
    if (e.clientY < bottom + 24) { clearTimeout(hideT); show(true); } else if (nav.classList.contains('show-links')) later();
  }, { passive: true });
  // 手機：點 Logo 先打開連結，已經打開時才回首頁；點別的地方收起
  let touch = false;
  brand.addEventListener('pointerdown', (e) => (touch = e.pointerType !== 'mouse'));
  brand.addEventListener('click', (e) => {
    if (!isLogo() || !touch || nav.classList.contains('show-links') || brand.isContentEditable) return;
    e.preventDefault();
    show(true);
  });
  document.addEventListener('click', (e) => { if (isLogo() && !nav.contains(e.target as Node)) show(false); });

  // 往上捲出現、往下捲收起
  let lastY = scrollY;
  const h1 = document.querySelector<HTMLElement>('.hero:not(.ed-off) h1');
  const hero = h1?.closest<HTMLElement>('.hero') ?? null;
  let h1Top = 0, h1Left = 0, h1W = 0, h1H = 0, h1Fs = 1;
  // 封面大標題原本的位置（沒有縮放時）
  const measure = () => {
    if (!h1) return;
    const t = h1.style.transform;
    h1.style.transform = 'none';
    const r = h1.getBoundingClientRect();
    h1Top = r.top + scrollY; h1Left = r.left; h1W = r.width; h1H = r.height;
    h1Fs = parseFloat(getComputedStyle(h1).fontSize) || 1;
    h1.style.transform = t;
  };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function frame() {
    const logo = isLogo();
    // 大標題 → Logo
    if (h1 && hero) {
      if (reduce) {
        h1.style.transform = h1.style.opacity = h1.style.pointerEvents = brand!.style.opacity = '';
        nav!.classList.remove('over-hero');
      } else {
        const p = Math.min(1, Math.max(0, scrollY / (hero.offsetHeight * 0.5)));
        const b = brand!.getBoundingClientRect();
        const s = 1 + ((parseFloat(getComputedStyle(brand!).fontSize) || 20) / h1Fs - 1) * p;
        const dx = (b.left + b.width / 2 - (h1Left + h1W / 2)) * p;
        const dy = (b.top + b.height / 2 - (h1Top - scrollY + h1H / 2)) * p;
        if (p > 0) h1.style.transition = 'opacity .2s'; // 開始捲了才換（不影響一開始的淡入）
        h1.style.transform = `translate(${dx}px, ${dy}px) scale(${s})`;
        h1.style.opacity = p >= 1 ? '0' : '1';
        h1.style.pointerEvents = p >= 1 ? 'none' : ''; // 變成 Logo 後不擋住真的 Logo
        brand!.style.opacity = p >= 1 ? '1' : '0';
        if (logo) nav!.classList.toggle('over-hero', p < 1);
      }
    }
    // 捲動方向
    if (logo) {
      const y = scrollY;
      if (y < lastY - 4 && y > 60) show(true);
      else if (y > lastY + 4) show(false);
      lastY = y;
    }
  }
  let raf = 0;
  addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }, { passive: true });
  addEventListener('resize', () => { measure(); frame(); });
  // 後台換了排法：馬上套用
  new MutationObserver(() => { measure(); frame(); }).observe(nav, { attributes: true, attributeFilter: ['data-layout'] });
  measure();
  frame();
}
