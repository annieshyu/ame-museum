// ===== 後台側欄：所有後台的東西都在這裡，網站本身跟正式網站長得一模一樣 =====
// Mac（寬螢幕）：左邊一條白色側欄（像 Notion），網站往右讓出位置；« 收起、左上「後台」打開
// iPhone（窄螢幕）：最下面一條「後台」，點一下從下面升起整張（像 iPhone 的分享選單）
// 內容由上到下：發佈列｜（文章）｜網站的四個部位，照網站由上到下：頁首／首頁／資料夾／頁尾｜全站共用：外觀（配色、字型、圓角）／設定（網站資料、瀏覽方式）
// 規則：每一列都是一個東西的名字；每個東西只出現一次；每一組只放同一類東西
import { CFG } from './config';
import { h, initBar, canEdit, statusDot, icon } from './ui';
import { openPanel, openPart, panelBlk, close, secEl, saveSectionOrder, removeBlock, showBlock, blockBase, BLOCK_NAMES } from './panels';
import { pageTree } from './nav';
import { sortable } from './drag';
import { toast } from './ui';

const OPEN_LATER = 'ame-open'; // 換到首頁後要打開哪一項
const COLLAPSED = 'ame-side-off'; // Mac：側欄收起來了
const html = document.documentElement;
const onHome = () => !!document.querySelector('[data-sec], .hero[data-blk]');
const wide = () => matchMedia('(min-width: 834px)').matches;

// 一列：圖示＋名字＋（滑鼠移上去才出現的）按鈕；key＝用來標出「現在打開的是這一項」
function srow(ic: string, name: string, key: string, act: () => void, extra: Node[] = [], off = false) {
  const r = h(`div.srow${off ? '.off' : ''}${ic ? '' : '.plain'}`, { 'data-key': key, role: 'button', tabindex: '0' },
    ic ? h('span.pic', {}, icon(ic)) : null, h('span.nm', {}, name), extra.length ? h('span.acts', {}, ...extra) : null);
  r.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('.acts button')) act(); });
  r.addEventListener('keydown', (e) => { if (e.key === 'Enter') act(); });
  return r;
}
const btn = (cls: string, label: string, kid: Node | string, act: (b: HTMLElement) => void) => {
  const b = h(`button.${cls}`, { type: 'button', 'aria-label': label, title: label }, kid);
  b.addEventListener('click', (e) => { e.stopPropagation(); act(b); });
  return b;
};
const group = (title: string, ...kids: (Node | null)[]) => h('section.sgroup', {}, h('h5', {}, title), ...kids.filter(Boolean) as Node[]);

// 打開某一項：在首頁就直接打開；不在首頁就先回首頁再打開
function openHome(what: string, el: () => HTMLElement | null) {
  const target = el();
  if (target) { sheet(false); return openPanel(target); }
  sessionStorage.setItem(OPEN_LATER, what);
  location.href = CFG.base + '/';
}

// ---- 右鍵／⋯ 選單（首頁區塊用；頁面清單用 nav.ts 自己的，長得一樣）----
let ctx: HTMLElement | null = null;
const closeCtx = () => { ctx?.remove(); ctx = null; };
addEventListener('pointerdown', (e) => { if (ctx && !ctx.contains(e.target as Node)) closeCtx(); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCtx(); });
function popMenu(items: ([string, () => void, string?] | null)[], at: { x: number; y: number }) {
  closeCtx();
  ctx = h('div.ed-ctx', { role: 'menu' });
  for (const it of items) {
    if (!it) { ctx.append(h('hr')); continue; }
    const [label, act, cls] = it;
    const b = h(`button${cls || ''}`, { type: 'button' }, h('span', {}, label));
    b.addEventListener('click', () => { closeCtx(); act(); });
    ctx.append(b);
  }
  document.body.append(ctx);
  const r = ctx.getBoundingClientRect();
  ctx.style.left = Math.max(8, Math.min(at.x, innerWidth - r.width - 8)) + 'px';
  ctx.style.top = Math.max(8, Math.min(at.y, innerHeight - r.height - 8)) + 'px';
}

// ---- 首頁：封面；另外加在首頁的文字／照片／影片／卡片區（不屬於任何資料夾）也列在這裡 ----
const blockName = (b: (typeof CFG.blocks)[number]) => b.name || BLOCK_NAMES[b.type] || '區塊';
const isFree = (b: (typeof CFG.blocks)[number]) => b.id !== 'latest' && !(b.type === 'posts' && b.hall); // What's new! 和資料夾的文章區在「資料夾」清單
function homeGroup() {
  const list = h('div.sblocks');
  const free = () => CFG.blocks.filter(isFree);
  const paint = () => {
    list.replaceChildren(...free().map((b) => {
      const eye = btn('eye', b.show ? '隱藏' : '顯示（目前隱藏）', icon(b.show ? 'eye' : 'eyeoff'), () => toggleShow(b));
      const more = btn('more', '更多', icon('more'), (el) => { const r = el.getBoundingClientRect(); blockMenu(b, { x: r.left, y: r.bottom + 4 }); });
      const r = srow('block', blockName(b), `sec:${b.id}`, () => openHome(`sec:${b.id}`, () => secEl(b.id)), [eye, more], !b.show);
      r.classList.add('brow');
      r.dataset.v = b.id;
      r.addEventListener('contextmenu', (e) => { e.preventDefault(); blockMenu(b, { x: e.clientX, y: e.clientY }); });
      return r;
    }));
    mark();
  };
  const toggleShow = (b: (typeof CFG.blocks)[number]) => {
    if (!canEdit()) return;
    b.show = !b.show;
    showBlock(b.id, blockBase(b.id), b.show);
    toast(b.show ? '已顯示' : '已隱藏：正式網站看不到，側欄裡還在（變淡）');
    paint();
  };
  const blockMenu = (b: (typeof CFG.blocks)[number], at: { x: number; y: number }) => popMenu([
    ['設定', () => openHome(`sec:${b.id}`, () => secEl(b.id))],
    [b.show ? '隱藏' : '顯示', () => toggleShow(b)],
    null,
    ['刪除（可復原）', () => {
      if (!canEdit()) return;
      const i = CFG.blocks.indexOf(b);
      removeBlock(b.id, blockName(b), (gone) => { if (gone) CFG.blocks.splice(CFG.blocks.indexOf(b), 1); else CFG.blocks.splice(i, 0, b); paint(); });
    }, '.red'],
  ], at);
  // 按住一列上下拖＝換順序（網站上的區塊跟著換）
  sortable(list, '.brow', '.brow', (rows) => {
    const ids = rows.map((r) => r.dataset.v!);
    CFG.blocks.sort((a, b) => (ids.indexOf(a.id) < 0 || ids.indexOf(b.id) < 0 ? 0 : ids.indexOf(a.id) - ids.indexOf(b.id)));
    saveSectionOrder(ids);
    const first = document.querySelector<HTMLElement>('.sections')?.firstElementChild;
    [...ids].reverse().forEach((id) => { const el = secEl(id); if (el && first) el.parentElement!.prepend(el); });
    paint();
  }, { before: () => canEdit() });
  // 設定抽屜裡開關、刪除：清單跟著變
  addEventListener('ame:blocks', (e) => {
    const d = (e as CustomEvent).detail;
    const b = d && CFG.blocks.find((x) => x.id === d.id);
    if (b && 'show' in d) b.show = d.show;
    if (b && d.gone) CFG.blocks.splice(CFG.blocks.indexOf(b), 1);
    paint();
  });
  paint();
  const hero = srow('', '封面', 'hero', () => openHome('hero', () => document.querySelector<HTMLElement>('.hero[data-blk]')));
  return group('首頁', hero, siteRow('layout', '捲動方式', '首頁'), list);
}

// ---- 文章（正在看某一篇文章時）：這一篇的設定 ----
function postGroup(): HTMLElement | null {
  const post = document.querySelector<HTMLElement>('[data-blk="post"]');
  if (!post) return null;
  return group('文章', srow('doc', post.querySelector('h1')?.textContent?.trim() || '（沒有標題）', `post:${post.dataset.file}`, () => { sheet(false); openPanel(post); }));
}

// ---- 外觀、設定：每一列打開自己的那一份設定（全站共用）----
const sitePanels = new Map<string, HTMLElement>();
function siteRow(tab: string, name: string, part = '') {
  const v = h('div', { 'data-blk': 'site', 'data-tab': tab, 'data-name': name, 'data-part': part || null, hidden: true });
  sitePanels.set(tab + part, v);
  return srow('', name, `site:${tab}:${part}`, () => { sheet(false); openPanel(v); });
}
// 頁首的「選單」：只有「只有選單鈕」排法才有選單鈕；其他排法這一列沒有東西可調，就不出現（改了排法馬上跟著出現／消失）
function menuRow() {
  const r = siteRow('head', '選單', '選單');
  const nav = document.querySelector<HTMLElement>('.nav');
  const sync = () => { r.hidden = (nav?.dataset.layout || 'split') !== 'menu'; };
  if (nav) new MutationObserver(sync).observe(nav, { attributes: true, attributeFilter: ['data-layout'] });
  sync();
  return r;
}
// 頁尾的一列（part＝頁尾設定裡的哪幾區）
const footRow = (name: string, part: string) =>
  srow('', name, `footer:${part}`, () => { sheet(false); openPart(document.querySelector<HTMLElement>('[data-blk="footer"]')!, part, name); });

// 現在打開設定的那一項：側欄那一列標藍
function mark() {
  const b = panelBlk();
  const key = !b ? '' : b.dataset.sec ? `sec:${b.dataset.sec}` : b.dataset.blk === 'hero' ? 'hero' : b.dataset.blk === 'site' ? `site:${b.dataset.tab}:${b.dataset.part || ''}` : b.dataset.blk === 'footer' ? `footer:${b.dataset.part || ''}` : `${b.dataset.blk}:${b.dataset.file}`;
  document.querySelectorAll<HTMLElement>('.ed-side .srow').forEach((r) => r.classList.toggle('sel', !!key && r.dataset.key === key));
}

// iPhone：整張側欄從下面升起／收下去
function sheet(on: boolean) {
  if (wide()) return;
  html.classList.toggle('ed-sheet-open', on);
}

export function initSide() {
  const bar = initBar();
  const collapse = btn('ed-scollapse', '收起後台', '«', () => setCollapsed(true));
  const closeSheet = btn('ed-sclose', '關閉', '✕', () => sheet(false));
  const body = h('div.ed-sbody', {},
    postGroup(),
    // 網站的四個部位，照網站由上到下：頁首 → 首頁 → 資料夾 → 頁尾；每一組裡面是那個部位自己的東西
    group('頁首', siteRow('head', '頁首樣式', '版面'), menuRow(), siteRow('head', '搜尋', '搜尋')),
    homeGroup(),
    group('資料夾', pageTree()),
    group('頁尾', footRow('頁尾內容', '內容'), footRow('頁尾樣式', '版面,外觀')),
    // 全站共用
    group('外觀', siteRow('color', '配色'), siteRow('font', '字型'), siteRow('layout', '圓角', '卡片')),
    group('設定', siteRow('data', '網站資料'), siteRow('layout', '瀏覽方式', '瀏覽')),
  );
  const side = h('aside.ed-side', { 'aria-label': '後台' },
    h('div.ed-shead', {}, h('span.ed-badge', {}, '後台'), h('b', {}, CFG.siteTitle), collapse, closeSheet),
    bar,
    body,
  );
  // Mac：收起後，左上角一顆「後台」打開
  const reopen = h('button.ed-sopen', { type: 'button', 'aria-label': '打開後台' }, '後台 »');
  reopen.addEventListener('click', () => setCollapsed(false));
  // iPhone：最下面一條「後台」
  const mbar = h('button.ed-mbar', { type: 'button', 'aria-label': '打開後台' }, statusDot().cloneNode(), h('b', {}, '後台'), h('span', {}, '︿'));
  mbar.addEventListener('click', () => { close(); sheet(true); });
  const dim = h('div.ed-sdim');
  dim.addEventListener('click', () => sheet(false));
  document.body.append(side, reopen, mbar, dim);
  // iPhone 底部的小圓點跟著存檔狀態變色
  new MutationObserver(() => (mbar.firstElementChild!.className = statusDot().className)).observe(statusDot(), { attributes: true });

  function setCollapsed(off: boolean) {
    html.classList.toggle('ed-side-off', off);
    localStorage.setItem(COLLAPSED, off ? '1' : '');
    dispatchEvent(new Event('resize')); // 網站寬度變了：輪盤等重新排
  }
  html.classList.add('ed-side-on');
  if (localStorage.getItem(COLLAPSED)) html.classList.add('ed-side-off');
  addEventListener('ame:side', () => sheet(true)); // 設定左上角「‹ 後台」：回到清單
  addEventListener('ame:panel', () => { mark(); if (panelBlk()) sheet(false); }); // iPhone：打開設定時，側欄先收下去

  // 資料夾清單裡的 What's new!：設定在首頁那一區
  addEventListener('ame:open-latest', () => openHome('sec:latest', () => secEl('latest')));

  // 從別頁點了首頁的某一項：到首頁後自動打開
  const later = sessionStorage.getItem(OPEN_LATER);
  if (later && onHome()) {
    sessionStorage.removeItem(OPEN_LATER);
    const el = later === 'hero' ? document.querySelector<HTMLElement>('.hero[data-blk]') : secEl(later.slice(4));
    if (el) setTimeout(() => openPanel(el), 300);
  }
}
