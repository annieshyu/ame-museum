// ===== 後台側欄：所有後台的東西都在這裡，網站本身跟正式網站長得一模一樣 =====
// Mac（寬螢幕）：左邊一條白色側欄（像 Notion），網站往右讓出位置；« 收起、左上「後台」打開
// iPhone（窄螢幕）：最下面一條「後台」，點一下從下面升起整張（像 iPhone 的分享選單）
// 內容由上到下：發佈列｜這一頁｜設計｜首頁（封面＋各區，可拖曳排順序）｜頁面（像資料夾）｜頁尾
import { CFG } from './config';
import { h, initBar, canEdit, statusDot } from './ui';
import { openPanel, panelBlk, close, secEl, saveSectionOrder, removeBlock, showBlock, blockBase, createBlock, BLOCK_NAMES, BLOCK_DESC } from './panels';
import { pageTree, openPage, findNav } from './nav';
import { sortable } from './drag';
import { toast } from './ui';

const OPEN_LATER = 'ame-open'; // 換到首頁後要打開哪一項
const COLLAPSED = 'ame-side-off'; // Mac：側欄收起來了
const html = document.documentElement;
const onHome = () => !!document.querySelector('[data-sec], .hero[data-blk]');
const wide = () => matchMedia('(min-width: 834px)').matches;

// 一列：圖示＋名字＋（滑鼠移上去才出現的）按鈕；key＝用來標出「現在打開的是這一項」
function srow(icon: string, name: string, key: string, act: () => void, extra: Node[] = [], off = false) {
  const r = h(`div.srow${off ? '.off' : ''}`, { 'data-key': key, role: 'button', tabindex: '0' },
    h('span.pic', { 'aria-hidden': 'true' }, icon), h('span.nm', {}, name), extra.length ? h('span.acts', {}, ...extra) : null);
  r.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('.acts button')) act(); });
  r.addEventListener('keydown', (e) => { if (e.key === 'Enter') act(); });
  return r;
}
const btn = (cls: string, label: string, text: string, act: (b: HTMLElement) => void) => {
  const b = h(`button.${cls}`, { type: 'button', 'aria-label': label, title: label }, text);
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

// ---- 首頁：封面＋各區 ----
const blockName = (b: (typeof CFG.blocks)[number]) =>
  b.name || (b.type === 'posts' && b.hall && b.id !== 'latest' ? CFG.allHalls.find((x) => x.key === b.hall)?.name : '') || BLOCK_NAMES[b.type] || '區塊';
const blockIcon: Record<string, string> = { posts: '🗞', halls: '🗂', text: '✏️', photo: '🖼', video: '🎬' };
function homeGroup() {
  const list = h('div.sblocks');
  const paint = () => {
    list.replaceChildren(...CFG.blocks.map((b) => {
      const eye = btn('eye', b.show ? '隱藏' : '顯示（目前隱藏）', b.show ? '👁' : '🙈', () => toggleShow(b));
      const more = btn('more', '更多', '⋯', (el) => { const r = el.getBoundingClientRect(); blockMenu(b, { x: r.left, y: r.bottom + 4 }); });
      const r = srow(b.type === 'posts' && b.hall && b.id !== 'latest' ? '📂' : blockIcon[b.type] || '▫️', blockName(b), `sec:${b.id}`, () => openHome(`sec:${b.id}`, () => secEl(b.id)), [eye, more], !b.show);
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
    ['設定…', () => openHome(`sec:${b.id}`, () => secEl(b.id))],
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
    CFG.blocks.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    saveSectionOrder(ids);
    const secs = document.querySelector<HTMLElement>('.sections');
    if (secs) ids.forEach((id) => { const el = secEl(id); if (el) secs.append(el); });
    paint();
  }, { before: () => canEdit() });
  // 設定抽屜裡開關、刪除、新增：清單跟著變
  addEventListener('ame:blocks', (e) => {
    const d = (e as CustomEvent).detail;
    const b = d && CFG.blocks.find((x) => x.id === d.id);
    if (b && 'show' in d) b.show = d.show;
    if (b && d.gone) CFG.blocks.splice(CFG.blocks.indexOf(b), 1);
    paint();
  });
  paint();

  // ＋ 新增區塊：這一列原地變成種類卡片
  const add = h('div.sadd');
  const idle = () => add.replaceChildren(srow('＋', '新增區塊', '', () => { if (canEdit()) choose(); }));
  const choose = () => {
    const cards = Object.keys(BLOCK_NAMES).map((t) => {
      const c = h('button.ed-blkcard', { type: 'button' }, h('b', {}, BLOCK_NAMES[t]), h('small', {}, BLOCK_DESC[t]));
      c.addEventListener('click', () => (t === 'topic' ? pickPage() : create(t)));
      return c;
    });
    add.replaceChildren(h('div.ed-blkcards', {}, ...cards), h('button.ed-link', { type: 'button', onclick: idle }, '取消'));
  };
  // 「某一頁的文章」：再選是哪一頁
  const pickPage = () => {
    const pages = CFG.allHalls.filter((x) => CFG.hallInfo.find((i) => i.file === x.file)?.posts !== false);
    add.replaceChildren(h('p.ed-hint', {}, '放哪一頁的文章？'),
      h('div.ed-blkcards', {}, ...pages.map((x) => { const c = h('button.ed-blkcard', { type: 'button' }, h('b', {}, x.name || '（沒有名稱）')); c.addEventListener('click', () => create('topic', x.key)); return c; })),
      h('button.ed-link', { type: 'button', onclick: idle }, '取消'));
  };
  const create = (type: string, hall = '') => {
    const id = createBlock(type, hall);
    CFG.blocks = CFG.blocks.filter((b) => b.id !== id);
    CFG.blocks.push({ id, type: type === 'topic' ? 'posts' : type, name: '', show: true, hall });
    paint();
    idle();
    toast('建立好了，約 1 分鐘後出現在首頁；點這一列設定內容');
  };
  idle();

  const hero = srow('🌅', '封面', 'hero', () => openHome('hero', () => document.querySelector<HTMLElement>('.hero[data-blk]')));
  return group('首頁', hero, list, add);
}

// ---- 這一頁（在文章、頁面裡時）----
function thisPage(): HTMLElement | null {
  const post = document.querySelector<HTMLElement>('[data-blk="post"]');
  if (post) return group('這一頁', srow('📝', post.querySelector('h1')?.textContent?.trim() || '這篇文章', `post:${post.dataset.file}`, () => { sheet(false); openPanel(post); }));
  const page = document.querySelector<HTMLElement>('[data-blk="page"]');
  if (page) return group('這一頁', srow('📄', page.querySelector('h1')?.textContent?.trim() || '這一頁', `page:${page.dataset.file}`, () => { sheet(false); openPanel(page); }));
  const m = location.pathname.match(/\/hall\/([^/]+)\/?$/);
  const hall = m && CFG.allHalls.find((x) => x.key === decodeURIComponent(m[1]));
  if (hall) return group('這一頁', srow('📄', findNav(hall.file)?.label || hall.name || '這一頁', `hall:${hall.file}`, () => { sheet(false); openPage(hall.file); }));
  return null;
}

// 現在打開設定的那一項：側欄那一列標藍
function mark() {
  const b = panelBlk();
  const key = !b ? '' : b.dataset.sec ? `sec:${b.dataset.sec}` : b.dataset.blk === 'hero' ? 'hero' : b.dataset.blk === 'site' ? 'site' : b.dataset.blk === 'footer' ? 'footer' : `${b.dataset.blk}:${b.dataset.file}`;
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
    thisPage(),
    group('網站',
      srow('🎨', '設計', 'site', () => { sheet(false); openPanel(document.querySelector<HTMLElement>('[data-blk="site"]')!); }),
      srow('⬇︎', '頁尾', 'footer', () => { sheet(false); openPanel(document.querySelector<HTMLElement>('[data-blk="footer"]')!); }),
    ),
    homeGroup(),
    group('頁面', pageTree()),
    h('p.ed-shint', {}, '網站上的文字：按住約半秒就能直接改。頁面：按右鍵（iPhone 按住）有更多選項，拖曳可以排順序、放進別頁裡面。'),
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
  // iPhone：「後台」鈕跟 Safari 下面的網址列一樣，往下捲收起來、往上捲（或到最上面、最下面）就回來，才不會一直蓋住文章
  let lastY = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY, end = y + innerHeight >= document.documentElement.scrollHeight - 40;
    if (y < 80 || end || y < lastY - 6) html.classList.remove('ed-mbar-away');
    else if (y > lastY + 6) html.classList.add('ed-mbar-away');
    lastY = y;
  }, { passive: true });
  html.classList.add('ed-side-on');
  if (localStorage.getItem(COLLAPSED)) html.classList.add('ed-side-off');
  addEventListener('ame:panel', () => { mark(); if (panelBlk()) sheet(false); }); // iPhone：打開設定時，側欄先收下去

  // 從別頁點了首頁的某一項：到首頁後自動打開
  const later = sessionStorage.getItem(OPEN_LATER);
  if (later && onHome()) {
    sessionStorage.removeItem(OPEN_LATER);
    const el = later === 'hero' ? document.querySelector<HTMLElement>('.hero[data-blk]') : secEl(later.slice(4));
    if (el) setTimeout(() => openPanel(el), 300);
  }
}
