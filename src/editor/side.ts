// ===== 後台側欄：所有後台的東西都在這裡，網站本身跟正式網站長得一模一樣 =====
// Mac（寬螢幕）：左邊一條白色側欄（像 Notion），網站往右讓出位置；« 收起、左上「後台」打開
// iPhone（窄螢幕）：最下面一條「後台」，點一下從下面升起整張（像 iPhone 的分享選單）
// 內容由上到下：發佈列｜（文章）｜網站的四個部位，照網站由上到下：頁首／首頁／資料夾／頁尾｜全站共用：外觀（配色、字型、圓角）／設定（網站資料、瀏覽方式）
// 規則：每一列都是一個東西的名字；每個東西只出現一次；每一組只放同一類東西
import { leaveTo, saveField } from './store';
import { CFG } from './config';
import { h, initBar, saveBar, canEdit, statusDot, icon } from './ui';
import { openPanel, openPart, panelBlk, close, secEl, saveSectionOrder, removeBlock, showBlock, blockBase, BLOCK_NAMES, focusField, topicBlock, createBlock } from './panels';
import { pageTree, openPage, findNav, renameTo } from './nav';
import { artHalls, secNow, applySec, applyText, applyOnHome } from './live';
import { sortable } from './drag';
import { toast } from './ui';
import { swipeSheet } from './swipe';

const OPEN_LATER = 'ame-open'; // 換到首頁後要打開哪一項
const COLLAPSED = 'ame-side-off'; // Mac：側欄收起來了
const html = document.documentElement;
const onHome = () => !!document.querySelector('[data-sec], .hero[data-blk]');
const wide = () => matchMedia('(min-width: 834px) and (min-height: 501px)').matches; // iPhone 橫拿（畫面矮）也用手機的 Studio（下方 Studio 鈕），不出側欄

// 一列：圖示＋名字＋（滑鼠移上去才出現的）按鈕；key＝用來標出「現在打開的是這一項」
function srow(gut: Node | null, name: string, key: string, act: () => void, extra: Node[] = [], off = false, chev = true) {
  const r = h(`div.srow${off ? '.off' : ''}`, { 'data-key': key, role: 'button', tabindex: '0' },
    h('span.gut', {}, gut), h('span.nm', {}, name), off ? h('span.tag', {}, 'Hidden') : null,
    extra.length ? h('span.acts', {}, ...extra) : null, chev ? h('span.chev', { 'aria-hidden': 'true' }, '›') : null);
  r.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest('.acts button')) act(); });
  r.addEventListener('keydown', (e) => { if (e.key === 'Enter') act(); });
  return r;
}
const btn = (cls: string, label: string, kid: Node | string, act: (b: HTMLElement) => void) => {
  const b = h(`button.${cls}`, { type: 'button', 'aria-label': label, title: label }, kid);
  b.addEventListener('click', (e) => { e.stopPropagation(); act(b); });
  return b;
};

// 打開某一項：在首頁就直接打開；不在首頁就先回首頁再打開
function openHome(what: string, el: () => HTMLElement | null) {
  const target = el();
  if (target) { sheet(false); return openPanel(target); }
  sessionStorage.setItem(OPEN_LATER, what);
  leaveTo(CFG.base + '/');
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
const blockName = (b: (typeof CFG.blocks)[number]) => b.name || BLOCK_NAMES[b.type] || 'Section';
const isFree = (b: (typeof CFG.blocks)[number]) => b.id !== 'latest' && !(b.type === 'posts' && b.hall); // What's new! 和資料夾的文章區另外列
function homeGroup() {
  const list = h('div.sblocks');
  const free = () => CFG.blocks.filter(isFree);
  const paint = () => {
    list.replaceChildren(...free().map((b) => {
      const more = btn('more', 'More', icon('more'), (el) => { const r = el.getBoundingClientRect(); blockMenu(b, { x: r.left, y: r.bottom + 4 }); });
      const r = srow(h('span.hdl', { 'aria-hidden': 'true' }, '≡'), blockName(b), `sec:${b.id}`, () => openHome(`sec:${b.id}`, () => secEl(b.id)), [more], !b.show);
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
    toast(b.show ? 'Shown' : 'Hidden on the live site');
    paint();
  };
  const blockMenu = (b: (typeof CFG.blocks)[number], at: { x: number; y: number }) => popMenu([
    ['Settings', () => openHome(`sec:${b.id}`, () => secEl(b.id))],
    [b.show ? 'Hide' : 'Show', () => toggleShow(b)],
    null,
    ['Delete', () => {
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
  const header = srow(null, 'Header', 'head', () => openHome('head', () => (onHome() ? homeOnly.head : null)));
  const hero = srow(null, 'Cover', 'hero', () => openHome('hero', () => document.querySelector<HTMLElement>('.hero[data-blk]')));
  // Inside：What's new!、All articles（加在首頁的其他區塊也放在這裡）；▶ 收合，記在這台裝置
  //   每一列的 ⋯：Hide／Show（首頁上那一區）、Rename（跟資料夾同一個名字，全站一起變）（Ann 1/2）
  const sh = CFG.hallInfo.find((x) => x.shelf), al = CFG.hallInfo.find((x) => x.album);
  const strips = () => CFG.blocks.filter((b) => b.type === 'posts' && b.id !== 'latest' && artHalls().includes(b.hall));
  const parts: Part[] = [
    { key: 'sec:latest', name: () => findNav('@latest')?.label || "What's new!", go: () => openHome('sec:latest', () => secEl('latest')),
      on: () => CFG.blocks.find((b) => b.id === 'latest')?.show !== false,
      set: (on) => { const b = CFG.blocks.find((x) => x.id === 'latest'); if (b) b.show = on; showBlock('latest', blockBase('latest'), on); dispatchEvent(new CustomEvent('ame:blocks', { detail: { id: 'latest', show: on } })); },
      rename: (v) => { saveField(HOME, 'latest.title', v, "What's new!"); applyText(`${HOME}#latest.title`, v); } },
    { key: 'allart', name: () => CFG.groups.article, go: () => openHome('allart', () => (onHome() ? homeOnly.allart : null)),
      on: () => strips().some((b) => b.show),
      set: (on) => {
        for (const k of artHalls()) { const b = topicBlock(k); if (b) { b.show = on; showBlock(b.id, blockBase(b.id), on); } else if (on) CFG.blocks.push({ id: createBlock(k), type: 'posts', name: '', show: true, hall: k }); }
        applySec('all');
      },
      rename: (v) => {
        const a = artHalls(), x = a.length === 1 ? findNav(CFG.hallInfo.find((i) => i.key === a[0])!.file) : null;
        if (x) renameTo(x, v); else { CFG.groups.group = v; saveField('src/data/labels.json', 'navArticle', v, '改名'); dispatchEvent(new Event('ame:names')); }
        plain('all', CFG.groups.article);
      } },
    ...([[al, 'allphoto'], [sh, 'shelf']] as const).filter(([i]) => i).map(([i, key]): Part => ({
      key, name: () => findNav(i!.file)?.label || '', go: key === 'shelf' ? () => openPage(i!.file) : () => openHome('allphoto', () => (onHome() ? homeOnly.allphoto : null)),
      on: () => i!.onHome !== false, set: (on) => { saveField(i!.file, 'onHome', on, on ? '顯示首頁區塊' : '隱藏首頁區塊'); applyOnHome(i!.file, on); },
      rename: (v) => { const x = findNav(i!.file); if (x) renameTo(x, v); if (key === 'allphoto') plain('photos', v); } })),
  ];
  // 以前在面板另外取過標題的：改名後回到跟資料夾同名
  const plain = (k: 'all' | 'photos', v: string) => { if (secNow(k).title) { applySec(k, { title: '' }); saveField(HOME, `${k}.title`, '', '改名'); applyText(`${HOME}#${k}.title`, v); } };
  const fixed = h('div', {});
  const draw = () => {
    fixed.replaceChildren(...parts.map((p) => {
      const menu = (at: { x: number; y: number }) => popMenu([
        [p.on() ? 'Hide' : 'Show', () => { if (!canEdit()) return; const on = !p.on(); p.set(on); draw(); toast(on ? 'On Home now.' : 'Hidden on Home'); }],
        ['Rename', () => { if (canEdit()) edit(p); }],
      ], at);
      const more = btn('more', 'More', icon('more'), (el) => { const r = el.getBoundingClientRect(); menu({ x: r.left, y: r.bottom + 4 }); });
      const r = srow(null, p.name(), p.key, p.go, [more], !p.on());
      r.addEventListener('contextmenu', (e) => { e.preventDefault(); menu({ x: e.clientX, y: e.clientY }); });
      return r;
    }));
    mark();
  };
  // 名字就地變成輸入框，按 return 或點旁邊就存（跟 Folders 的 Rename 一樣）
  const edit = (p: Part) => {
    const nm = fixed.querySelector(`.srow[data-key="${p.key}"] .nm`); if (!nm) return;
    const input = h('input.ed-input.pname', { value: p.name(), enterkeyhint: 'done' }) as HTMLInputElement;
    let done = false;
    const finish = (ok: boolean) => { if (done) return; done = true; const v = input.value.trim(); if (ok && v && v !== p.name()) p.rename(v); draw(); };
    input.addEventListener('click', (e) => e.stopPropagation());
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) finish(true); if (e.key === 'Escape') finish(false); });
    input.addEventListener('blur', () => finish(true));
    nm.replaceWith(input); input.focus(); input.select();
  };
  draw();
  addEventListener('ame:inside', draw); addEventListener('ame:blocks', draw);
  const kids = h('div.sindent', {}, fixed, list);
  const tri = h('span.car', { 'aria-hidden': 'true' }, '▶');
  const inside = srow(tri, 'Inside', 'inside', () => setInside(!!kids.hidden), [], false, false);
  const setInside = (on: boolean) => { kids.hidden = !on; inside.classList.toggle('open', on); inside.setAttribute('aria-expanded', String(on)); localStorage.setItem(INSIDE_OFF, on ? '' : '1'); };
  setInside(!localStorage.getItem(INSIDE_OFF));
  const footer = srow(null, 'Footer', 'footer:', () => { sheet(false); openPart(document.querySelector<HTMLElement>('[data-blk="footer"]')!, '', 'Footer'); });
  return h('section.sgroup', {}, h('h5.l1', {}, 'Home'), hero, header, inside, kids, footer);
}
type Part = { key: string; name: () => string; go: () => void; on: () => boolean; set: (on: boolean) => void; rename: (v: string) => void };
const HOME = 'src/data/home.json';
const INSIDE_OFF = 'ame-inside-off';

// Home 裡沒有自己一區的設定（All articles 共用設定）：在首頁才打開
const homeOnly = {
  head: h('div', { 'data-blk': 'head', 'data-name': 'Header', hidden: true }),
  allart: h('div', { 'data-blk': 'allart', hidden: true }),
  allphoto: h('div', { 'data-blk': 'allphoto', hidden: true }),
};
// Folders：標題列右邊「＋」＝新資料夾（放在最上面）
function foldersGroup() {
  const add = btn('addin', 'New folder', icon('plus'), () => dispatchEvent(new Event('ame:new-folder')));
  return h('section.sgroup', {}, h('h5.l1.shd', {}, h('span', {}, 'Folders'), add), pageTree());
}
// General：跟 Home、Folders 同一層；整列可以點，右邊 ›
const general = h('div', { 'data-blk': 'general', 'data-name': 'General', hidden: true });
function generalRow() {
  const r = h('div.srow.l1row', { 'data-key': 'general', role: 'button', tabindex: '0' }, h('span.nm', {}, 'General'), h('span.chev', { 'aria-hidden': 'true' }, '›'));
  const go = () => { sheet(false); openPanel(general); };
  r.addEventListener('click', go);
  r.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  return h('section.sgroup', {}, r);
}

// 現在打開設定的那一項：側欄那一列標藍
function mark() {
  const b = panelBlk();
  const key = !b ? '' : b.dataset.sec ? `sec:${b.dataset.sec}` : b.dataset.blk === 'hero' ? 'hero' : ['head', 'general', 'allart', 'allphoto'].includes(b.dataset.blk!) ? b.dataset.blk! : b.dataset.blk === 'footer' ? 'footer:' : `${b.dataset.blk}:${b.dataset.file}`;
  document.querySelectorAll<HTMLElement>('.ed-side .srow').forEach((r) => r.classList.toggle('sel', !!key && r.dataset.key === key));
}

// iPhone：整張側欄從下面升起／收下去
function sheet(on: boolean) {
  if (wide()) return;
  html.classList.toggle('ed-sheet-open', on);
}

export function initSide() {
  const bar = initBar();
  const collapse = btn('ed-scollapse', 'Hide Studio', '«', () => setCollapsed(true));
  const closeSheet = btn('ed-sclose', 'Close', '✕', () => sheet(false));
  // 由上到下照首頁的順序（Ann 12/28）：Home（Cover → Header → Inside → Footer；封面滑過去 Header 才出現）→ Folders → General
  const body = h('div.ed-sbody', {},
    homeGroup(),
    foldersGroup(),
    generalRow(),
  );
  // 快速分享（順序跟網站選單一樣）：Article＝寫文章、Photos＝選照片，直接進編輯頁（放哪個資料夾在編輯頁裡改）
  const quick = h('div.ed-quick', {}, ...([['Article', false], ['Photos', true]] as const).map(([n, album]) => h('button', { type: 'button', onclick: () => { sheet(false); dispatchEvent(new CustomEvent('ame:new-post', { detail: album })); } }, icon('plus'), n)));
  const grab = h('div.ed-grab');
  const side = h('aside.ed-side', { 'aria-label': 'Studio' },
    grab,
    h('div.ed-shead', {}, h('b', {}, 'Studio'), collapse, closeSheet),
    bar,
    quick,
    body,
    saveBar(),
  );
  // Mac：收起後，左上角一顆「後台」打開
  const reopen = h('button.ed-sopen', { type: 'button', 'aria-label': 'Show Studio' }, 'Studio »');
  reopen.addEventListener('click', () => setCollapsed(false));
  // iPhone：最下面一條「後台」
  const mbar = h('button.ed-mbar', { type: 'button', 'aria-label': 'Open Studio' }, statusDot().cloneNode(), h('b', {}, 'Studio'), h('span', {}, '︿'));
  mbar.addEventListener('click', () => { close(); sheet(true); });
  const dim = h('div.ed-sdim');
  dim.addEventListener('click', () => sheet(false));
  document.body.append(side, reopen, mbar, dim);
  // iPhone：往下滑就關，後面的暗色跟著變淡
  swipeSheet(side, { grab, close: () => sheet(false), follow: (p) => { dim.style.opacity = p < 0 ? '' : String(1 - p); } });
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
  // General 的某一項要到別頁才看得到（例如 404 的字）：到了那一頁再打開 General，停在同一項
  if (later?.startsWith('general:')) { sessionStorage.removeItem(OPEN_LATER); setTimeout(() => { focusField(later.slice(8)); openPanel(general); }, 300); return; }
  // 從 Sidebar 點資料夾過來：到了那一頁再打開它的設定
  if (later?.startsWith('page:')) { sessionStorage.removeItem(OPEN_LATER); setTimeout(() => openPage(later.slice(5)), 300); }
  else if (later && onHome()) {
    sessionStorage.removeItem(OPEN_LATER);
    const el = later === 'hero' ? document.querySelector<HTMLElement>('.hero[data-blk]') : later === 'allart' || later === 'allphoto' || later === 'head' ? homeOnly[later] : secEl(later.slice(4));
    if (el) setTimeout(() => openPanel(el), 300);
  }
}
