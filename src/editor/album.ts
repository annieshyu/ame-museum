// ===== 相冊（Studio）：加照片要超級方便（Ann 12/22）=====
//   相冊頁最前面一格「＋ Add photos」：一次選很多張（iPhone 直接從「照片」複選；Mac 也可以把照片拖進頁面）
//   照片自動縮小、上傳，接在相冊最後面；每張右上角 ✕ 可以刪（可以復原）
//   存法：照片寫進這本相冊的內文（一張一行），網站重建後（約 1 分鐘）就是正式的樣子
import { save, type Doc } from './store';
import { pickMany, uploadImageFile, IMAGE_TYPES } from './files';
import { toast, h } from './ui';
import { undoToast } from './gesture';

// 把照片加進相冊：回傳畫面先顯示用的網址
export async function addPhotos(file: string, files?: File[]): Promise<string[]> {
  const list = (files ?? (await pickMany(IMAGE_TYPES))).filter((f) => f.type.startsWith('image/'));
  if (!list.length) return [];
  toast(`Adding ${list.length} photo${list.length > 1 ? 's' : ''}…`);
  const ups = (await Promise.all(list.map((f) => uploadImageFile(f)))).filter(Boolean) as { url: string; value: string }[];
  if (!ups.length) return [];
  save({ kind: 'edit', path: file, fn: (d: Doc) => { d.body = `${(d.body || '').replace(/\s*$/, '')}\n\n${ups.map((u) => `![](${u.value})`).join('\n\n')}\n`; } }, '相冊加照片');
  toast(`Added ${ups.length} photo${ups.length > 1 ? 's' : ''}. Ready in about a minute`);
  return ups.map((u) => u.url);
}

// 從相冊拿掉一張照片（連同下一行的圖說）
function removePhoto(file: string, src: string) {
  save({ kind: 'edit', path: file, fn: (d: Doc) => {
    const lines = (d.body || '').split('\n');
    const i = lines.findIndex((l) => l.includes(`](${src}`));
    if (i < 0) return;
    let j = i + 1;
    while (j < lines.length && !lines[j].trim()) j++;
    const cap = j < lines.length && /^\*[^*].*\*$/.test(lines[j].trim());
    lines.splice(i, (cap ? j : i) - i + 1);
    d.body = lines.join('\n').replace(/\n{3,}/g, '\n\n');
  } }, '相冊刪照片');
}

export function initAlbum() {
  const wall = document.querySelector<HTMLElement>('[data-album][data-file]');
  if (!wall) return;
  const file = wall.dataset.file!;
  // 新照片先出現在畫面上（網站重建前）
  const show = (urls: string[]) => urls.forEach((u) => wall.append(h('button.tile.ed-new', { type: 'button', 'data-full': u }, h('img', { src: u, alt: '' }))));

  // 最前面一格：＋ Add photos
  const add = h('button.tile.ed-addph', { type: 'button', onclick: async () => show(await addPhotos(file)) }, h('span', {}, '＋'), h('b', {}, 'Add photos'), h('small', {}, 'Choose many at once'));
  wall.prepend(add);

  // 每張右上角 ✕：拿掉（5 秒內可以復原）
  wall.querySelectorAll<HTMLElement>('.tile[data-md]').forEach((t) => {
    t.append(h('span.ed-x', { role: 'button', 'aria-label': 'Remove photo', onclick: (e: Event) => {
      e.stopPropagation();
      t.classList.add('ed-gone');
      undoToast('Photo removed', () => t.classList.remove('ed-gone'), () => removePhoto(file, t.dataset.md!));
    } }, '✕'));
  });

  // Mac：照片直接拖進頁面
  let n = 0;
  const on = (v: boolean) => document.documentElement.classList.toggle('ed-drop', v);
  addEventListener('dragenter', (e) => { if (e.dataTransfer?.types.includes('Files')) { n++; on(true); } });
  addEventListener('dragleave', () => { if (--n <= 0) { n = 0; on(false); } });
  addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  addEventListener('drop', async (e) => {
    if (!e.dataTransfer?.files.length) return;
    e.preventDefault(); n = 0; on(false);
    show(await addPhotos(file, [...e.dataTransfer.files]));
  });
}
