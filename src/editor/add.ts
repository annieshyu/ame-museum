// ===== 小 ＋：新增文章、分類、分頁 —— 輸入框出現在清單最上面，打名字按 done 就建立 =====
// 新的檔案用建立時間命名（和舊後台一樣），不用想英文名字；新文章、新分頁先「不公開」
import { CFG } from './config';
import { h, canEdit, toast } from './ui';
import { save, serialize } from './store';
import { stamp } from './files';

const today = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const minOrder = (list: { order: number }[]) => Math.min(1, ...list.map((x) => Number(x.order) || 0)) - 1;

// 輸入框：按 done（或點旁邊）就建立，空白就取消
export function nameInput(placeholder: string, create: (name: string) => void, cancel: () => void) {
  const i = h('input.ed-input.ed-newname', { placeholder, enterkeyhint: 'done' }) as HTMLInputElement;
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    const v = i.value.trim();
    v ? create(v) : cancel();
  };
  i.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); }
    if (e.key === 'Escape') { i.value = ''; go(); }
  });
  i.addEventListener('blur', go);
  return i; // 放進畫面後呼叫 i.focus()（要在點擊當下，iPhone 才會叫出鍵盤）
}

const plus = (label: string, onClick: () => void) => {
  const b = h('button.ed-plus', { 'aria-label': label }, '＋');
  b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (canEdit()) onClick(); });
  return b;
};

export function initAdd() {
  // 所有文章：標題旁的 ＋
  const grid = document.querySelector<HTMLElement>('[data-add="post"]');
  const h1 = document.querySelector<HTMLElement>('main h1');
  if (grid && h1) h1.append(plus('新增文章', () => addPost(grid)));
  // 首頁展廳區：標題旁的 ＋
  const shelf = document.querySelector<HTMLElement>('[data-list="halls"]');
  const h2 = shelf?.closest('section')?.querySelector('h2');
  if (shelf && h2) h2.insertBefore(plus('新增分類', () => addHall(shelf)), h2.querySelector('.ed-dots'));
}

function addPost(grid: HTMLElement) {
  if (grid.querySelector('.ed-newcard')) return;
  const card = h('div.card.ed-newcard', {}, h('p.eyebrow', {}, '新文章'));
  const input = nameInput('文章標題', (title) => {
    const path = `src/content/posts/${stamp()}/index.md`;
    const hall = grid.dataset.hall || CFG.allHalls[0]?.file; // 在分類頁新增＝歸到這個分類
    save({ kind: 'put', path, text: serialize({ path, fm: { title, date: today(), ...(hall ? { hall } : {}), draft: true }, body: '\n' }) }, '新增文章');
    card.replaceChildren(h('p.eyebrow', {}, '新文章・先不公開'), h('h3', {}, title), h('p.ed-hint', {}, '建立好了，約 1 分鐘後這張卡片可以點進去寫內文。'));
  }, () => card.remove());
  card.append(input);
  grid.prepend(card);
  input.focus();
}

function addHall(shelf: HTMLElement) {
  if (shelf.querySelector('.ed-newcard')) return;
  const card = h('div.hall.ed-newcard', {}, h('div.hall-text', {}));
  const input = nameInput('分類名稱', (name) => {
    const path = `src/content/halls/${stamp()}.json`;
    save({ kind: 'put', path, text: JSON.stringify({ name, en: '', order: minOrder(CFG.halls), nav: true, home: true }, null, 2) + '\n' }, '新增分類');
    card.firstElementChild!.replaceChildren(h('h3', {}, name), h('p.hall-count', {}, '建立好了，約 1 分鐘後出現在導覽列'));
  }, () => card.remove());
  card.firstElementChild!.append(input);
  shelf.prepend(card);
  shelf.scrollLeft = 0;
  input.focus();
}

export function addPage(ul: HTMLElement) {
  if (ul.querySelector('.ed-newname')) return;
  const li = h('div.ed-item');
  const input = nameInput('分頁標題，例如「關於我」', (title) => {
    const path = `src/content/pages/${stamp()}/index.md`;
    save({ kind: 'put', path, text: serialize({ path, fm: { title, order: minOrder(CFG.pages), draft: true }, body: '\n' }) }, '新增分頁');
    li.replaceChildren(h('span.ed-item-t', {}, title), h('span.ed-hint', {}, '先不公開・約 1 分鐘後可以點進去'));
    toast('分頁建立好了；寫好後在分頁的 ⋮ 把「先不公開」關掉');
  }, () => li.remove());
  li.append(input);
  ul.prepend(li);
  input.focus();
}
