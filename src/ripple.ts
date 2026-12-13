// 點封面、頁首、頁尾的分類：點的地方像水面滴一滴水（一圈一圈淡淡散開），再夢幻地換到下一頁
// 換頁效果在 global.css 的 dreamy（舊頁慢慢糊開淡出、新頁從霧裡清楚起來）
const KEY = 'ame-dreamy';
export function initRipple() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sel = '.cover-nav a, .nav .links > li > a, .footer-links > li > a';
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>(sel);
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 || a.closest('.ed-editing') || document.documentElement.classList.contains('ed-on')) return;
    if (reduce) return;
    e.preventDefault();
    const x = e.clientX || a.getBoundingClientRect().left + a.offsetWidth / 2;
    const y = e.clientY || a.getBoundingClientRect().top + a.offsetHeight / 2;
    const w = document.createElement('div');
    w.className = 'rip'; w.setAttribute('aria-hidden', 'true');
    w.style.left = x + 'px'; w.style.top = y + 'px';
    w.innerHTML = '<i></i><i></i><i></i><b></b>';
    document.body.append(w);
    sessionStorage.setItem(KEY, '1');
    setTimeout(() => { location.href = a.href; }, 700); // 先讓水波散開一下再換頁
    setTimeout(() => w.remove(), 2600);
  });
  // 舊的那頁：換頁時加上 dreamy
  addEventListener('pageswap', (e: any) => { if (sessionStorage.getItem(KEY) && e.viewTransition) e.viewTransition.types.add('dreamy'); });
  // 新的那頁：從霧裡清楚起來
  addEventListener('pagereveal', (e: any) => { if (sessionStorage.getItem(KEY)) { sessionStorage.removeItem(KEY); e.viewTransition?.types.add('dreamy'); } });
}
