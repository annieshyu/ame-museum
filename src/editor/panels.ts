// ===== 設定抽屜：後台側欄點一列，這一項的設定從右邊（iPhone 從下面）滑出；網站露在旁邊，改了馬上看得到 =====
// 種類（data-blk）：site 設計、hero 首頁封面、
// 首頁區塊 posts 文章區（What's new! 和每個資料夾的那一區；data-base＝設定存在 home.json 哪裡）、
// hall 頁面、post 文章、page 舊式頁面、footer 頁尾
// 網站本身不放任何後台按鈕：所有入口都在左邊的後台側欄（side.ts）
import { CFG } from './config';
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
  undoToast(`已刪除「${name}」`, () => { hideIt(false); if (el) el.hidden = false; }, () => {
    save({ kind: 'edit', path: FILES.home, fn: (d) => { d.json.blocks = ensureBlocks(d.json).filter((b) => b.id !== id); } }, '刪除首頁區塊');
  });
}
// 顯示／隱藏一區（網站上那一塊跟著出現或消失）
export function showBlock(id: string, base: string, on: boolean) {
  saveField(FILES.home, `${base}.show`, on, on ? '顯示首頁區塊' : '隱藏首頁區塊');
  const el = secEl(id);
  if (el) markOff(el, !on, '已隱藏');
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
const TITLE: Record<string, string> = { hero: 'Cover', posts: "What's new!", hall: 'Folder', post: 'Post', page: 'Folder', footer: 'Footer', head: 'Header', general: 'General', scroll: 'Scrolling', allart: 'All articles' };
const FIXED_NAME = ['hero', 'footer', 'head', 'general', 'scroll', 'allart']; // 這幾個一律用 Studio 的名稱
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
  const body = h('div.ed-dbody', {}, h('p.ed-loading', {}, '讀取中…'));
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
    body.replaceChildren(h('p.ed-loading', {}, '讀不到資料，請確認網路後再點一次'));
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
  if (b === 'hero' || b === 'posts' || b === 'allart' || b === 'scroll') return CFG.base + '/';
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
    case 'scroll': return scrollPanel(await load(FILES.theme));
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
  const show = (what: string) => C.toggle(`顯示${what}`, get('show', true) !== false, (on) => { showBlock(blk.dataset.sec!, base, on); dispatchEvent(new CustomEvent('ame:blocks', { detail: { id: blk.dataset.sec, show: on } })); }, '隱藏＝正式網站看不到；側欄裡還在（變淡）');
  const del = h('button.ed-danger', { onclick: () => removeBlock(blk.dataset.sec!, titleOf(blk), (gone) => dispatchEvent(new CustomEvent('ame:blocks', { detail: { id: blk.dataset.sec, gone } }))) }, '刪除這一區');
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
  return [
    C.section('內容'),
    topic
      ? C.row('標題', h('span.ed-file', {}, hallName || '（還沒有名字）'), '＝資料夾的名字；要改請到那個資料夾的設定')
      : C.textInput('標題', String(get('title', '')), BLOCK_NAMES.posts, (v) => { set('title', v); applyText(`${d.path}#${blockBase(blk.dataset.sec!)}.title`, v); }),
    topic ? null : C.chips('放哪些文章', [['', '全部'], ...CFG.allHalls.map((x) => [x.key, x.name || '（沒有名稱）'] as [string, string])], hall, (v) => set('hall', v), '選一個資料夾＝只放它的文章（約 1 分鐘後更新）'),
    C.stepper('最多幾篇', Number(get('count', 7)) || 7, 1, 50, '篇', (n) => set('count', n), '約 1 分鐘後更新'),
    // 資料夾的這一區：要不要出現在首頁，在資料夾自己的設定「顯示 → 首頁」（一個開關只放一個地方）
    topic ? null : C.section('顯示'),
    topic ? null : show('在首頁'),
    C.section('排法'),
    C.chips('樣子', [['gallery', '畫廊（超大標題疊照片）'], ['columns', '三欄錯落'], ...(topic ? [['strip', '直欄輪播（All articles）'] as [string, string]] : []), ['wheel', '輪盤（一排左右滑）'], ['grid', '格子']], layout, (v) => { set('layout', v); toast('約 1 分鐘後換好'); rebuild(blk); },
      layout === 'gallery' ? '捲動、滑鼠或手指滑過標題時換下一篇的照片；下面那一排像輪盤一樣輪換，照片跟著換成中間那一篇' : layout === 'columns' ? '電腦三欄、手機兩欄；中間那欄錯開，捲動時速度不一樣' : layout === 'strip' ? '選這個的資料夾會併成首頁同一區「All articles」，一個資料夾一直欄，文章自己慢慢往上輪播' : ''),
    layout === 'gallery' ? C.toggle('標題後面的照片', get('titlePhoto', true) !== false, (on) => { set('titlePhoto', on); blk.querySelector('.gal')?.classList.toggle('nopic', !on); }, '關掉＝只有大標題，照片只在下面那一排') : null,
    // 三欄錯落沒有這些選項（沒作用的設定不出現）；畫廊下面那一排就是輪盤，用輪盤的選項
    ...(layout === 'columns' || layout === 'strip' ? [] : layout !== 'grid' ? [
      layout === 'gallery' ? null : C.slider('一次看到幾篇', get('visible', 3), { min: 1, max: 7, def: 3, step: 1, unit: '篇' }, (n) => wset('visible', n, false), (n) => wset('visible', n), '電腦上；手機自動少一點，其他的左右滑'),
      layout === 'gallery' ? null : C.slider('滑動時兩旁縮小', get('zoom', 25), { min: 0, max: 60, def: 25 }, (n) => wset('zoom', n, false), (n) => wset('zoom', n)),
      C.toggle('自動換下一篇', get('auto', false) === true, (on) => wset('auto', on), '手指或滑鼠放在上面時會停'),
      C.slider('多久換一篇', get('speed', 2.5), { min: 2, max: 12, def: 2.5, step: 0.5, unit: '秒' }, (n) => wset('speed', n, false), (n) => wset('speed', n)),
      C.toggle('影片自動播放', get('video', true) !== false, (on) => wset('video', on), '文章裡上傳的影片：靜音、iPhone 也會播'),
    ] : [
      C.toggle('第一篇用大卡片', get('bigFirst', true) !== false, (on) => { set('bigFirst', on); blk.classList.toggle('flat', !on); }),
    ]),
    ...(layout === 'gallery' || layout === 'columns' || layout === 'strip' ? [] : [C.section('卡片'),
    layout !== 'grid' ? C.toggle('顯示封面照片', get('cover', true) !== false, (on) => wset('cover', on)) : null,
    C.toggle('顯示分類和日期', get('showMeta', true) !== false, (on) => { set('showMeta', on); blk.classList.toggle('no-meta', !on); }),
    C.toggle('顯示簡介', get('showSummary', true) !== false, (on) => { set('showSummary', on); blk.classList.toggle('no-sum', !on); })]),
    C.section('排序'),
    // 瀏覽數：填了 GoatCounter 代碼才有作用；沒填就不放這個選項
    C.seg('依照', [['date', '發布時間'], ...(hasGc || sort === 'views' ? [['views', '瀏覽數'] as [string, string]] : []), ['custom', '自訂']], sort, (v) => { set('sort', v); rebuild(blk); toast('約 1 分鐘後換好'); },
      sort === 'views' && !hasGc ? '要先在「設定 → 網站資料」填 GoatCounter 代碼，才算得到瀏覽數；沒填之前照發布時間排' : sort === 'views' ? '瀏覽數只算正式網站的，網站上不顯示次數' : ''),
    sort === 'custom' ? customOrder(get('custom', []), get('hall', ''), (ids) => set('custom', ids)) : null,
    // What's new! 和資料夾的這一區不在這裡刪：隱藏用眼睛，資料夾要刪在清單裡刪
    blk.dataset.sec === 'latest' || topic ? null : del,
  ].filter(Boolean) as Node[];
}
// 自訂順序：按住一列上下拖
function customOrder(saved: string[], hall: string, change: (ids: string[]) => void) {
  const posts = CFG.posts.filter((p) => !hall || p.hall === hall);
  const at = (id: string) => { const i = [saved ?? []].flat().indexOf(id); return i < 0 ? 9999 : i; };
  const ul = h('div.ed-list');
  [...posts].sort((a, b) => at(a.id) - at(b.id)).forEach((p) => ul.append(h('div.ed-item', { 'data-v': p.id }, h('span.ed-item-t', {}, p.title || '（沒有標題）'))));
  sortable(ul, '.ed-item', '.ed-item', () => change([...ul.children].map((x) => (x as HTMLElement).dataset.v!)));
  return C.row('自訂順序', ul, '按住一列上下拖曳；約 1 分鐘後更新', true);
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
  return C.photo('封面照片', getField(d, 'cover') ? imgSrc(box?.querySelector('img') ?? null) : '', photoPicker(d, 'cover', label, show),
    getField(d, 'cover') ? () => { saveField(d.path, 'cover', '', label); box?.querySelector('img')?.remove(); } : null, '橫式 3:2，例如 2000×1333 像素');
}

// 文章
function post(blk: HTMLElement, d: Doc): Node[] {
  const set = setter(d, '文章');
  const hallOf = (v: string) => String(v || '').split('/').pop()!.replace(/\.json$/, '');
  const cur = hallOf(getField(d, 'hall'));
  const videos = [getField(d, 'video') ?? []].flat().map(String);
  const audio = String(getField(d, 'audio') || '');
  const audioName = h('span.ed-file', {}, audio ? '🎵 ' + audio.split('/').pop() : '還沒有音檔');
  const date = getField(d, 'date');
  return [
    textField('標題', d, 'title'),
    textField('簡介', d, 'summary', '一句話介紹這篇', false, '卡片和文章標題下面顯示；空白＝不顯示'),
    coverRow(d, '文章封面'),
    C.toggle('先不公開', getField(d, 'draft') === true, (on) => { set('draft', on); markOff(blk, on, '先不公開'); }, '打開就只在後台看得到，正式網站不會出現'),
    C.toggle('精選', getField(d, 'featured') === true, (on) => set('featured', on), '打開就放進這個分類頁最上面的 Featured 輪播；一篇都沒開時放最新 5 篇'),
    C.dateInput('日期', date ? String(date).slice(0, 10) : '', (v) => set('date', v)),
    C.chips('放在哪一頁', CFG.allHalls.map((x) => [x.file, x.name || '（沒有名稱）']), CFG.allHalls.find((x) => hallOf(x.file) === cur)?.file || '', (v) => set('hall', v)),
    C.list('影片', videos, '貼 YouTube 或 Vimeo 網址，按 done 加入', (v) => set('video', v), (v) => v.replace(/^https?:\/\/(www\.)?/, '').replace(/^\/uploads\//, '🎬 '), 'YouTube（含 Shorts、直播）或 Vimeo，以 16:9 播放器顯示'),
    C.row('上傳影片', h('div.ed-photo', {}, h('button.ed-btn.sec.small', { onclick: async () => {
      const up = await uploadVideo();
      if (!up) return;
      set('video', [...videos, up.value]);
      rebuild(blk);
    } }, '選檔案')), 'MP4、MOV，25MB 以內。首頁文章卡片上會自動靜音播放，文章裡也會播'),
    C.row('音樂：上傳音檔', h('div.ed-photo', {},
      audio ? h('button.ed-link', { onclick: (e: Event) => { set('audio', ''); audioName.textContent = '還沒有音檔'; (e.target as HTMLElement).remove(); } }, '移除') : null,
      audioName,
      h('button.ed-btn.sec.small', { onclick: async () => { const up = await uploadAudio(); if (up) { set('audio', up.value); audioName.textContent = '🎵 ' + up.name; } } }, '選檔案'),
    ), 'MP3、M4A、WAV、AAC，20MB 以內'),
    C.textInput('音樂：SoundCloud 網址', String(getField(d, 'audioLink') || ''), '貼 SoundCloud 歌曲網址', (v) => set('audioLink', v), '和上傳音檔二選一，兩個都有時用這個'),
    hintRow('內文：在網站上按住那段字約半秒，就能直接修改。'),
    C.danger('刪除這篇文章', async () => {
      save({ kind: 'removeDir', dir: d.path.replace(/\/index\.md$/, '') }, '刪除文章');
      await flush();
      location.href = CFG.base + '/posts/';
    }),
  ];
}

// 分頁
function page(d: Doc): Node[] {
  return [
    textField('名稱', d, 'title'),
    coverRow(d, '封面'),
    hintRow('內文：在網站上按住那段字約半秒，就能直接修改。'),
    C.danger('刪除', async () => {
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

// 配色：每一格顏色（白話名稱、點了網站上那裡會閃橘色）
const PARTS: [string, string, string, string][] = [
  ['bg', '整頁背景', '網頁最底下那一層', 'bg'],
  ['text', '文字', '標題、內文', 'text'],
  ['accent', '連結、按鈕', '「查看全部」、文章裡的連結', 'accent'],
  ['card', '卡片背景', '文章卡片、分類卡沒放照片時、頁尾', 'card'],
  ['muted', '說明小字', '日期、分類上方小字、頁尾小字', 'muted'],
];
function colorTab(theme: Doc): Node[] {
  const t = theme.json;
  const setT = themeSetter(theme);
  applyTheme(t); // 打開時先照目前的設定套一次（封面名稱也會跟著重新對位置）
  const list = h('div');
  list.replaceChildren(...PARTS.map(([k, n, desc, part]) =>
    C.swatches(n, t?.dark?.[k] || '', (c) => { setT(`dark.${k}`, c); applyTheme(t); }, desc, CFG.colorBase[k], () => flash(part)),
  ));
  return [
    C.head('每一格顏色（點一下打開、再點一下收起；網站上用到的地方會閃橘色）'),
    list,
    C.swatches('文章頁底色', t.postBg || '', (c) => { setT('postBg', c); document.querySelector<HTMLElement>('.post-page')?.style.setProperty('--post-bg', c || '#F7F3EC'); }, '每一篇文章頁的底色（頁首、頁尾不變）', '#F7F3EC'),
  ].filter(Boolean) as Node[];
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
  loadAllFonts();
  const opts: [string, string][] = [['system', '系統預設'], ['noto-sans', '思源黑體'], ['noto-serif', '思源宋體'], ['wenkai', '霞鶩文楷'], ['huninn', '粉圓'], ['outfit', 'Outfit'], ['sora', 'Sora'], ['archivo', 'Archivo'], ['plus-jakarta', 'Plus Jakarta Sans']];
  const pickFont = (label: string, key: string) => {
    const box = h('div.ed-fonts', { role: 'radiogroup', 'aria-label': label });
    for (const [v, n] of opts) {
      const b = h('button', { role: 'radio', 'aria-checked': String((t[key] || 'system') === v), style: `font-family:${CFG.fonts[v]?.css}` },
        h('span.ed-fsample', {}, 'AME museum 我的雲端博物館'), h('small', {}, n));
      b.addEventListener('click', () => { box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b))); setT(key, v); });
      box.append(b);
    }
    return C.row(label, box, '', true);
  };
  return [pickFont('標題字型', 'titleFont'), pickFont('內文字型', 'bodyFont')];
}
function loadAllFonts() {
  if (document.getElementById('ed-allfonts')) return;
  const fams = Object.values(CFG.fonts).map((f) => f.name).filter(Boolean);
  document.head.append(h('link', { id: 'ed-allfonts', rel: 'stylesheet', href: `https://fonts.googleapis.com/css2?${fams.map((f) => `family=${f.replace(/ /g, '+')}${f === 'Huninn' ? '' : ':wght@400;700'}`).join('&')}&display=swap` }));
}

// 側欄改了某個東西的顯示：開著的設定跟著更新
export const refresh = () => { if (open) rebuild(open.blk); };

// 小工具
const hintRow = (t: string) => h('p.ed-hint.pad', {}, t);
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

// ===== Studio 面板（照「後台功能規則」）：每個面板只分 Content → Layout；每一項底下列自己的細項 =====
const cat = (name: string) => h('div.ed-cat', {}, name); // Content／Layout
const item = (name: string, hint = '') => C.section(name, hint); // Site name、Folders、Design…
const fixed = (what: string) => h('p.ed-hint.pad', {}, `${what}（固定；要調整請 Claude 改）`);
// theme.json 的 look：各區的 Font、Size、Color、Corners、Header／Footer 的底色
function lookIO(theme: Doc) {
  const get = (k: string) => getField(theme, `look.${k}`);
  const live = (k: string, v: any) => { setDeep(theme.json, `look.${k}`, v); applyLook(theme.json.look || {}); };
  const set = (k: string, v: any) => { live(k, v); saveField(theme.path, `look.${k}`, v, 'Studio 外觀'); };
  return { get, live, set };
}
type LookIO = ReturnType<typeof lookIO>;
const FONT_OPTS: [string, string][] = [['', 'Default'], ['system', '系統'], ['noto-sans', '思源黑體'], ['noto-serif', '思源宋體'], ['wenkai', '霞鶩文楷'], ['huninn', '粉圓'], ['outfit', 'Outfit'], ['sora', 'Sora'], ['archivo', 'Archivo'], ['plus-jakarta', 'Plus Jakarta Sans']];
// Font、Size、Color 三個細項（同一種設定在哪裡都長一樣）
function typeCtl(L: LookIO, key: string, font = true): Node[] {
  return [
    font ? C.chips('Font', FONT_OPTS, String(L.get(`${key}.font`) || ''), (v) => L.set(`${key}.font`, v), 'Default＝用 General 的字型') : null,
    C.slider('Size', L.get(`${key}.size`) ?? 100, { min: 50, max: 200, def: 100 }, (n) => L.live(`${key}.size`, n), (n) => L.set(`${key}.size`, n)),
    C.swatches('Color', String(L.get(`${key}.color`) || ''), (c) => L.set(`${key}.color`, c), '沒選＝原本的顏色'),
  ].filter(Boolean) as Node[];
}
const corners = (L: LookIO, key: string) =>
  C.slider('Corners', L.get(`corners.${key}`) ?? '', 'radius', (n) => L.live(`corners.${key}`, n), (n) => L.set(`corners.${key}`, n), '照片的四個角；沒調＝用 General 的 Site-wide');
const hallName = (d: Doc) => String(getField(d, 'name') || '（沒有名稱）');

// Header
async function headPanel(): Promise<Node[]> {
  const [theme, siteDoc, labels] = await Promise.all([load(FILES.theme), load(FILES.site), load(FILES.labels)]);
  const halls = await Promise.all(CFG.allHalls.map((x) => load(x.file)));
  const t = theme.json;
  const setT = themeSetter(theme);
  const L = lookIO(theme);
  const label = (k: string, name: string, def: string, hint = '') => C.textInput(name, String(getField(labels, k) || ''), def, (v) => { saveField(labels.path, k, v, 'Header'); applyText(`${labels.path}#${k}`, v); }, hint);
  return [
    cat('Content'),
    item('Site name', '點了回 Home'),
    C.textInput('Text', String(getField(siteDoc, 'title') || ''), 'AME museum', (v) => { saveField(siteDoc.path, 'title', v, 'Site name'); applyText(`${siteDoc.path}#title`, v); }, '左上角、Cover 大字和瀏覽器分頁上顯示'),
    C.toggle('Logo', t.logo !== false, (on) => {
      setT('logo', on);
      // 字樣只有 AME：開著時名稱（和 Cover 大字）只排 AME，關掉排回完整名稱
      const name = String(getField(siteDoc, 'title') || 'AME museum').trim(), art = on && name === 'AME museum';
      document.documentElement.classList.toggle('logo-art', art);
      document.querySelectorAll<HTMLElement>('.nav .brand, .hero h1').forEach((el) => { if (el.matches('.hero h1') && !['AME', name].includes(el.textContent!.trim())) return; el.textContent = art ? 'AME' : name; });
      dispatchEvent(new Event('ame:remeasure'));
    }, 'AME 字樣（A 是星窗）；關掉＝用 Font 打完整名稱'),
    ...typeCtl(L, 'name'),
    item('Folders', 'Show：每個資料夾一個眼睛；名稱在 Sidebar 的 Folders 改'),
    ...halls.map((d) => C.toggle(hallName(d), getField(d, 'nav') !== false, (on) => { saveField(d.path, 'nav', on, 'Header'); dispatchEvent(new CustomEvent('ame:hide', { detail: { file: d.path, off: !on } })); })),
    ...typeCtl(L, 'links'),
    item('Search', '放大鏡，點了打開搜尋框'),
    C.toggle('Show', t.search !== false, (on) => setT('search', on)),
    label('search', 'Text', 'Search', '搜尋框的提示字'),
    label('quickLinks', '沒打字時的連結標題', 'Quick links'),
    label('noResults', '找不到時的字', 'No results'),
    ...typeCtl(L, 'search'),
    cat('Layout'),
    item('Arrangement'),
    pics('排法', t.navLayout === 'menu' ? 'split' : t.navLayout || 'split', [['split', '名稱左、連結右', 'split'], ['center', '置中兩行', 'center'], ['logo', '只有 Logo', 'logo']], (v) => { setT('navLayout', v); rebuildOpen(); }),
    (t.navLayout || 'split') === 'split' ? C.seg('連結位置', [['start', '緊接名稱'], ['center', '置中'], ['end', '靠右']], t.navAlign || 'end', (v) => setT('navAlign', v), '電腦上；iPhone 是兩排') : null,
    item('Design'),
    C.swatches('Background', String(L.get('head.bg') || ''), (c) => L.set('head.bg', c), '沒選＝深藍（General 的整頁背景）'),
    C.slider('Opacity', L.get('head.opacity') ?? 90, { min: 0, max: 100, def: 90 }, (n) => L.live('head.opacity', n), (n) => L.set('head.opacity', n), '100%＝不透明'),
    C.toggle('Blur', t.navBg !== 'solid', (on) => setT('navBg', on ? 'blur' : 'solid'), '毛玻璃：透出後面的畫面時模糊'),
    C.slider('Height', L.get('head.height') ?? 100, { min: 70, max: 160, def: 100 }, (n) => L.live('head.height', n), (n) => L.set('head.height', n)),
    t.navLayout !== 'logo' ? C.slider('Spacing', t.navGap, 'navGap', (n) => { setDeep(t, 'navGap', n); applyTheme(t); }, (n) => setT('navGap', n), 'Folders 之間的距離') : null,
    item('Motion'),
    C.toggle('Fade in', t.navClear === true || t.navBg === 'clear', (on) => { if (t.navBg === 'clear') setT('navBg', 'blur'); setT('navClear', on); }, '開著：在 Cover 上看不到 Background，往下捲離開 Cover 才淡入'),
  ].filter(Boolean) as Node[];
}

// Home → Cover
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
  return [
    cat('Content'),
    item('Cover'),
    C.toggle('Show', v('show', true) !== false, (on) => put('show', on), '關掉＝Home 從下面的區塊開始'),
    item('Title', '文字跟 Site name 同一個，在 Header 改'),
    lay === 'c' ? null : C.slider('Size', v('titleSize', 100), { min: 50, max: 150, def: 100 }, (n) => { put('titleSize', n, false); dispatchEvent(new Event('resize')); }, (n) => { put('titleSize', n); dispatchEvent(new Event('resize')); }),
    C.swatches('Color', v('textColor', ''), (c) => put('textColor', c), '沒選＝跟 Site name 一樣', '#ffffff'),
    item('Subtitle'),
    textField('Text', d, 'hero.subtitle'),
    item('Folders', '名稱下面那一排'),
    C.toggle('Show', v('about', true) !== false, (on) => { put('about', on); blk.querySelector('.cover-nav')?.classList.toggle('ed-off', !on); dispatchEvent(new Event('resize')); }),
    cat('Layout'),
    item('Arrangement'),
    C.seg('排法', [['c', '靠左大字'], ['center', '置中']], lay, (x) => { put('layout', x); rebuild(blk); dispatchEvent(new Event('resize')); }),
    lay === 'c' ? null : C.seg('上下位置', [['top', '上'], ['center', '中'], ['bottom', '下']], v('textPos', 'center'), (x) => put('textPos', x)),
    lay === 'c' ? null : C.seg('左右對齊', [['start', '靠左'], ['center', '置中'], ['end', '靠右']], v('textAlign', 'center'), (x) => put('textAlign', x)),
    item('Design'),
    C.seg('Background', [['image', 'Photo'], ['color', 'Color'], ['mist', 'Mist']], style, (s) => { put('style', s); rebuild(blk); }),
    style === 'image'
      ? C.photo('Photo', imgSrc(img), photoPicker(d, 'hero.image', 'Cover', (u) => img && showImage(img, u)), v('image', '') ? () => set('hero.image', '') : null, '橫式 16:9，寬至少 2880 像素；主角放中間')
      : style === 'color' ? C.swatches('Color', v('color', ''), (c) => put('color', c), '', '#1d1d1f') : null,
    style === 'image' ? C.slider('Dim', v('dim', 25), { min: 0, max: 80, def: 25 }, (n) => put('dim', n, false), (n) => put('dim', n), '照片變暗，讓字看得清楚') : null,
    C.slider('Height', v('height', 100), 'heroHeight', (n) => put('height', n, false), (n) => put('height', n), '螢幕高度的百分比'),
    item('Motion'),
    C.toggle('Intro', v('intro', true) !== false, (on) => put('intro', on), '開場動畫：同一次瀏覽只播一次'),
    C.toggle('Arrow', v('arrow', true) !== false, (on) => put('arrow', on), '最下面往下的箭頭'),
  ].filter(Boolean) as Node[];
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
  return [
    cat('Content'),
    item('Text'),
    C.textInput('Title', String(get('title', '')), BLOCK_NAMES.posts, (v) => { set('title', v); applyText(`${d.path}#${blockBase(blk.dataset.sec!)}.title`, v); }),
    item('放哪些文章'),
    C.chips('資料夾', [['', '全部'], ...CFG.allHalls.map((x) => [x.key, x.name || '（沒有名稱）'] as [string, string])], String(get('hall', '')), (v) => set('hall', v), '約 1 分鐘後更新'),
    C.seg('排序依照', [['date', '發布時間'], ...(hasGc || sort === 'views' ? [['views', '瀏覽數'] as [string, string]] : []), ['custom', '自訂']], sort, (v) => { set('sort', v); rebuild(blk); toast('約 1 分鐘後換好'); }, '約 1 分鐘後更新'),
    sort === 'custom' ? customOrder(get('custom', []), get('hall', ''), (ids) => set('custom', ids)) : null,
    C.stepper('最多幾篇', Number(get('count', 7)) || 7, 1, 50, '篇', (n) => set('count', n), '約 1 分鐘後更新'),
    item('卡片'),
    C.toggle('Cover photo', get('cover', true) !== false, (on) => wset('cover', on)),
    C.toggle('類別和日期', get('showMeta', true) !== false, (on) => { set('showMeta', on); blk.classList.toggle('no-meta', !on); }),
    C.toggle('簡介', get('showSummary', true) !== false, (on) => { set('showSummary', on); blk.classList.toggle('no-sum', !on); }),
    cat('Layout'),
    item('Arrangement'),
    C.chips('樣子', [['gallery', '畫廊（超大標題疊照片）'], ['columns', '三欄錯落'], ['wheel', '輪盤（一排左右滑）'], ['grid', '格子']], layout, (v) => { set('layout', v); toast('約 1 分鐘後換好'); rebuild(blk); }),
    layout === 'gallery' ? C.toggle('標題後面的照片', get('titlePhoto', true) !== false, (on) => { set('titlePhoto', on); blk.querySelector('.gal')?.classList.toggle('nopic', !on); }) : null,
    layout === 'wheel' ? C.slider('一次看到幾篇', get('visible', 3), { min: 1, max: 7, def: 3, step: 1, unit: '篇' }, (n) => wset('visible', n, false), (n) => wset('visible', n)) : null,
    layout === 'wheel' ? C.slider('滑動時兩旁縮小', get('zoom', 25), { min: 0, max: 60, def: 25 }, (n) => wset('zoom', n, false), (n) => wset('zoom', n)) : null,
    layout === 'grid' ? C.toggle('第一篇用大卡片', get('bigFirst', true) !== false, (on) => { set('bigFirst', on); blk.classList.toggle('flat', !on); }) : null,
    item('Design'),
    corners(L, 'latest'),
    item('Motion'),
    layout === 'gallery' || layout === 'wheel' ? C.toggle('Autoplay', get('auto', false) === true, (on) => wset('auto', on), '循環；手指或滑鼠放在上面時會停') : null,
    layout === 'gallery' || layout === 'wheel' ? C.slider('Speed', get('speed', 2.5), { min: 2, max: 12, def: 2.5, step: 0.5, unit: '秒' }, (n) => wset('speed', n, false), (n) => wset('speed', n), '幾秒換一張') : null,
    layout === 'gallery' || layout === 'wheel' ? C.toggle('影片自動播放', get('video', true) !== false, (on) => { wheel?.classList.toggle('novideo', !on); wset('video', on); }, '文章裡上傳的影片：靜音、iPhone 也會播') : null,
  ].filter(Boolean) as Node[];
}

// Home → Inside → All articles
function allArtPanel(d: Doc, theme: Doc): Node[] {
  const get = (k: string, def: any) => getField(d, `all.${k}`) ?? def;
  const set = (k: string, v: any) => saveField(d.path, `all.${k}`, v, 'All articles');
  const sec = () => document.querySelector<HTMLElement>('.section.allart');
  const rails = () => [...document.querySelectorAll<HTMLElement>('.allart .rail')];
  const L = lookIO(theme);
  const cols = CFG.blocks.filter((b) => b.type === 'posts' && b.hall && (getField(d, `${blockBase(b.id)}.layout`) ?? '') === 'strip');
  return [
    cat('Content'),
    item('Text'),
    C.textInput('Title', String(get('title', 'All articles')), 'All articles', (v) => { set('title', v); applyText(`${d.path}#all.title`, v || 'All articles'); }),
    item('Folders', 'Show：每欄一個眼睛'),
    ...cols.map((b) => C.toggle(CFG.allHalls.find((x) => x.key === b.hall)?.name || b.name || b.hall!, b.show, (on) => { b.show = on; showBlock(b.id, blockBase(b.id), on); dispatchEvent(new CustomEvent('ame:blocks', { detail: { id: b.id, show: on } })); })),
    cat('Layout'),
    item('Arrangement'),
    fixed('每個資料夾一直欄'),
    item('Design'),
    C.swatches('Background', String(get('bg', '')), (c) => { set('bg', c); sec()?.style.setProperty('--aa-bg', c || '#DDCFB5'); document.documentElement.style.setProperty('--aa-to', c || '#DDCFB5'); }, '往下滑進這一區時，底色從深藍漸變成這個顏色', '#DDCFB5'),
    corners(L, 'allart'),
    item('Motion'),
    C.toggle('Autoplay', get('auto', true) !== false, (on) => { set('auto', on); rails().forEach((r) => (on ? delete r.dataset.auto : (r.dataset.auto = 'off'))); }, '直欄往上換一篇'),
    C.slider('Speed', Number(get('speed', 3)) || 3, { min: 2, max: 12, def: 3, step: 0.5, unit: '秒' }, (n) => rails().forEach((r) => (r.dataset.speed = String(n))), (n) => set('speed', n), '幾秒換一篇'),
  ];
}

// Home → Scrolling
function scrollPanel(theme: Doc): Node[] {
  const t = theme.json;
  const setT = themeSetter(theme);
  return [
    cat('Layout'),
    item('Motion'),
    C.toggle('一區一個畫面', t.snap !== false, (on) => { setT('snap', on); document.documentElement.classList.toggle('snap', on && !!document.querySelector('.sections')); }, 'Home 每一區佔滿一個畫面，滑一下接到下一區'),
  ];
}

// Footer
async function footerPanel(blk: HTMLElement, d: Doc): Promise<Node[]> {
  const theme = await load(FILES.theme);
  const halls = await Promise.all(CFG.allHalls.map((x) => load(x.file)));
  const L = lookIO(theme);
  const set = setter(d, 'Footer');
  const v = (k: string, def: any) => getField(d, k) ?? def;
  const put = (k: string, val: any, saveIt = true) => { d.json[k] = val; applyFooter(blk, d.json); if (saveIt) set(k, val); };
  return [
    cat('Content'),
    item('Footer text'),
    v('text', '') ? C.toggle('Show', v('showText', true) !== false, (on) => put('showText', on)) : null,
    textField('Text', d, 'text', '', true),
    ...typeCtl(L, 'footText', false),
    item('Folders', 'Show：每個資料夾一個眼睛'),
    ...halls.map((h2) => C.toggle(hallName(h2), getField(h2, 'footer') !== false, (on) => { saveField(h2.path, 'footer', on, 'Footer'); dispatchEvent(new CustomEvent('ame:foot', { detail: { file: h2.path, on } })); })),
    item('Links', '自己加的連結'),
    C.list('Text', ((v('extraLinks', []) as any[]) || []).map((x) => `${x.label} ${x.url}`.trim()), '名稱＋網址，例如 Instagram https://instagram.com/…',
      (list) => { set('extraLinks', list.map(parseLink)); drawLinks(blk, list.map(parseLink)); }, (x) => parseLink(x).label || x, 'Email 寫 mailto:你的信箱。按住一列拖曳排順序；按垃圾桶刪除'),
    C.toggle('顯示成圖示', v('icons', false) === true, (on) => put('icons', on), '自動認出 Instagram、YouTube、Threads、X、Facebook、Spotify、SoundCloud、Email'),
    item('Copyright'),
    C.toggle('Show', v('showCopyright', true) !== false, (on) => put('showCopyright', on)),
    textField('Text', d, 'copyright', `© ${CFG.siteTitle}`),
    ...typeCtl(L, 'copy', false),
    cat('Layout'),
    item('Arrangement'),
    pics('排法', v('layout', 'left'), [['left', '置左', 'f-left'], ['center', '置中', 'f-center'], ['split', '左右兩邊', 'f-split']], (x) => put('layout', x), '左右兩邊：電腦上文字在左、連結在右；iPhone 一樣是上下排'),
    item('Design'),
    C.swatches('Background', v('color', ''), (c) => put('color', c), '沒選＝深灰'),
    C.slider('Size', v('size', 100), { min: 70, max: 160, def: 100 }, (n) => put('size', n, false), (n) => put('size', n), '整個 Footer 的文字大小'),
    C.swatches('Color', v('textColor', ''), (c) => put('textColor', c), '整個 Footer 的文字顏色'),
    C.swatches('Link color', v('linkColor', ''), (c) => put('linkColor', c), '沒選＝跟文字顏色一樣'),
    C.photo('Photo', v('image', '') ? (getComputedStyle(blk).backgroundImage.match(/url\("?(.*?)"?\)/)?.[1] ?? '') : '', photoPicker(d, 'image', 'Footer', (u) => { blk.style.backgroundImage = `url("${u}")`; blk.classList.add('has-img'); }),
      v('image', '') ? () => { set('image', ''); blk.style.backgroundImage = ''; blk.classList.remove('has-img'); } : null, '可以不放；橫式，寬至少 2000 像素'),
    v('image', '') ? C.slider('Dim', v('dim', 0), { min: 0, max: 80, def: 0 }, (n) => put('dim', n, false), (n) => put('dim', n)) : null,
    C.slider('Opacity', L.get('foot.opacity') ?? 100, { min: 0, max: 100, def: 100 }, (n) => L.live('foot.opacity', n), (n) => L.set('foot.opacity', n), '100%＝不透明'),
    C.slider('Spacing', v('space', 100), { min: 50, max: 250, def: 100 }, (n) => put('space', n, false), (n) => put('space', n), '上下留白'),
    C.toggle('Divider', v('line', true) !== false, (on) => put('line', on), '上方分隔線'),
  ].filter(Boolean) as Node[];
}

// Folders → 每一個資料夾頁（每一頁的設定都一樣）
async function hallPanel(blk: HTMLElement, d: Doc): Promise<Node[]> {
  const [theme, labels] = await Promise.all([load(FILES.theme), load(FILES.labels)]);
  const L = lookIO(theme);
  const set = setter(d, '資料夾');
  const eye = (field: string, sel: string) => C.toggle('Show', getField(d, field) !== false, (on) => { set(field, on); document.querySelector(sel)?.classList.toggle('ed-off', !on); });
  const label = (k: string, def: string) => C.textInput('Text', String(getField(labels, k) || ''), def, (v) => { saveField(labels.path, k, v, '資料夾'); applyText(`${labels.path}#${k}`, v || def); }, '所有資料夾共用');
  const hasPosts = getField(d, 'posts') !== false;
  // 翻頁小書（about AME）：頁面上只有書，名稱以外的設定都用不到
  if (getField(d, 'book')) return [
    cat('Content'),
    item('Name'),
    textField('Text', d, 'name', '例如 about AME', false, 'Header、Cover、Footer 顯示的名稱也是這個'),
    cat('Layout'),
    fixed('這一頁是翻頁小書（DearFlip），內容是書頁圖片'),
  ];
  return [
    cat('Content'),
    item('Subtitle', '名稱上面的小字'),
    getField(d, 'en') ? eye('showEn', '[data-head] .eyebrow') : null,
    textField('Text', d, 'en'),
    ...typeCtl(L, 'hallSub'),
    item('Name'),
    textField('Text', d, 'name', '例如 dear diary', false, 'Header、Cover、Footer 顯示的名稱也是這個'),
    ...typeCtl(L, 'hallName'),
    item('Intro', '名稱下面的介紹'),
    getField(d, 'intro') ? eye('showIntro', '[data-head] .intro') : null,
    textField('Text', d, 'intro', '', true),
    ...typeCtl(L, 'hallIntro'),
    item('Posts', '這個資料夾放文章'),
    C.toggle('Show', hasPosts, (on) => { set('posts', on); document.querySelector('section.list')?.classList.toggle('ed-off', !on); rebuild(blk); }, '關掉＝只有名稱和介紹，像「關於我」'),
    ...(hasPosts ? [
      item('Featured', '在 Editor 開 Featured 的文章自動放進來'),
      eye('showFeatured', '[data-featured]'),
      label('featured', 'Featured'),
      item('All stories'),
      label('allStories', 'All stories'),
    ] : []),
    cat('Layout'),
    item('Arrangement'),
    fixed('Featured 卡片一樣大，跟 What’s new! 同一款；All stories Mac 一排兩篇、iPhone 一排一篇，GRID／LIST、NEWEST／OLDEST 由看的人切'),
    ...(hasPosts ? [
      item('Design'),
      C.slider('Featured Corners', L.get('corners.featured') ?? '', 'radius', (n) => L.live('corners.featured', n), (n) => L.set('corners.featured', n), '沒調＝用 General 的 Site-wide'),
      C.slider('All stories Corners', L.get('corners.stories') ?? '', 'radius', (n) => L.live('corners.stories', n), (n) => L.set('corners.stories', n), '沒調＝用 General 的 Site-wide'),
    ] : []),
    item('Motion'),
    fixed('Title 一進來就在定位，不淡入、不跳動；Featured Autoplay 2.5 秒'),
  ].filter(Boolean) as Node[];
}

// General
async function generalPanel(): Promise<Node[]> {
  const [theme, siteDoc, labels] = await Promise.all([load(FILES.theme), load(FILES.site), load(FILES.labels)]);
  const t = theme.json;
  const setT = themeSetter(theme);
  const live = (k: string, v: any) => { setDeep(t, k, v); applyTheme(t); };
  const label = (k: string, name: string, def: string) => C.textInput(name, String(getField(labels, k) || ''), def, (v) => { saveField(labels.path, k, v, 'General'); applyText(`${labels.path}#${k}`, v || def); });
  const gc = String(getField(siteDoc, 'goatcounter') || '');
  return [
    cat('Content'),
    item('Site info'),
    C.textInput('網站簡介', String(getField(siteDoc, 'intro') || ''), '一句話介紹這個網站', (v) => saveField(siteDoc.path, 'intro', v, '網站簡介'), '分享連結、搜尋結果時顯示，建議 60 字以內'),
    C.photo('Favicon', getField(siteDoc, 'favicon') ? (document.querySelector('link[rel=icon]') as HTMLLinkElement)?.href : '', photoPicker(siteDoc, 'favicon', 'Favicon'),
      getField(siteDoc, 'favicon') ? () => saveField(siteDoc.path, 'favicon', '', 'Favicon') : null, '網站小圖示：瀏覽器分頁和加到 iPhone 主畫面的圖。正方形，至少 512×512 像素'),
    item('Views', '瀏覽數'),
    C.textInput('GoatCounter 代碼', gc, '例如 ame-museum', (v) => saveField(siteDoc.path, 'goatcounter', v.toLowerCase().replace(/^https?:\/\//, '').replace(/\.goatcounter\.com.*$/, '').replace(/[^a-z0-9-]/g, ''), 'Views'),
      '免費、沒有廣告。填了才算得到瀏覽數；留空＝關。次數只有妳看得到'),
    gc ? h('a.ed-open', { href: `https://${gc}.goatcounter.com/`, target: '_blank', rel: 'noopener' }, '看瀏覽數 ↗') : null,
    item('Date format'),
    C.seg('日期顯示', [['zh', '2026 年 12 月 9 日'], ['dot', '2026.12.09'], ['en', 'Dec 9, 2026']], getField(labels, 'dateFormat') || 'zh', (v) => { saveField(labels.path, 'dateFormat', v, 'Date format'); toast('約 1 分鐘後網站上的日期換好'); }, '約 1 分鐘後更新'),
    item('Other text', '網站上其他固定的字'),
    label('prev', '文章底部：上一篇', 'Previous'),
    label('next', '文章底部：下一篇', 'Next'),
    label('allPosts', '全部文章頁的標題', 'All articles'),
    label('emptyHall', '資料夾還沒有文章時', 'Nothing here yet.'),
    label('backHome', '回 Home 的連結', 'Home'),
    label('notFound', '找不到網頁：大字', 'page not found,'),
    label('notFoundText', '找不到網頁：小字', 'except this one'),
    cat('Layout'),
    item('Design', 'Site-wide：全站統一'),
    ...colorTab(theme).slice(1),
    ...fontTab(theme),
    C.slider('Corners', t.radius, 'radius', (n) => live('radius', n), (n) => setT('radius', n), 'Photos：各區沒另外設定時用這個；0%＝直角'),
    C.slider('Photo color', t.photoColor, 'photoColor', (n) => live('photoColor', n), (n) => setT('photoColor', n), '100%＝照片原本的顏色；往左越淡'),
    item('Motion'),
    C.toggle('Preview', t.preview !== false, (on) => setT('preview', on), '點文章先展開預覽；關掉＝直接換頁'),
    C.toggle('Smooth scroll', t.smooth !== false, (on) => { setT('smooth', on); toast('重新整理後生效'); }, '平滑捲動（電腦）'),
    h('button.ed-link.ed-logout', { onclick: () => { token.clear(); close(); toast('這台裝置已登出'); } }, 'Log out'),
  ].filter(Boolean) as Node[];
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
const rebuildOpen = () => { if (open) rebuild(open.blk); };
