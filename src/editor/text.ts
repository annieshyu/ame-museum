// ===== 網頁上的文章只用來看：點標題、簡介、內文 → 打開編輯頁（Ann 12/24：不要有些在頁面改、有些在編輯頁改）=====
import { editPost } from './nav';

export function initText() {
  document.addEventListener('click', (e) => {
    const t = e.target as HTMLElement, el = t.closest<HTMLElement>('[data-tap][data-ed]');
    if (!el || t.closest('.ed-panel, .ed-side, .ed-cmp') || document.documentElement.classList.contains('ed-dragmode')) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || getSelection()?.toString()) return; // 選取文字時不算點
    if (t.closest('a[href]')) return; // 內文裡的連結照樣可以點
    e.preventDefault(); e.stopPropagation();
    editPost({ file: el.dataset.ed!.split('#')[0] });
  }, true);
}
