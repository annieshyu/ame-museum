// ===== 點照片 → 換照片 =====
// 封面大圖、文章／分頁封面（data-img）、內文裡的照片都一樣：點一下選新照片，畫面先換好再背景存檔
import { canEdit } from './ui';
import { uploadImage } from './files';
import { save, saveField } from './store';
import { showImage } from './live';
import { dragging } from './drag';

const IMG = /!\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^"']*["'])?\s*\)/g;

export function initPhotos() {
  document.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement;
    if (dragging || t.closest('[data-ed]:not(.prose), .ed-dots, .ed-panel, .ed-plus, .scroll, a[href]:not([data-img]), [contenteditable]')) return;

    // 內文裡的照片
    const prose = t.closest<HTMLElement>('.prose[data-ed]');
    if (prose) {
      if (t.tagName !== 'IMG') return;
      e.preventDefault();
      if (!canEdit()) return;
      const idx = [...prose.querySelectorAll('img')].indexOf(t as HTMLImageElement);
      const up = await uploadImage();
      if (!up) return;
      showImage(t as HTMLImageElement, up.url);
      (t as HTMLImageElement).dataset.md = up.value;
      const file = prose.dataset.ed!.split('#')[0];
      save({
        kind: 'edit', path: file,
        fn: (d) => { let i = -1; d.body = (d.body ?? '').replace(IMG, (m, url) => (++i === idx ? m.replace(url, up.value) : m)); },
      }, '換內文照片');
      return;
    }

    // 封面類的照片
    const box = t.closest<HTMLElement>('[data-img]');
    if (!box) return;
    e.preventDefault();
    if (!canEdit()) return;
    const up = await uploadImage();
    if (!up) return;
    const [file, field] = box.dataset.img!.split('#');
    saveField(file, field, up.value, '換照片');
    let img = box.querySelector('img');
    if (!img) { img = document.createElement('img'); box.append(img); box.classList.remove('ed-addimg'); }
    showImage(img, up.url);
  });
}
