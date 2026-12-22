// ===== 相冊（Studio）：加照片要超級方便（Ann 12/22）=====
//   相冊頁最前面一格「＋ Add photos」：一次選很多張（iPhone 直接從「照片」複選；Mac 也可以把照片拖進頁面）
//   照片自動縮小、上傳，接在相冊最後面；每張右上角 ✕ 可以刪（可以復原）
//   存法：照片寫進這本相冊的內文（一張一行），網站重建後（約 1 分鐘）就是正式的樣子
import { save, onStatus, type Doc } from './store';
import { pickMany, uploadImageFile, IMAGE_TYPES } from './files';
import { h } from './ui';
import { undoToast } from './gesture';

// 把照片加進相冊：一選好就先出現在相冊最後面（「Uploading…」），存好變「Saved ✓」
//   不用按儲存：自動存到網站，約 1 分鐘後就是正式的樣子
export async function addPhotos(file: string, files?: File[]) {
  const list = (files ?? (await pickMany(IMAGE_TYPES))).filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|heic)$/i.test(f.name));
  if (!list.length) return;
  const wall = document.querySelector<HTMLElement>('[data-album]');
  // 每張先放一格（灰底＋Uploading…）
  const tiles = list.map(() => {
    const t = h('button.tile.ed-new', { type: 'button' }, h('span.ed-badge', {}, 'Uploading…'));
    wall?.append(t);
    return t;
  });
  tiles[0]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const ups = await Promise.all(list.map((f) => uploadImageFile(f)));
  const ok: string[] = [];
  ups.forEach((u, i) => {
    const t = tiles[i];
    if (!u) { t.remove(); return; }
    ok.push(u.value);
    t.dataset.full = u.url;
    t.dataset.md = u.value;
    t.prepend(h('img', { src: u.url, alt: '' }));
    t.querySelector('.ed-badge')!.textContent = 'Saving…';
    addX(file, t);
    pending.add(t);
  });
  if (!ok.length) return;
  save({ kind: 'edit', path: file, fn: (d: Doc) => { d.body = `${(d.body || '').replace(/\s*$/, '')}\n\n${ok.map((v) => `![](${v})`).join('\n\n')}\n`; } }, '相冊加照片');
}

// 存檔狀態顯示在新照片上：Saving… → Saved ✓（3 秒後淡掉）；失敗＝Not saved
const pending = new Set<HTMLElement>();
onStatus((st) => {
  pending.forEach((t) => {
    const b = t.querySelector<HTMLElement>('.ed-badge');
    if (!b) return;
    if (st === 'saved' || st === 'idle') {
      b.textContent = 'Saved ✓'; b.classList.add('ok'); pending.delete(t);
      setTimeout(() => b.remove(), 3000);
    } else if (st === 'error' || st === 'auth') { b.textContent = 'Not saved'; b.classList.add('bad'); }
    else { b.textContent = 'Saving…'; b.classList.remove('bad'); }
  });
});

// 每張右上角 ✕：拿掉（5 秒內可以復原）
function addX(file: string, t: HTMLElement) {
  t.append(h('span.ed-x', { role: 'button', 'aria-label': 'Remove photo', onclick: (e: Event) => {
    e.stopPropagation();
    t.classList.add('ed-gone');
    undoToast('Photo removed', () => t.classList.remove('ed-gone'), () => removePhoto(file, t.dataset.md!));
  } }, '✕'));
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
  // 最前面一格：＋ Add photos
  const add = h('button.tile.ed-addph', { type: 'button', onclick: () => addPhotos(file) }, h('span', {}, '＋'), h('b', {}, 'Add photos'), h('small', {}, 'Choose many at once'));
  wall.prepend(add);
  wall.querySelectorAll<HTMLElement>('.tile[data-md]').forEach((t) => addX(file, t));

  // Mac：照片直接拖進頁面
  let n = 0;
  const on = (v: boolean) => document.documentElement.classList.toggle('ed-drop', v);
  addEventListener('dragenter', (e) => { if (e.dataTransfer?.types.includes('Files')) { n++; on(true); } });
  addEventListener('dragleave', () => { if (--n <= 0) { n = 0; on(false); } });
  addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  addEventListener('drop', async (e) => {
    if (!e.dataTransfer?.files.length) return;
    e.preventDefault(); n = 0; on(false);
    addPhotos(file, [...e.dataTransfer.files]);
  });
}
