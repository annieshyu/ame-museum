// ===== 整頁平滑捲動：電腦用滑鼠滾輪、觸控板捲動時像影片一樣順（手機本來就很順，不動它）=====
// 後台「設計 → 版型 → 整頁」可以關掉
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

// 後台的 Smooth scroll 開關：馬上打開或關掉
addEventListener('ame:smooth', (e) => {
  (window as any).__smooth = (e as CustomEvent).detail;
  (window as any).__lenis?.destroy(); (window as any).__lenis = null;
  initSmooth();
});
export function initSmooth() {
  if (!(window as any).__smooth || window.self !== window.top) return;
  if (document.documentElement.classList.contains('snap')) return; // 首頁一區一個畫面時，用瀏覽器自己的吸附捲動
  if (!matchMedia('(pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const lenis = new Lenis({
    autoRaf: true,
    anchors: true,
    lerp: 0.09,
    // 這些地方用它自己的捲動：選單、搜尋、文章預覽、後台設定
    prevent: (node) => !!node.closest?.('.menu, .search, .peek, .ed-panel, .ed-drawer, .ed-side, .bookpage'), // .bookpage＝about AME 小書自己處理上下滑的阻力
  });
  // 左右滑的輪盤和分類卡：先看手勢方向——左右＝滑卡片（原生），上下＝整頁照樣平滑捲動
  // （以前整塊交給原生捲動，滑鼠停在輪盤上往下捲時，整頁會跟平滑捲動搶位置而亂跳）
  const mark = () => document.querySelectorAll('.wheel, .shelf').forEach((el) => el.setAttribute('data-lenis-prevent-horizontal', ''));
  mark();
  new MutationObserver(mark).observe(document.body, { childList: true, subtree: true });
  addEventListener('ame:lock', () => lenis.stop());
  addEventListener('ame:unlock', () => lenis.start());
  (window as any).__lenis = lenis;
}
