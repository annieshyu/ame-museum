// ===== 每個區塊右上角的 ⋮：點一下，這一區的細節在正下方展開；按住拖曳＝排順序 =====
// 區塊種類（data-blk）：site 導覽列＝全站設定、hero 封面、halls 展廳區、latest 最新文章區、
// hall 分類卡、post 文章、page 分頁、footer 頁尾
import { CFG } from './config';
import { h, requireLogin, toast } from './ui';
import { load, save, saveField, getField, flush, type Doc } from './store';
import { uploadImage, uploadAudio } from './files';
import { applyTheme, applyText, showImage, applyHero, applyFooter } from './live';
import { sortable, dragging } from './drag';
import { token } from './gh';
import * as C from './controls';

const FILES = {
  site: 'src/data/site.json',
  theme: 'src/data/theme.json',
  home: 'src/data/home.json',
  footer: 'src/data/footer.json',
  labels: 'src/data/labels.json',
};

let open: { blk: HTMLElement; panel: HTMLElement; dots: HTMLElement; dim: HTMLElement } | null = null;
export const panelOpen = () => !!open;

// 每個區塊放一顆 ⋮
export function initPanels() {
  document.querySelectorAll<HTMLElement>('[data-blk]').forEach((blk) => {
    const dots = h('button.ed-dots', { 'aria-label': '這一區的設定', 'aria-expanded': 'false' }, '⋮');
    dots.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (dragging) return;
      toggle(blk, dots);
    });
    const slot = blk.querySelector('[data-dots]') as HTMLElement | null;
    if (blk.dataset.blk === 'site') blk.querySelector('.menu-btn, .nav-inner')!.closest('.nav-inner')!.insertBefore(dots, blk.querySelector('.menu-btn'));
    else if (slot) slot.append(dots);
    else blk.append(dots);
  });

  // 首頁兩個區塊：按住 ⋮ 上下拖曳換順序
  const secs = document.querySelector<HTMLElement>('.sections');
  if (secs) {
    sortable(secs, '[data-sec]', '.ed-dots', saveSectionOrder, {
      before: () => !!token.get(),
      place: (a, b) => {
        const oa = a.style.order || getComputedStyle(a).order;
        a.style.order = b.style.order || getComputedStyle(b).order;
        b.style.order = oa;
      },
    });
  }
  // 首頁分類卡：按住 ⋮ 拖曳排順序
  const shelf = document.querySelector<HTMLElement>('[data-list="halls"]');
  if (shelf) sortable(shelf, '.hall', '.ed-dots', saveHallOrder, { before: () => !!token.get() });
}

function saveSectionOrder(items: HTMLElement[]) {
  saveField(FILES.home, 'order', items.map((x) => x.dataset.sec), '首頁區塊順序');
}

// 分類順序：照現在的排列重寫每個分類的 order（1、2、3…）
function saveHallOrder(items: HTMLElement[]) {
  items.forEach((el, i) => {
    save({ kind: 'edit', path: el.dataset.file!, fn: (d) => (d.json.order = i + 1) }, '分類順序');
  });
}

// 抽屜的標題
const TITLE: Record<string, string> = { site: '設計', hero: '首頁封面', halls: '展廳區', latest: '最新文章區', hall: '分類', post: '文章', page: '分頁', footer: '頁尾' };

// 打開設定：寬螢幕從右邊滑出、窄螢幕從下面升起一半；網站露在旁邊／上面，改了馬上看得到
// 按 ✕、按 Esc 關；窄螢幕把上面的小橫條往上拉＝放大、往下拉＝縮小或關掉
async function toggle(blk: HTMLElement, dots: HTMLElement) {
  const same = open?.blk === blk;
  close();
  if (same) return;
  if (!(await requireLogin())) return;
  // 選單開著的話先收起來，抽屜才不會被蓋住
  const mb = document.querySelector<HTMLButtonElement>('[data-menu-btn][aria-expanded="true"]');
  mb?.click();
  const body = h('div.ed-dbody', {}, h('p.ed-loading', {}, '讀取中…'));
  const grab = h('div.ed-grab');
  const panel = h('div.ed-panel.ed-drawer', { role: 'dialog', 'aria-label': TITLE[blk.dataset.blk!] || '設定' },
    grab,
    h('div.ed-dhead', {}, h('b', {}, TITLE[blk.dataset.blk!] || '設定'), h('button.ed-close', { 'aria-label': '關閉', onclick: () => close() }, '✕')),
    body,
  );
  const dim = h('div.ed-ddim');
  document.body.append(dim, panel);
  document.documentElement.classList.add('ed-drawer-open');
  swipeToClose(grab, panel);
  dots.classList.add('on');
  dots.setAttribute('aria-expanded', 'true');
  open = { blk, panel, dots, dim };
  try {
    const kids = await build(blk);
    if (open?.panel !== panel) return;
    body.replaceChildren(...kids);
  } catch {
    body.replaceChildren(h('p.ed-loading', {}, '讀不到資料，請確認網路後再按一次 ⋮'));
  }
}

export function close() {
  if (!open) return;
  open.panel.remove();
  open.dim.remove();
  open.dots.classList.remove('on');
  open.dots.setAttribute('aria-expanded', 'false');
  open = null;
  document.documentElement.classList.remove('ed-drawer-open');
  onClose.splice(0).forEach((f) => f());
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

// ---- 各區塊的內容 ----
async function build(blk: HTMLElement): Promise<Node[]> {
  const file = blk.dataset.file || '';
  switch (blk.dataset.blk) {
    case 'hero': return hero(blk, await load(FILES.home));
    case 'halls': return hallsSec(blk, await load(FILES.home));
    case 'latest': return latestSec(blk, await load(FILES.home));
    case 'hall': return hallCard(blk, await load(file));
    case 'post': return post(blk, await load(file));
    case 'page': return page(await load(file));
    case 'footer': return footer(blk, await load(FILES.footer));
    case 'site': return site(await Promise.all([load(FILES.theme), load(FILES.site), load(FILES.labels)]));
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

// 首頁封面：背景／文字／版面 三區
function hero(blk: HTMLElement, d: Doc): Node[] {
  const set = setter(d, '首頁封面');
  const v = (k: string, def: any) => getField(d, `hero.${k}`) ?? def;
  // 改一個值：畫面先套用，再存
  const cur = () => ({ ...(getField(d, 'hero') || {}) });
  const put = (k: string, val: any, saveIt = true) => {
    const j = cur(); j[k] = val;
    if (!d.json.hero) d.json.hero = {};
    d.json.hero[k] = val;
    applyHero(blk, j);
    if (saveIt) set(`hero.${k}`, val);
  };
  const style = v('style', 'image');
  const img = blk.querySelector('.hero-img') as HTMLImageElement | null;
  return [
    C.section('背景'),
    C.seg('樣式', [['image', '圖片'], ['color', '純色']], style, (s) => { put('style', s); rebuild(blk); }),
    style === 'image'
      ? C.photo('封面圖片', imgSrc(img), photoPicker(d, 'hero.image', '首頁封面圖片', (u) => img && showImage(img, u)),
        v('image', '') ? () => set('hero.image', '') : null,
        '橫式 16:9，寬至少 2880 像素；主角放中間。也可以直接點封面換。')
      : C.swatches('底色', v('color', ''), (c) => put('color', c), '', '#1d1d1f'),
    style === 'image' ? C.slider('圖片變暗', v('dim', 25), { min: 0, max: 80, def: 25 }, (n) => put('dim', n, false), (n) => put('dim', n), '讓白字看得清楚；0% ＝原本的照片') : null,
    C.section('文字'),
    C.swatches('文字顏色', v('textColor', ''), (c) => put('textColor', c), '用照片時建議白色', '#ffffff'),
    C.slider('標題大小', v('titleSize', 100), { min: 50, max: 150, def: 100 }, (n) => put('titleSize', n, false), (n) => put('titleSize', n)),
    C.seg('上下位置', [['top', '上'], ['center', '中'], ['bottom', '下']], v('textPos', 'center'), (s) => put('textPos', s)),
    C.seg('左右對齊', [['start', '靠左'], ['center', '置中'], ['end', '靠右']], v('textAlign', 'center'), (s) => put('textAlign', s)),
    C.section('版面'),
    C.slider('高度', v('height', 100), 'heroHeight', (n) => put('height', n, false), (n) => put('height', n), '螢幕高度的百分比'),
    C.toggle('往下箭頭', v('arrow', true) !== false, (on) => put('arrow', on)),
    hintRow('大標題、副標題：直接長按修改。封面下面兩區的順序：按住 ⋮ 上下拖曳。'),
  ].filter(Boolean) as Node[];
}

// 展廳區（首頁）：顯示／卡片
function hallsSec(blk: HTMLElement, d: Doc): Node[] {
  const set = setter(d, '展廳區');
  return [
    C.section('顯示'),
    C.toggle('顯示展廳區', getField(d, 'halls.show') !== false, (on) => { set('halls.show', on); markOff(blk, !on, '已隱藏'); }),
    C.toggle('隱藏沒有文章的分類', getField(d, 'halls.hideEmpty') === true, (on) => set('halls.hideEmpty', on)),
    C.toggle('顯示作品數量', getField(d, 'halls.showCount') !== false, (on) => { set('halls.showCount', on); blk.classList.toggle('no-count', !on); }, '卡片上的「3 件作品」'),
    C.section('卡片'),
    C.slider('卡片大小', getField(d, 'halls.cardSize') ?? 100, { min: 60, max: 150, def: 100 },
      (n) => blk.style.setProperty('--card-scale', String(n / 100)), (n) => set('halls.cardSize', n), '電腦：越大一排越少張；手機：左右滑的卡片寬度'),
    hintRow('標題和「件作品」直接長按修改。分類卡：按住卡片的 ⋮ 左右拖曳排順序；按標題旁的 ＋ 新增分類。'),
  ];
}

// 最新文章區（首頁）：顯示／卡片
function latestSec(blk: HTMLElement, d: Doc): Node[] {
  const set = setter(d, '最新文章區');
  const cards = () => [...blk.querySelectorAll<HTMLElement>('.card')];
  return [
    C.section('顯示'),
    C.toggle('顯示最新文章區', getField(d, 'latest.show') !== false, (on) => { set('latest.show', on); markOff(blk, !on, '已隱藏'); }),
    C.stepper('顯示幾篇', Number(getField(d, 'latest.count')) || 7, 1, 50, '篇', (n) => {
      set('latest.count', n);
      cards().forEach((c, i) => (c.hidden = i >= n));
    }, '有大卡片時單數排起來最整齊'),
    C.section('卡片'),
    C.toggle('第一篇用大卡片', getField(d, 'latest.bigFirst') !== false, (on) => { set('latest.bigFirst', on); blk.classList.toggle('flat', !on); }),
    C.toggle('顯示分類和日期', getField(d, 'latest.showMeta') !== false, (on) => { set('latest.showMeta', on); blk.classList.toggle('no-meta', !on); }),
    C.toggle('顯示簡介', getField(d, 'latest.showSummary') !== false, (on) => { set('latest.showSummary', on); blk.classList.toggle('no-sum', !on); }),
    hintRow('標題和「查看全部」直接長按修改。'),
  ];
}

// 分類卡
function hallCard(blk: HTMLElement, d: Doc): Node[] {
  const set = setter(d, '分類');
  const img = blk.querySelector('img');
  return [
    h('h4', {}, getField(d, 'name') || '分類'),
    C.photo('入口圖片', getField(d, 'cover') ? imgSrc(img) : '', photoPicker(d, 'cover', '分類入口圖片', (u) => {
      let i = blk.querySelector('img');
      if (!i) { i = document.createElement('img'); blk.prepend(i); }
      showImage(i, u);
    }), getField(d, 'cover') ? () => set('cover', '') : null, '直式 4:5，例如 1200×1500 像素。留空用這個分類最新一篇的封面'),
    C.swatches('沒有圖片時的底色', getField(d, 'tint') || '', (c) => { set('tint', c); blk.style.setProperty('--tint', c || '#8a7a66'); }, '', '#8a7a66'),
    C.toggle('顯示在首頁', getField(d, 'home') !== false, (on) => { set('home', on); markOff(blk, !on, '首頁不顯示'); }),
    hintRow('名稱、小字直接長按修改；點卡片進入這個分類。要不要出現在導覽列：打開右上角選單，往左滑（Mac 按右鍵）按 👁︎。'),
    C.danger('刪除這個分類', () => {
      save({ kind: 'remove', path: d.path }, '刪除分類');
      close();
      blk.remove();
      toast('已刪除分類');
    }),
  ];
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
    C.toggle('先不公開', getField(d, 'draft') === true, (on) => { set('draft', on); markOff(blk, on, '先不公開'); }, '打開就只在後台看得到，正式網站不會出現'),
    C.dateInput('日期', date ? String(date).slice(0, 10) : '', (v) => set('date', v)),
    C.chips('分類', CFG.allHalls.map((x) => [x.file, x.name || '（沒有名稱）']), CFG.allHalls.find((x) => hallOf(x.file) === cur)?.file || '', (v) => set('hall', v)),
    C.list('影片', videos, '貼 YouTube 或 Vimeo 網址，按 done 加入', (v) => set('video', v), (v) => v.replace(/^https?:\/\/(www\.)?/, ''), 'YouTube（含 Shorts、直播）或 Vimeo，以 16:9 播放器顯示'),
    C.row('音樂：上傳音檔', h('div.ed-photo', {},
      audio ? h('button.ed-link', { onclick: (e: Event) => { set('audio', ''); audioName.textContent = '還沒有音檔'; (e.target as HTMLElement).remove(); } }, '移除') : null,
      audioName,
      h('button.ed-btn.sec.small', { onclick: async () => { const up = await uploadAudio(); if (up) { set('audio', up.value); audioName.textContent = '🎵 ' + up.name; } } }, '選檔案'),
    ), 'MP3、M4A、WAV、AAC，20MB 以內'),
    C.textInput('音樂：SoundCloud 網址', String(getField(d, 'audioLink') || ''), '貼 SoundCloud 歌曲網址', (v) => set('audioLink', v), '和上傳音檔二選一，兩個都有時用這個'),
    hintRow('標題、簡介、內文直接長按修改；點封面照片換照片。'),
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
    hintRow('標題、內文直接長按修改；點封面照片換照片。'),
    hintRow('順序、子分頁、隱藏、複製：打開右上角選單操作（按住拖曳；往左滑或 Mac 按右鍵）。'),
    C.danger('刪除這個分頁', async () => {
      save({ kind: 'removeDir', dir: d.path.replace(/\/index\.md$/, '') }, '刪除分頁');
      await flush();
      location.href = CFG.base + '/';
    }),
  ];
}

// 頁尾：內容／版面／外觀 三區
function footer(blk: HTMLElement, d: Doc): Node[] {
  const set = setter(d, '頁尾');
  const v = (k: string, def: any) => getField(d, k) ?? def;
  const put = (k: string, val: any, saveIt = true) => { d.json[k] = val; applyFooter(blk, d.json); if (saveIt) set(k, val); };
  return [
    C.section('內容'),
    C.toggle('頁尾文字', v('showText', true) !== false, (on) => put('showText', on), '文字本身：直接在頁尾長按修改'),
    C.toggle('分類與分頁連結', v('links', true) !== false, (on) => put('links', on)),
    C.list('自己加的連結', ((v('extraLinks', []) as any[]) || []).map((x) => `${x.label} ${x.url}`.trim()), '名稱＋網址，例如 Instagram https://instagram.com/…',
      (list) => set('extraLinks', list.map(parseLink)), (x) => parseLink(x).label || x, 'Email 寫 mailto:你的信箱。按住一列拖曳排順序；往左滑（Mac 按右鍵）刪除'),
    C.toggle('自己加的連結顯示成圖示', v('icons', false) === true, (on) => put('icons', on), '自動認出 Instagram、YouTube、Threads、X、Facebook、Spotify、SoundCloud、Email'),
    C.toggle('最下面一行（版權）', v('showCopyright', true) !== false, (on) => put('showCopyright', on), '文字本身：直接長按修改（清空＝用預設）'),
    C.section('版面'),
    pics('排法', v('layout', 'left'), [['left', '置左', 'f-left'], ['center', '置中', 'f-center'], ['split', '左右兩邊', 'f-split']], (x) => put('layout', x), '左右兩邊：電腦上文字在左、連結在右；手機一樣是上下排'),
    C.slider('上下留白', v('space', 100), { min: 50, max: 250, def: 100 }, (n) => put('space', n, false), (n) => put('space', n)),
    C.slider('文字大小', v('size', 100), { min: 70, max: 160, def: 100 }, (n) => put('size', n, false), (n) => put('size', n)),
    C.toggle('上方分隔線', v('line', true) !== false, (on) => put('line', on)),
    C.section('外觀'),
    C.photo('背景圖片', v('image', '') ? (getComputedStyle(blk).backgroundImage.match(/url\("?(.*?)"?\)/)?.[1] ?? '') : '', photoPicker(d, 'image', '頁尾背景圖片', (u) => { blk.style.backgroundImage = `url("${u}")`; blk.classList.add('has-img'); }),
      v('image', '') ? () => { set('image', ''); blk.style.backgroundImage = ''; blk.classList.remove('has-img'); } : null,
      '橫式，寬至少 2000 像素；文字會疊在上面'),
    C.slider('圖片變暗', v('dim', 0), { min: 0, max: 80, def: 0 }, (n) => put('dim', n, false), (n) => put('dim', n), '有背景圖片時才有作用'),
    C.swatches('底色', v('color', ''), (c) => put('color', c), '沒選＝用「設計 → 配色」的卡片背景'),
    C.swatches('文字顏色', v('textColor', ''), (c) => put('textColor', c), '沒選＝用「設計 → 配色」的說明小字'),
    C.swatches('連結顏色', v('linkColor', ''), (c) => put('linkColor', c), '沒選＝和文字顏色一樣'),
  ];
}
// 「Instagram https://…」→ { label, url }
function parseLink(v: string) {
  const m = v.match(/(https?:\/\/\S+)/);
  const url = m ? m[1] : '';
  const label = v.replace(url, '').trim() || url.replace(/^https?:\/\/(www\.)?/, '');
  return { label, url };
}

// 導覽列的 ⋮：「設計」—— 配色／字型／版型／網站資料 四個分頁
let tab = 'color';
function site(docs: Doc[]): Node[] {
  const tabs: [string, string, () => Node[]][] = [
    ['color', '配色', () => colorTab(docs[0])],
    ['font', '字型', () => fontTab(docs[0])],
    ['layout', '版型', () => layoutTab(docs[0], docs[2])],
    ['data', '網站資料', () => dataTab(docs[1], docs[2])],
  ];
  const content = h('div');
  const bar = h('div.ed-seg.ed-tabs', { role: 'tablist' });
  const show = (k: string) => {
    tab = k;
    bar.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String((x as HTMLElement).dataset.k === k)));
    content.replaceChildren(...tabs.find((t) => t[0] === k)![2]());
  };
  for (const [k, n] of tabs) bar.append(h('button', { role: 'tab', 'data-k': k, onclick: () => show(k) }, n));
  show(tab);
  return [bar, content];
}

// 存外觀設定（theme.json），畫面立刻跟著換
function themeSetter(theme: Doc) {
  return (k: string, v: any) => { saveField(theme.path, k, v, '外觀'); setDeep(theme.json, k, v); applyTheme(theme.json); };
}

// 配色：外觀模式＋每一格顏色（白話名稱、點了網站上那裡會閃橘色）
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
  const sysDark = matchMedia('(prefers-color-scheme: dark)').matches;
  const mode = t.mode || 'auto';
  let editing: 'light' | 'dark' = mode === 'dark' ? 'dark' : mode === 'light' ? 'light' : sysDark ? 'dark' : 'light';
  const list = h('div');
  const paint = () => {
    // 改深色時的顏色時，網站先暫時用深色顯示，看得到效果；關掉抽屜就回到平常
    applyTheme(t, mode === 'auto' ? editing : undefined);
    list.replaceChildren(...PARTS.map(([k, n, desc, part]) =>
      C.swatches(n, t?.[editing]?.[k] || '', (c) => { setT(`${editing}.${k}`, c); applyTheme(t, mode === 'auto' ? editing : undefined); }, desc, CFG.colorBase[editing][k], () => flash(part)),
    ));
  };
  onClose.push(() => applyTheme(t));
  paint();
  const which = mode === 'auto'
    ? C.seg('正在改', [['light', '淺色時'], ['dark', '深色時']], editing, (v) => { editing = v as any; paint(); }, '裝置開淺色或深色外觀時，各用一組顏色')
    : null;
  return [
    C.seg('外觀', [['auto', '跟著裝置'], ['light', '永遠淺色'], ['dark', '永遠深色']], mode, (v) => { setT('mode', v); rebuildTab(); }),
    which,
    C.head('每一格顏色（點一下打開、再點一下收起；網站上用到的地方會閃橘色）'),
    list,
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
  const opts: [string, string][] = [['system', '系統預設'], ['noto-sans', '思源黑體'], ['noto-serif', '思源宋體'], ['wenkai', '霞鶩文楷'], ['huninn', '粉圓']];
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

// 版型：導覽列（最上面那條）／選單（右上角按鈕打開的）／卡片 三區，每個設定只在自己那一區
function layoutTab(theme: Doc, labels: Doc): Node[] {
  const t = theme.json;
  const setT = themeSetter(theme);
  const live = (k: string, v: any) => { setDeep(t, k, v); applyTheme(t); }; // 拖滑桿時只改畫面
  const layout = t.navLayout || 'split';
  const clear = t.navClear === true || t.navBg === 'clear';
  return [
    C.section('導覽列', '最上面那一條'),
    pics('排法', layout, [['split', '名稱左、連結右', 'split'], ['center', '置中兩行', 'center'], ['menu', '只有選單鈕', 'menu']], (v) => { setT('navLayout', v); rebuildTab(); }),
    layout === 'split'
      ? C.seg('連結位置', [['start', '緊接名稱'], ['center', '置中'], ['end', '靠右']], t.navAlign || 'end', (v) => setT('navAlign', v), '也可以在電腦上按住連結之間的空白，直接左右拖')
      : null,
    layout === 'split'
      ? C.seg('手機上名稱位置', [['start', '靠左'], ['center', '置中']], t.brandAlign || 'start', (v) => setT('brandAlign', v), '也可以在手機上按住網站名稱左右拖')
      : null,
    C.toggle('毛玻璃', t.navBg !== 'solid', (on) => setT('navBg', on ? 'blur' : 'solid'), '關掉＝實色背景'),
    C.toggle('在封面上透明', clear, (on) => { if (t.navBg === 'clear') setT('navBg', 'blur'); setT('navClear', on); }, '最上面時看得到封面，往下捲才出現底色'),
    C.section('選單', '右上角按鈕打開的那一頁'),
    pics('打開的樣子', t.menuStyle || 'full', [['full', '整頁大字', 'full'], ['drawer', '側邊抽屜', 'drawer']], (v) => setT('menuStyle', v)),
    C.slider('文字大小', t.menuSize, 'menuSize', (n) => live('menuSize', n), (n) => setT('menuSize', n), '打開選單就看得到效果'),
    C.toggle('子分頁先收起來', t.menuCollapse !== false, (on) => setT('menuCollapse', on), '點 ▸ 才展開'),
    C.textInput('按鈕的朗讀文字', String(getField(labels, 'menu') || ''), '選單', (v) => saveField(labels.path, 'menu', v, '選單說明'), '給視障者的朗讀軟體用，畫面上看不到'),
    C.section('卡片', '文章卡、分類卡、影片、播放器'),
    C.slider('圓角', t.radius, 'radius', (n) => live('radius', n), (n) => setT('radius', n), '0% ＝直角'),
  ].filter(Boolean) as Node[];
}

// 網站資料：簡介、小圖示、日期、選單說明、登出
function dataTab(siteDoc: Doc, labels: Doc): Node[] {
  return [
    C.textInput('網站名稱', String(getField(siteDoc, 'title') || ''), 'AME museum', (v) => { saveField(siteDoc.path, 'title', v, '網站名稱'); applyText(`${siteDoc.path}#title`, v); }, '左上角和瀏覽器分頁上顯示（也可以直接長按左上角改）'),
    C.textInput('網站簡介', String(getField(siteDoc, 'intro') || ''), '一句話介紹這個網站', (v) => saveField(siteDoc.path, 'intro', v, '網站簡介'), '分享連結、搜尋結果時顯示，建議 60 字以內'),
    C.photo('網站小圖示', getField(siteDoc, 'favicon') ? (document.querySelector('link[rel=icon]') as HTMLLinkElement)?.href : '', photoPicker(siteDoc, 'favicon', '網站小圖示'),
      getField(siteDoc, 'favicon') ? () => saveField(siteDoc.path, 'favicon', '', '網站小圖示') : null,
      '瀏覽器分頁和加到 iPhone 主畫面的圖。正方形，至少 512×512 像素'),
    C.seg('日期顯示', [['zh', '2026 年 12 月 9 日'], ['dot', '2026.12.09'], ['en', 'Dec 9, 2026']], getField(labels, 'dateFormat') || 'zh', (v) => saveField(labels.path, 'dateFormat', v, '日期顯示')),
    hintRow('分類和分頁的新增、改名、排序、子分頁、隱藏、刪除：打開右上角選單直接操作。'),
    h('button.ed-link.ed-logout', { onclick: () => { token.clear(); close(); toast('這台裝置已登出'); } }, '這台裝置登出 GitHub'),
  ];
}

// 換了外觀模式後，配色分頁重畫（「正在改」那排要跟著出現／消失）
function rebuildTab() {
  const blk = open?.blk;
  if (blk) rebuild(blk);
}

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
