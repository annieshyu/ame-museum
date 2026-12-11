// ===== 選單（右上角兩條線打開的那一頁）：像 iPhone 資料夾一樣整理分類和分頁 =====
// 最上面 ＋ 新增（先選分類或分頁，再打名字）；長按名字改名；按住 ≡ 拖曳排順序；✕ 按兩次刪除
// iPhone 和 Mac 用同一個選單（後台在 Mac 上也會顯示選單按鈕）
import { CFG } from './config';
import { h, canEdit, toast } from './ui';
import { save, serialize } from './store';
import { stamp } from './files';
import { nameInput } from './add';
import { sortable } from './drag';
import { token } from './gh';

const minOrder = (list: { order: number }[]) => Math.min(1, ...list.map((x) => Number(x.order) || 0)) - 1;

export function initNav() {
  const ul = document.querySelector<HTMLElement>('[data-menu] ul');
  if (!ul) return;
  document.documentElement.classList.add('ed-menu-always'); // Mac 上也顯示選單按鈕

  // 每一列：左邊 ≡（按住拖曳，像 Notion），右邊 ✕
  ul.querySelectorAll<HTMLElement>('li[data-file]').forEach((li) => {
    const del = h('button.ed-x', { 'aria-label': '刪除' }, '✕');
    let armed = 0;
    del.addEventListener('click', (e) => {
      e.preventDefault();
      if (!canEdit()) return;
      if (armed) { clearTimeout(armed); remove(li); return; }
      del.textContent = '再按一次刪除';
      del.classList.add('armed');
      armed = window.setTimeout(() => { armed = 0; del.textContent = '✕'; del.classList.remove('armed'); }, 4000);
    });
    li.prepend(h('span.ed-grip', { 'aria-label': '按住拖曳' }, '≡'));
    li.append(del);
  });

  // 最上面的 ＋
  const plus = h('button.ed-plus', { 'aria-label': '新增分類或分頁' }, '＋');
  ul.prepend(h('li.ed-menu-add', {}, plus));
  plus.addEventListener('click', (e) => { e.preventDefault(); if (canEdit()) add(ul); });

  sortable(ul, 'li[data-file]', '.ed-grip', saveOrder, { before: () => !!token.get() });
}

// 新增：先選「分類／分頁」，再打名字，按 done 建立
function add(ul: HTMLElement) {
  if (ul.querySelector('.ed-menu-new')) return;
  let kind: 'hall' | 'page' = 'hall';
  const seg = h('div.ed-seg', { role: 'radiogroup', 'aria-label': '新增什麼' });
  const li = h('li.ed-menu-new', {}, seg);
  const input = nameInput('分類名稱', (name) => {
    if (kind === 'hall') {
      const path = `src/content/halls/${stamp()}.json`;
      save({ kind: 'put', path, text: JSON.stringify({ name, en: '', order: minOrder(CFG.halls), nav: true, home: true }, null, 2) + '\n' }, '新增分類');
      li.replaceChildren(h('span.ed-menu-t', {}, name), h('span.ed-hint', {}, '分類建立好了，約 1 分鐘後可以點進去'));
    } else {
      const path = `src/content/pages/${stamp()}/index.md`;
      save({ kind: 'put', path, text: serialize({ path, fm: { title: name, order: minOrder(CFG.pages), draft: true }, body: '\n' }) }, '新增分頁');
      li.replaceChildren(h('span.ed-menu-t', {}, name), h('span.ed-hint', {}, '分頁建立好了（先不公開），約 1 分鐘後可以點進去'));
    }
    li.className = 'ed-menu-done'; // 可以再按 ＋ 新增下一個
  }, () => li.remove());
  for (const [v, t] of [['hall', '分類'], ['page', '分頁']] as const) {
    const b = h('button', { role: 'radio', 'aria-checked': String(v === kind) }, t);
    b.addEventListener('pointerdown', (e) => e.preventDefault()); // 不讓輸入框失去焦點
    b.addEventListener('click', (e) => {
      e.preventDefault();
      kind = v;
      seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
      input.placeholder = v === 'hall' ? '分類名稱' : '分頁標題，例如「關於我」';
      input.focus();
    });
    seg.append(b);
  }
  li.append(input);
  ul.querySelector('.ed-menu-add')!.after(li);
  input.focus();
}

function remove(li: HTMLElement) {
  const file = li.dataset.file!;
  if (li.dataset.kind === 'hall') save({ kind: 'remove', path: file }, '刪除分類');
  else save({ kind: 'removeDir', dir: file.replace(/\/index\.md$/, '') }, '刪除分頁');
  li.remove();
  toast('已刪除；約 1 分鐘後整個網站都會拿掉');
}

// 拖完：分類和分頁各自重排（選單永遠是分類在前、分頁在後）
function saveOrder(items: HTMLElement[]) {
  const ul = items[0]?.parentElement;
  const halls = items.filter((x) => x.dataset.kind === 'hall');
  const pages = items.filter((x) => x.dataset.kind === 'page');
  // 分類：不在選單裡的分類（關掉「顯示在導覽列」的）保持原位，只換選單裡這些的位置
  const all = [...CFG.halls].sort((a, b) => a.order - b.order).map((x) => x.file);
  const inMenu = new Set(halls.map((x) => x.dataset.file));
  let k = 0;
  const next = all.map((f) => (inMenu.has(f) ? halls[k++].dataset.file! : f));
  next.forEach((f, i) => {
    const old = CFG.halls.find((x) => x.file === f);
    if (old && old.order === i + 1) return;
    save({ kind: 'edit', path: f, fn: (d) => (d.json.order = i + 1) }, '分類順序');
    if (old) old.order = i + 1;
  });
  pages.forEach((el, i) => save({ kind: 'edit', path: el.dataset.file!, fn: (d) => (d.fm.order = i + 1) }, '分頁順序'));
  if (ul) [...halls, ...pages].forEach((x) => ul.append(x));
}
