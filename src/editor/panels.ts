// ===== 設定抽屜：後台側欄點一列，這一項的設定從右邊（iPhone 從下面）滑出；網站露在旁邊，改了馬上看得到 =====
// 種類（data-blk）：site 設計、hero 首頁封面、
// 首頁區塊 posts 文章區（What's new! 和每個資料夾的那一區；data-base＝設定存在 home.json 哪裡）、
// hall 頁面、post 文章、page 舊式頁面、footer 頁尾
// 網站本身不放任何後台按鈕：所有入口都在左邊的後台側欄（side.ts）
import { CFG } from './config';
import { openCompose } from './compose';
import { h, requireLogin, toast } from './ui';
import { socialSvg } from '../social';
import { load, save, saveField, getField, flush, leaveTo, type Doc } from './store';
import { uploadImage, uploadAudio, uploadVideo, stamp } from './files';
import { applyTheme, applyText, showImage, applyHero, applyFooter, applyLook, applyDates, applySearch, applySec, secOf, secHalls, artHalls, canReadViews, applyCoverNav, applyName, applyPageBg, baseBg, pageBg } from './live';
import type { SecKey } from './live';
import { sortable } from './drag';
import { token } from './gh';
import { undoToast } from './gesture';
import * as C from './controls';
import { isPhone } from '../phone';
import { swipeSheet } from './swipe';
import { TYPE, SECTIONS, googleFonts, PHOTO_TEXT } from '../theme-css';

const FILES = {
  site: 'src/data/site.json',
  theme: 'src/data/theme.json',
  home: 'src/data/home.json',
  footer: 'src/data/footer.json',
  labels: 'src/data/labels.json',
};

let open: { blk: HTMLElement; panel: HTMLElement } | null = null;
export const panelOpen = () => !!open;
export const panelBlk = () => open?.blk ?? null; // 現在打開的是哪一項（側欄用來標出選到的那一列）
const told = () => dispatchEvent(new Event('ame:panel')); // 通知側欄：抽屜開了／關了

// 打開某一項的設定（側欄、網站上的連結都用這個）；blk＝網站上那一塊，或只帶 data-blk／data-file 的虛擬元素
export function openPanel(blk: HTMLElement) { show(blk); }
// 首頁區塊：用 id 找網站上那一塊（不在首頁時回傳 null）
export const secEl = (id: string) => [...document.querySelectorAll<HTMLElement>('[data-sec]')].find((x) => x.dataset.sec === id) ?? null;

// ---- 首頁區塊清單（home.json 的 blocks）----
// 舊版沒有 blocks：照畫面上現在的區塊建一份
function ensureBlocks(json: any): any[] {
  if (!Array.isArray(json.blocks)) {
    json.blocks = CFG.blocks.map((b) => ({ id: b.id, type: b.type }));
    delete json.order;
  }
  return json.blocks;
}
export function saveSectionOrder(ids: string[]) {
  save({ kind: 'edit', path: FILES.home, fn: (d) => {
    const bl = ensureBlocks(d.json);
    d.json.blocks = [...ids.map((id) => bl.find((b) => b.id === id)).filter(Boolean), ...bl.filter((b) => !ids.includes(b.id))];
  } }, '首頁區塊順序');
}
// 刪除一區：先從畫面拿掉，下一個動作才真的刪（之前都可以按「復原」）；done＝畫面要跟著還原或拿掉時呼叫
export function removeBlock(id: string, name: string, hideIt: (gone: boolean) => void) {
  if (open?.blk.dataset.sec === id) close();
  hideIt(true);
  const el = secEl(id);
  if (el) el.hidden = true;
  undoToast(`Deleted “${name}”`, () => { hideIt(false); if (el) el.hidden = false; }, () => {
    save({ kind: 'edit', path: FILES.home, fn: (d) => { d.json.blocks = ensureBlocks(d.json).filter((b) => b.id !== id); } }, '刪除首頁區塊');
  });
}
// 顯示／隱藏一區（網站上那一塊跟著出現或消失）
export function showBlock(id: string, base: string, on: boolean) {
  saveField(FILES.home, `${base}.show`, on, on ? '顯示首頁區塊' : '隱藏首頁區塊');
  const el = secEl(id);
  if (el) markOff(el, !on, 'Hidden');
}
export const blockBase = (id: string) => (id === 'latest' || id === 'halls' ? id : `blocks.@${id}`);
// 首頁區塊的預設名稱
export const BLOCK_NAMES: Record<string, string> = { posts: "What's new!" };
// 資料夾在首頁開一區（hall＝哪個資料夾）；回傳新區塊的 id
export function createBlock(hall: string): string {
  const have = CFG.blocks.map((b) => b.id);
  const id = have.includes(`s-${hall}`) ? `s-${hall}-${stamp().slice(-4)}` : `s-${hall}`;
  save({ kind: 'edit', path: FILES.home, fn: (d) => {
    const bl = ensureBlocks(d.json).filter((b) => b.id !== id);
    d.json.blocks = [...bl, { id, type: 'posts', hall, show: true, layout: 'strip' }];
  } }, '新增首頁區塊');
  return id;
}
// 某一頁在首頁有沒有自己的一區（頁面設定的「首頁分區」開關用）
export const topicBlock = (key: string) => CFG.blocks.find((b) => b.type === 'posts' && b.id !== 'latest' && b.hall === key) ?? null;

// 抽屜的標題
const TITLE: Record<string, string> = { hero: 'Cover', posts: "What's new!", hall: 'Folder', post: 'Post', page: 'Folder', footer: 'Footer', head: 'Header', general: 'General', allart: 'All articles', allphoto: 'All photograph' };
const FIXED_NAME = ['hero', 'footer', 'head', 'general', 'allart', 'allphoto']; // 這幾個一律用 Studio 的名稱
const titleOf = (blk: HTMLElement) => (FIXED_NAME.includes(blk.dataset.blk!) ? TITLE[blk.dataset.blk!] : blk.dataset.name) || TITLE[blk.dataset.blk!] || 'Studio';

// 打開設定：寬螢幕從右邊滑出、窄螢幕從下面升起一半；網站露在旁邊／上面，改了馬上看得到
// 按 Esc 關；iPhone 往下滑、按 ✕ 關（swipe.ts），小橫條往上拉＝放大
async function show(blk: HTMLElement) {
  const same = open?.blk === blk || (open && blk.dataset.file && open.blk.dataset.file === blk.dataset.file && open.blk.dataset.blk === blk.dataset.blk && open.blk.dataset.sec === blk.dataset.sec);
  if (same) return; // 已經開著同一項：留著
  close();
  if (!(await requireLogin())) return;
  // 選單開著的話先收起來，抽屜才不會被蓋住
  const mb = document.querySelector<HTMLButtonElement>('[data-menu-btn][aria-expanded="true"]');
  mb?.click();
  const body = h('div.ed-dbody', {}, h('p.ed-loading', {}, 'Loading…'));
  const grab = h('div.ed-grab');
  const panel = h('div.ed-panel.ed-drawer', { role: 'dialog', 'aria-label': titleOf(blk) },
    grab,
    // 頂列：左「‹ Studio」回到清單、中間名稱、右「Open ↗」到那一頁
    h('div.ed-dhead', {},
      h('button.ed-back', { type: 'button', onclick: () => { if (C.backPage()) return; close(); dispatchEvent(new Event('ame:side')); } }, '‹ Studio'),
      h('b', {}, titleOf(blk)),
      h('span.ed-dright', {},
        hrefOf(blk) ? h('a.ed-openlink', { href: hrefOf(blk) }, 'Open ↗') : null,
        h('button.ed-close', { type: 'button', 'aria-label': 'Close', onclick: () => close() }, '✕'))),
    body,
  );
  document.body.append(panel);
  // 碰到 Search、Accent：打開搜尋框示範；碰到別的設定就收起來
  const demoOn = (e: Event) => { const d = (e.target as HTMLElement).closest<HTMLElement>('[data-demo]'); dispatchEvent(d ? new CustomEvent('ame:search-show', { detail: { q: d.dataset.demo } }) : new Event('ame:search-hide')); };
  // 碰到一項設定：網站先捲到它會改到的地方（已經看得到就不動）
  const bring = (e: Event) => { const row = (e.target as HTMLElement).closest('.ed-row, .ed-picker'); if (row) lookAt(row.closest<HTMLElement>('[data-at]')?.dataset.at || PLACE[blk.dataset.blk!] || ''); };
  panel.addEventListener('pointerdown', bring);
  panel.addEventListener('focusin', bring);
  panel.addEventListener('pointerdown', demoOn);
  panel.addEventListener('focusin', demoOn);
  onClose.push(() => { dispatchEvent(new Event('ame:search-hide')); dispatchEvent(new CustomEvent('ame:pdraw', { detail: false })); });
  // iPhone 改 Cover：封面縮成上半個畫面，標題、選單才不會被 Studio 蓋住（關掉就回來）
  if (blk.dataset.blk === 'hero') {
    const fit = (on: boolean) => { document.documentElement.classList.toggle('ed-cover', on); dispatchEvent(new Event('resize')); requestAnimationFrame(() => dispatchEvent(new Event('ame:remeasure'))); };
    fit(true); onClose.push(() => fit(false));
  }
  document.documentElement.classList.add('ed-drawer-open');
  swipeSheet(panel, { grab, tall: true, close: () => { if (open?.panel === panel) close(); } }); // iPhone：往下滑就關，回到網站
  open = { blk, panel };
  targetOf(blk)?.classList.add('ed-target'); // 網站上對應的那一區出現藍框
  told();
  // 網站捲到這一塊（沒有自己一塊的，例如 All articles：捲到藍框那一區），看得到改的地方
  const at = blk.isConnected && !blk.hidden && blk.offsetParent ? blk : targetOf(blk);
  if (at && at.offsetParent && getComputedStyle(at).position !== 'fixed') at.scrollIntoView({ behavior: 'smooth', block: 'start' });
  try {
    const kids = await build(blk);
    if (open?.panel !== panel) return;
    C.startPages(body, titleOf(blk), kids, heading(panel, blk));
    if (blk.dataset.blk === 'head') belowCover();
    if (blk.dataset.blk === 'general' && wantField) {
      if (TEXT_KEYS.includes(wantField)) C.openPage('general:text', false);
      const at = panel.querySelector<HTMLElement>(`.ed-pg:not([hidden]) [data-see="${wantField}"]`);
      wantField = '';
      at?.scrollIntoView({ block: 'center' });
      if (at?.dataset.page) { C.openPage(at.dataset.page, false); (at as any)._page.dispatchEvent(new Event('focusin')); }
      else at?.querySelector<HTMLElement>('input:not([type="range"])')?.focus({ preventScroll: true });
    }
  } catch {
    body.replaceChildren(h('p.ed-loading', {}, 'Could not load. Check the connection and tap again.'));
  }
}

// 上面那一列：在下一頁時，名稱換成那一頁、左邊換成 ‹ 上一頁的名稱
const heading = (panel: HTMLElement, blk: HTMLElement) => (title: string, back: string) => {
  panel.querySelector('.ed-dhead b')!.textContent = title || titleOf(blk);
  panel.querySelector('.ed-back')!.textContent = `‹ ${back || 'Studio'}`;
};

// ---- 改的東西要看得到 ----
// at('.footer', 列…)＝這幾列改的是網站上的 .footer；沒寫的用整個面板的 PLACE
const PLACE: Record<string, string> = { hero: 'top', head: 'below', posts: '[data-sec="latest"]', allart: '.section.allart', allphoto: '.section.allphoto', footer: '.footer', hall: '[data-head]' };
const at = <T extends Node | null>(sel: string, ...rows: T[]) => { rows.forEach((r) => r instanceof HTMLElement && (r.dataset.at = sel)); return rows; };
function lookAt(sel: string) {
  // iPhone：連結和 Search 都在右上 ≡ 側欄裡 → 打開側欄才看得到；碰到別的設定就收起來
  const inMenu = sel === 'menu' && !!document.querySelector<HTMLElement>('[data-pd-btn]')?.offsetParent;
  dispatchEvent(new CustomEvent('ame:pdraw', { detail: inMenu }));
  if (inMenu || !sel) return;
  if (sel === 'top') { if (scrollY > 40) scrollTo({ top: 0, behavior: 'smooth' }); return; }
  if (sel === 'below' || sel === 'menu') return belowCover();
  const el = [...document.querySelectorAll<HTMLElement>(sel)].find((x) => x.offsetParent && x.offsetHeight > 0);
  if (!el) return;
  const b = el.getBoundingClientRect(), end = innerHeight * (isPhone() ? 0.45 : 0.9); // iPhone：下半部是 Studio
  const seen = Math.min(b.bottom, end) - Math.max(b.top, 60);
  if (seen < Math.min(b.height * 0.6, 160)) el.scrollIntoView({ block: isPhone() || b.height > innerHeight * 0.6 ? 'start' : 'center', behavior: 'smooth' });
}
// Header：首頁最上面是封面（名稱、連結在封面上），捲到封面下面才看得到 Header
function belowCover() {
  const s = document.querySelector<HTMLElement>('.sections');
  const hero = document.querySelector<HTMLElement>('.hero');
  const y = s ? s.getBoundingClientRect().top + scrollY : 0;
  if (s && hero?.offsetHeight && scrollY < y - 4) scrollTo({ top: y, behavior: 'smooth' });
}
// General 的字、顏色有些在別頁：點那一項時，畫面先到看得到的那一頁，再回到同一項
let wantField = '';
const TEXT_KEYS = ['prev', 'next', 'allPosts', 'allPhotos', 'emptyHall', 'backHome', 'notFound', 'notFoundText']; // 在 General › Interface text 裡
export const focusField = (k: string) => { wantField = k; };
function seeOn(key: string, sel: string, href: string | undefined, node: HTMLElement) {
  node.dataset.see = key;
  const go = (e: Event) => {
    const at = [...document.querySelectorAll<HTMLElement>(sel)].find((x) => x.offsetParent);
    if (at) { const b = at.getBoundingClientRect(); if (b.top < 60 || b.bottom > innerHeight * (isPhone() ? 0.45 : 1)) scrollTo({ top: Math.max(0, scrollY + b.top - (isPhone() ? 90 : (innerHeight - b.height) / 2)), behavior: 'smooth' }); return; }
    if (!href || new URL(href, location.href).pathname === location.pathname) return;
    e.preventDefault(); e.stopPropagation();
    sessionStorage.setItem('ame-open', 'general:' + key);
    toast('Opening the page where this shows…');
    leaveTo(href);
  };
  node.addEventListener('focusin', go);
  node.addEventListener('click', go, true);
  const pg = (node as any)._page as HTMLElement | undefined; // 有 ›：在下一頁選的時候也看得到
  pg?.addEventListener('focusin', go);
  pg?.addEventListener('click', go, true);
  return node;
}
// Search、Accent 只在搜尋框裡看得到：碰到這些設定時打開搜尋框示範；q＝先打好的字
function demo(q: string, ...kids: HTMLElement[]) {
  kids.forEach((k) => (k.dataset.demo = q));
  return kids;
}

// 這一項在網站上的哪一區（藍框）、在哪一頁（Open ↗）
function targetOf(blk: HTMLElement): HTMLElement | null {
  const b = blk.dataset.blk;
  if (b === 'head') return document.querySelector('.nav');
  if (b === 'allart') return document.querySelector('.section.allart');
  if (b === 'allphoto') return document.querySelector('.section.allphoto');
  if (b === 'hall') return document.querySelector('[data-head]');
  if (b === 'hero' || b === 'footer' || b === 'posts') return blk.isConnected ? blk : null;
  return null;
}
function hrefOf(blk: HTMLElement): string {
  const b = blk.dataset.blk;
  if (b === 'hero' || b === 'posts' || b === 'allart' || b === 'allphoto') return CFG.base + '/';
  if (b === 'hall') return `${CFG.base}/hall/${(blk.dataset.file || '').split('/').pop()!.replace(/\.json$/, '')}/`;
  if (b === 'post') return CFG.posts.find((p) => p.file === blk.dataset.file)?.href || '';
  return '';
}
export function close() {
  if (!open) return;
  const typing = document.activeElement as HTMLElement | null;
  if (typing && open.panel.contains(typing)) typing.blur(); // 還在打的字先存起來（離開欄位時才存）
  document.querySelectorAll('.ed-target').forEach((x) => x.classList.remove('ed-target'));
  open.panel.remove();
  open = null;
  document.documentElement.classList.remove('ed-drawer-open');
  onClose.splice(0).forEach((f) => f());
  told();
}
const onClose: (() => void)[] = []; // 關抽屜時要做的事（例如顏色預覽回到平常）
addEventListener('keydown', (e) => { if (e.key === 'Escape' && open && !(e.target as HTMLElement).closest?.('input,textarea,[contenteditable]') && !C.backPage()) close(); });

// 打開同一個東西的另一區（頁尾內容 ↔ 頁尾樣式）
export function openPart(blk: HTMLElement, part: string, name: string) {
  if (open?.blk === blk && blk.dataset.part !== part) close();
  blk.dataset.part = part;
  blk.dataset.name = name;
  show(blk);
}

// ---- 各區塊的內容 ----
const build = async (blk: HTMLElement) => C.cards(await contents(blk));
async function contents(blk: HTMLElement): Promise<Node[]> {
  const file = blk.dataset.file || '';
  switch (blk.dataset.blk) {
    case 'hero': return coverPanel(blk, await load(FILES.home));
    case 'posts': return blk.dataset.sec === 'latest' ? sectionPanel('latest', await load(FILES.home), await load(FILES.theme)) : postsSec(blk, await load(FILES.home));
    case 'hall': return hallPanel(blk, await load(file));
    case 'post': return post(blk, await load(file));
    case 'page': return page(await load(file));
    case 'footer': return footerPanel(blk, await load(FILES.footer));
    case 'head': return headPanel();
    case 'general': return generalPanel();
    case 'allart': return sectionPanel('all', await load(FILES.home), await load(FILES.theme));
    case 'allphoto': return sectionPanel('photos', await load(FILES.home), await load(FILES.theme));
  }
  return [];
}

// 存一個欄位的小幫手
const setter = (doc: Doc, label: string) => (field: string, v: any) => saveField(doc.path, field, v, label);
// 上傳照片：先存檔案，再把 /uploads/… 寫進欄位；回傳畫面先顯示用的網址
const photoPicker = (doc: Doc, field: string, label: string, after?: (url: string) => void) => async () => {
  const up = await uploadImage();
  if (!up) return null;
  saveField(doc.path, field, up.value, label);
  after?.(up.url);
  return up.url;
};
const imgSrc = (el: Element | null) => (el as HTMLImageElement | null)?.currentSrc || (el as HTMLImageElement | null)?.src || '';
// 文字欄位：打完（按 return 或點旁邊）就存，網站上同一段字馬上換；multi＝可以換行
function textField(label: string, d: Doc, field: string, placeholder = '', multi = false, hint = '', live: (v: string) => void = () => {}) {
  const now = (v: string) => { applyText(`${d.path}#${field}`, v); live(v); }; // 打字的時候網站馬上跟著變
  const change = (v: string) => { now(v); saveField(d.path, field, v, label); };
  const v = String(getField(d, field) ?? '');
  return multi ? C.textArea(label, v, placeholder, change, hint, now) : C.textInput(label, v, placeholder, change, hint, now);
}
// 一段文字：有字就顯示、清空就不顯示（不另外放 Show 開關）；onText：有沒有字 → 樣子的設定要不要出現
function textRow(label: string, d: Doc, field: string, multi: boolean, onText: (has: boolean) => void): Node {
  return textField(label, d, field, '', multi, '', (v) => onText(!!v.trim()));
}

// ---- 首頁區塊共用：這一區的設定存在哪（base），存一個欄位、讀一個欄位、刪除這一區 ----
function blockIO(blk: HTMLElement, d: Doc, label: string) {
  const base = blk.dataset.base || blk.dataset.sec || '';
  const get = (k: string, def: any) => getField(d, `${base}.${k}`) ?? def;
  const set = (k: string, v: any) => saveField(d.path, `${base}.${k}`, v, label);
  const show = () => C.toggle('Show', get('show', true) !== false, (on) => { showBlock(blk.dataset.sec!, base, on); dispatchEvent(new CustomEvent('ame:blocks', { detail: { id: blk.dataset.sec, show: on } })); });
  const del = h('button.ed-row.ed-danger', { type: 'button', onclick: () => removeBlock(blk.dataset.sec!, titleOf(blk), (gone) => dispatchEvent(new CustomEvent('ame:blocks', { detail: { id: blk.dataset.sec, gone } }))) }, 'Delete section');
  return { get, set, show, del };
}

// What's new!：顯示／排法／輪盤／卡片／排序
function postsSec(blk: HTMLElement, d: Doc): Node[] {
  const { get, set, show, del } = blockIO(blk, d, "What's new!");
  const wheel = blk.querySelector<HTMLElement & { _wheel?: { refresh: () => void } }>('[data-wheel]');
  // 輪盤的設定：畫面立刻跟著變
  const wset = (k: string, v: any, saveIt = true) => {
    if (wheel) {
      if (typeof v === 'boolean') { if (k === 'auto') wheel.toggleAttribute('data-auto', v); }
      else wheel.dataset[k] = String(v);
      if (k === 'cover') wheel.classList.toggle('nocover', !v);
      if (k === 'video') wheel.classList.toggle('novideo', !v);
      wheel._wheel?.refresh();
    }
    if (saveIt) set(k, v);
  };
  const layout = get('layout', 'wheel');
  const sort = get('sort', 'date');
  const hasGc = !!CFG.goatcounter;
  const hall = String(get('hall', ''));
  const topic = blk.dataset.sec !== 'latest' && !!hall; // 某一頁的文章：標題＝那一頁的名字
  const hallName = CFG.allHalls.find((x) => x.key === hall)?.name || '';
  const later = () => toast('Updates in about a minute');
  const auto = layout === 'gallery' || layout === 'wheel';
  return [
    D('Layout',
      C.choice('View', [['gallery', 'Gallery'], ['columns', 'Staggered'], ...(topic ? [['strip', 'All articles'] as [string, string]] : []), ['wheel', 'Wheel'], ['grid', 'Grid']], layout, (v) => { set('layout', v); later(); rebuild(blk); }),
      layout === 'wheel' ? C.slider('Cards per view', get('visible', 3), { min: 1, max: 7, def: 3, step: 1, unit: '' }, (n) => wset('visible', n, false), (n) => wset('visible', n)) : null,
      layout === 'grid' ? C.toggle('Big first card', get('bigFirst', true) !== false, (on) => { set('bigFirst', on); blk.classList.toggle('flat', !on); }) : null,
    ),
    D('Content',
      topic ? C.row('Title', h('span.ed-file', {}, hallName || 'Untitled')) : C.textInput('Title', String(get('title', '')), BLOCK_NAMES.posts, (v) => { set('title', v); applyText(`${d.path}#${blockBase(blk.dataset.sec!)}.title`, v); }),
      topic ? null : C.choice('Folder', [['', 'All'], ...CFG.allHalls.map((x) => [x.key, x.name || 'Untitled'] as [string, string])], hall, (v) => { set('hall', v); later(); }),
      C.seg('Sort', [['date', 'Newest'], ...(hasGc || sort === 'views' ? [['views', 'Most viewed'] as [string, string]] : []), ['custom', 'Custom']], sort, (v) => { set('sort', v); rebuild(blk); later(); }),
      sort === 'custom' ? customOrder(get('custom', []), hall, (ids) => set('custom', ids)) : null,
      C.stepper('Max posts', Number(get('count', 7)) || 7, 1, 50, '', (n) => { set('count', n); later(); }),
      topic ? null : show(),
    ),
    D('Style',
      layout === 'gallery' || layout === 'columns' || layout === 'strip' ? null : C.multi('Card shows', [...(layout !== 'grid' ? [['cover', 'Cover photo'] as [string, string]] : []), ['showMeta', 'Category & date'], ['showSummary', 'Summary']], ['cover', 'showMeta', 'showSummary'].filter((k) => get(k, true) !== false), () => {}, (k, on) => {
        if (k === 'cover') wset('cover', on);
        else { set(k, on); blk.classList.toggle(k === 'showMeta' ? 'no-meta' : 'no-sum', !on); }
      }),
      auto ? C.toggle('Autoplay', get('auto', false) === true, (on) => wset('auto', on)) : null,
      auto ? C.slider('Speed', get('speed', 2.5), { min: 1, max: 6, def: 2.5, step: 0.5, unit: 's' }, (n) => wset('speed', n, false), (n) => wset('speed', n)) : null,
      auto ? C.toggle('Autoplay videos', get('video', true) !== false, (on) => wset('video', on)) : null,
    ),
    blk.dataset.sec === 'latest' || topic ? null : D('', del),
  ].filter(Boolean) as Node[];
}
// 自訂順序：按住一列上下拖
function customOrder(saved: string[], hall: string | string[], change: (ids: string[]) => void) {
  const hs = [hall ?? []].flat().filter(Boolean);
  const albums = new Set(hs.length ? [] : CFG.hallInfo.filter((x) => x.album).map((x) => x.key)); // 沒指定資料夾：相冊不列
  const posts = CFG.posts.filter((p) => !albums.has(p.hall) && (!hs.length || hs.includes(p.hall)));
  const at = (id: string) => { const i = [saved ?? []].flat().indexOf(id); return i < 0 ? 9999 : i; };
  const ul = h('div.ed-list');
  [...posts].sort((a, b) => at(a.id) - at(b.id)).forEach((p) => ul.append(h('div.ed-item', { 'data-v': p.id }, h('span.ed-item-hdl', { 'aria-hidden': 'true' }, '≡'), h('span.ed-item-t', {}, p.title || 'Untitled'))));
  sortable(ul, '.ed-item', '.ed-item', () => change([...ul.children].map((x) => (x as HTMLElement).dataset.v!)));
  return C.page('Order', 'Order', null, C.bigRow('Order', ul));
}

// 頁面（不管從側欄、哪裡點進來都是這一個）：名稱、文字、放文章、出現在哪裡、外觀

// 文章／分頁的封面照片（網站上的那張也跟著換）
function coverRow(d: Doc, label: string) {
  const box = document.querySelector<HTMLElement>(`[data-img="${d.path}#cover"]`);
  const show = (u: string) => {
    if (!box) return;
    let i = box.querySelector('img');
    if (!i) { i = document.createElement('img'); box.append(i); box.classList.remove('ed-addimg'); }
    showImage(i, u);
  };
  return C.photo('Cover photo', getField(d, 'cover') ? imgSrc(box?.querySelector('img') ?? null) : '', photoPicker(d, 'cover', label, show),
    getField(d, 'cover') ? () => { saveField(d.path, 'cover', '', label); box?.querySelector('img')?.remove(); } : null);
}

// 照片：打開發文畫面（Edit）改照片、比例、作品標籤；第一張就是 Cover
// 存好後只更新面板；網頁等網站建好才自動整理（main.ts），太早整理會看到舊照片
function photosRow(d: Doc, blk: HTMLElement) {
  return C.row('Photos', h('div.ed-photo', {}, h('button.ed-btn.sec.small', { onclick: () => openCompose({ file: d.path }, () => rebuild(blk)).then((ok) => { if (!ok) toast('This post has text between photos. Edit it on the page'); }) }, 'Edit photos')));
}

// 文章
function post(blk: HTMLElement, d: Doc): Node[] {
  const set = setter(d, '文章');
  const hallOf = (v: string) => String(v || '').split('/').pop()!.replace(/\.json$/, '');
  const cur = hallOf(getField(d, 'hall'));
  const videos = [getField(d, 'video') ?? []].flat().map(String);
  const audio = String(getField(d, 'audio') || '');
  const audioName = h('span.ed-file', {}, audio ? '🎵 ' + audio.split('/').pop() : 'No audio');
  const date = getField(d, 'date');
  // 相冊（相冊集資料夾裡的）：只要名稱、簡介、封面、日期、加照片
  if (CFG.hallInfo.find((x) => x.key === cur)?.album) return [
    D('', textField('Title', d, 'title'),
    textField('Summary', d, 'summary', 'One line about this album'),
    photosRow(d, blk), // 照片（含 Cover＝第一張）只在發文畫面改：唯一的上傳入口
    ), D('', C.toggle('Hidden', getField(d, 'draft') === true, (on) => { set('draft', on); markOff(blk, on, 'Hidden'); }),
    C.dateInput('Date', date ? String(date).slice(0, 10) : '', (v) => set('date', v)),
    ), C.danger('Delete album', async () => {
      save({ kind: 'removeDir', dir: d.path.replace(/\/index\.md$/, '') }, '刪除相冊');
      await flush();
      location.href = `${CFG.base}/hall/${cur}/`;
    }),
  ];
  return [
    D('', textField('Title', d, 'title'),
    textField('Summary', d, 'summary', 'One line about this post'),
    blk.querySelector('.plabel') || !getField(d, 'cover') && !blk.querySelector('.post-body img') ? photosRow(d, blk) : coverRow(d, '文章封面'), // 用發文畫面發的文章：照片都在發文畫面改
    ), D('', C.toggle('Hidden', getField(d, 'draft') === true, (on) => { set('draft', on); markOff(blk, on, 'Hidden'); }),
    C.toggle('Featured', getField(d, 'featured') === true, (on) => set('featured', on)),
    C.dateInput('Date', date ? String(date).slice(0, 10) : '', (v) => set('date', v)),
    C.choice('Folder', CFG.allHalls.map((x) => [x.file, x.name || 'Untitled']), CFG.allHalls.find((x) => hallOf(x.file) === cur)?.file || '', (v) => set('hall', v)),
    ), D('', C.list('Videos', videos, 'Paste a YouTube or Vimeo link', (v) => set('video', v), (v) => v.replace(/^https?:\/\/(www\.)?/, '').replace(/^\/uploads\//, '🎬 ')),
    C.row('Upload video', h('div.ed-photo', {}, h('button.ed-btn.sec.small', { onclick: async () => {
      const up = await uploadVideo();
      if (!up) return;
      set('video', [...videos, up.value]);
      rebuild(blk);
    } }, 'Choose file'))),
    C.row('Upload audio', h('div.ed-photo', {},
      audio ? h('button.ed-link', { onclick: (e: Event) => { set('audio', ''); audioName.textContent = 'No audio'; (e.target as HTMLElement).remove(); } }, 'Remove') : null,
      audioName,
      h('button.ed-btn.sec.small', { onclick: async () => { const up = await uploadAudio(); if (up) { set('audio', up.value); audioName.textContent = '🎵 ' + up.name; } } }, 'Choose file'),
    )),
    C.textInput('SoundCloud link', String(getField(d, 'audioLink') || ''), 'Paste a SoundCloud link', (v) => set('audioLink', v)),
    ), C.danger('Delete post', async () => {
      save({ kind: 'removeDir', dir: d.path.replace(/\/index\.md$/, '') }, '刪除文章');
      await flush();
      location.href = CFG.base + '/posts/';
    }),
  ];
}

// 分頁
function page(d: Doc): Node[] {
  return [
    D('', textField('Name', d, 'title'), coverRow(d, '封面')),
    C.danger('Delete', async () => {
      save({ kind: 'removeDir', dir: d.path.replace(/\/index\.md$/, '') }, '刪除分頁');
      await flush();
      location.href = CFG.base + '/';
    }),
  ];
}


// 存外觀設定（theme.json），畫面立刻跟著換
function themeSetter(theme: Doc) {
  return (k: string, v: any) => { saveField(theme.path, k, v, '外觀'); setDeep(theme.json, k, v); applyTheme(theme.json); };
}

// 這個改變在首頁，這一頁看不到：馬上說清楚，附一個連結
function seeHome(msg: string) {
  if (document.querySelector('.hero[data-blk]')) return;
  toast(msg);
  document.querySelector('.ed-toast')?.append(' ', h('a.ed-toastlink', { href: CFG.base + '/' }, 'See it ›'));
}

// 配色：每一格顏色（點了網站上用到的地方會閃一下）
const PARTS: [string, string, string][] = [
  ['bg', 'Background', 'bg'],
  ['text', 'Text', 'text'],
  ['accent', 'Accent', 'accent'],
  ['card', 'Cards', 'card'],
  ['muted', 'Small text', 'muted'],
];
function colorTab(theme: Doc): Node[] {
  const t = theme.json;
  const setT = themeSetter(theme);
  applyTheme(t); // 打開時先照目前的設定套一次（封面名稱也會跟著重新對位置）
  return [
    C.page('general:palette', 'Palette', null, ...PARTS.map(([k, n, part]) => {
      const row = C.swatches(n, t?.dark?.[k] || '', (c) => setT(`dark.${k}`, c), '', CFG.colorBase[k], () => flash(part), ['text', 'muted', 'accent'].includes(k));
      if (k === 'card') at('.footer', row); // Cards＝頁尾的底色
      return k === 'accent' ? demo(sampleWord(), row)[0] : row; // Accent＝搜尋時標出來的字
    })),
    seeOn('postBg', '.post-page', CFG.posts.find((p) => p.href?.includes('/posts/'))?.href, C.swatches('Post background', t.postBg || '', (c) => setT('postBg', c), '', pageBg(CFG.hallInfo.find((x) => x.key === CFG.posts.find((p) => p.href && new URL(p.href, location.href).pathname === location.pathname)?.hall)))),
  ];
}

// 示範搜尋用的字：最新一篇標題的前兩個字
const sampleWord = () => (CFG.posts.find((p) => p.title && !p.draft && p.href?.includes('/posts/'))?.title || 'a').trim().slice(0, 2);

// 網站上閃一下橘色，讓人知道這個顏色用在哪
function flash(part: string) {
  const html = document.documentElement;
  html.classList.remove(...[...html.classList].filter((c) => c.startsWith('ed-flash')));
  void html.offsetWidth;
  html.classList.add('ed-flash', `ed-flash-${part}`);
  setTimeout(() => html.classList.remove('ed-flash', `ed-flash-${part}`), 1300);
}

// 字型：每個選項直接用那個字型顯示
function fontTab(theme: Doc): Node[] {
  const t = theme.json;
  const setT = themeSetter(theme);
  const opts = Object.entries(FONT_NAMES);
  const article = CFG.posts.find((p) => p.href?.includes('/posts/') && !p.draft) ?? CFG.posts.find((p) => p.href?.includes('/posts/'));
  return [
    seeOn('titleFont', '.sections h2, h1.title, [data-head] .display, h1.line, .headline', undefined, fontCards('Heading font', opts, t.titleFont || 'system', (v) => setT('titleFont', v))),
    seeOn('bodyFont', '.sections .gmeta, .sections .cap, .hlist .tx, .footer-in, .meta', undefined, fontCards('Body font', opts, t.bodyFont || 'system', (v) => setT('bodyFont', v))),
    // 文章內文：像金萱的免費中文字，第一個是 Ann 選的
    seeOn('articleFont', '.post-body > p:not(:has(> img)):not(:has(> em:only-child))', article?.href, fontCards('Article font', Object.entries(ARTICLE_NAMES), t.articleFont || 'chocolate', (v) => setT('articleFont', v), (v) => (CFG.fonts[v] ?? CFG.fonts[t.bodyFont] ?? CFG.fonts.system).css, '文')),
    // 照片說明：四種樣子
    seeOn('photoText', PHOTO_TEXT_AT, (CFG.posts.find((p) => p.cap && p.href) ?? article)?.href, fontCards('Photo text', Object.entries(PHOTO_TEXT).map(([k, x]) => [k, x.label]), t.photoText || 'sung', (v) => setT('photoText', v), (v) => PHOTO_TEXT[v].font)),
  ];
}
// 字型：下一頁一種字型一列，前面用那個字型寫「Aa」（Default＝跟 General 一樣）
function fontCards(label: string, opts: [string, string][], value: string, change: (v: string) => void, css = (v: string) => (v ? CFG.fonts[v]?.css : ''), word = 'Aa') {
  loadAllFonts();
  return C.choice(label, opts, value, change, (v) => [css(v) || '', word]);
}
function loadAllFonts() {
  if (document.getElementById('ed-allfonts')) return;
  const fams = [...Object.values(CFG.fonts).map((f) => f.name), ...Object.values(PHOTO_TEXT).flatMap((x) => x.fonts)].filter(Boolean);
  document.head.append(h('link', { id: 'ed-allfonts', rel: 'stylesheet', href: googleFonts(fams) }));
}

// 側欄改了某個東西的顯示：開著的設定跟著更新
export const refresh = () => { if (open) rebuild(open.blk); };

// 小工具
export function markOff(el: HTMLElement, off: boolean, tag: string) {
  el.classList.toggle('ed-off', off);
  off ? (el.dataset.tag = tag) : delete el.dataset.tag;
}
function setDeep(o: any, path: string, v: any) {
  const ks = path.split('.');
  for (const k of ks.slice(0, -1)) o = o[k] && typeof o[k] === 'object' ? o[k] : (o[k] = {});
  o[ks[ks.length - 1]] = v;
}
async function rebuild(blk: HTMLElement) {
  if (!open || open.blk !== blk) return;
  const panel = open.panel;
  const nodes = await build(blk);
  if (open?.panel === panel) C.startPages(panel.querySelector('.ed-dbody')!, titleOf(blk), nodes, heading(panel, blk), true); // 留在原本那一頁
}

// ===== Studio 面板（Ann 12/22 新排版）：每一區固定照 Layout → Background → Content → Style 四個抽屜排，沒有的省略 =====
// 條件選項＝觸發它的那一列的下一列（沒選就不出現），開關、換選項時在原位展開／收起，不重畫整個面板；選項多的用 › 進下一頁（Ann 12/24）
const D = C.drawer;
const siteBg = () => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(); // 全站底色現在的顏色
// theme.json 的 look：各區的 Font、Size、Color、Corners、Header／Footer 的底色
function lookIO(theme: Doc) {
  const get = (k: string) => getField(theme, `look.${k}`);
  const live = (k: string, v: any) => { setDeep(theme.json, `look.${k}`, v); applyLook(theme.json.look || {}); };
  const set = (k: string, v: any) => { live(k, v); saveField(theme.path, `look.${k}`, v, 'Studio 外觀'); };
  return { get, live, set };
}
type LookIO = ReturnType<typeof lookIO>;
const FONT_NAMES: Record<string, string> = { system: 'System', 'noto-sans': 'Noto Sans TC', 'noto-serif': 'Noto Serif TC', wenkai: 'LXGW WenKai', huninn: 'Huninn', outfit: 'Outfit', sora: 'Sora', archivo: 'Archivo', 'plus-jakarta': 'Plus Jakarta Sans' };
// 文章內文的選項：FONTS 裡內文專用的那幾個；body＝跟 Body font 一樣
const ARTICLE_NAMES: Record<string, string> = { chocolate: 'Chocolate', 'chiron-sung': 'Chiron Sung', cactus: 'Cactus', iansui: 'Iansui', goround: 'GoRound', body: 'Same as Body' };
const PHOTO_TEXT_AT = '.lb:not([hidden]) .lb-label, .post-body .plabel, .post-body p:has(> img) + p:has(> em:only-child), .wall.large .cap, .mb-cap:not(.ed-empty)'; // 看得到照片說明的地方
const FONT_OPTS: [string, string][] = [['', 'Default'], ...Object.entries(FONT_NAMES)];
// Font、Size、Color 三個細項（同一種設定在哪裡都長一樣）
// 還沒選顏色時：網站上現在是什麼顏色（調 Opacity 時從這個顏色開始）
function colorNow(sel: string) {
  const el = document.querySelector(sel), m = el && getComputedStyle(el).color.match(/[\d.]+/g);
  return m ? '#' + m.slice(0, 3).map((x) => Math.round(+x).toString(16).padStart(2, '0')).join('') : '';
}
function typeCtl(L: LookIO, key: string, font = true): Node[] {
  return [
    font ? fontCards('Font', FONT_OPTS, String(L.get(`${key}.font`) || ''), (v) => L.set(`${key}.font`, v)) : null,
    C.slider('Size', L.get(`${key}.size`) ?? 100, { min: 50, max: 200, def: 100 }, (n) => L.live(`${key}.size`, n), (n) => L.set(`${key}.size`, n)),
    C.swatches('Color', String(L.get(`${key}.color`) || ''), (c) => L.set(`${key}.color`, c), '', '', undefined, () => (key === 'name' || key === 'links' ? getComputedStyle(document.documentElement).getPropertyValue('--text').trim() : colorNow(TYPE[key]))), // Header 的字在封面上會借用封面的顏色，這裡看它自己的
  ].filter(Boolean) as Node[];
}
// Style 裡某一段字的樣子：在下一頁
const typeGroup = (L: LookIO, key: string, title: string, font = true) => C.page(`look:${key}`, title, null, ...typeCtl(L, key, font));
// 還沒自己調過＝跟著 General 的 Photo corners
const corners = (L: LookIO, key: string, theme: Doc, label = 'Corners') =>
  C.slider(label, L.get(`corners.${key}`) ?? theme.json.radius ?? '', 'radius', (n) => L.live(`corners.${key}`, n), (n) => L.set(`corners.${key}`, n));
const hallName = (d: Doc) => String(getField(d, 'name') || 'Untitled');
// 一個開關＋它底下的條件選項：開著才出現
function toggleWith(label: string, on: boolean, change: (v: boolean) => void, ...kids: (Node | null | false)[]): Node[] {
  const s = C.sub(on, ...kids);
  return [C.toggle(label, on, (v) => { change(v); C.reveal(s, v); }), s];
}

// Header
async function headPanel(): Promise<Node[]> {
  const [theme, siteDoc, labels] = await Promise.all([load(FILES.theme), load(FILES.site), load(FILES.labels)]);
  const t = theme.json;
  const setT = themeSetter(theme);
  const L = lookIO(theme);
  const phone = isPhone(); // iPhone 的連結在右上 ≡ 裡，沒有位置、間距、字型可調 → 不顯示
  const label = (k: string, name: string, def: string) => C.textInput(name, String(getField(labels, k) || ''), def, (v) => { applySearch(k, v); saveField(labels.path, k, v, 'Header'); }, '', (v) => applySearch(k, v));
  const lay = () => (t.navLayout === 'menu' ? 'split' : t.navLayout || 'split');
  const subSplit = C.sub(lay() === 'split' && !phone, C.seg('Menu position', [['start', 'Next to name'], ['center', 'Center'], ['end', 'Right']], t.navAlign || 'end', (v) => setT('navAlign', v)));
  const subGap = C.sub(lay() !== 'logo' && !phone, C.slider('Menu spacing', t.navGap, 'navGap', (n) => { setDeep(t, 'navGap', n); applyTheme(t); }, (n) => setT('navGap', n)));
  const menuStyle = typeGroup(L, 'links', 'Menu');
  menuStyle.hidden = lay() === 'logo' || phone;
  // Blur：Opacity 100% 時後面完全看不到，沒有作用 → 不顯示
  const blur = C.toggle('Blur', t.navBg !== 'solid', (on) => setT('navBg', on ? 'blur' : 'solid'));
  const op = Number(L.get('head.opacity') ?? 90);
  blur.hidden = op >= 100;
  // Site name：AME museum 才有 Logo（字樣）；字樣是圖，不能換 Font → 用字樣時不顯示 Font
  let name = String(getField(siteDoc, 'title') || 'AME museum').trim();
  const isAme = () => name === 'AME museum';
  const [nameFont, ...nameRest] = typeCtl(L, 'name') as HTMLElement[];
  const logoRow = C.toggle('Logo', t.logo !== false, (on) => { setT('logo', on); syncName(); });
  const syncName = () => { logoRow.hidden = !isAme(); nameFont.hidden = isAme() && t.logo !== false; applyName(name, t.logo !== false); };
  logoRow.hidden = !isAme(); nameFont.hidden = isAme() && t.logo !== false;
  const nameLive = (v: string) => { name = v.trim() || 'AME museum'; syncName(); };
  const searchStyle = typeGroup(L, 'search', 'Search');
  searchStyle.hidden = t.search === false;
  demo('', searchStyle);
  const searchPage = C.switchPage('head:search', 'Search', t.search !== false, (on) => { setT('search', on); searchStyle.hidden = !on; },
    ...at('below', ...demo('', label('search', 'Placeholder', 'Search'), label('quickLinks', 'Quick links title', 'Quick links')),
      ...demo('zzqx', label('noResults', 'No results text', 'No results'))));
  at('menu', searchPage);
  return [
    D('Layout',
      pics('Arrangement', lay(), [['split', 'Split', 'split'], ['center', 'Centered', 'center'], ['logo', 'Logo only', 'logo']], (v) => { setT('navLayout', v); C.reveal(subSplit, v === 'split' && !phone); C.reveal(subGap, v !== 'logo' && !phone); menuStyle.hidden = v === 'logo' || phone; }),
      subSplit, subGap,
      C.slider('Height', L.get('head.height') ?? 100, { min: 70, max: 160, def: 100 }, (n) => L.live('head.height', n), (n) => L.set('head.height', n)),
      // Fade in：只有首頁最上面看得到 → 切換時捲到最上面
      ...at('top', C.toggle('Fade in', t.navClear === true || t.navBg === 'clear', (on) => { if (t.navBg === 'clear') setT('navBg', 'blur'); setT('navClear', on); scrollTo({ top: 0, behavior: 'smooth' }); })),
    ),
    D('Background',
      C.swatches('Color', String(L.get('head.bg') || ''), (c) => L.set('head.bg', c), '', siteBg()),
      C.slider('Opacity', op, { min: 0, max: 100, def: 90 }, (n) => { L.live('head.opacity', n); blur.hidden = n >= 100; }, (n) => { L.set('head.opacity', n); blur.hidden = n >= 100; }),
      blur,
    ),
    D('Content',
      C.textInput('Site name', String(getField(siteDoc, 'title') || ''), 'AME museum', (v) => { nameLive(v); saveField(siteDoc.path, 'title', v, 'Site name'); }, '', nameLive),
      logoRow,
      searchPage,
      // 分組的名字（Header、Footer、iPhone 側欄一起改）：article＝放文章的資料夾，photo＝相冊集
      ...(['navArticle', 'navPhoto'] as const).map((k) => {
        const g = k === 'navArticle' ? 'article' : 'photo';
        const now = (v: string) => { CFG.groups[g] = v || g; document.querySelectorAll<HTMLElement>(`[data-group="${g}"]`).forEach((a) => (a.textContent = v || g)); };
        return at('menu', C.textInput(k === 'navArticle' ? 'Articles group' : 'Photograph group', String(getField(labels, k) || ''), g, (v) => { now(v); saveField(labels.path, k, v, 'Header'); }, '', now))[0];
      }),
    ),
    D('Style',
      C.page('look:name', 'Site name', null, nameFont, ...nameRest),
      menuStyle,
      searchStyle,
    ),
  ];
}

// Home → Cover（高度固定 100%：Ann 12/21 說不重要，拿掉滑桿）
function coverPanel(blk: HTMLElement, d: Doc): Node[] {
  const set = setter(d, 'Cover');
  const v = (k: string, def: any) => getField(d, `hero.${k}`) ?? def;
  const put = (k: string, val: any, saveIt = true) => {
    if (!d.json.hero) d.json.hero = {};
    d.json.hero[k] = val;
    applyHero(blk, { ...d.json.hero });
    if (saveIt) set(`hero.${k}`, val);
  };
  const style = v('style', 'image');
  const lay = v('layout', 'center');
  const img = blk.querySelector('.hero-img') as HTMLImageElement | null;
  const subCenter = C.sub(lay !== 'c',
    C.seg('Vertical', [['top', 'Top'], ['center', 'Middle'], ['bottom', 'Bottom']], v('textPos', 'center'), (x) => put('textPos', x)),
    C.seg('Align', [['start', 'Left'], ['center', 'Center'], ['end', 'Right']], v('textAlign', 'center'), (x) => put('textAlign', x)));
  const subSize = C.sub(lay !== 'c', C.slider('Title size', v('titleSize', 100), { min: 50, max: 150, def: 100 }, (n) => { put('titleSize', n, false); dispatchEvent(new Event('resize')); }, (n) => { put('titleSize', n); dispatchEvent(new Event('resize')); }));
  const subPhoto = C.sub(style === 'image',
    C.photo('Photo', imgSrc(img), photoPicker(d, 'hero.image', 'Cover', (u) => img && showImage(img, u)), v('image', '') ? () => { set('hero.image', ''); if (img) showImage(img, CFG.defaultHero); } : null),
    C.slider('Dim', v('dim', 25), { min: 0, max: 80, def: 25 }, (n) => put('dim', n, false), (n) => put('dim', n)));
  const subColor = C.sub(style === 'color', C.swatches('Color', v('color', ''), (c) => put('color', c), '', '#1d1d1f'));
  return [
    D('Layout',
      C.seg('Title layout', [['c', 'Left large'], ['center', 'Centered']], lay, (x) => { put('layout', x); C.reveal(subCenter, x !== 'c'); C.reveal(subSize, x !== 'c'); dispatchEvent(new Event('resize')); }),
      subCenter,
    ),
    D('Background',
      C.seg('Type', [['image', 'Photo'], ['color', 'Color'], ['mist', 'Mist']], style, (s) => { put('style', s); C.reveal(subPhoto, s === 'image'); C.reveal(subColor, s === 'color'); }),
      subPhoto, subColor,
    ),
    D('Content', textField('Subtitle', d, 'hero.subtitle')),
    D('Style',
      subSize,
      C.swatches('Title color', v('textColor', ''), (c) => put('textColor', c), '', '#ffffff', undefined, true),
    ),
  ];
}

// Home → Inside → What's new!
// 首頁放文章的區塊共用這一個面板：What's new!（latest）、All articles（all）→ 設定項目、順序完全一樣
//   放哪些資料夾在 Folders › 資料夾 › Show in 選（同一件事只有一個地方）
function sectionPanel(k: SecKey, d: Doc, theme: Doc): Node[] {
  const name = SECTIONS[k].title, L = lookIO(theme), photos = k === 'photos'; // All photograph：名單＋大封面，只有一種排法；其他設定都一樣
  const set = (f: string, v: any) => saveField(d.path, `${k}.${f}`, v, name);
  // 網站上馬上變：改一個就整區重排一次；saveIt＝false 是拖到一半，還不存
  const o: Record<string, any> = { ...SECTIONS[k], ...Object.fromEntries(Object.keys(SECTIONS[k]).map((f) => [f, getField(d, `${k}.${f}`)]).filter(([, v]) => v !== undefined && v !== null && v !== '')) };
  const put = (f: string, v: any, saveIt = true) => { o[f] = v; applySec(k, { [f]: v }); if (saveIt) set(f, v); sync(); };
  const inUse = () => { const hs = secHalls(k); return CFG.posts.filter((p) => hs.includes(p.hall)); };
  const subWheel = C.sub(false, C.slider('Cards per view', o.visible, { min: 1, max: 7, def: 3, step: 1, unit: '' }, (n) => put('visible', n, false), (n) => put('visible', n)));
  const subGrid = C.sub(false, C.toggle('Big first card', o.bigFirst !== false, (on) => put('bigFirst', on)));
  // Most viewed：GoatCounter 開放讀次數才排得出來，沒開就不顯示；正式網站的 Grid、Columns 也排不了
  const sortRow = C.seg('Sort', [['date', 'Newest'], ['views', 'Most viewed'], ['custom', 'Custom']], o.sort, (v) => put('sort', v));
  const viewsBtn = sortRow.querySelectorAll<HTMLElement>('[role="radio"]')[1];
  let canViews = false;
  canReadViews().then((ok) => { canViews = ok; sync(); });
  const subCustom = C.sub(o.sort === 'custom', customOrder(o.custom, secHalls(k), (ids) => put('custom', ids)));
  // Columns 是一個資料夾一欄：數字是每一欄各幾篇
  const countBox = h('div', {});
  let countFor = '';
  const drawCount = () => {
    const each = o.layout === 'strip' ? 'each' : '', use = inUse();
    // 現在真的有幾篇：設定比它多就顯示 All（不會寫 7 但只有 3 篇，按了也沒變）
    const have = Math.max(1, each ? Math.max(0, ...secHalls(k).map((x) => use.filter((p) => p.hall === x).length)) : use.length);
    if (countBox.firstChild && countFor === each + have) return;
    countFor = each + have;
    countBox.replaceChildren(C.stepper(photos ? 'Max albums' : 'Max posts', Math.min(Number(o.count) || 7, have), 1, have, each, (n) => {
      put('count', n >= have ? 50 : n); // All＝以後新的也會放進來
      secOf(k)?.querySelectorAll<HTMLElement & { _wheel?: { last: () => void } }>('[data-wheel]').forEach((w) => w.offsetParent && w._wheel?.last());
    }));
  };
  // Card shows 的 Cover photo：只有 Wheel 可以不放照片，其他 View 一定有照片 → 不列
  const cards = h('div', {});
  let cardsFor = '';
  const drawCards = () => {
    const w = o.layout === 'wheel' ? 'w' : '-';
    if (cardsFor === w) return;
    cardsFor = w;
    cards.replaceChildren(C.multi('Card shows', [...(w === 'w' ? [['cover', 'Cover photo'] as [string, string]] : []), ['showMeta', 'Category & date'], ['showSummary', 'Summary']], ['cover', 'showMeta', 'showSummary'].filter((f) => o[f] !== false), () => {}, (f, on) => put(f, on)));
  };
  const cornerRow = corners(L, { latest: 'latest', all: 'allart', photos: 'photos' }[k], theme);
  const videos = C.toggle('Autoplay videos', o.video !== false, (on) => put('video', on));
  const dirRow = !photos ? null : C.seg('Direction', [['up', 'Up'], ['down', 'Down'], ['left', 'Left'], ['right', 'Right']], o.dir || 'up', (v) => put('dir', v)); // 慢推的方向（src/push.ts）：只有 All photograph 有
  const subAuto = C.sub(true, ...toggleWith('Autoplay', o.auto === true, (on) => put('auto', on),
    C.slider('Speed', o.speed, { min: 1, max: 6, def: SECTIONS[k].speed, step: 0.5, unit: 's' }, (n) => put('speed', n, false), (n) => put('speed', n))), videos);
  // 目前的設定下沒有作用的先不顯示
  function sync() {
    const v = o.layout;
    C.reveal(subWheel, v === 'wheel' && !isPhone()); C.reveal(subGrid, v === 'grid'); C.reveal(subCustom, o.sort === 'custom');
    C.reveal(subAuto, photos || ['gallery', 'wheel', 'strip'].includes(v));
    viewsBtn.hidden = o.sort !== 'views' && !(canViews && !photos && !['grid', 'strip'].includes(v));
    videos.hidden = photos || v === 'strip' || !inUse().some((p) => p.vid); // 沒有放影片的文章：這個開關沒有作用
    cornerRow.hidden = v === 'wheel' && o.cover === false;
    drawCount(); drawCards();
  }
  sync();
  const title = (v: string) => applyText(`${d.path}#${k}.title`, v || name);
  return [
    photos ? null : D('Layout',
      pics('View', o.layout, [['gallery', 'Gallery', 'gallery'], ['columns', 'Staggered', 'columns'], ['wheel', 'Wheel', 'wheel'], ['grid', 'Grid', 'grid'], ['strip', 'Columns', 'strip']], (v) => put('layout', v)),
      subWheel, subGrid,
    ),
    D('Background', C.swatches('Color', String(o.bg || ''), (c) => put('bg', c), '', SECTIONS[k].bg || siteBg())),
    D('Content',
      C.textInput('Title', String(o.title), name, (v) => { title(v); set('title', v); }, '', title),
      sortRow, subCustom, countBox,
    ),
    D('Style', photos ? null : cards, cornerRow, dirRow, subAuto),
  ].filter(Boolean) as Node[];
}

// Footer
async function footerPanel(blk: HTMLElement, d: Doc): Promise<Node[]> {
  const theme = await load(FILES.theme);
  const L = lookIO(theme);
  const set = setter(d, 'Footer');
  const v = (k: string, def: any) => getField(d, k) ?? def;
  const put = (k: string, val: any, saveIt = true) => { d.json[k] = val; applyFooter(blk, d.json); if (saveIt) set(k, val); };
  // 沒有字、沒有連結時，它們的樣子設定沒有作用 → 不顯示
  const textStyle = D('Text', ...typeCtl(L, 'footText', false));
  const copyStyle = D('Copyright', ...typeCtl(L, 'copy', false));
  const advanced = C.page('look:footAdv', 'Advanced', null, textStyle, copyStyle);
  const styles = (text: boolean | null, copy: boolean | null) => { if (text !== null) textStyle.hidden = !text; if (copy !== null) copyStyle.hidden = !copy; advanced.hidden = textStyle.hidden && copyStyle.hidden; };
  styles(!!String(v('text', '')).trim(), v('showCopyright', true) !== false);
  const links = () => ((v('extraLinks', []) as any[]) || []).filter((x) => x?.url);
  const icons = C.sub(links().length > 0, C.toggle('Show as icons', v('icons', false) === true, (on) => put('icons', on)));
  const seeLinks = (list: string[]) => { const ls = list.map(parseLink); drawLinks(blk, ls); C.reveal(icons, ls.some((x) => x.url)); };
  const footLinks = () => blk.querySelector('.footer-links') || blk.querySelector('.footer-extra');
  const subDim = C.sub(!!v('image', ''), C.slider('Dim', v('dim', 0), { min: 0, max: 80, def: 0 }, (n) => put('dim', n, false), (n) => put('dim', n)));
  return [
    D('Layout',
      pics('Arrangement', v('layout', 'left'), [['left', 'Left', 'f-left'], ['center', 'Center', 'f-center'], ...(isPhone() && v('layout', 'left') !== 'split' ? [] : [['split', 'Split', 'f-split'] as [string, string, string]])], (x) => put('layout', x)),
      C.slider('Spacing', v('space', 100), { min: 50, max: 250, def: 100 }, (n) => put('space', n, false), (n) => put('space', n)),
      C.toggle('Divider', v('line', true) !== false, (on) => put('line', on)),
    ),
    D('Background',
      C.swatches('Color', v('color', ''), (c) => put('color', c), '', getComputedStyle(document.documentElement).getPropertyValue('--bg-alt').trim()),
      C.photo('Photo', v('image', '') ? (getComputedStyle(blk).backgroundImage.match(/url\("?(.*?)"?\)/)?.[1] ?? '') : '', photoPicker(d, 'image', 'Footer', (u) => { blk.style.backgroundImage = `url("${u}")`; blk.classList.add('has-img'); C.reveal(subDim, true); }),
        () => { set('image', ''); blk.style.backgroundImage = ''; blk.classList.remove('has-img'); C.reveal(subDim, false); }),
      subDim,
      C.slider('Opacity', L.get('foot.opacity') ?? 100, { min: 0, max: 100, def: 100 }, (n) => L.live('foot.opacity', n), (n) => L.set('foot.opacity', n)),
    ),
    D('Content',
      textRow('Text', d, 'text', true, (has) => styles(has, null)),
      C.list('Links', ((v('extraLinks', []) as any[]) || []).map((x) => `${x.label} ${x.url}`.trim()), 'Name + link, e.g. Instagram https://instagram.com/…',
        (list) => { seeLinks(list); set('extraLinks', list.map(parseLink)); }, (x) => parseLink(x).label || x, '', seeLinks, icons),
      ...toggleWith('Copyright', v('showCopyright', true) !== false, (on) => { put('showCopyright', on); styles(null, on); }, textField('Copyright text', d, 'copyright', `© ${CFG.siteTitle}`)),
    ),
    D('Style',
      C.slider('Size', v('size', 100), { min: 70, max: 160, def: 100 }, (n) => put('size', n, false), (n) => put('size', n)),
      C.swatches('Text color', v('textColor', ''), (c) => put('textColor', c), '', '', undefined, () => colorNow('.footer .copyright')),
      footLinks() ? C.swatches('Link color', v('linkColor', ''), (c) => put('linkColor', c), '', '', undefined, () => colorNow('.footer-links a, .footer-extra a')) : null,
      advanced,
    ),
  ];
}

// Folders → 每一個資料夾（dear diary、reviews 都一樣；about AME 是翻頁小書，只有 Show in 和 Name）
async function hallPanel(blk: HTMLElement, d: Doc): Promise<Node[]> {
  const [theme, labels, home] = await Promise.all([load(FILES.theme), load(FILES.labels), load(FILES.home)]);
  const L = lookIO(theme);
  const set = setter(d, '資料夾');
  const key = d.path.split('/').pop()!.replace(/\.json$/, '');
  const book = !!getField(d, 'book');
  // Show in：這個資料夾出現在哪裡（一個地方一顆，可以複選）
  const art = !book && !getField(d, 'album'); // 放文章的資料夾：可以放進 What's new!、All articles
  const strip = () => topicBlock(key); // 在 All articles 的那一塊
  const navOn = getField(d, 'nav') !== false;
  const places: [string, string][] = [['nav', 'Header'], ['onCover', 'Cover'], ...(art ? [['latest', "What's new!"], ['all', 'All articles']] as [string, string][] : []), ['footer', 'Footer']];
  const cur = { nav: navOn, onCover: (getField(d, 'onCover') ?? navOn) !== false, footer: getField(d, 'footer') !== false, latest: secHalls('latest').includes(key), all: !!strip()?.show } as Record<string, boolean>;
  const showIn = C.multi('Show in', places, places.map((p) => p[0]).filter((k) => cur[k]), () => {}, (k, on) => {
    if (k === 'nav') { set('nav', on); dispatchEvent(new CustomEvent('ame:hide', { detail: { file: d.path, off: !on } })); requestAnimationFrame(() => lookAt('menu')); }
    if (k === 'footer') { set('footer', on); dispatchEvent(new CustomEvent('ame:foot', { detail: { file: d.path, on } })); requestAnimationFrame(() => lookAt('.footer')); }
    if (k === 'onCover') {
      set('onCover', on);
      const me = CFG.hallInfo.find((x) => x.file === d.path);
      if (me) me.onCover = on;
      applyCoverNav();
      // 封面上文章資料夾合成一項（article）：別的資料夾還開著時，封面看起來不會變 → 直接說清楚
      const rest = me && !me.album && !me.book ? CFG.hallInfo.filter((x) => x !== me && !x.album && !x.book && x.onCover).map((x) => CFG.allHalls.find((k) => k.key === x.key)?.name || x.key) : [];
      seeHome(rest.length ? `Cover still shows “${CFG.groups.article}” because ${rest.join(', ')} is on it.` : on ? 'On the Cover now.' : 'Off the Cover now.');
    }
    if (k === 'latest') {
      const all = artHalls(), now = secHalls('latest'), next = on ? all.filter((x) => x === key || now.includes(x)) : now.filter((x) => x !== key);
      if (!next.length) { toast("What's new! needs at least one folder."); refresh(); return; }
      const v = next.length === all.length ? '' : next.length > 1 ? next : next[0]; // 全部都放＝空白（以後新的資料夾也會放進來）
      applySec('latest', { hall: v }); saveField(home.path, 'latest.hall', v, "What's new!");
      seeHome(on ? "In What's new! now." : "Out of What's new! now.");
    }
    if (k === 'all') {
      const st = strip();
      if (st) { st.show = on; showBlock(st.id, blockBase(st.id), on); dispatchEvent(new CustomEvent('ame:blocks', { detail: { id: st.id, show: on } })); }
      else if (on) CFG.blocks.push({ id: createBlock(key), type: 'posts', name: '', show: true, hall: key }); // 新的資料夾：第一次放進來
      applySec('all');
      seeHome(on ? 'In All articles now.' : 'Out of All articles now.');
    }
  }, (n) => `${n} place${n > 1 ? 's' : ''}`);
  let was = String(getField(d, 'name') || '');
  const name = textField('Name', d, 'name', 'e.g. dear diary', false, '', (v) => {
    document.querySelectorAll<HTMLElement>('[data-whall]').forEach((e) => { if (e.dataset.whall === was) e.dataset.whall = v; }); // 卡片上「資料夾 · 日期」也換
    was = v; applyDates();
  });
  if (book) return [D('', showIn), D('Content', name)];
  // 放在一起的一組：名稱、順序跟首頁的 What's new!、All articles 一樣（Title、Card shows、Corners、Autoplay、Speed）
  const list = (c: string, on: boolean) => document.querySelector('section.list')?.classList.toggle(c, on);
  const CLS: Record<string, string> = { showDate: 'no-date', showSummary: 'no-sum', showCount: 'no-count' };
  const cards = (opts: [string, string][]) => C.multi('Card shows', opts, opts.map((x) => x[0]).filter((f) => getField(d, f) !== false), () => {}, (f, on) => { set(f, on); list(CLS[f], !on); });
  type W = HTMLElement & { _wheel?: { refresh: () => void } };
  const wheel = (f: (w: W) => void) => document.querySelectorAll<W>('.hfx [data-wheel]').forEach((w) => { f(w); w._wheel?.refresh(); });
  const speed = (v: number) => wheel((w) => (w.dataset.speed = String(v)));
  const album = !!getField(d, 'album'); // 相冊集：Posts 那段換成相冊（沒有 Featured）
  // 沒有字：樣子的設定沒有作用 → 不顯示
  const styles = { en: typeGroup(L, 'hallSub', 'Subtitle'), intro: typeGroup(L, 'hallIntro', 'Intro') } as Record<string, HTMLElement>;
  for (const k of ['en', 'intro']) styles[k].hidden = !String(getField(d, k) || '').trim();
  const words = (label: string, field: string, multi = false) => textRow(label, d, field, multi, (has) => (styles[field].hidden = !has));
  const label = (k: string, def: string) => { const now = (v: string) => applyText(`${labels.path}#${k}`, v || def); return C.textInput('Title', String(getField(labels, k) || ''), def, (v) => { now(v); saveField(labels.path, k, v, '資料夾'); }, '', now); };
  return [
    D('', showIn),
    D('Background', C.swatches('Color', String(getField(d, 'bg') || ''), (c) => { applyPageBg(d.path, c); set('bg', c); }, '', baseBg(CFG.hallInfo.find((x) => x.file === d.path)) || siteBg())),
    D('Content',
      name,
      words('Subtitle', 'en'),
      words('Intro', 'intro', true),
    ),
    // 文章／相冊固定顯示（Ann 12/23：關掉整頁就沒有意義，所以沒有這個開關；不想給人看用 ⋯ › Hide）
    album ? D('Albums',
      ...at('section.list', label('allAlbums', 'All albums'), ...at('.aw', cards([['showDate', 'Date'], ['showCount', 'Photo count']]), corners(L, 'album', theme))),
    ) : D('Posts',
      ...at('[data-list]', cards([['showDate', 'Date'], ['showSummary', 'Summary']])),
      ...at('.hfwrap .hlab', C.switchPage('hall:featured', 'Featured', getField(d, 'showFeatured') !== false, (on) => { set('showFeatured', on); document.querySelector('[data-featured]')?.classList.toggle('ed-off', !on); },
        label('featured', 'Featured'),
        corners(L, 'featured', theme),
        ...toggleWith('Autoplay', getField(d, 'auto') !== false, (on) => { set('auto', on); wheel((w) => w.toggleAttribute('data-auto', on)); },
          C.slider('Speed', getField(d, 'speed') ?? 2.5, { min: 1, max: 6, def: 2.5, step: 0.5, unit: 's' }, speed, (n) => { speed(n); set('speed', n); })))),
      ...at('.hbar', C.page('hall:stories', 'All stories', null, label('allStories', 'All stories'), ...at('[data-list]', corners(L, 'stories', theme)))),
    ),
    D('Style',
      typeGroup(L, 'hallName', 'Name'),
      styles.en, styles.intro,
    ),
  ];
}

// General
async function generalPanel(): Promise<Node[]> {
  const [theme, siteDoc, labels] = await Promise.all([load(FILES.theme), load(FILES.site), load(FILES.labels)]);
  const t = theme.json;
  const setT = themeSetter(theme);
  const live = (k: string, v: any) => { setDeep(t, k, v); applyTheme(t); };
  const reading = CFG.posts.filter((p) => p.href?.includes('/posts/') && !p.draft);
  const page: Record<string, string | undefined> = { prev: reading[1]?.href, next: reading[1]?.href, allPosts: `${CFG.base}/posts/`, allPhotos: CFG.posts.find((p) => p.href?.includes('/album/'))?.href, notFound: `${CFG.base}/404.html`, notFoundText: `${CFG.base}/404.html` };
  // 空的資料夾：目前沒有的話，這兩句不會出現在網站上 → 不顯示
  const empty = CFG.hallInfo.find((x) => !x.book && !CFG.posts.some((p) => p.hall === x.key));
  page.emptyHall = page.backHome = empty && `${CFG.base}/hall/${empty.key}/`;
  const label = (k: string, name: string, def: string) => {
    if (!page[k]) return null;
    const key = `${labels.path}#${k}`, now = (v: string) => applyText(key, v || def);
    return seeOn(k, `[data-ed="${key}"]`, page[k], C.textInput(name, String(getField(labels, k) || ''), def, (v) => { now(v); saveField(labels.path, k, v, 'General'); }, '', now));
  };
  const icon = (u: string) => document.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="apple-touch-icon"]').forEach((l) => (l.href = u));
  const gc = String(getField(siteDoc, 'goatcounter') || '');
  const stats = h('div', {}, gc ? C.linkRow('View stats ↗', `https://${gc}.goatcounter.com/`) : null);
  return [
    D('Site info',
      C.textInput('Description', String(getField(siteDoc, 'intro') || ''), 'One line about this site', (v) => saveField(siteDoc.path, 'intro', v, '網站簡介')),
      C.photo('Favicon', getField(siteDoc, 'favicon') ? (document.querySelector('link[rel=icon]') as HTMLLinkElement)?.href : '', photoPicker(siteDoc, 'favicon', 'Favicon', icon),
        getField(siteDoc, 'favicon') ? () => { saveField(siteDoc.path, 'favicon', '', 'Favicon'); icon(`${CFG.base}/favicon.svg`); } : null),
      C.textInput('GoatCounter code', gc, 'e.g. ame-museum', (v) => {
        const code = v.toLowerCase().replace(/^https?:\/\//, '').replace(/\.goatcounter\.com.*$/, '').replace(/[^a-z0-9-]/g, '');
        saveField(siteDoc.path, 'goatcounter', code, 'Views');
        stats.replaceChildren(...(code ? [C.linkRow('View stats ↗', `https://${code}.goatcounter.com/`)] : []));
      }),
      stats,
    ),
    D('Theme',
      ...colorTab(theme),
      ...fontTab(theme),
      seeOn('radius', 'main img', CFG.base + '/', C.slider('Photo corners', t.radius, 'radius', (n) => live('radius', n), (n) => setT('radius', n))),
      seeOn('photoColor', 'main img', CFG.base + '/', C.slider('Photo tone', t.photoColor, 'photoColor', (n) => live('photoColor', n), (n) => setT('photoColor', n))),
      C.toggle('Preview', t.preview !== false, (on) => setT('preview', on)),
      isPhone() ? null : C.toggle('Smooth scroll', t.smooth !== false, (on) => { setT('smooth', on); dispatchEvent(new CustomEvent('ame:smooth', { detail: on })); if (document.querySelector('.hero[data-blk]')) toast('Home scrolls one section at a time. This applies to folder and article pages.', 5000); }),
    ),
    D('Date & text',
      seeOn('dateFormat', '[data-when]:not([data-when=""])', `${CFG.base}/posts/`, C.choice('Date format', [['zh', '2026 年 12 月 9 日'], ['dot', '2026.12.09'], ['en', 'Dec 9, 2026']], getField(labels, 'dateFormat') || 'zh', (v) => { applyDates(v); saveField(labels.path, 'dateFormat', v, 'Date format'); })),
      C.page('general:text', 'Interface text', null,
        label('prev', 'Previous', 'Previous'),
        label('next', 'Next', 'Next'),
        label('allPosts', 'All articles page', 'All articles'),
        label('allPhotos', 'Album page', 'All photos'),
        label('emptyHall', 'Empty folder', 'Nothing here yet.'),
        label('backHome', 'Back to Home', 'Home'),
        label('notFound', '404 title', 'page not found,'),
        label('notFoundText', '404 text', 'except this one')),
    ),
    D('Account',
      h('button.ed-row.ed-logout2', { type: 'button', onclick: () => { token.clear(); close(); toast('Logged out on this device'); } }, 'Log out'),
    ),
  ];
}

// What's new! 四種 View 的小圖：深色＝標題、淺色＝照片；[左, 上, 寬, 高]
const VIEW_PIC: Record<string, { title: number[]; photos: number[][] }> = {
  gallery: { title: [12, 5, 64, 8], photos: [[12, 18, 46, 25], [62, 18, 14, 25]] }, // 大標題＋一張大的，露出下一張
  columns: { title: [], photos: [[12, 5, 19, 20], [12, 28, 19, 15], [34.5, 13, 19, 17], [34.5, 33, 19, 10], [57, 5, 19, 24], [57, 32, 19, 11]] }, // 三欄高高低低
  wheel: { title: [12, 6, 26, 5], photos: [[12, 17, 19, 24], [34.5, 17, 19, 24], [57, 17, 19, 24]] }, // 一排一樣大
  strip: { title: [12, 5, 40, 6], photos: [[12, 16, 30, 13], [12, 32, 30, 13], [46, 16, 30, 13], [46, 32, 30, 13]] }, // 一個資料夾一欄
  grid: { title: [], photos: [[12, 5, 64, 20], [12, 28, 30.5, 15], [45.5, 28, 30.5, 15]] }, // 第一張大的＋兩個一排
};
function viewPic(k: string) {
  const el = h('span.ed-sk.view', {}), r = ([x, y, w, t]: number[], c: string) => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${t}" rx="1.5"/>`, d = VIEW_PIC[k];
  el.innerHTML = `<svg viewBox="0 0 88 48" aria-hidden="true">${d.title.length ? r(d.title, 't') : ''}${d.photos.map((p) => r(p, 'p')).join('')}</svg>`;
  return el;
}

// 圖卡選一個（每個選項畫成小圖）
function pics(label: string, value: string, opts: [string, string, string][], change: (v: string) => void, hint = '') {
  const box = h('div.ed-lays', { role: 'radiogroup', 'aria-label': label });
  for (const [v, n, pic] of opts) {
    const b = h('button', { role: 'radio', 'aria-checked': String(value === v) }, VIEW_PIC[pic] ? viewPic(pic) : h('span.ed-sk', { 'data-pic': pic }), h('small', {}, n));
    b.addEventListener('click', () => { box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b))); change(v); });
    box.append(b);
  }
  return C.row(label, box, hint, true);
}

// Footer 的 Links：網站上馬上換（跟正式網站同一種寫法）
function drawLinks(foot: HTMLElement, links: { label: string; url: string }[]) {
  const ok = links.filter((x) => x.url);
  let ul = foot.querySelector<HTMLElement>('.footer-extra');
  if (!ok.length) { ul?.remove(); return; }
  if (!ul) { ul = h('ul.footer-extra'); foot.querySelector('.footer-side')?.append(ul); }
  ul.replaceChildren(...ok.map((x) => { const a = h('a', { href: x.url, target: '_blank', rel: 'noopener', 'aria-label': x.label || x.url }); a.innerHTML = socialSvg(x.url); a.append(h('span.lbl', {}, x.label || x.url)); return h('li', {}, a); }));
  // 網站的樣式只認同一個元件的標記：照 Footer 自己的標記加上去
  const cid = [...foot.attributes].find((a) => a.name.startsWith('data-astro-cid'))?.name;
  if (cid) [ul, ...ul.querySelectorAll('*')].forEach((e) => e.setAttribute(cid, ''));
}
// 「Instagram https://…」→ { label, url }
function parseLink(v: string) {
  const m = v.match(/(https?:\/\/\S+|mailto:\S+)/);
  const url = m ? m[1] : '';
  const label = v.replace(url, '').trim() || url.replace(/^https?:\/\/(www\.)?/, '');
  return { label, url };
}
