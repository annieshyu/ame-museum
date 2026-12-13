// 夢幻換頁（每台、每種瀏覽器都一樣）：點連結 → 這頁慢慢糊開、變亮、淡掉；下一頁打開時從霧裡慢慢清楚
// 用程式自己做（不靠瀏覽器的換頁動畫，iPhone 舊版 Safari 沒有那個功能）
const KEY = 'ame-dreamy';
export function go(href: string) {
  sessionStorage.setItem(KEY, '1');
  document.documentElement.classList.add('leaving');
  setTimeout(() => { location.href = href; }, 550);
}
export function initDreamy() {
  const html = document.documentElement;
  // 下一頁：從霧裡清楚起來（head 裡的小程式已經先把頁面變成霧的，見 Base.astro）
  if (html.classList.contains('arriving')) {
    sessionStorage.removeItem(KEY);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      html.classList.add('dream-in'); html.classList.remove('arriving');
      setTimeout(() => html.classList.remove('dream-in'), 1300);
    }));
  }
  // 按上一頁回來（頁面是從記憶裡拿出來的）：不要停在糊掉的樣子
  addEventListener('pageshow', (e) => { if (e.persisted) html.classList.remove('leaving', 'arriving'); });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // 一般的連結（文章、分類頁…）：同一個網站裡的才做
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href]');
    if (!a || a.target === '_blank' || a.hasAttribute('download') || a.closest('.ed-side, .ed-editing, [contenteditable="true"]')) return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || (u.pathname === location.pathname && u.hash)) return;
    e.preventDefault();
    go(u.href);
  });
}
