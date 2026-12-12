// ===== 選單和導覽列：像 iPhone 資料夾一樣整理分類和分頁（最多兩層：母分頁 → 子分頁）=====
// 手勢（全站同一套，見 gesture.ts）：
//   點一下＝打開那一頁｜▸＝展開子分頁｜長按不動＝改名
//   按住再拖＝搬移：藍線＝放在這裡；拖到另一項上面變藍框＝放進去當子分頁；往左拖＝拿出來
//   左滑（Mac 按右鍵）＝ 👁︎ 隱藏／顯示、⧉ 複製、🗑 刪除（可以復原）
//   最下面「＋ 新增」點了就地變輸入框
// 導覽列（電腦）：按住一個連結拖＝換順序／放進去；按住連結之間的空白拖＝整排移動（黃色提示線：緊接名稱／置中／靠右）
// 手機：按住網站名稱左右拖＝靠左／置中
// 順序和層級存在 src/data/nav.json；隱藏＝分類關掉「導覽列」、分頁「先不公開」
import { CFG, type NavItem } from './config';
import { h, canEdit, toast } from './ui';
import { save, saveField, serialize, load, recentDocsList } from './store';
import { stamp } from './files';
import { nameInput } from './add';
import { token } from './gh';
import { textHooks } from './live';
import { HOLD, MOVE, showTray, closeTray, undoToast, commitPending, type TrayBtn } from './gesture';

const NAV = 'src/data/nav.json';
const THEME = 'src/data/theme.json';
const MODEL = 'ame-nav-model'; // 這台裝置剛整理過的選單（網站重建好之前先用它）

let tree: NavItem[] = CFG.nav;
const opened = new Set<string>(); // 選單裡展開著的母分頁

// ---- 資料 ----
function find(file: string): { item: NavItem; list: NavItem[]; parent: NavItem | null } | null {
  for (const x of tree) {
    if (x.file === file) return { item: x, list: tree, parent: null };
    const c = x.children.find((y) => y.file === file);
    if (c) return { item: c, list: x.children, parent: x };
  }
  return null;
}
function detach(file: string): NavItem | null {
  const f = find(file);
  if (!f) return null;
  f.list.splice(f.list.indexOf(f.item), 1);
  return f.item;
}
const clone = (t: NavItem[]): NavItem[] => JSON.parse(JSON.stringify(t));

function saveNav(label = '選單順序') {
  const items = tree.map((x) => ({ file: x.file, ...(x.children.length ? { children: x.children.map((c) => c.file) } : {}) }));
  save({ kind: 'put', path: NAV, text: JSON.stringify({ items }, null, 2) + '\n' }, label);
  sessionStorage.setItem(MODEL, JSON.stringify({ at: Date.now(), tree }));
}

// ---- 畫出導覽列和選單（和 Base.astro 一樣的樣子）----
function link(x: NavItem) {
  return h(`a${x.off ? '.ed-off' : ''}${x.label ? '' : '.ed-empty'}`, { href: x.href, 'data-ed': `${x.file}#${x.field}`, 'data-ph': '未命名', ...(x.off ? { 'data-hid': '已隱藏' } : {}) }, x.label);
}
const meta = (x: NavItem) => ({ 'data-file': x.file, 'data-kind': x.kind });

// 網站樣式只套用在有「樣式記號」（data-astro-cid-…）的元素上：重畫時把記號一起加上
let cid = '';
function stampCid(root: HTMLElement | null) {
  if (!root || !cid) return;
  root.querySelectorAll('*').forEach((el) => el.setAttribute(cid, ''));
}
function render() {
  if (!cid) cid = [...(document.querySelector('.menu a, .links a')?.attributes || [])].find((a) => a.name.startsWith('data-astro-cid'))?.name || '';
  const bar = document.querySelector<HTMLElement>('.nav .links');
  bar?.replaceChildren(...tree.map((x) =>
    h(`li${x.children.length ? '.has-kids' : ''}`, meta(x), link(x),
      x.children.length ? h('ul.drop', {}, ...x.children.map((c) => h('li', meta(c), link(c)))) : null),
  ));
  stampCid(bar);
  const ul = document.querySelector<HTMLElement>('[data-menu] > ul');
  if (!ul) return;
  ul.replaceChildren(...tree.map((x) => {
    const kids = x.children.length > 0;
    const open = kids && opened.has(x.file);
    return h(`li${kids ? '.has-kids' : ''}${open ? '.open' : ''}`, meta(x),
      h('div.mrow', {}, kids ? h('button.mtog', { 'aria-label': '展開子分頁', 'aria-expanded': String(open) }, '▸') : null, link(x)),
      kids ? h('ul.sub', {}, ...x.children.map((c) => h('li', meta(c), h('div.mrow', {}, link(c))))) : null);
  }));
  const add = h('li.ed-menu-add', {}, h('button.ed-addrow', { type: 'button' }, '＋ 新增'));
  add.querySelector('button')!.addEventListener('click', (e) => { e.preventDefault(); if (canEdit()) addRow(ul, add); });
  stampCid(ul);
  ul.append(add);
}

export function initNav() {
  const ul = document.querySelector<HTMLElement>('[data-menu] > ul');
  if (!ul) return;
  document.documentElement.classList.add('ed-menu-always'); // Mac 上也顯示選單按鈕
  // 剛整理過、網站還沒重建好：先用這台裝置記住的樣子
  const m = JSON.parse(sessionStorage.getItem(MODEL) || 'null');
  if (m && Date.now() - m.at < 15 * 60_000 && recentDocsList().some((d) => d.path === NAV)) tree = m.tree;
  // 原本展開著的母分頁
  ul.querySelectorAll<HTMLElement>('li.open[data-file]').forEach((li) => opened.add(li.dataset.file!));
  ul.addEventListener('click', (e) => {
    const tog = (e.target as HTMLElement).closest('.mtog');
    const li = tog?.closest<HTMLElement>('li[data-file]');
    if (li) setTimeout(() => (li.classList.contains('open') ? opened.add(li.dataset.file!) : opened.delete(li.dataset.file!)));
  });
  // 改名後記住新名字（重畫時才不會變回舊的）
  textHooks.push((key, value) => {
    const [file, field] = key.split('#');
    const f = find(file);
    if (f && f.item.field === field) f.item.label = value;
  });
  render();
  initMenuGestures(ul);
  initBarGestures();
  initBrandDrag();
}

// ---- 左滑／右鍵的按鈕 ----
function trayFor(file: string): TrayBtn[] {
  const f = find(file);
  if (!f) return [];
  const x = f.item;
  return [
    { icon: '👁︎', label: x.off ? '顯示' : '隱藏', cls: 'ed-t eye' + (x.off ? ' on' : ''), act: () => hide(x) },
    { icon: '⧉', label: '複製', cls: 'ed-t copy', act: () => copy(x) },
    { icon: '🗑', label: '刪除', cls: 'ed-t del', act: () => remove(x) },
  ];
}

function hide(x: NavItem) {
  if (!canEdit()) return;
  x.off = !x.off;
  if (x.kind === 'hall') saveField(x.file, 'nav', !x.off, x.off ? '隱藏分類' : '顯示分類');
  else saveField(x.file, 'draft', x.off, x.off ? '隱藏分頁' : '顯示分頁');
  sessionStorage.setItem(MODEL, JSON.stringify({ at: Date.now(), tree }));
  render();
  toast(x.off ? '已隱藏：正式網站看不到，後台還在（變淡）' : '已顯示');
}

async function copy(x: NavItem) {
  if (!canEdit()) return;
  const id = stamp();
  const d = await load(x.file);
  const name = `${x.label || '未命名'} 副本`;
  let item: NavItem;
  if (x.kind === 'hall') {
    const path = `src/content/halls/${id}.json`;
    save({ kind: 'put', path, text: JSON.stringify({ ...d.json, name }, null, 2) + '\n' }, '複製分類');
    item = { ...x, file: path, label: name, href: `${CFG.base}/hall/${id}/`, children: [] };
  } else {
    const path = `src/content/pages/${id}/index.md`;
    save({ kind: 'put', path, text: serialize({ path, fm: { ...d.fm, title: name }, body: d.body }) }, '複製分頁');
    item = { ...x, file: path, label: name, href: `${CFG.base}/${id}/`, children: [] };
  }
  const f = find(x.file)!;
  f.list.splice(f.list.indexOf(f.item) + 1, 0, item);
  saveNav('複製');
  render();
  toast('已複製；約 1 分鐘後可以點進去');
}

function remove(x: NavItem) {
  if (!canEdit()) return;
  const before = clone(tree);
  const f = find(x.file)!;
  // 子分頁不跟著刪：往上一層，放在原本的位置
  f.list.splice(f.list.indexOf(f.item), 1, ...x.children);
  render();
  undoToast(`已刪除「${x.label || '未命名'}」`, () => { tree = before; render(); }, () => {
    if (x.kind === 'hall') save({ kind: 'remove', path: x.file }, '刪除分類');
    else save({ kind: 'removeDir', dir: x.file.replace(/\/index\.md$/, '') }, '刪除分頁');
    saveNav('刪除');
  });
}

// ---- 最下面「＋ 新增」：就地變成輸入框（先選分類或分頁）----
function addRow(ul: HTMLElement, add: HTMLElement) {
  let kind: 'hall' | 'page' = 'page';
  const seg = h('div.ed-seg', { role: 'radiogroup', 'aria-label': '新增什麼' });
  const li = h('li.ed-menu-new', {}, seg);
  const input = nameInput('分頁標題，例如「關於我」', (name) => {
    const id = stamp();
    let item: NavItem;
    if (kind === 'hall') {
      const path = `src/content/halls/${id}.json`;
      save({ kind: 'put', path, text: JSON.stringify({ name, en: '', order: 99, nav: true, home: true }, null, 2) + '\n' }, '新增分類');
      item = { href: `${CFG.base}/hall/${id}/`, label: name, file: path, field: 'name', off: false, kind: 'hall', children: [] };
    } else {
      const path = `src/content/pages/${id}/index.md`;
      save({ kind: 'put', path, text: serialize({ path, fm: { title: name }, body: '\n' }) }, '新增分頁');
      item = { href: `${CFG.base}/${id}/`, label: name, file: path, field: 'title', off: false, kind: 'page', children: [] };
    }
    tree.push(item);
    saveNav('新增');
    render();
    toast('建立好了，約 1 分鐘後可以點進去');
  }, () => { li.remove(); add.hidden = false; });
  for (const [v, t] of [['page', '分頁'], ['hall', '分類']] as const) {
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
  add.hidden = true;
  add.before(li);
  input.focus();
}

// ---- 拖曳：共用的「按住 → 拖」流程（拖的時候畫面不重畫，放開才更新）----
type Drop = { target: NavItem; where: 'before' | 'after' | 'into'; level: 0 | 1 } | null;
function holdDrag(e: PointerEvent, el: HTMLElement, hooks: { start: () => void; move: (ev: PointerEvent, dx: number, dy: number) => void; end: (ok: boolean) => void }) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (!token.get()) return; // 沒登入不能拖（長按改名會跳登入卡）
  const sx = e.clientX, sy = e.clientY;
  let started = false;
  const html = document.documentElement;
  const timer = window.setTimeout(() => { started = true; el.classList.add('ed-lift'); }, HOLD);
  let dragging = false;
  const block = (ev: TouchEvent) => { if (started) ev.preventDefault(); }; // 拖的時候不要捲動頁面
  el.addEventListener('touchmove', block, { passive: false });
  const move = (ev: PointerEvent) => {
    const dx = ev.clientX - sx, dy = ev.clientY - sy;
    if (!started) { if (Math.hypot(dx, dy) > MOVE) finish(); return; }
    if (!dragging) {
      if (Math.hypot(dx, dy) < MOVE) return;
      dragging = true;
      closeTray();
      commitPending();
      html.classList.add('ed-dragmode');
      hooks.start();
    }
    ev.preventDefault();
    hooks.move(ev, dx, dy);
  };
  const finish = (ev?: Event) => {
    clearTimeout(timer);
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', finish);
    removeEventListener('pointercancel', finish);
    el.removeEventListener('touchmove', block);
    el.classList.remove('ed-lift');
    if (dragging) {
      hooks.end(ev?.type === 'pointerup');
      // 放開的那一下不要變成「點連結」
      const stop = (c: Event) => { c.preventDefault(); c.stopPropagation(); };
      addEventListener('click', stop, { capture: true, once: true });
      setTimeout(() => { removeEventListener('click', stop, { capture: true }); html.classList.remove('ed-dragmode'); }, 60);
    } else if (started && ev?.type === 'pointerup') {
      // 按住後沒拖就放開（還不到長按改名）：不要跳頁
      const stop = (c: Event) => { if (!html.querySelector('.ed-editing')) { c.preventDefault(); c.stopPropagation(); } };
      addEventListener('click', stop, { capture: true, once: true });
      setTimeout(() => removeEventListener('click', stop, { capture: true }), 400);
    }
  };
  addEventListener('pointermove', move, { passive: false });
  addEventListener('pointerup', finish);
  addEventListener('pointercancel', finish);
}

// 放開：照算好的位置搬過去（最多兩層；有子分頁的不能再放進別人裡面）
function applyDrop(file: string, d: Drop) {
  if (!d || d.target.file === file) return;
  const moving = find(file)?.item;
  if (!moving) return;
  if (moving.children.length && (d.where === 'into' || d.level === 1)) return toast('有子分頁的項目只能放在第一層');
  detach(file);
  if (d.where === 'into') {
    find(d.target.file)!.item.children.push(moving);
    opened.add(d.target.file);
  } else {
    const t = find(d.target.file)!;
    if (d.level === 0 && t.parent) {
      // 往左拖：拿出來，放在母分頁的後面
      tree.splice(tree.indexOf(t.parent) + 1, 0, moving);
    } else {
      const i = t.list.indexOf(t.item);
      t.list.splice(d.where === 'before' ? i : i + 1, 0, moving);
    }
  }
  saveNav();
  render();
}

// ---- 選單（直的）----
function initMenuGestures(ul: HTMLElement) {
  const menu = ul.closest<HTMLElement>('[data-menu]')!;
  const line = h('div.ed-dropline');
  const tag = h('div.ed-droptag');
  // 左滑（手指）／右鍵（Mac）
  let sw: { x: number; y: number; t: number; row: HTMLElement } | null = null;
  ul.addEventListener('pointerdown', (e) => {
    const t = e.target as HTMLElement;
    const row = t.closest<HTMLElement>('.mrow');
    if (!row || t.closest('.mtog,.ed-tray,[contenteditable="true"],[contenteditable="plaintext-only"]')) return;
    const li = row.closest<HTMLElement>('li[data-file]')!;
    const file = li.dataset.file!;
    if (e.pointerType !== 'mouse') sw = { x: e.clientX, y: e.clientY, t: Date.now(), row };
    let ghost: HTMLElement | null = null;
    let drop: Drop = null;
    let gx = 0, gy = 0;
    holdDrag(e, row, {
      start: () => {
        sw = null;
        const r = row.getBoundingClientRect();
        gx = e.clientX - r.left; gy = e.clientY - r.top;
        ghost = row.cloneNode(true) as HTMLElement;
        ghost.className = 'mrow ed-ghost';
        Object.assign(ghost.style, { width: r.width + 'px', left: r.left + 'px', top: r.top + 'px', fontSize: getComputedStyle(row).fontSize });
        document.body.append(ghost, line, tag);
        li.classList.add('ed-dragging');
      },
      move: (ev, dx) => {
        ghost!.style.left = ev.clientX - gx + 'px';
        ghost!.style.top = ev.clientY - gy + 'px';
        drop = menuTarget(ul, li, ev.clientY, dx);
        showDrop(drop, ul, line, tag, false);
        // 拖到邊邊自動捲
        const mb = menu.getBoundingClientRect();
        if (ev.clientY < mb.top + 50) menu.scrollTop -= 10; else if (ev.clientY > mb.bottom - 60) menu.scrollTop += 10;
      },
      end: (ok) => {
        ghost?.remove(); line.remove(); tag.remove();
        ul.querySelectorAll('.ed-nest').forEach((x) => x.classList.remove('ed-nest'));
        li.classList.remove('ed-dragging');
        if (ok) applyDrop(file, drop);
      },
    });
  });
  ul.addEventListener('pointermove', (e) => {
    if (!sw) return;
    const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
    if (Math.abs(dx) < 30 || Math.abs(dx) < Math.abs(dy) * 1.3) { if (Math.abs(dy) > 30) sw = null; return; }
    const row = sw.row;
    sw = null;
    if (dx < 0 && canEdit()) showTray(row, trayFor(row.closest<HTMLElement>('li[data-file]')!.dataset.file!));
    else closeTray();
  });
  ul.addEventListener('pointerup', () => (sw = null));
  ul.addEventListener('contextmenu', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.mrow');
    if (!row) return;
    e.preventDefault();
    if (canEdit()) showTray(row, trayFor(row.closest<HTMLElement>('li[data-file]')!.dataset.file!));
  });
}

// 手指在哪一列的哪個位置：上 1/4＝放前面、下 1/4＝放後面、中間＝放進去；往左拖超過 40＝拿出來
function menuTarget(ul: HTMLElement, li: HTMLElement, y: number, dx: number): Drop {
  const rows = [...ul.querySelectorAll<HTMLElement>('.mrow')].filter((r) => !li.contains(r) && r.offsetParent);
  let best: HTMLElement | null = null;
  for (const r of rows) {
    const b = r.getBoundingClientRect();
    if (y >= b.top && y <= b.bottom) { best = r; break; }
    if (!best || Math.abs(b.top + b.height / 2 - y) < Math.abs(best.getBoundingClientRect().top + best.getBoundingClientRect().height / 2 - y)) best = r;
  }
  if (!best) return null;
  const f = find(best.closest<HTMLElement>('li[data-file]')!.dataset.file!);
  if (!f) return null;
  const moving = find(li.dataset.file!)!.item;
  const b = best.getBoundingClientRect();
  const rel = (y - b.top) / b.height;
  const level: 0 | 1 = f.parent && dx > -40 ? 1 : 0;
  if (!f.parent && rel > 0.28 && rel < 0.72 && !moving.children.length) return { target: f.item, where: 'into', level: 1 };
  // 打開著的母分頁的下緣＝放進去當第一個子分頁
  if (!f.parent && rel >= 0.5 && f.item.children.length && opened.has(f.item.file) && !moving.children.length) {
    return { target: f.item.children[0], where: 'before', level: 1 };
  }
  return { target: f.item, where: rel < 0.5 ? 'before' : 'after', level };
}

function rowOf(root: HTMLElement, file: string, sel: string) {
  return [...root.querySelectorAll<HTMLElement>(`li[data-file]`)].find((x) => x.dataset.file === file)?.querySelector<HTMLElement>(sel) ?? null;
}
// 藍線＝放在這裡；藍框＋「放進 X」＝放進去
function showDrop(d: Drop, root: HTMLElement, line: HTMLElement, tag: HTMLElement, horizontal: boolean) {
  root.querySelectorAll('.ed-nest').forEach((x) => x.classList.remove('ed-nest'));
  line.hidden = tag.hidden = true;
  if (!d) return;
  const el = rowOf(root, d.target.file, horizontal ? ':scope > a' : ':scope > .mrow');
  if (!el) return;
  const b = el.getBoundingClientRect();
  if (d.where === 'into') {
    el.classList.add('ed-nest');
    tag.hidden = false;
    tag.textContent = `放進「${d.target.label || '未命名'}」`;
    Object.assign(tag.style, { left: b.right - Math.min(b.width, 160) + 'px', top: b.top - 24 + 'px' });
    return;
  }
  line.hidden = false;
  if (horizontal) {
    const x = d.where === 'before' ? b.left - 8 : b.right + 8;
    Object.assign(line.style, { left: x + 'px', top: b.top - 4 + 'px', width: '3px', height: b.height + 8 + 'px' });
  } else {
    const indent = d.level === 1 && !find(d.target.file)?.parent ? 22 : 0;
    // 拿出來（往左拖）時線往左縮，表示回到第一層
    const left = d.level === 0 && find(d.target.file)?.parent ? b.left - 22 : b.left + indent;
    Object.assign(line.style, { left: left + 'px', top: (d.where === 'before' ? b.top : b.bottom) - 1 + 'px', width: b.right - left + 'px', height: '3px' });
  }
}

// ---- 導覽列（電腦）----
function initBarGestures() {
  const bar = document.querySelector<HTMLElement>('.nav .links');
  const inner = document.querySelector<HTMLElement>('.nav-inner');
  if (!bar || !inner) return;
  const line = h('div.ed-dropline');
  const tag = h('div.ed-droptag');
  bar.addEventListener('pointerdown', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[contenteditable="true"],[contenteditable="plaintext-only"],.ed-tray')) return;
    const a = t.closest<HTMLElement>('.links > li > a');
    // 連結之間的空白：整排移動
    if (!a) return groupDrag(e, bar, inner);
    const li = a.parentElement!;
    const file = li.dataset.file!;
    let drop: Drop = null;
    holdDrag(e, a, {
      start: () => { li.classList.add('ed-dragging'); document.body.append(line, tag); },
      move: (ev, dx, dy) => {
        a.style.transform = `translate(${dx}px, ${dy}px)`;
        drop = barTarget(bar, li, ev.clientX);
        showDrop(drop, bar, line, tag, true);
      },
      end: (ok) => {
        a.style.transform = '';
        li.classList.remove('ed-dragging');
        line.remove(); tag.remove();
        bar.querySelectorAll('.ed-nest').forEach((x) => x.classList.remove('ed-nest'));
        if (ok) applyDrop(file, drop);
      },
    });
  });
  bar.addEventListener('contextmenu', (e) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>('li[data-file]');
    if (!li) return;
    e.preventDefault();
    if (canEdit()) showTray(li, trayFor(li.dataset.file!));
  });
}
function barTarget(bar: HTMLElement, li: HTMLElement, x: number): Drop {
  const items = [...bar.querySelectorAll<HTMLElement>(':scope > li')].filter((y) => y !== li);
  const moving = find(li.dataset.file!)!.item;
  let best: HTMLElement | null = null, bd = Infinity;
  for (const y of items) {
    const b = y.querySelector('a')!.getBoundingClientRect();
    const d = x < b.left ? b.left - x : x > b.right ? x - b.right : 0;
    if (d < bd) { bd = d; best = y; }
  }
  if (!best) return null;
  const f = find(best.dataset.file!);
  if (!f) return null;
  const b = best.querySelector('a')!.getBoundingClientRect();
  const rel = (x - b.left) / b.width;
  if (rel > 0.3 && rel < 0.7 && !moving.children.length) return { target: f.item, where: 'into', level: 1 };
  return { target: f.item, where: rel < 0.5 ? 'before' : 'after', level: 0 };
}

// 黃色提示線：拖的時候出現，靠近就吸附，放開就存
function guides(spots: { x: number; label: string }[]) {
  const box = h('div.ed-guides');
  for (const s of spots) box.append(h('div.ed-guide', { style: `left:${s.x}px` }, h('span', {}, s.label)));
  document.body.append(box);
  return box;
}
// at(s)＝拖的東西現在和這條線比較的位置（例如左緣、中心、右緣）
function pickSpot(box: HTMLElement, spots: { x: number; v: string }[], at: (s: { x: number; v: string }) => number) {
  const dist = spots.map((s) => Math.abs(s.x - at(s)));
  const best = dist.indexOf(Math.min(...dist));
  box.querySelectorAll('.ed-guide').forEach((g, i) => g.classList.toggle('on', i === best && dist[best] < 60));
  return spots[best].v;
}

// 整排連結左右移動：緊接名稱／置中／靠右（只有「名稱左、連結右」排法）
function groupDrag(e: PointerEvent, bar: HTMLElement, inner: HTMLElement) {
  const nav = bar.closest<HTMLElement>('.nav')!;
  if ((nav.dataset.layout || 'split') !== 'split') return;
  let box: HTMLElement | null = null;
  let v = nav.dataset.align || 'end';
  let spots: { x: number; v: string; label: string }[] = [];
  let r0: DOMRect;
  holdDrag(e, bar, {
    start: () => {
      r0 = bar.getBoundingClientRect();
      const brand = inner.querySelector('.brand')!.getBoundingClientRect();
      const ib = inner.getBoundingClientRect();
      const gap = parseFloat(getComputedStyle(inner).columnGap) || 24;
      // 線畫在對齊的地方：緊接名稱＝左緣、置中＝中心、靠右＝右緣
      spots = [
        { x: brand.right + gap, v: 'start', label: '緊接名稱' },
        { x: innerWidth / 2, v: 'center', label: '置中' },
        { x: ib.right, v: 'end', label: '靠右' },
      ];
      box = guides(spots.map((s) => ({ x: s.x, label: s.label })));
      bar.classList.add('ed-moving');
    },
    move: (_ev, dx) => {
      bar.style.translate = `${dx}px 0`;
      v = pickSpot(box!, spots, (s) => (s.v === 'start' ? r0.left : s.v === 'end' ? r0.right : r0.left + r0.width / 2) + dx);
    },
    end: (ok) => {
      box?.remove();
      bar.style.translate = '';
      bar.classList.remove('ed-moving');
      if (!ok || v === (nav.dataset.align || 'end')) return;
      nav.dataset.align = v;
      saveField(THEME, 'navAlign', v, '導覽列連結位置');
    },
  });
}

// 手機：按住網站名稱左右拖＝靠左／置中
function initBrandDrag() {
  const brand = document.querySelector<HTMLElement>('.nav .brand');
  const nav = document.querySelector<HTMLElement>('.nav');
  if (!brand || !nav) return;
  brand.addEventListener('pointerdown', (e) => {
    if (innerWidth >= 834 || (nav.dataset.layout || 'split') !== 'split' || brand.isContentEditable) return;
    let box: HTMLElement | null = null;
    let v = nav.dataset.brand || 'start';
    let spots: { x: number; v: string; label: string }[] = [];
    let r0: DOMRect;
    holdDrag(e, brand, {
      start: () => {
        r0 = brand.getBoundingClientRect();
        const ib = brand.parentElement!.getBoundingClientRect();
        spots = [
          { x: ib.left, v: 'start', label: '靠左' },
          { x: innerWidth / 2, v: 'center', label: '置中' },
        ];
        box = guides(spots.map((s) => ({ x: s.x, label: s.label })));
      },
      move: (_ev, dx) => {
        brand.style.translate = `${dx}px 0`;
        v = pickSpot(box!, spots, (s) => (s.v === 'start' ? r0.left : r0.left + r0.width / 2) + dx);
      },
      end: (ok) => {
        box?.remove();
        brand.style.translate = '';
        if (!ok || v === (nav.dataset.brand || 'start')) return;
        nav.dataset.brand = v;
        saveField(THEME, 'brandAlign', v, '名稱位置');
      },
    });
  });
}
