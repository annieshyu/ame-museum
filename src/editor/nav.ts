// ===== 後台側欄的「資料夾」清單：像 Notion／Finder（最多兩層）；What's new! 也排在這份清單裡 =====
// 一份清單、一個順序：頁首選單、首頁各區、頁尾連結都照它
// 網站本身（頁首、選單、頁尾）只顯示最後的樣子；隱藏的資料夾只在這個清單裡（變淡＋🙈，點一下就顯示）
// 操作（跟 Notion 一樣）：
//   點一下＝打開這一頁的設定｜▶＝展開子頁面｜點兩下名字＝改名
//   滑鼠移上去：眼睛＝整個資料夾隱藏／顯示、⋯ 更多｜按右鍵＝選單（設定、打開、在裡面新增資料夾、改名、隱藏、複製、刪除）
//   拖曳：藍線＝放在這裡；拖到另一頁上變藍框＝放進去；往左拖＝拿出來（iPhone：按住一下再拖；按住不動＝選單）
// 順序和層級存在 src/data/nav.json（全站共用：導覽列、首頁分類卡都照這個順序）；隱藏＝頁面的「導覽列」關掉
import { CFG, type NavItem } from './config';
import { h, canEdit, toast, icon } from './ui';
import { openPanel, panelBlk, secEl, showBlock, blockBase, topicBlock, refresh } from './panels';
import { save, saveField, leaveTo, type Doc } from './store';
import { stamp } from './files';
import { openCompose, type Done } from './compose';
import { nameInput } from './add';
import { token } from './gh';
import { textHooks, applyText, applySec, applyOnHome } from './live';
import { followFolder } from './folders';
import { HOLD, MOVE, undoToast, commitPending } from './gesture';

const NAV = 'src/data/nav.json';

const LATEST = '@latest'; // What's new!：排在資料夾清單裡，但不是連結（頁首、頁尾不出現）
const latestBlock = () => CFG.blocks.find((b) => b.id === 'latest') ?? null;
let tree: NavItem[] = CFG.nav;
{
  const b = latestBlock();
  if (b && !tree.some((x) => x.file === LATEST)) {
    tree.splice(Math.min(CFG.navLatest || 0, tree.length), 0, { href: CFG.base + '/', label: b.name || "What's new!", file: LATEST, field: '', off: !b.show, kind: 'latest', children: [] });
  }
}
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
  syncHome();
}
// 首頁各區的順序＝這份清單的順序：網站上馬上跟著換
function syncHome() {
  const secs = document.querySelector<HTMLElement>('.sections');
  if (!secs) return;
  for (const x of tree.flatMap((t) => [t, ...t.children])) {
    const id = x.kind === 'latest' ? 'latest' : x.kind === 'hall' ? `s-${x.file.split('/').pop()!.replace(/\.json$/, '')}` : '';
    const el = id ? secEl(id) : null;
    if (el && el.parentElement === secs) secs.append(el);
  }
}

// ---- 畫出導覽列和選單（和 Base.astro 一樣：只有最後的樣子）、側欄（全部，隱藏的變淡）----
const shown = (x: NavItem) => !x.off && !!x.label && x.kind !== 'latest';
const finalTree = () => tree.filter(shown).map((x) => ({ ...x, children: x.children.filter(shown) }));
// 分組：about AME｜article｜photo（跟 site.ts 的 navGroups 同一套）
type G = NavItem & { group?: 'article' | 'photo' };
const info = (x: NavItem) => CFG.hallInfo.find((i) => i.file === x.file);
const isArticles = (x: NavItem) => x.kind === 'hall' && !info(x)?.book && !info(x)?.album;
// 只有一個文章資料夾＝不收成一組，直接用它的名稱和頁面
const halls = () => tree.flatMap((x) => [x, ...x.children]).filter((x) => x.kind === 'hall');
const oneArticle = () => { const a = halls().filter(isArticles); return a.length === 1 ? a[0] : null; };
// 一類一個名字（跟 site.ts 的 NAMES 同一套）：資料夾改名，首頁那一區、頁面標題、Studio 的 Home 那幾列一起換；自己另外取過標題的不動
function syncNames() {
  const g = CFG.groups, one = oneArticle();
  const now = { article: one?.label || g.group, photo: halls().find((x) => info(x)?.album)?.label || 'photography' };
  const at = { article: ['src/data/home.json#all.title', 'src/data/labels.json#allPosts'], photo: ['src/data/home.json#photos.title'] };
  for (const k of ['article', 'photo'] as const) {
    g[k] = now[k];
    at[k].forEach((key) => document.querySelectorAll<HTMLElement>(`[data-ed="${key}"]`).forEach((el) => {
      if (el.textContent === el.dataset.def) el.textContent = now[k];
      el.dataset.def = now[k];
    }));
  }
  const go = document.querySelector<HTMLAnchorElement>('.section.allart .longgo'); if (go) go.href = one?.href || g.all;
  const names: Record<string, string | undefined> = { 'sec:latest': tree.find((x) => x.file === LATEST)?.label, allart: g.article, allphoto: g.photo, shelf: halls().find((x) => info(x)?.shelf)?.label };
  for (const [k, v] of Object.entries(names)) { const el = document.querySelector(`.ed-side .srow[data-key="${k}"] .nm`); if (el && v) el.textContent = v; }
}
function groups(items: NavItem[]): G[] {
  const out: G[] = [], g = CFG.groups, one = oneArticle();
  for (const x of items) {
    if (isArticles(x) && !one) {
      if (!out.some((o) => o.group === 'article')) out.push({ href: g.all, label: g.article, file: 'src/data/labels.json', field: 'navArticle', off: false, foot: true, kind: 'page', children: items.filter(isArticles).flatMap((k) => [k, ...k.children]).filter((k) => k.label !== g.article), group: 'article' });
    } else if (x.kind === 'hall' && info(x)?.album) {
      if (!out.some((o) => o.group === 'photo')) out.push({ ...x, label: g.photo, group: 'photo', children: g.albums.map((a) => ({ ...a, file: '', field: '', off: false, foot: true, kind: 'page' as const, children: [] })) });
    } else out.push(x);
  }
  return out;
}
const siteLink = (x: G, cls = '') => h(`a${cls}`, { href: x.href, ...(x.group ? { 'data-group': x.group } : {}) }, x.label);
const meta = (x: NavItem) => ({ 'data-file': x.file, 'data-kind': x.kind });

// 網站樣式只套用在有「樣式記號」（data-astro-cid-…）的元素上：重畫時把記號一起加上
let cid = '';
function stampCid(root: HTMLElement | null) {
  if (!root || !cid) return;
  root.querySelectorAll('*').forEach((el) => el.setAttribute(cid, ''));
}
// 封面那一排：規則跟 pages/index.astro 的 coverNav 一樣；沒變就不動，封面大字才不用重量
function renderCover() {
  const el = document.querySelector<HTMLElement>('.cover-nav');
  if (!el) return;
  const list = groups(tree.filter((x) => x.kind === 'hall' && !!x.label && (info(x)?.onCover ?? !x.off)));
  const old = [...el.querySelectorAll('a')];
  if (old.length === list.length && old.every((a, i) => a.getAttribute('href') === list[i].href && a.textContent === list[i].label)) return;
  const mark = [...el.attributes].filter((a) => a.name.startsWith('data-astro-cid')).map((a) => a.name); // 首頁自己的樣式記號
  el.replaceChildren(...list.map((x) => { const a = siteLink(x); a.dataset.href = x.href; mark.forEach((m) => a.setAttribute(m, '')); return a; }));
  dispatchEvent(new Event('ame:remeasure'));
}
let side: HTMLElement | null = null; // 側欄裡的清單（打開時才有）
let collapse: boolean | null = null;
function render() {
  if (!cid) cid = [...(document.querySelector('.menu a, .links a, .menu .wrap')?.attributes || [])].find((a) => a.name.startsWith('data-astro-cid'))?.name || '';
  syncNames();
  const ft = groups(finalTree());
  const bar = document.querySelector<HTMLElement>('.nav .links');
  bar?.replaceChildren(...ft.map((x) =>
    h(`li${x.children.length ? '.has-kids' : ''}`, {}, siteLink(x),
      x.children.length ? h('ul.drop', {}, ...x.children.map((c) => h('li', {}, siteLink(c)))) : null),
  ));
  stampCid(bar);
  const mul = document.querySelector<HTMLElement>('[data-menu] > ul');
  if (mul) {
    // 子分頁先收起來（設計 → 版型 → 選單）：照網站原本的樣子
    if (collapse == null) collapse = !mul.querySelector('li.has-kids.open') || !!mul.querySelector('li.has-kids:not(.open)');
    mul.replaceChildren(...ft.map((x) => {
      const kids = x.children.length > 0;
      return h(`li${kids ? '.has-kids' : ''}${kids && !collapse ? '.open' : ''}`, {},
        h('div.mrow', {}, kids ? h('button.mtog', { 'aria-label': 'Show sub-pages', 'aria-expanded': String(!collapse) }, '▸') : null, siteLink(x)),
        kids ? h('ul.sub', {}, ...x.children.map((c) => h('li', {}, h('div.mrow', {}, siteLink(c))))) : null);
    }));
    stampCid(mul);
  }
  // iPhone 的 ≡ 側欄
  const pd = document.querySelector<HTMLElement>('.pd-list');
  if (pd) {
    pd.replaceChildren(...ft.map((x) => h('div.pd-g', {}, siteLink(x, '.pd-t'), ...x.children.map((c) => siteLink(c, '.pd-c')))));
    stampCid(pd);
  }
  // 頁尾連結也一起重畫（跟頁首、封面同一份清單）
  const fl = document.querySelector<HTMLElement>('.footer-links');
  if (fl) {
    // 頁尾：資料夾設定裡「頁尾」關掉的不出現；頁首選單關掉不影響頁尾
    const inFoot = (x: NavItem) => x.foot !== false && !!x.label && x.kind !== 'latest' && !(x.kind === 'page' && x.off);
    fl.replaceChildren(...groups(tree.filter(inFoot).map((x) => ({ ...x, children: x.children.filter(inFoot) }))).map((x) => {
      const kids = x.children.filter(inFoot);
      return h(`li${kids.length ? '.has-kids' : ''}`, {}, siteLink(x), kids.length ? h('ul.fsub', {}, ...kids.map((c) => h('li', {}, siteLink(c)))) : null);
    }));
    stampCid(fl);
  }
  renderCover();
  renderSide();
  dispatchEvent(new Event('ame:nav')); // Folders 那張表跟著變
}
// ---- 後台側欄的資料夾清單 ----
// 眼睛＝整個資料夾顯示／隱藏：頁首選單、首頁、頁尾三個地方一起開或關（個別開關在資料夾設定的「顯示」）
// 三個地方都關掉了，這一列才變淡
const hallKey = (x: NavItem) => x.file.split('/').pop()!.replace(/\.json$/, '');
const topicOf = (x: NavItem) => (x.kind === 'hall' ? topicBlock(hallKey(x)) : null);
const allOff = (x: NavItem) => x.off && (x.kind !== 'hall' || (x.foot === false && !topicOf(x)?.show));
const ul = h('ul.ed-ptree');
let selected = ''; // 現在打開設定的那一頁
function row(x: NavItem, top: boolean): HTMLElement {
  const posts = postsOf(x);
  const kids = x.children.length > 0 || posts.length > 0;
  const open = kids && opened.has(x.file);
  const btn = (cls: string, label: string, kid: Node | string) => h(`button.${cls}`, { type: 'button', 'aria-label': label, title: label }, kid);
  const dim = allOff(x);
  // 一列：≡ 拖曳｜▶ 展開文章｜名稱（點了打開設定）｜Hidden 小字｜＋ 新文章｜⋯ 選單（Hide 收在 ⋯ 裡）
  const r = h(`div.prow${dim ? '.off' : ''}${x.file === selected ? '.sel' : ''}`, {},
    h('span.gut', {}, h('span.hdl', { 'aria-hidden': 'true' }, '≡'), kids ? btn('car', open ? 'Collapse' : 'Expand', '▶') : h('span.car')),
    h(`span.nm${x.label ? '' : '.empty'}`, {}, x.label || 'Untitled'),
    dim ? h('span.tag', {}, 'Hidden') : null,
    h('span.acts', {},
      hasPosts(x) ? btn('addin', 'New post', icon('plus')) : h('span.addsp'),
      btn('more', 'More', icon('more'))),
  );
  void top;
  return h(`li${kids ? '.kids' : ''}${open ? '.open' : ''}`, meta(x), r,
    kids ? h('ul.sub', {}, ...x.children.map((c): HTMLElement => row(c, false)), ...posts.map(postRow)) : null);
}
// ---- 資料夾裡的文章（新加的、置頂的在最上面）----
type P = (typeof CFG.posts)[number] & { pin?: boolean };
const hasPosts = (x: NavItem) => x.kind === 'hall' && !info(x)?.shelf; // 書櫃不放文章
function postsOf(x: NavItem): P[] {
  if (!hasPosts(x)) return [];
  const list = (CFG.posts as P[]).filter((p) => p.hall === hallKey(x));
  return [...list.filter((p) => p.pin), ...list.filter((p) => !p.pin)];
}
function postRow(p: P): HTMLElement {
  const btn = (cls: string, label: string, kid: Node | string) => h(`button.${cls}`, { type: 'button', 'aria-label': label, title: label }, kid);
  return h('li.qli', { 'data-post': p.id },
    // 文章沒有自己的順序（照置頂、日期排），所以不放 ≡；Hide、Pin 都在 ⋯ 裡
    h(`div.qrow${p.draft ? '.off' : ''}`, {},
      h('span.gut'),
      h('span.nm', {}, p.title || 'Untitled'),
      p.pin ? h('span.tag', {}, 'Pinned') : null,
      p.draft ? h('span.tag', {}, 'Hidden') : null,
      h('span.acts', {}, h('span.addsp'), btn('more', 'More', icon('more')))));
}
function renderSide() {
  // What's new! 在 Site → Home；新增資料夾用 Folders 標題列的「＋」
  const list = tree.filter((x) => x.kind !== 'latest');
  ul.replaceChildren(...list.map((x) => row(x, true)));
}
// 側欄放這個清單（side.ts 拿去用）
export function pageTree(): HTMLElement {
  renderSide();
  addEventListener('ame:new-folder', () => { if (canEdit()) addRow(null); });
  initTreeGestures();
  // 設定抽屜開關時，標出現在選到的那一頁
  addEventListener('ame:panel', () => {
    const b = panelBlk();
    selected = !b ? '' : b.dataset.sec === 'latest' ? LATEST : b.dataset.blk === 'hall' || b.dataset.blk === 'page' ? b.dataset.file || '' : '';
    ul.querySelectorAll('.prow').forEach((r) => r.classList.toggle('sel', r.closest<HTMLElement>('li[data-file]')!.dataset.file === selected));
  });
  return ul;
}
// 打開某一頁的設定（不管從哪裡點進來都是同一個）
export function openPage(file: string) {
  if (file === LATEST) { dispatchEvent(new Event('ame:open-latest')); return; } // What's new! 的設定在首頁那一區（side.ts 處理）
  const f = find(file);
  // 不在那一頁：先跳到那一頁，到了再打開設定（Ann：點哪一項，畫面就跳到那一頁）
  const href = f?.item.href;
  if (href && new URL(href, location.href).pathname.replace(/\/?$/, '/') !== location.pathname.replace(/\/?$/, '/')) {
    sessionStorage.setItem('ame-open', 'page:' + file);
    leaveTo(href);
    return;
  }
  const v = h('div', { 'data-blk': f?.item.kind === 'page' ? 'page' : 'hall', 'data-file': file, 'data-name': f?.item.label || 'Folder', hidden: true });
  openPanel(v);
}
export const folderList = () => halls(); // Folders 那張表：所有資料夾，照清單的順序
export const findNav = (file: string) => find(file)?.item ?? null;

// 改名：名字就地變成輸入框，按 return 或點旁邊就存（網站上的名字一起換）
function rename(x: NavItem) {
  if (x.kind === 'latest') return openPage(x.file); // What's new! 的標題在它的設定裡改
  if (!canEdit()) return;
  const nm = rowOf(ul, x.file, ':scope > .prow .nm');
  if (!nm) return;
  const input = h('input.ed-input.pname', { value: x.label, enterkeyhint: 'done' }) as HTMLInputElement;
  nm.replaceWith(input);
  input.focus();
  input.select();
  let done = false;
  const finish = (ok: boolean) => {
    if (done) return;
    done = true;
    const v = input.value.trim();
    if (ok && v && v !== x.label) renameTo(x, v);
    else renderSide();
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) finish(true); if (e.key === 'Escape') finish(false); });
  input.addEventListener('blur', () => finish(true));
}
export function renameTo(x: NavItem, v: string) {
  const old = x.label; // 先記下來：下面 applyText 就會換掉
  saveField(x.file, x.field, v, '改名');
  applyText(`${x.file}#${x.field}`, v); // 網站上這一頁的名字（標題、卡片、導覽列）跟著換
  x.label = v;
  render();
  followFolder(x, old); // 首頁那一區的標題
}

// ---- 右鍵／⋯／iPhone 按住不動：選單 ----
let ctx: HTMLElement | null = null;
function closeMenu() { ctx?.remove(); ctx = null; }
addEventListener('pointerdown', (e) => { if (ctx && !ctx.contains(e.target as Node)) closeMenu(); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
addEventListener('scroll', closeMenu, true);
function menu(x: NavItem, at: { x: number; y: number }) {
  closeMenu();
  const top = !find(x.file)?.parent;
  const item = (label: string, act: () => void, cls = '', key = '') => {
    const b = h(`button${cls}`, { type: 'button' }, h('span', {}, label), key ? h('small', {}, key) : null);
    b.addEventListener('click', () => { closeMenu(); act(); });
    return b;
  };
  const real = x.kind !== 'latest';
  // 資料夾的「⋯」（Ann 12/22 新排版）：Open page、Hide、Rename、Duplicate、Delete
  ctx = h('div.ed-ctx', { role: 'menu' },
    real ? item('Open page', () => leaveTo(x.href)) : null,
    real ? item(allOff(x) ? 'Show' : 'Hide', () => hide(x)) : null,
    real ? item('Rename', () => rename(x)) : null,
    real ? item('Duplicate', () => copy(x)) : null,
    real ? h('hr') : null,
    real ? item('Delete', () => remove(x), '.red') : null,
  );
  document.body.append(ctx);
  const r = ctx.getBoundingClientRect();
  ctx.style.left = Math.max(8, Math.min(at.x, innerWidth - r.width - 8)) + 'px';
  ctx.style.top = Math.max(8, Math.min(at.y, innerHeight - r.height - 8)) + 'px';
}


// 文章的「⋯」（規則 3.3）：Edit、Open page、Hide（隱藏的是 Show）、Pin、Duplicate、Delete
function postMenu(p: P, at: { x: number; y: number }) {
  closeMenu();
  const item = (label: string, act: () => void, cls = '') => {
    const b = h(`button${cls}`, { type: 'button' }, h('span', {}, label));
    b.addEventListener('click', () => { closeMenu(); act(); });
    return b;
  };
  ctx = h('div.ed-ctx', { role: 'menu' },
    item('Edit', () => editPost(p)),
    item('Open page', () => leaveTo(p.href!)),
    item(p.draft ? 'Show' : 'Hide', () => setDraft(p, !p.draft)),
    item(p.pin ? 'Unpin' : 'Pin', () => setPin(p, !p.pin)),
    item('Duplicate', () => copyPost(p)),
    h('hr'),
    item('Delete', () => removePost(p), '.red'),
  );
  document.body.append(ctx);
  const r = ctx.getBoundingClientRect();
  ctx.style.left = Math.max(8, Math.min(at.x, innerWidth - r.width - 8)) + 'px';
  ctx.style.top = Math.max(8, Math.min(at.y, innerHeight - r.height - 8)) + 'px';
}
// Edit：打開編輯頁（文章和相冊只有這一個地方改）
export function editPost(p: { file?: string }) { if (canEdit() && p.file) openCompose({ file: p.file }, savedPost); }
// 編輯頁存好了：目錄、正在看的這一頁跟著換（照片和內文等網站建好會自動整理）
export function savedPost(d: Done) {
  const p = (CFG.posts as P[]).find((x) => x.file === d.file);
  if (p) Object.assign(p, { title: d.title, draft: d.draft, hall: d.hall });
  else CFG.posts.unshift({ id: d.id, title: d.title, hall: d.hall, draft: d.draft, file: d.file, href: d.href });
  const f = CFG.hallInfo.find((x) => x.key === d.hall)?.file; if (!p && f) opened.add(f);
  applyText(`${d.file}#title`, d.title); applyText(`${d.file}#summary`, d.summary);
  render();
}
function setDraft(p: P, on: boolean) {
  if (!canEdit() || !p.file) return;
  p.draft = on;
  saveField(p.file, 'draft', on, on ? '隱藏文章' : '公開文章');
  render();
  toast(on ? 'Hidden on the live site' : 'Shown. It goes live when you Publish');
}
function setPin(p: P, on: boolean) {
  if (!canEdit() || !p.file) return;
  p.pin = on;
  saveField(p.file, 'pin', on, on ? '置頂文章' : '取消置頂');
  renderSide();
  toast(on ? 'Pinned. Updates in about a minute' : 'Unpinned');
}
function copyPost(p: P) {
  if (!canEdit() || !p.file) return;
  const dir = p.file.replace(/\/index\.md$/, '');
  const to = `src/content/posts/${stamp()}`;
  save({ kind: 'copyDir', from: dir, to, fields: { title: `${p.title || ''} copy`.trim(), draft: true, pin: false } }, '複製文章');
  const q: P = { ...p, id: to.split('/').pop()!, title: `${p.title || ''} copy`.trim(), draft: true, pin: false, file: `${to}/index.md`, href: undefined };
  CFG.posts.unshift(q);
  render();
  toast('Duplicated (hidden). Ready in about a minute');
}
function removePost(p: P) {
  if (!canEdit() || !p.file) return;
  const i = CFG.posts.indexOf(p);
  CFG.posts.splice(i, 1);
  render();
  undoToast(`Deleted “${p.title || 'Untitled'}”`, () => { CFG.posts.splice(i, 0, p); render(); }, () => save({ kind: 'removeDir', dir: p.file!.replace(/\/index\.md$/, '') }, '刪除文章'));
}
// 資料夾那一列的「＋」：打開發文畫面（compose.ts：選照片後一頁完成）；發好的文章放在清單最上面
function newPost(x: NavItem) {
  if (!canEdit()) return;
  openCompose({ hall: hallKey(x) }, savedPost);
}

// 網站上還看不到的修改（重新整理、換頁後）：資料夾的名稱、隱藏、順序、新增、刪除，文章的 Hide、Pin、新增、刪除，都套到清單和選單上
export function applyNavDocs(docs: Map<string, Doc | null>) {
  let hit = false;
  for (const [path, d] of docs) {
    const hall = path.match(/^src\/content\/halls\/(.+)\.json$/), post = path.match(/^src\/content\/posts\/([^/]+)\/index\.md$/);
    if (hall) {
      hit = true;
      const key = hall[1], f = find(path);
      if (!d) { if (f) f.list.splice(f.list.indexOf(f.item), 1, ...f.item.children); continue; }
      const j = d.json, on = { label: String(j.name || ''), off: j.nav === false, foot: j.footer !== false };
      if (f) Object.assign(f.item, on);
      else tree.unshift({ href: `${CFG.base}/hall/${key}/`, file: path, field: 'name', kind: 'hall', children: [], ...on });
      const a = CFG.allHalls.find((x) => x.file === path);
      if (a) a.name = on.label; else CFG.allHalls.push({ file: path, key, name: on.label });
    } else if (post) {
      hit = true;
      const list = CFG.posts as P[], i = list.findIndex((p) => p.id === post[1]);
      if (!d) { if (i >= 0) list.splice(i, 1); continue; }
      const m = d.fm || {}, hk = String(m.hall || '').split('/').pop()!.replace(/\.json$/, '');
      const v = { title: String(m.title || ''), draft: m.draft === true, pin: m.pin === true, hall: hk };
      if (i >= 0) Object.assign(list[i], v);
      else list.unshift({ id: post[1], file: path, href: `${CFG.base}/${CFG.hallInfo.find((x) => x.key === hk)?.album ? 'album' : 'posts'}/${post[1]}/`, ...v });
    }
  }
  // What's new! 改過的標題
  const title = docs.get('src/data/home.json')?.json?.latest?.title, latest = find(LATEST)?.item;
  if (latest && typeof title === 'string') { latest.label = title || "What's new!"; hit = true; }
  // 順序（What's new! 也在裡面）；清單裡沒寫到的接在後面
  const nav = docs.get(NAV)?.json;
  if (nav && Array.isArray(nav.items)) {
    hit = true;
    const all = new Map(tree.flatMap((x) => [x, ...x.children]).map((x) => [x.file, x]));
    all.forEach((x) => (x.children = []));
    const take = (f: string) => { const x = all.get(f); all.delete(f); return x; };
    const out: NavItem[] = [];
    for (const it of nav.items) { const x = it && take(it.file); if (!x) continue; for (const c of it.children || []) { const y = take(c); if (y) x.children.push(y); } out.push(x); }
    tree = [...out, ...all.values()];
    syncHome();
  }
  if (hit) render();
}
export function initNav() {
  addEventListener('ame:new-post', (e) => { // Studio 的 ＋ New：照片進第一個相簿資料夾，文章進第一個文章資料夾
    const album = (e as CustomEvent).detail, x = CFG.hallInfo.find((k) => !k.book && !!k.album === album);
    if (canEdit() && x) openCompose({ hall: x.key }, savedPost);
  });
  // 資料夾設定裡開關「頁尾」：頁尾的連結馬上跟著變
  addEventListener('ame:foot', (e) => {
    const { file, on } = (e as CustomEvent).detail;
    const f = find(file);
    if (f) { f.item.foot = on; render(); }
  });
  addEventListener('ame:names', render); // Header 的 Articles group 改了
  addEventListener('ame:cover', renderCover); // 資料夾設定裡開關「Cover」
  // What's new! 在它的設定裡開關、刪除：清單跟著變
  addEventListener('ame:blocks', () => {
    const b = latestBlock(), f = find(LATEST);
    if (f && !b) f.list.splice(f.list.indexOf(f.item), 1);
    else if (f && b) f.item.off = !b.show;
    renderSide();
  });
  // 改名後記住新名字（重畫時才不會變回舊的），網站上的導覽列也跟著換
  textHooks.push((key, value) => {
    const [file, field] = key.split('#');
    const f = find(file);
    if (f && f.item.field === field && f.item.label !== value) { f.item.label = value; render(); }
    // What's new! 的標題（首頁那一區的 latest.title）改了：側欄清單裡的名字也一起換
    const l = tree.find((x) => x.file === LATEST);
    if (l && file === 'src/data/home.json' && field === 'latest.title' && l.label !== (value || "What's new!")) { l.label = value || "What's new!"; render(); }
  });
  // 頁面設定裡開關「導覽列」：清單跟著變淡或恢復
  addEventListener('ame:hide', (e) => {
    const { file, off } = (e as CustomEvent).detail;
    const f = find(file);
    if (f) { f.item.off = off; render(); }
  });
}

function hide(x: NavItem) {
  if (!canEdit()) return;
  x.off = !x.off;
  if (x.kind === 'latest') {
    const b = latestBlock();
    if (b) { b.show = !x.off; showBlock(b.id, blockBase(b.id), b.show); }
    renderSide();
    return toast(x.off ? 'Hidden on Home' : 'Shown');
  }
  if (x.kind === 'hall') {
    // 資料夾：頁首選單、首頁、頁尾一起開或關（有任何一個開著＝先全部關掉）
    x.off = !x.off; // 上面先反過來了，這裡照「全部」重新算
    const on = allOff(x);
    const t = topicOf(x);
    const shelf = CFG.hallInfo.some((i) => i.file === x.file && (i.shelf || i.album)); // 相簿、書櫃：首頁那一區也一起
    applyOnHome(x.file, on);
    x.off = !on;
    x.foot = on;
    save({ kind: 'set', path: x.file, fields: { nav: on, footer: on, onCover: on, ...(shelf ? { onHome: on } : {}) } }, on ? '顯示資料夾' : '隱藏資料夾');
    const me = info(x);
    if (me) me.onCover = on; // 封面跟著 render() 一起換
    if (t && t.show !== on) { t.show = on; showBlock(t.id, blockBase(t.id), on); applySec('all'); dispatchEvent(new Event('ame:inside')); }
    render();
    refresh();
    return toast(on ? 'Shown' : 'Hidden everywhere on the live site');
  }
  saveField(x.file, 'draft', x.off, x.off ? '隱藏資料夾' : '顯示資料夾');
  render();
  toast(x.off ? 'Hidden' : 'Shown');
}

function copy(x: NavItem) {
  if (!canEdit()) return;
  const id = stamp();
  const name = `${x.label || 'Untitled'} copy`;
  // 複製資料夾（舊式「分頁」已拿掉，只剩資料夾）
  if (x.kind !== 'hall') return;
  const path = `src/content/halls/${id}.json`;
  save({ kind: 'copyFile', from: x.file, to: path, fields: { name } }, '複製資料夾');
  const item: NavItem = { ...x, file: path, label: name, href: `${CFG.base}/hall/${id}/`, children: [] };
  const f = find(x.file)!;
  f.list.splice(f.list.indexOf(f.item) + 1, 0, item);
  const me = info(x);
  if (me) CFG.hallInfo.push({ ...me, file: path, key: id }); // 複製的相簿、小書也要認得，才不會被當成文章資料夾
  saveNav('複製');
  render();
  toast('Duplicated. Ready in about a minute');
}

function remove(x: NavItem) {
  if (!canEdit()) return;
  const before = clone(tree);
  const f = find(x.file)!;
  // 子分頁不跟著刪：往上一層，放在原本的位置
  f.list.splice(f.list.indexOf(f.item), 1, ...x.children);
  render();
  // 首頁上這一頁的分區也一起拿掉（全站同步）
  const secId = x.kind === 'hall' ? `s-${x.file.split('/').pop()!.replace(/\.json$/, '')}` : '';
  const sec = secId ? document.querySelector<HTMLElement>(`[data-sec="${secId}"]`) : null;
  if (sec) sec.hidden = true;
  undoToast(`Deleted “${x.label || 'Untitled'}”`, () => { tree = before; render(); if (sec) sec.hidden = false; }, () => {
    if (secId) save({ kind: 'blocks', path: 'src/data/home.json', act: 'remove', ids: [secId], base: CFG.blocks.map((b) => ({ id: b.id, type: b.type })) }, '刪除資料夾');
    if (x.kind === 'hall') save({ kind: 'remove', path: x.file }, '刪除資料夾');
    else save({ kind: 'removeDir', dir: x.file.replace(/\/index\.md$/, '') }, '刪除資料夾');
    saveNav('刪除');
  });
}

// ---- 「＋ 新增頁面」：清單裡就地多一列輸入框，打名字按 return 就建立（parent＝放進哪一頁裡面）----
function addRow(parent: NavItem | null) {
  if (parent) { opened.add(parent.file); renderSide(); }
  const host = parent ? rowOf(ul, parent.file, ':scope > ul.sub') : ul;
  const li = h('li.pnew', {}, h('div.prow', {}, h('span.gut')));
  const input = nameInput('Folder name', (name) => {
    const path = `src/content/halls/${stamp()}.json`;
    save({ kind: 'put', path, text: JSON.stringify({ name, en: '', order: 99, nav: true, home: true }, null, 2) + '\n' }, '新增資料夾');
    const item: NavItem = { href: `${CFG.base}/hall/${path.split('/').pop()!.replace('.json', '')}/`, label: name, file: path, field: 'name', off: false, foot: true, kind: 'hall', children: [] };
    parent ? parent.children.unshift(item) : tree.unshift(item); // 新加的放最上面
    CFG.allHalls.push({ file: path, key: path.split('/').pop()!.replace('.json', ''), name });
    saveNav('新增資料夾');
    render();
    toast('Created. Ready in about a minute');
  }, () => li.remove());
  li.firstElementChild!.append(input);
  if (parent && !host) { const sub = h('ul.sub', {}, li); rowOf(ul, parent.file, ':scope > .prow')!.after(sub); }
  else if (parent) host!.prepend(li);
  else ul.prepend(li);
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
  // 滑鼠：按下去直接拖（像 Finder）；手指：按住一下才拖（不然捲不動清單）
  const timer = window.setTimeout(() => { started = true; el.classList.add('ed-lift'); }, e.pointerType === 'mouse' ? 0 : HOLD);
  let dragging = false;
  const block = (ev: TouchEvent) => { if (started) ev.preventDefault(); }; // 拖的時候不要捲動頁面
  el.addEventListener('touchmove', block, { passive: false });
  const move = (ev: PointerEvent) => {
    const dx = ev.clientX - sx, dy = ev.clientY - sy;
    if (!started) { if (Math.hypot(dx, dy) > MOVE) finish(); return; }
    if (!dragging) {
      if (Math.hypot(dx, dy) < MOVE) return;
      dragging = true;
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
    } else if (started && ev?.type === 'pointerup' && (ev as PointerEvent).pointerType !== 'mouse') {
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
  if (moving.children.length && (d.where === 'into' || d.level === 1)) return toast('A folder with folders inside stays at the top level');
  if (moving.kind === 'latest' && (d.where === 'into' || (d.level === 1 && find(d.target.file)?.parent))) return toast("What's new! stays at the top level");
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

// ---- 側欄清單的操作 ----
let gesturesOn = false;
function initTreeGestures() {
  if (gesturesOn) return;
  gesturesOn = true;
  const scroller = () => ul.closest<HTMLElement>('.ed-sbody') ?? ul;
  const line = h('div.ed-dropline');
  const tag = h('div.ed-droptag');
  const itemOf = (el: HTMLElement) => find(el.closest<HTMLElement>('li[data-file]')!.dataset.file!)?.item ?? null;
  // 點：▶ 展開、👁 隱藏、⋯ 選單、＋ 新增、其他地方＝打開設定
  ul.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    // 文章那一列：眼睛＝Hide／Show、⋯＝選單、其他地方＝Edit
    const q = t.closest<HTMLElement>('.qrow');
    if (q && !t.closest('input')) {
      const p = (CFG.posts as P[]).find((x) => x.id === q.closest<HTMLElement>('li[data-post]')?.dataset.post);
      if (!p) return;
      if (t.closest('.more')) { const b = t.closest('.more')!.getBoundingClientRect(); return postMenu(p, { x: b.left, y: b.bottom + 4 }); }
      return editPost(p);
    }
    const row = t.closest<HTMLElement>('.prow');
    if (!row || t.closest('input') || !row.closest('li[data-file]')) return;
    const x = itemOf(row);
    if (!x) return;
    if (t.closest('.car')) { opened.has(x.file) ? opened.delete(x.file) : opened.add(x.file); renderSide(); return; }
    if (t.closest('.addin')) return newPost(x);
    if (t.closest('.more')) { const b = t.closest('.more')!.getBoundingClientRect(); return menu(x, { x: b.left, y: b.bottom + 4 }); }
    openPage(x.file);
  });
  ul.addEventListener('pointerdown', (e) => {
    const t = e.target as HTMLElement;
    const row = t.closest<HTMLElement>('.prow');
    if (!row || t.closest('button,input') || !row.closest('li[data-file]')) return;
    const li = row.closest<HTMLElement>('li[data-file]')!;
    const file = li.dataset.file!;
    let ghost: HTMLElement | null = null;
    let drop: Drop = null;
    let gx = 0, gy = 0;
    holdDrag(e, row, {
      start: () => {
        closeMenu();
        const r = row.getBoundingClientRect();
        gx = e.clientX - r.left; gy = e.clientY - r.top;
        ghost = row.cloneNode(true) as HTMLElement;
        ghost.className = 'prow ed-ghost';
        Object.assign(ghost.style, { width: r.width + 'px', left: r.left + 'px', top: r.top + 'px' });
        document.body.append(ghost, line, tag);
        li.classList.add('ed-dragging');
      },
      move: (ev, dx) => {
        ghost!.style.left = ev.clientX - gx + 'px';
        ghost!.style.top = ev.clientY - gy + 'px';
        drop = menuTarget(ul, li, ev.clientY, dx);
        showDrop(drop, ul, line, tag);
        // 拖到邊邊自動捲
        const sc = scroller(), mb = sc.getBoundingClientRect();
        if (ev.clientY < mb.top + 40) sc.scrollTop -= 8; else if (ev.clientY > mb.bottom - 40) sc.scrollTop += 8;
      },
      end: (ok) => {
        ghost?.remove(); line.remove(); tag.remove();
        ul.querySelectorAll('.ed-nest').forEach((x) => x.classList.remove('ed-nest'));
        li.classList.remove('ed-dragging');
        if (ok) applyDrop(file, drop);
      },
    });
  });
}

// 手指在哪一列的哪個位置：上 1/4＝放前面、下 1/4＝放後面、中間＝放進去；往左拖超過 40＝拿出來
function menuTarget(ul: HTMLElement, li: HTMLElement, y: number, dx: number): Drop {
  const rows = [...ul.querySelectorAll<HTMLElement>('li[data-file] > .prow')].filter((r) => !li.contains(r) && r.offsetParent);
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
  if (!f.parent && rel > 0.28 && rel < 0.72 && !moving.children.length && moving.kind !== 'latest' && f.item.kind !== 'latest') return { target: f.item, where: 'into', level: 1 };
  // 打開著的母分頁的下緣＝放進去當第一個子分頁
  if (!f.parent && rel >= 0.5 && f.item.children.length && opened.has(f.item.file) && !moving.children.length && moving.kind !== 'latest') {
    return { target: f.item.children[0], where: 'before', level: 1 };
  }
  return { target: f.item, where: rel < 0.5 ? 'before' : 'after', level };
}

function rowOf(root: HTMLElement, file: string, sel: string) {
  return [...root.querySelectorAll<HTMLElement>(`li[data-file]`)].find((x) => x.dataset.file === file)?.querySelector<HTMLElement>(sel) ?? null;
}
// 藍線＝放在這裡；藍框＋「放進 X」＝放進去
function showDrop(d: Drop, root: HTMLElement, line: HTMLElement, tag: HTMLElement) {
  root.querySelectorAll('.ed-nest').forEach((x) => x.classList.remove('ed-nest'));
  line.hidden = tag.hidden = true;
  if (!d) return;
  const el = rowOf(root, d.target.file, ':scope > .prow');
  if (!el) return;
  const b = el.getBoundingClientRect();
  if (d.where === 'into') {
    el.classList.add('ed-nest');
    tag.hidden = false;
    tag.textContent = `Move into “${d.target.label || 'Untitled'}”`;
    Object.assign(tag.style, { left: b.right - Math.min(b.width, 160) + 'px', top: b.top - 24 + 'px' });
    return;
  }
  line.hidden = false;
  const indent = d.level === 1 && !find(d.target.file)?.parent ? 20 : 0;
  // 拿出來（往左拖）時線往左縮，表示回到第一層
  const left = d.level === 0 && find(d.target.file)?.parent ? b.left - 20 : b.left + indent;
  Object.assign(line.style, { left: left + 'px', top: (d.where === 'before' ? b.top : b.bottom) - 1 + 'px', width: b.right - left + 'px', height: '3px' });
}
