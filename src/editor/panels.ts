// ===== 每個區塊右上角的 ⋮：點一下，這一區的細節在正下方展開；按住拖曳＝排順序 =====
// 區塊種類（data-blk）：site 導覽列＝全站設定、hero 封面、halls 展廳區、latest 最新文章區、
// hall 分類卡、post 文章、page 分頁、footer 頁尾
import { CFG } from './config';
import { h, requireLogin, toast } from './ui';
import { load, save, saveField, getField, flush, type Doc } from './store';
import { uploadImage, uploadAudio } from './files';
import { applyTheme, showImage } from './live';
import { sortable, dragging } from './drag';
import { addPage } from './add';
import { token } from './gh';
import * as C from './controls';

const FILES = {
  site: 'src/data/site.json',
  theme: 'src/data/theme.json',
  home: 'src/data/home.json',
  footer: 'src/data/footer.json',
  labels: 'src/data/labels.json',
};

let open: { blk: HTMLElement; panel: HTMLElement; dots: HTMLElement } | null = null;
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

async function toggle(blk: HTMLElement, dots: HTMLElement) {
  const same = open?.blk === blk;
  close();
  if (same) return;
  if (!(await requireLogin())) return;
  const panel = h('div.ed-panel', { role: 'region', 'aria-label': '設定' }, h('p.ed-loading', {}, '讀取中…'));
  place(blk, panel);
  dots.classList.add('on');
  dots.setAttribute('aria-expanded', 'true');
  open = { blk, panel, dots };
  try {
    const body = await build(blk);
    if (open?.panel !== panel) return;
    panel.replaceChildren(...body);
  } catch {
    panel.replaceChildren(h('p.ed-loading', {}, '讀不到資料，請確認網路後再按一次 ⋮'));
  }
}

export function close() {
  if (!open) return;
  open.panel.remove();
  open.dots.classList.remove('on');
  open.dots.setAttribute('aria-expanded', 'false');
  open = null;
}

// 面板放在哪：區塊的正下方
function place(blk: HTMLElement, panel: HTMLElement) {
  const t = blk.dataset.blk;
  if (t === 'site') { blk.append(panel); panel.classList.add('ed-panel-nav'); }
  else if (t === 'hall') blk.parentElement!.after(panel); // 分類卡在左右滑的列裡，面板放在整列下面
  else if (t === 'halls') blk.querySelector('h2')!.after(panel);
  else if (t === 'latest') blk.querySelector('.section-head')!.after(panel);
  else if (t === 'footer') blk.prepend(panel);
  else blk.after(panel);
  if (t !== 'site') requestAnimationFrame(() => panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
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

// 首頁封面
function hero(blk: HTMLElement, d: Doc): Node[] {
  const set = setter(d, '首頁封面');
  const v = (k: string, def: any) => getField(d, `hero.${k}`) ?? def;
  const style = v('style', 'image');
  const img = blk.querySelector('.hero-img') as HTMLImageElement | null;
  const out: Node[] = [
    C.seg('樣式', [['image', '圖片'], ['color', '純色']], style, (s) => {
      set('hero.style', s);
      blk.classList.toggle('solid', s === 'color');
      if (img) img.hidden = s === 'color';
      rebuild(blk); // 換樣式後，下面的選項跟著換（圖片 / 底色）
    }),
  ];
  if (style === 'image') {
    out.push(C.photo('封面圖片', imgSrc(img), photoPicker(d, 'hero.image', '首頁封面圖片', (u) => img && showImage(img, u)),
      v('image', '') ? () => set('hero.image', '') : null,
      '橫式 16:9，寬至少 2880 像素；主角放中間。也可以直接點封面換。'));
  } else {
    out.push(C.swatches('純色底色', v('color', '#1d1d1f'), (c) => { set('hero.color', c); blk.style.setProperty('--hero-bg', c || '#1d1d1f'); }));
  }
  out.push(
    C.swatches('標題文字顏色', v('textColor', '#ffffff'), (c) => { set('hero.textColor', c); blk.style.setProperty('--hero-text', c || '#ffffff'); }, '用圖片時建議純白'),
    C.seg('高度', [['full', '滿版'], ['tall', '四分之三'], ['medium', '一半']], v('height', 'full'), (s) => {
      set('hero.height', s);
      blk.style.setProperty('--hero-h', ({ full: '100svh', tall: '75svh', medium: '55svh' } as any)[s]);
    }),
    C.toggle('往下箭頭', v('arrow', true) !== false, (on) => { set('hero.arrow', on); const a = blk.querySelector<HTMLElement>('.scroll'); if (a) a.hidden = !on; }),
    hintRow('大標題、副標題：直接長按修改。封面下面兩區的順序：按住 ⋮ 上下拖曳。'),
  );
  return out;
}

// 展廳區（首頁）
function hallsSec(blk: HTMLElement, d: Doc): Node[] {
  const set = setter(d, '展廳區');
  return [
    C.toggle('顯示展廳區', getField(d, 'halls.show') !== false, (on) => { set('halls.show', on); markOff(blk, !on, '已隱藏'); }),
    C.toggle('隱藏沒有文章的分類', getField(d, 'halls.hideEmpty') === true, (on) => set('halls.hideEmpty', on)),
    hintRow('標題和「件作品」直接長按修改。分類卡：按住卡片的 ⋮ 左右拖曳排順序；按標題旁的 ＋ 新增分類。'),
  ];
}

// 最新文章區（首頁）
function latestSec(blk: HTMLElement, d: Doc): Node[] {
  const set = setter(d, '最新文章區');
  const cards = () => [...blk.querySelectorAll<HTMLElement>('.card')];
  return [
    C.toggle('顯示最新文章區', getField(d, 'latest.show') !== false, (on) => { set('latest.show', on); markOff(blk, !on, '已隱藏'); }),
    C.stepper('顯示幾篇', Number(getField(d, 'latest.count')) || 7, 1, 50, '篇', (n) => {
      set('latest.count', n);
      cards().forEach((c, i) => (c.hidden = i >= n));
    }, '第一篇是大卡片；單數排起來最整齊'),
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
    C.swatches('沒有圖片時的底色', getField(d, 'tint') || '', (c) => { set('tint', c); blk.style.setProperty('--tint', c || '#8a7a66'); }),
    C.toggle('顯示在導覽列', getField(d, 'nav') !== false, (on) => set('nav', on)),
    C.toggle('顯示在首頁', getField(d, 'home') !== false, (on) => { set('home', on); markOff(blk, !on, '首頁不顯示'); }),
    hintRow('名稱、小字直接長按修改；點卡片進入這個分類。'),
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
  const set = setter(d, '分頁');
  return [
    C.toggle('先不公開', getField(d, 'draft') === true, (on) => set('draft', on), '打開就只在後台看得到，導覽列不會出現'),
    hintRow('標題、內文直接長按修改；點封面照片換照片。導覽列上的順序在導覽列的 ⋮ 裡拖曳。'),
    C.danger('刪除這個分頁', async () => {
      save({ kind: 'removeDir', dir: d.path.replace(/\/index\.md$/, '') }, '刪除分頁');
      await flush();
      location.href = CFG.base + '/';
    }),
  ];
}

// 頁尾
function footer(blk: HTMLElement, d: Doc): Node[] {
  const set = setter(d, '頁尾');
  return [
    C.toggle('顯示分類與分頁連結', getField(d, 'links') !== false, (on) => {
      set('links', on);
      const ul = blk.querySelector<HTMLElement>('.footer-links');
      if (ul) markOff(ul, !on, '已隱藏');
    }),
    C.photo('背景圖片', getField(d, 'image') ? (getComputedStyle(blk).backgroundImage.match(/url\("?(.*?)"?\)/)?.[1] ?? '') : '', photoPicker(d, 'image', '頁尾背景圖片', (u) => { blk.style.backgroundImage = `url("${u}")`; blk.classList.add('has-img'); }),
      getField(d, 'image') ? () => { set('image', ''); blk.style.backgroundImage = ''; blk.classList.remove('has-img'); } : null,
      '橫式，寬至少 2000 像素；文字會疊在上面，選顏色單純的圖'),
    C.swatches('底色', getField(d, 'color') || '', (c) => { set('color', c); c ? blk.style.setProperty('--footer-bg', c) : blk.style.removeProperty('--footer-bg'); }, '預設＝配色組合的卡片底色'),
    C.swatches('文字顏色', getField(d, 'textColor') || '', (c) => { set('textColor', c); c ? blk.style.setProperty('--footer-text', c) : blk.style.removeProperty('--footer-text'); }, '預設＝配色組合的灰色小字'),
    hintRow('頁尾文字、最下面一行直接長按修改（清空＝用預設）。'),
  ];
}

// 導覽列的 ⋮：全站設定（外觀、網站資料、其他、分頁）
function site([theme, siteDoc, labels]: Doc[]): Node[] {
  const t = theme.json;
  const setT = (k: string, v: any) => { saveField(theme.path, k, v, '外觀'); setDeep(t, k, v); applyTheme(t); };
  const fonts: [string, string][] = [['system', '預設'], ['noto-sans', '思源黑體'], ['noto-serif', '思源宋體'], ['wenkai', '霞鶩文楷'], ['huninn', '粉圓']];
  const parts: [string, string][] = [['bg', '底色'], ['text', '文字'], ['accent', '連結與強調'], ['card', '卡片底色'], ['muted', '灰色小字']];
  // 自訂顏色：先選淺色或深色模式，再點色塊
  const custom = h('div');
  const showMode = (mode: string) => {
    custom.replaceChildren(...parts.map(([k, n]) => C.swatches(n, t?.[mode]?.[k] || '', (c) => setT(`${mode}.${k}`, c))));
  };
  showMode('light');
  return [
    C.head('外觀'),
    C.chips('配色組合', [['classic', '經典白'], ['warm', '暖米色'], ['paper', '紙本灰'], ['mist', '霧藍'], ['sakura', '櫻花粉'], ['ink', '墨黑（永遠深色）']], t.preset || 'classic', (v) => setT('preset', v), '一次換好底色、文字、連結、卡片顏色'),
    C.chips('標題字型', fonts, t.titleFont || 'system', (v) => setT('titleFont', v)),
    C.chips('內文字型', fonts, t.bodyFont || 'system', (v) => setT('bodyFont', v)),
    C.seg('卡片圓角', [['large', '大圓角'], ['medium', '小圓角'], ['none', '直角']], t.radius || 'large', (v) => setT('radius', v)),
    C.seg('自訂顏色', [['light', '淺色模式'], ['dark', '深色模式']], 'light', showMode, '想微調配色組合才點；斜線＝用配色組合的顏色。深色模式在 iPhone、Mac 開深色外觀時使用'),
    custom,
    C.head('網站資料'),
    C.textInput('網站簡介', String(getField(siteDoc, 'intro') || ''), '一句話介紹這個網站', (v) => saveField(siteDoc.path, 'intro', v, '網站簡介'), '分享連結、搜尋結果時顯示，建議 60 字以內'),
    C.photo('網站小圖示', getField(siteDoc, 'favicon') ? (document.querySelector('link[rel=icon]') as HTMLLinkElement)?.href : '', photoPicker(siteDoc, 'favicon', '網站小圖示'),
      getField(siteDoc, 'favicon') ? () => saveField(siteDoc.path, 'favicon', '', '網站小圖示') : null,
      '瀏覽器分頁和加到 iPhone 主畫面的圖。正方形，至少 512×512 像素'),
    C.seg('日期顯示', [['zh', '2026 年 12 月 9 日'], ['dot', '2026.12.09'], ['en', 'Dec 9, 2026']], getField(labels, 'dateFormat') || 'zh', (v) => saveField(labels.path, 'dateFormat', v, '日期顯示')),
    C.textInput('手機選單按鈕的說明', String(getField(labels, 'menu') || ''), '選單', (v) => saveField(labels.path, 'menu', v, '選單說明'), '給視障者的朗讀軟體用，畫面上看不到'),
    pagesList(),
    hintRow('網站名稱：長按左上角那行字修改。'),
    h('button.ed-link.ed-logout', { onclick: () => { token.clear(); close(); toast('這台裝置已登出'); } }, '這台裝置登出 GitHub'),
  ];
}

// 分頁清單：最上面 ＋ 新增；按住 ≡ 拖曳排導覽列順序；點名字進去改
function pagesList() {
  const ul = h('div.ed-list');
  const add = h('button.ed-plus.small', { 'aria-label': '新增分頁' }, '＋');
  for (const p of CFG.pages) {
    ul.append(h('div.ed-item', { 'data-file': p.file },
      h('a.ed-item-t', { href: p.href }, p.title || '（沒有標題）'),
      p.draft ? h('span.ed-hint', {}, '先不公開') : null,
      h('span.ed-grip', { 'aria-label': '按住拖曳' }, '≡'),
    ));
  }
  add.addEventListener('click', () => addPage(ul));
  sortable(ul, '.ed-item', '.ed-grip', (items) => {
    items.forEach((el, i) => el.dataset.file && save({ kind: 'edit', path: el.dataset.file, fn: (d) => (d.fm.order = i + 1) }, '分頁順序'));
  });
  return h('div', {}, C.head('分頁', add), ul, CFG.pages.length ? null : h('p.ed-hint.pad', {}, '還沒有分頁，按 ＋ 新增（例如「關於我」）'));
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
  if (open?.panel === panel) panel.replaceChildren(...nodes);
}
