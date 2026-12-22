// ===== 設定抽屜：後台側欄點一列，這一項的設定從右邊（iPhone 從下面）滑出；網站露在旁邊，改了馬上看得到 =====
// 種類（data-blk）：site 設計、hero 首頁封面、
// 首頁區塊 posts 文章區（What's new! 和每個資料夾的那一區；data-base＝設定存在 home.json 哪裡）、
// hall 頁面、post 文章、page 舊式頁面、footer 頁尾
// 網站本身不放任何後台按鈕：所有入口都在左邊的後台側欄（side.ts）
import { CFG } from './config';
import { openCompose } from './compose';
import { h, requireLogin, toast } from './ui';
import { socialSvg } from '../social';
import { load, save, saveField, getField, flush, type Doc } from './store';
import { uploadImage, uploadAudio, uploadVideo, stamp } from './files';
import { applyTheme, applyText, showImage, applyHero, applyFooter, applyLook } from './live';
import { sortable } from './drag';
import { token } from './gh';
import { undoToast } from './gesture';
import * as C from './controls';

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
export function createBlock(type: 'topic', hall: string): string {
  const have = CFG.blocks.map((b) => b.id);
  const id = have.includes(`s-${hall}`) ? `s-${hall}-${stamp().slice(-4)}` : `s-${hall}`;
  save({ kind: 'edit', path: FILES.home, fn: (d) => {
    const bl = ensureBlocks(d.json).filter((b) => b.id !== id);
    d.json.blocks = [...bl, { id, type: 'posts', hall, show: true }];
  } }, '新增首頁區塊');
  return id;
}
// 某一頁在首頁有沒有自己的一區（頁面設定的「首頁分區」開關用）
export const topicBlock = (key: string) => CFG.blocks.find((b) => b.type === 'posts' && b.id !== 'latest' && b.hall === key) ?? null;

// 抽屜的標題
const TITLE: Record<string, string> = { hero: 'Cover', posts: "What's new!", hall: 'Folder', post: 'Post', page: 'Folder', footer: 'Footer', head: 'Header', general: 'General', allart: 'All articles' };
const FIXED_NAME = ['hero', 'footer', 'head', 'general', 'allart']; // 這幾個一律用 Studio 的名稱
const titleOf = (blk: HTMLElement) => (FIXED_NAME.includes(blk.dataset.blk!) ? TITLE[blk.dataset.blk!] : blk.dataset.name) || TITLE[blk.dataset.blk!] || 'Studio';

// 打開設定：寬螢幕從右邊滑出、窄螢幕從下面升起一半；網站露在旁邊／上面，改了馬上看得到
// 按 ✕、按 Esc 關；窄螢幕把上面的小橫條往上拉＝放大、往下拉＝縮小或關掉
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
      h('button.ed-back', { type: 'button', onclick: () => { close(); dispatchEvent(new Event('ame:side')); } }, '‹ Studio'),
      h('b', {}, titleOf(blk)),
      hrefOf(blk) ? h('a.ed-openlink', { href: hrefOf(blk) }, 'Open ↗') : h('span')),
    body,
  );
  document.body.append(panel);
  document.documentElement.classList.add('ed-drawer-open');
  swipeToClose(grab, panel);
  open = { blk, panel };
  targetOf(blk)?.classList.add('ed-target'); // 網站上對應的那一區出現藍框
  told();
  // 網站捲到這一塊（沒有自己一塊的，例如 All articles：捲到藍框那一區），看得到改的地方
  const at = blk.isConnected && !blk.hidden && blk.offsetParent ? blk : targetOf(blk);
  if (at && at.offsetParent && getComputedStyle(at).position !== 'fixed') at.scrollIntoView({ behavior: 'smooth', block: 'start' });
  try {
    const kids = await build(blk);
    if (open?.panel !== panel) return;
    body.replaceChildren(...kids);
  } catch {
    body.replaceChildren(h('p.ed-loading', {}, 'Could not load. Check the connection and tap again.'));
  }
}

// 這一項在網站上的哪一區（藍框）、在哪一頁（Open ↗）
function targetOf(blk: HTMLElement): HTMLElement | null {
  const b = blk.dataset.blk;
  if (b === 'head') return document.querySelector('.nav');
  if (b === 'allart') return document.querySelector('.section.allart');
  if (b === 'hall') return document.querySelector('[data-head]');
  if (b === 'hero' || b === 'footer' || b === 'posts') return blk.isConnected ? blk : null;
  return null;
}
function hrefOf(blk: HTMLElement): string {
  const b = blk.dataset.blk;
  if (b === 'hero' || b === 'posts' || b === 'allart') return CFG.base + '/';
  if (b === 'hall') return `${CFG.base}/hall/${(blk.dataset.file || '').split('/').pop()!.replace(/\.json$/, '')}/`;
  if (b === 'post') return CFG.posts.find((p) => p.file === blk.dataset.file)?.href || '';
  return '';
}
export function close() {
  if (!open) return;
  document.querySelectorAll('.ed-target').forEach((x) => x.classList.remove('ed-target'));
  open.panel.remove();
  open = null;
  document.documentElement.classList.remove('ed-drawer-open');
  onClose.splice(0).forEach((f) => f());
  told();
}
const onClose: (() => void)[] = []; // 關抽屜時要做的事（例如顏色預覽回到平常）
addEventListener('keydown', (e) => { if (e.key === 'Escape' && open && !(e.target as HTMLElement).closest?.('input,[contenteditable]')) close(); });

// 窄螢幕：小橫條往上拉＝放大到整頁、往下拉＝縮回一半；已經是一半再往下拉＝關掉；點一下＝放大／縮回
function swipeToClose(grab: HTMLElement, panel: HTMLElement) {
  let y0 = 0;
  grab.addEventListener('pointerdown', (e) => { y0 = e.clientY; grab.setPointerCapture(e.pointerId); });
  grab.addEventListener('pointermove', (e) => { if (y0 && e.clientY > y0 && !panel.classList.contains('tall')) panel.style.transform = `translateY(${e.clientY - y0}px)`; });
  grab.addEventListener('pointerup', (e) => {
    const d = e.clientY - y0;
    y0 = 0;
    panel.style.transform = '';
    if (Math.abs(d) < 8) panel.classList.toggle('tall');
    else if (d < 0) panel.classList.add('tall');
    else if (panel.classList.contains('tall')) panel.classList.remove('tall');
    else if (d > 80) close();
  });
}

// 打開同一個東西的另一區（頁尾內容 ↔ 頁尾樣式）
export function openPart(blk: HTMLElement, part: string, name: string) {
  if (open?.blk === blk && blk.dataset.part !== part) close();
  blk.dataset.part = part;
  blk.dataset.name = name;
  show(blk);
}

// ---- 各區塊的內容 ----
async function build(blk: HTMLElement): Promise<Node[]> {
  const file = blk.dataset.file || '';
  switch (blk.dataset.blk) {
    case 'hero': return coverPanel(blk, await load(FILES.home));
    case 'posts': return blk.dataset.sec === 'latest' ? latestPanel(blk, await load(FILES.home), await load(FILES.theme)) : postsSec(blk, await load(FILES.home));
    case 'hall': return hallPanel(blk, await load(file));
    case 'post': return post(blk, await load(file));
    case 'page': return page(await load(file));
    case 'footer': return footerPanel(blk, await load(FILES.footer));
    case 'head': return headPanel();
    case 'general': return generalPanel();
    case 'allart': return allArtPanel(await load(FILES.home), await load(FILES.theme));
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
function textField(label: string, d: Doc, field: string, placeholder = '', multi = false, hint = '') {
  const change = (v: string) => {
    const was = !!String(getField(d, field) ?? '').trim();
    saveField(d.path, field, v, label); applyText(`${d.path}#${field}`, v);
    if (was !== !!v.trim() && open) rebuild(open.blk); // 有字才有 Show：空↔有字時重畫
  };
  const v = String(getField(d, field) ?? '');
  return multi ? C.textArea(label, v, placeholder, change, hint) : C.textInput(label, v, placeholder, change, hint);
}

// ---- 首頁區塊共用：這一區的設定存在哪（base），存一個欄位、讀一個欄位、刪除這一區 ----
function blockIO(blk: HTMLElement, d: Doc, label: string) {
  const base = blk.dataset.base || blk.dataset.sec || '';
  const get = (k: string, def: any) => getField(d, `${base}.${k}`) ?? def;
  const set = (k: string, v: any) => saveField(d.path, `${base}.${k}`, v, label);
  const show = () => C.toggle('Show', get('show', true) !== false, (on) => { showBlock(blk.dataset.sec!, base, on); dispatchEvent(new CustomEvent('ame:blocks', { detail: { id: blk.dataset.sec, show: on } })); });
  const del = h('button.ed-danger', { onclick: () => removeBlock(blk.dataset.sec!, titleOf(blk), (gone) => dispatchEvent(new CustomEvent('ame:blocks', { detail: { id: blk.dataset.sec, gone } }))) }, 'Delete section');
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
      C.chips('View', [['gallery', 'Gallery'], ['columns', 'Staggered'], ...(topic ? [['strip', 'All articles'] as [string, string]] : []), ['wheel', 'Wheel'], ['grid', 'Grid']], layout, (v) => { set('layout', v); later(); rebuild(blk); }),
      layout === 'gallery' ? C.toggle('Photo behind title', get('titlePhoto', true) !== false, (on) => { set('titlePhoto', on); blk.querySelector('.gal')?.classList.toggle('nopic', !on); }) : null,
      layout === 'wheel' ? C.slider('Cards per view', get('visible', 3), { min: 1, max: 7, def: 3, step: 1, unit: '' }, (n) => wset('visible', n, false), (n) => wset('visible', n)) : null,
      layout === 'grid' ? C.toggle('Big first card', get('bigFirst', true) !== false, (on) => { set('bigFirst', on); blk.classList.toggle('flat', !on); }) : null,
    ),
    D('Content',
      topic ? C.row('Title', h('span.ed-file', {}, hallName || 'Untitled')) : C.textInput('Title', String(get('title', '')), BLOCK_NAMES.posts, (v) => { set('title', v); applyText(`${d.path}#${blockBase(blk.dataset.sec!)}.title`, v); }),
      topic ? null : C.chips('Folder', [['', 'All'], ...CFG.allHalls.map((x) => [x.key, x.name || 'Untitled'] as [string, string])], hall, (v) => { set('hall', v); later(); }),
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
  const posts = CFG.posts.filter((p) => !hs.length || hs.includes(p.hall));
  const at = (id: string) => { const i = [saved ?? []].flat().indexOf(id); return i < 0 ? 9999 : i; };
  const ul = h('div.ed-list');
  [...posts].sort((a, b) => at(a.id) - at(b.id)).forEach((p) => ul.append(h('div.ed-item', { 'data-v': p.id }, h('span.ed-item-hdl', { 'aria-hidden': 'true' }, '≡'), h('span.ed-item-t', {}, p.title || 'Untitled'))));
  sortable(ul, '.ed-item', '.ed-item', () => change([...ul.children].map((x) => (x as HTMLElement).dataset.v!)));
  return C.row('Order', ul, '', true);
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
function photosRow(d: Doc) {
  return C.row('Photos', h('div.ed-photo', {}, h('button.ed-btn.sec.small', { onclick: () => openCompose({ file: d.path }, () => setTimeout(() => location.reload(), 1500)).then((ok) => { if (!ok) toast('This post has text between photos. Edit it on the page'); }) }, 'Edit photos')));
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
    textField('Title', d, 'title'),
    textField('Summary', d, 'summary', 'One line about this album'),
    photosRow(d), // 照片（含 Cover＝第一張）只在發文畫面改：唯一的上傳入口
    C.toggle('Hidden', getField(d, 'draft') === true, (on) => { set('draft', on); markOff(blk, on, 'Hidden'); }),
    C.dateInput('Date', date ? String(date).slice(0, 10) : '', (v) => set('date', v)),
    C.danger('Delete album', async () => {
      save({ kind: 'removeDir', dir: d.path.replace(/\/index\.md$/, '') }, '刪除相冊');
      await flush();
      location.href = `${CFG.base}/hall/${cur}/`;
    }),
  ];
  return [
    textField('Title', d, 'title'),
    textField('Summary', d, 'summary', 'One line about this post'),
    blk.querySelector('.plabel') || !getField(d, 'cover') && !blk.querySelector('.post-body img') ? photosRow(d) : coverRow(d, '文章封面'), // 用發文畫面發的文章：照片都在發文畫面改
    C.toggle('Hidden', getField(d, 'draft') === true, (on) => { set('draft', on); markOff(blk, on, 'Hidden'); }),
    C.toggle('Featured', getField(d, 'featured') === true, (on) => set('featured', on)),
    C.dateInput('Date', date ? String(date).slice(0, 10) : '', (v) => set('date', v)),
    C.chips('Folder', CFG.allHalls.map((x) => [x.file, x.name || 'Untitled']), CFG.allHalls.find((x) => hallOf(x.file) === cur)?.file || '', (v) => set('hall', v)),
    C.list('Videos', videos, 'Paste a YouTube or Vimeo link', (v) => set('video', v), (v) => v.replace(/^https?:\/\/(www\.)?/, '').replace(/^\/uploads\//, '🎬 ')),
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
    C.danger('Delete post', async () => {
      save({ kind: 'removeDir', dir: d.path.replace(/\/index\.md$/, '') }, '刪除文章');
      await flush();
      location.href = CFG.base + '/posts/';
    }),
  ];
}

// 分頁
function page(d: Doc): Node[] {
  return [
    textField('Name', d, 'title'),
    coverRow(d, '封面'),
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
    C.group('general:palette', 'Palette', ...PARTS.map(([k, n, part]) =>
      C.swatches(n, t?.dark?.[k] || '', (c) => { setT(`dark.${k}`, c); applyTheme(t); }, '', CFG.colorBase[k], () => flash(part)))),
    C.swatches('Post background', t.postBg || '', (c) => { setT('postBg', c); document.querySelector<HTMLElement>('.post-page')?.style.setProperty('--post-bg', c || '#F7F3EC'); }, '', '#F7F3EC'),
  ];
}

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
  return [fontCards('Heading font', opts, t.titleFont || 'system', (v) => setT('titleFont', v)), fontCards('Body font', opts, t.bodyFont || 'system', (v) => setT('bodyFont', v))];
}
// 字型：一排可以左右滑的字卡，每張用那個字型寫「Aa」（Default＝跟 General 一樣）
function fontCards(label: string, opts: [string, string][], value: string, change: (v: string) => void) {
  loadAllFonts();
  const box = h('div.ed-fontcards', { role: 'radiogroup', 'aria-label': label });
  for (const [v, n] of opts) {
    const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(value === v) },
      h('span', { style: v ? `font-family:${CFG.fonts[v]?.css}` : '' }, 'Aa'), h('small', {}, n));
    b.addEventListener('click', () => { box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b))); change(v); });
    box.append(b);
  }
  requestAnimationFrame(() => { const on = box.querySelector<HTMLElement>('[aria-checked="true"]'); if (on) box.scrollLeft = on.offsetLeft - 16; });
  return C.row(label, box, '', true);
}
function loadAllFonts() {
  if (document.getElementById('ed-allfonts')) return;
  const fams = Object.values(CFG.fonts).map((f) => f.name).filter(Boolean);
  document.head.append(h('link', { id: 'ed-allfonts', rel: 'stylesheet', href: `https://fonts.googleapis.com/css2?${fams.map((f) => `family=${f.replace(/ /g, '+')}${f === 'Huninn' ? '' : ':wght@400;700'}`).join('&')}&display=swap` }));
}

// 側欄改了某個東西的顯示：開著的設定跟著更新
export const refresh = () => { if (open) rebuild(open.blk); };

// 小工具
function markOff(el: HTMLElement, off: boolean, tag: string) {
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
  if (open?.panel === panel) panel.querySelector('.ed-dbody')!.replaceChildren(...nodes);
}

// ===== Studio 面板（Ann 12/22 新排版）：每一區固定照 Layout → Background → Content → Style 四個抽屜排，沒有的省略 =====
// 條件選項收在觸發它的那一列底下（沒選就不出現），開關、換選項時在原位展開／收起，不重畫整個面板
const D = C.drawer;
// theme.json 的 look：各區的 Font、Size、Color、Corners、Header／Footer 的底色
function lookIO(theme: Doc) {
  const get = (k: string) => getField(theme, `look.${k}`);
  const live = (k: string, v: any) => { setDeep(theme.json, `look.${k}`, v); applyLook(theme.json.look || {}); };
  const set = (k: string, v: any) => { live(k, v); saveField(theme.path, `look.${k}`, v, 'Studio 外觀'); };
  return { get, live, set };
}
type LookIO = ReturnType<typeof lookIO>;
const FONT_NAMES: Record<string, string> = { system: 'System', 'noto-sans': 'Noto Sans TC', 'noto-serif': 'Noto Serif TC', wenkai: 'LXGW WenKai', huninn: 'Huninn', outfit: 'Outfit', sora: 'Sora', archivo: 'Archivo', 'plus-jakarta': 'Plus Jakarta Sans' };
const FONT_OPTS: [string, string][] = [['', 'Default'], ...Object.entries(FONT_NAMES)];
// Font、Size、Color 三個細項（同一種設定在哪裡都長一樣）
function typeCtl(L: LookIO, key: string, font = true): Node[] {
  return [
    font ? fontCards('Font', FONT_OPTS, String(L.get(`${key}.font`) || ''), (v) => L.set(`${key}.font`, v)) : null,
    C.slider('Size', L.get(`${key}.size`) ?? 100, { min: 50, max: 200, def: 100 }, (n) => L.live(`${key}.size`, n), (n) => L.set(`${key}.size`, n)),
    C.swatches('Color', String(L.get(`${key}.color`) || ''), (c) => L.set(`${key}.color`, c)),
  ].filter(Boolean) as Node[];
}
// Style 抽屜裡的一個小組（可收合）
const typeGroup = (L: LookIO, key: string, title: string, font = true) => C.group(`look:${key}`, title, ...typeCtl(L, key, font));
const corners = (L: LookIO, key: string, label = 'Corners') =>
  C.slider(label, L.get(`corners.${key}`) ?? '', 'radius', (n) => L.live(`corners.${key}`, n), (n) => L.set(`corners.${key}`, n));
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
  const label = (k: string, name: string, def: string) => C.textInput(name, String(getField(labels, k) || ''), def, (v) => { saveField(labels.path, k, v, 'Header'); applyText(`${labels.path}#${k}`, v); });
  const lay = () => (t.navLayout === 'menu' ? 'split' : t.navLayout || 'split');
  const subSplit = C.sub(lay() === 'split', C.seg('Menu position', [['start', 'Next to name'], ['center', 'Center'], ['end', 'Right']], t.navAlign || 'end', (v) => setT('navAlign', v)));
  const subGap = C.sub(lay() !== 'logo', C.slider('Menu spacing', t.navGap, 'navGap', (n) => { setDeep(t, 'navGap', n); applyTheme(t); }, (n) => setT('navGap', n)));
  return [
    D('Layout',
      pics('Arrangement', lay(), [['split', 'Split', 'split'], ['center', 'Centered', 'center'], ['logo', 'Logo only', 'logo']], (v) => { setT('navLayout', v); C.reveal(subSplit, v === 'split'); C.reveal(subGap, v !== 'logo'); }),
      subSplit, subGap,
      C.slider('Height', L.get('head.height') ?? 100, { min: 70, max: 160, def: 100 }, (n) => L.live('head.height', n), (n) => L.set('head.height', n)),
      C.toggle('Fade in', t.navClear === true || t.navBg === 'clear', (on) => { if (t.navBg === 'clear') setT('navBg', 'blur'); setT('navClear', on); }),
    ),
    D('Background',
      C.swatches('Color', String(L.get('head.bg') || ''), (c) => L.set('head.bg', c)),
      C.slider('Opacity', L.get('head.opacity') ?? 90, { min: 0, max: 100, def: 90 }, (n) => L.live('head.opacity', n), (n) => L.set('head.opacity', n)),
      C.toggle('Blur', t.navBg !== 'solid', (on) => setT('navBg', on ? 'blur' : 'solid')),
    ),
    D('Content',
      C.textInput('Site name', String(getField(siteDoc, 'title') || ''), 'AME museum', (v) => { saveField(siteDoc.path, 'title', v, 'Site name'); applyText(`${siteDoc.path}#title`, v); }),
      C.toggle('Logo', t.logo !== false, (on) => {
        setT('logo', on);
        const name = String(getField(siteDoc, 'title') || 'AME museum').trim(), art = on && name === 'AME museum';
        document.documentElement.classList.toggle('logo-art', art);
        dispatchEvent(new Event('ame:remeasure'));
      }),
      ...toggleWith('Search', t.search !== false, (on) => setT('search', on),
        label('search', 'Placeholder', 'Search'),
        label('quickLinks', 'Quick links title', 'Quick links'),
        label('noResults', 'No results text', 'No results')),
      // 分組的名字（Header、Footer、iPhone 側欄一起改）：article＝放文章的資料夾，photo＝相冊集
      ...(['navArticle', 'navPhoto'] as const).map((k) => C.textInput(k === 'navArticle' ? 'Articles group' : 'Photos group', String(getField(labels, k) || ''), k === 'navArticle' ? 'article' : 'photo', (v) => {
        saveField(labels.path, k, v, 'Header');
        document.querySelectorAll<HTMLElement>(`[data-group="${k === 'navArticle' ? 'article' : 'photo'}"]`).forEach((a) => (a.textContent = v || (k === 'navArticle' ? 'article' : 'photo')));
      })),
    ),
    D('Style',
      typeGroup(L, 'name', 'Site name'),
      typeGroup(L, 'links', 'Menu'),
      typeGroup(L, 'search', 'Search'),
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
    C.photo('Photo', imgSrc(img), photoPicker(d, 'hero.image', 'Cover', (u) => img && showImage(img, u)), v('image', '') ? () => set('hero.image', '') : null),
    C.slider('Dim', v('dim', 25), { min: 0, max: 80, def: 25 }, (n) => put('dim', n, false), (n) => put('dim', n)));
  const subColor = C.sub(style === 'color', C.swatches('Color', v('color', ''), (c) => put('color', c), '', '#1d1d1f'));
  const rest = h('div', {},
    D('Layout',
      C.seg('Title layout', [['c', 'Left large'], ['center', 'Centered']], lay, (x) => { put('layout', x); C.reveal(subCenter, x !== 'c'); C.reveal(subSize, x !== 'c'); dispatchEvent(new Event('resize')); }),
      subCenter,
      C.toggle('Menu', v('about', true) !== false, (on) => { put('about', on); blk.querySelector('.cover-nav')?.classList.toggle('ed-off', !on); dispatchEvent(new Event('resize')); }),
    ),
    D('Background',
      C.seg('Type', [['image', 'Photo'], ['color', 'Color'], ['mist', 'Mist']], style, (s) => { put('style', s); C.reveal(subPhoto, s === 'image'); C.reveal(subColor, s === 'color'); }),
      subPhoto, subColor,
    ),
    D('Content', textField('Subtitle', d, 'hero.subtitle')),
    D('Style',
      subSize,
      C.swatches('Title color', v('textColor', ''), (c) => put('textColor', c), '', '#ffffff'),
    ),
  );
  rest.hidden = v('show', true) === false;
  return [
    D('', C.toggle('Show cover', !rest.hidden, (on) => { put('show', on); rest.hidden = !on; if (on) { rest.classList.remove('ed-grow'); void rest.offsetWidth; rest.classList.add('ed-grow'); } })),
    rest,
  ];
}

// Home → Inside → What's new!
function latestPanel(blk: HTMLElement, d: Doc, theme: Doc): Node[] {
  const { get, set } = blockIO(blk, d, "What's new!");
  const L = lookIO(theme);
  const wheel = blk.querySelector<HTMLElement & { _wheel?: { refresh: () => void } }>('[data-wheel]');
  const wset = (k: string, v: any, saveIt = true) => {
    if (wheel) {
      if (typeof v === 'boolean') { if (k === 'auto') wheel.toggleAttribute('data-auto', v); }
      else wheel.dataset[k] = String(v);
      if (k === 'cover') wheel.classList.toggle('nocover', !v);
      wheel._wheel?.refresh();
    }
    if (saveIt) set(k, v);
  };
  const sort = get('sort', 'date');
  const layout = get('layout', 'wheel');
  const hasGc = !!CFG.goatcounter;
  const later = () => toast('Updates in about a minute');
  // Folders：複選；沒選＝全部；選一個存字、選幾個存陣列
  const halls = [get('hall', '') ?? []].flat().filter(Boolean).map(String);
  const subGallery = C.sub(layout === 'gallery', C.toggle('Photo behind title', get('titlePhoto', true) !== false, (on) => { set('titlePhoto', on); blk.querySelector('.gal')?.classList.toggle('nopic', !on); }));
  const subWheel = C.sub(layout === 'wheel', C.slider('Cards per view', get('visible', 3), { min: 1, max: 7, def: 3, step: 1, unit: '' }, (n) => wset('visible', n, false), (n) => wset('visible', n)));
  const subGrid = C.sub(layout === 'grid', C.toggle('Big first card', get('bigFirst', true) !== false, (on) => { set('bigFirst', on); blk.classList.toggle('flat', !on); }));
  const subCustom = C.sub(sort === 'custom', customOrder(get('custom', []), halls, (ids) => set('custom', ids)));
  const autoKids = toggleWith('Autoplay', get('auto', false) === true, (on) => wset('auto', on),
    C.slider('Speed', get('speed', 2.5), { min: 1, max: 6, def: 2.5, step: 0.5, unit: 's' }, (n) => wset('speed', n, false), (n) => wset('speed', n)),
    C.toggle('Autoplay videos', get('video', true) !== false, (on) => { wheel?.classList.toggle('novideo', !on); wset('video', on); }));
  const subAuto = C.sub(layout === 'gallery' || layout === 'wheel', ...autoKids);
  subAuto.classList.add('flat'); // 這一組不再往內縮（Autoplay 跟 Corners 同一層）
  return [
    D('Layout',
      pics('View', layout, [['gallery', 'Gallery', 'gallery'], ['columns', 'Staggered', 'columns'], ['wheel', 'Wheel', 'wheel'], ['grid', 'Grid', 'grid']], (v) => {
        set('layout', v); later();
        C.reveal(subGallery, v === 'gallery'); C.reveal(subWheel, v === 'wheel'); C.reveal(subGrid, v === 'grid'); C.reveal(subAuto, v === 'gallery' || v === 'wheel');
      }),
      subGallery, subWheel, subGrid,
    ),
    D('Content',
      C.textInput('Title', String(get('title', '')), BLOCK_NAMES.posts, (v) => { set('title', v); applyText(`${d.path}#${blockBase(blk.dataset.sec!)}.title`, v); }),
      C.multi('Folders', CFG.allHalls.map((x) => [x.key, x.name || 'Untitled'] as [string, string]), halls, (vs) => { set('hall', vs.length > 1 ? vs : vs[0] || ''); later(); }),
      C.seg('Sort', [['date', 'Newest'], ...(hasGc || sort === 'views' ? [['views', 'Most viewed'] as [string, string]] : []), ['custom', 'Custom']], sort, (v) => { set('sort', v); C.reveal(subCustom, v === 'custom'); later(); }),
      subCustom,
      C.stepper('Max posts', Number(get('count', 7)) || 7, 1, 50, '', (n) => { set('count', n); later(); }),
    ),
    D('Style',
      C.multi('Card shows', [['cover', 'Cover photo'], ['showMeta', 'Category & date'], ['showSummary', 'Summary']], ['cover', 'showMeta', 'showSummary'].filter((k) => get(k, true) !== false), () => {}, (k, on) => {
        if (k === 'cover') wset('cover', on);
        else { set(k, on); blk.classList.toggle(k === 'showMeta' ? 'no-meta' : 'no-sum', !on); }
      }),
      corners(L, 'latest'),
      subAuto,
    ),
  ];
}

// Home → Inside → All articles（哪些資料夾放進來：在每個資料夾的 Show in）
function allArtPanel(d: Doc, theme: Doc): Node[] {
  const get = (k: string, def: any) => getField(d, `all.${k}`) ?? def;
  const set = (k: string, v: any) => saveField(d.path, `all.${k}`, v, 'All articles');
  const sec = () => document.querySelector<HTMLElement>('.section.allart');
  const rails = () => [...document.querySelectorAll<HTMLElement>('.allart .rail')];
  const L = lookIO(theme);
  return [
    D('Background',
      C.swatches('Color', String(get('bg', '')), (c) => { set('bg', c); sec()?.style.setProperty('--aa-bg', c || '#DDCFB5'); document.documentElement.style.setProperty('--aa-to', c || '#DDCFB5'); }, '', '#DDCFB5'),
    ),
    D('Content',
      C.textInput('Title', String(get('title', 'All articles')), 'All articles', (v) => { set('title', v); applyText(`${d.path}#all.title`, v || 'All articles'); }),
    ),
    D('Style',
      corners(L, 'allart'),
      ...toggleWith('Autoplay', get('auto', true) !== false, (on) => { set('auto', on); rails().forEach((r) => (on ? delete r.dataset.auto : (r.dataset.auto = 'off'))); },
        C.slider('Speed', Number(get('speed', 3)) || 3, { min: 1, max: 6, def: 3, step: 0.5, unit: 's' }, (n) => rails().forEach((r) => (r.dataset.speed = String(n))), (n) => set('speed', n))),
    ),
  ];
}

// Footer
async function footerPanel(blk: HTMLElement, d: Doc): Promise<Node[]> {
  const theme = await load(FILES.theme);
  const L = lookIO(theme);
  const set = setter(d, 'Footer');
  const v = (k: string, def: any) => getField(d, k) ?? def;
  const put = (k: string, val: any, saveIt = true) => { d.json[k] = val; applyFooter(blk, d.json); if (saveIt) set(k, val); };
  const subDim = C.sub(!!v('image', ''), C.slider('Dim', v('dim', 0), { min: 0, max: 80, def: 0 }, (n) => put('dim', n, false), (n) => put('dim', n)));
  return [
    D('Layout',
      pics('Arrangement', v('layout', 'left'), [['left', 'Left', 'f-left'], ['center', 'Center', 'f-center'], ['split', 'Split', 'f-split']], (x) => put('layout', x)),
      C.slider('Spacing', v('space', 100), { min: 50, max: 250, def: 100 }, (n) => put('space', n, false), (n) => put('space', n)),
      C.toggle('Divider', v('line', true) !== false, (on) => put('line', on)),
    ),
    D('Background',
      C.swatches('Color', v('color', ''), (c) => put('color', c)),
      C.photo('Photo', v('image', '') ? (getComputedStyle(blk).backgroundImage.match(/url\("?(.*?)"?\)/)?.[1] ?? '') : '', photoPicker(d, 'image', 'Footer', (u) => { blk.style.backgroundImage = `url("${u}")`; blk.classList.add('has-img'); C.reveal(subDim, true); }),
        () => { set('image', ''); blk.style.backgroundImage = ''; blk.classList.remove('has-img'); C.reveal(subDim, false); }),
      subDim,
      C.slider('Opacity', L.get('foot.opacity') ?? 100, { min: 0, max: 100, def: 100 }, (n) => L.live('foot.opacity', n), (n) => L.set('foot.opacity', n)),
    ),
    D('Content',
      ...toggleWith('Text', v('showText', true) !== false, (on) => put('showText', on), textField('Text', d, 'text', '', true)),
      C.list('Links', ((v('extraLinks', []) as any[]) || []).map((x) => `${x.label} ${x.url}`.trim()), 'Name + link, e.g. Instagram https://instagram.com/…',
        (list) => { set('extraLinks', list.map(parseLink)); drawLinks(blk, list.map(parseLink)); }, (x) => parseLink(x).label || x),
      C.toggle('Show as icons', v('icons', false) === true, (on) => put('icons', on)),
      ...toggleWith('Copyright', v('showCopyright', true) !== false, (on) => put('showCopyright', on), textField('Text', d, 'copyright', `© ${CFG.siteTitle}`)),
    ),
    D('Style',
      C.slider('Size', v('size', 100), { min: 70, max: 160, def: 100 }, (n) => put('size', n, false), (n) => put('size', n)),
      C.swatches('Text color', v('textColor', ''), (c) => put('textColor', c)),
      C.swatches('Link color', v('linkColor', ''), (c) => put('linkColor', c)),
      C.group('look:footAdv', 'Advanced',
        C.group('look:footText', 'Text', ...typeCtl(L, 'footText', false)),
        C.group('look:copy', 'Copyright', ...typeCtl(L, 'copy', false))),
    ),
  ];
}

// Folders → 每一個資料夾（dear diary、reviews 都一樣；about AME 是翻頁小書，只有 Show in 和 Name）
async function hallPanel(blk: HTMLElement, d: Doc): Promise<Node[]> {
  const [theme, labels, home] = await Promise.all([load(FILES.theme), load(FILES.labels), load(FILES.home)]);
  const L = lookIO(theme);
  const set = setter(d, '資料夾');
  const key = d.path.split('/').pop()!.replace(/\.json$/, '');
  const href = `${CFG.base}/hall/${key}/`;
  const book = !!getField(d, 'book');
  // Show in：這個資料夾出現在哪裡（一個地方一顆，可以複選）
  const strip = CFG.blocks.find((b) => b.type === 'posts' && b.hall === key && (getField(home, `${blockBase(b.id)}.layout`) ?? '') === 'strip') ?? null;
  const navOn = getField(d, 'nav') !== false;
  const places: [string, string][] = [['nav', 'Header'], ['onCover', 'Cover'], ['footer', 'Footer'], ...(strip && !book ? [['all', 'All articles'] as [string, string]] : [])];
  const cur = { nav: navOn, onCover: (getField(d, 'onCover') ?? navOn) !== false, footer: getField(d, 'footer') !== false, all: !!strip?.show } as Record<string, boolean>;
  const showIn = C.multi('Show in', places, places.map((p) => p[0]).filter((k) => cur[k]), () => {}, (k, on) => {
    if (k === 'nav') { set('nav', on); dispatchEvent(new CustomEvent('ame:hide', { detail: { file: d.path, off: !on } })); }
    if (k === 'footer') { set('footer', on); dispatchEvent(new CustomEvent('ame:foot', { detail: { file: d.path, on } })); }
    if (k === 'onCover') {
      set('onCover', on);
      const a = document.querySelector<HTMLElement>(`.cover-nav a[data-href="${href}"]`);
      if (a) { a.hidden = !on; dispatchEvent(new Event('ame:remeasure')); } else toast('Cover updates in about a minute');
    }
    if (k === 'all' && strip) { strip.show = on; showBlock(strip.id, blockBase(strip.id), on); dispatchEvent(new CustomEvent('ame:blocks', { detail: { id: strip.id, show: on } })); }
  });
  const name = textField('Name', d, 'name', 'e.g. dear diary');
  if (book) return [D('', showIn), D('Content', name)];
  const album = !!getField(d, 'album'); // 相冊集：Posts 那段換成相冊（沒有 Featured）
  const eye = (field: string, sel: string, ...kids: Node[]) => toggleWith(field === 'showEn' ? 'Subtitle' : 'Intro', getField(d, field) !== false, (on) => { set(field, on); document.querySelector(sel)?.classList.toggle('ed-off', !on); }, ...kids);
  const label = (k: string, def: string) => C.textInput('Title', String(getField(labels, k) || ''), def, (v) => { saveField(labels.path, k, v, '資料夾'); applyText(`${labels.path}#${k}`, v || def); });
  return [
    D('', showIn),
    D('Page header',
      name,
      ...eye('showEn', '[data-head] .eyebrow', textField('Text', d, 'en')),
      ...eye('showIntro', '[data-head] .intro', textField('Text', d, 'intro', '', true)),
    ),
    album ? D('Albums',
      ...toggleWith('Show albums', getField(d, 'posts') !== false, (on) => { set('posts', on); document.querySelector('section.list')?.classList.toggle('ed-off', !on); },
        label('allAlbums', 'All albums')),
    ) : D('Posts',
      ...toggleWith('Show posts', getField(d, 'posts') !== false, (on) => { set('posts', on); document.querySelector('section.list')?.classList.toggle('ed-off', !on); },
        ...toggleWith('Featured', getField(d, 'showFeatured') !== false, (on) => { set('showFeatured', on); document.querySelector('[data-featured]')?.classList.toggle('ed-off', !on); },
          label('featured', 'Featured'),
          corners(L, 'featured')),
        C.group('hall:stories', 'All stories', label('allStories', 'All stories'), corners(L, 'stories'))),
    ),
    D('Style',
      typeGroup(L, 'hallName', 'Name'),
      typeGroup(L, 'hallSub', 'Subtitle'),
      typeGroup(L, 'hallIntro', 'Intro'),
    ),
  ];
}

// General
async function generalPanel(): Promise<Node[]> {
  const [theme, siteDoc, labels] = await Promise.all([load(FILES.theme), load(FILES.site), load(FILES.labels)]);
  const t = theme.json;
  const setT = themeSetter(theme);
  const live = (k: string, v: any) => { setDeep(t, k, v); applyTheme(t); };
  const label = (k: string, name: string, def: string) => C.textInput(name, String(getField(labels, k) || ''), def, (v) => { saveField(labels.path, k, v, 'General'); applyText(`${labels.path}#${k}`, v || def); });
  const gc = String(getField(siteDoc, 'goatcounter') || '');
  const stats = h('div', {}, gc ? C.linkRow('View stats ↗', `https://${gc}.goatcounter.com/`) : null);
  return [
    D('Site info',
      C.textInput('Description', String(getField(siteDoc, 'intro') || ''), 'One line about this site', (v) => saveField(siteDoc.path, 'intro', v, '網站簡介')),
      C.photo('Favicon', getField(siteDoc, 'favicon') ? (document.querySelector('link[rel=icon]') as HTMLLinkElement)?.href : '', photoPicker(siteDoc, 'favicon', 'Favicon'),
        getField(siteDoc, 'favicon') ? () => saveField(siteDoc.path, 'favicon', '', 'Favicon') : null),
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
      C.slider('Photo corners', t.radius, 'radius', (n) => live('radius', n), (n) => setT('radius', n)),
      C.slider('Photo tone', t.photoColor, 'photoColor', (n) => live('photoColor', n), (n) => setT('photoColor', n)),
      C.toggle('Preview', t.preview !== false, (on) => setT('preview', on)),
      C.toggle('Smooth scroll', t.smooth !== false, (on) => { setT('smooth', on); toast('Takes effect after reload'); }),
    ),
    D('Date & text',
      C.seg('Date format', [['zh', '2026 年 12 月 9 日'], ['dot', '2026.12.09'], ['en', 'Dec 9, 2026']], getField(labels, 'dateFormat') || 'zh', (v) => { saveField(labels.path, 'dateFormat', v, 'Date format'); toast('Updates in about a minute'); }, '', ),
      C.group('general:text', 'Interface text',
        label('prev', 'Previous', 'Previous'),
        label('next', 'Next', 'Next'),
        label('allPosts', 'All articles page', 'All articles'),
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

// 圖卡選一個（每個選項畫成小圖）
function pics(label: string, value: string, opts: [string, string, string][], change: (v: string) => void, hint = '') {
  const box = h('div.ed-lays', { role: 'radiogroup', 'aria-label': label });
  for (const [v, n, pic] of opts) {
    const b = h('button', { role: 'radio', 'aria-checked': String(value === v) }, h('span.ed-sk', { 'data-pic': pic }), h('small', {}, n));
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
