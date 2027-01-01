// ===== 網站設定 =====
// 所有設定都存在 src/data/ 底下，可在後台「網站：…」各區直接改：
//   site.json 基本資料｜theme.json 外觀｜home.json 首頁｜footer.json 頁尾｜labels.json 其他文字｜nav.json 選單順序和子分頁
// 分類存在 src/content/halls/，文章在 src/content/posts/

import { SECTIONS } from './theme-css';
import { getCollection } from 'astro:content';
import siteRaw from './data/site.json';
import themeRaw from './data/theme.json';
import homeRaw from './data/home.json';
import footerRaw from './data/footer.json';
import labelsRaw from './data/labels.json';
import navRaw from './data/nav.json';
import { radiusCss, fmtIso } from './theme-css';

// 把後台存的值蓋在預設值上。後台存檔會刪掉空白欄位，沒填的就用預設，網站不會壞掉
function merge<T>(base: T, over: any): T {
  if (!over || typeof over !== 'object') return base;
  // 預設是空的 {}（例如 look：各區的 Font、Size、Color…）＝有什麼就收什麼；不然存檔重建後會被丟掉
  if (!Object.keys(base as any).length) return { ...over };
  const out: any = { ...base };
  for (const k of Object.keys(base as any)) {
    const v = over[k];
    if (v === undefined || v === null || v === '') continue;
    // 清單（例如區塊順序）整個換掉；物件才逐項合併
    const b = (base as any)[k];
    out[k] = b && typeof b === 'object' && !Array.isArray(b) ? merge(b, v) : v;
  }
  return out;
}

// ===== 首頁區塊的種類和預設值 =====
// posts 文章（輪盤或格子）｜halls 分類卡｜text 文字｜photo 照片｜video 影片
export type BlockType = 'posts' | 'halls' | 'text' | 'photo' | 'video';
export type HomeBlockRaw = { id: string; type: BlockType; [k: string]: any };
export const BLOCK_DEFAULTS = {
  posts: {
    show: true, title: "What's new!", count: 7, // 最多幾篇
    hall: '', // 只放某個分類（空白＝全部）
    layout: 'wheel', // wheel 輪盤（一排左右滑）｜grid 格子｜gallery 畫廊（超大標題疊照片）｜columns 三欄錯落｜strip 直欄輪播（併進 All articles）
    sort: 'date', // date 發布時間｜views 瀏覽數｜custom 自訂
    custom: [] as string[], // 自訂順序：文章資料夾名
    visible: 3, zoom: 25, // 一次看到幾篇、滑動時兩旁縮小 %
    auto: false, speed: 2.5, // 自動換下一篇（預設關：Ann 不喜歡自己動來動去）、幾秒換一篇（Ann 12/13：精選、What's new! 2.5 秒）
    cover: true, video: true, // 顯示封面照片、影片自動播放
    bigFirst: true, showMeta: true, showSummary: true, // 格子：第一篇大卡片；分類和日期；簡介
  },
  halls: { show: true, title: 'Categories', countText: 'articles', hideEmpty: false, showCount: true, cardSize: 100 },
  text: { show: true, title: '', text: '', align: 'start', size: 100 },
  photo: { show: true, image: '', caption: '', width: 'wide' },
  video: { show: true, video: '', caption: '', width: 'wide' },
};

const blankColors = { bg: '', text: '', accent: '', card: '', muted: '' };

export const settings = {
  // goatcounter：免費瀏覽數服務的代碼（xxx.goatcounter.com 的 xxx），填了才會算瀏覽數
  site: merge({ title: 'AME museum', intro: '', favicon: '', goatcounter: '' }, siteRaw),
  theme: merge(
    {
      titleFont: 'system', bodyFont: 'system',
      articleFont: 'chiron-hei', // Ann 12/25 選細黑體； 文章內文和文章簡介的字（FONTS 的 key；body＝跟 Body font 一樣）
      photoText: 'sung', // 照片說明的樣子（theme-css.ts 的 PHOTO_TEXT）：sung 明體 Chiron Sung（Ann 12/24）｜article 跟內文同字｜serif 明體｜geometric 幾何細字置中
      logo: true, // Site name 用 AME museum 字樣（Outfit、A 是星芒；只在名稱是 AME museum 時）
      look: {} as Record<string, any>, // 各區的 Font、Size、Color、Corners，Header／Footer 的 Background、Opacity、Height（Studio 的 Content／Layout）
      radius: 10 as number | string, // 照片圓角（%，100＝22px；Ann 12/23：全站 10）
      dark: blankColors, // 每一格顏色，沒選就用 BASE_COLORS
      navLayout: 'split', // 導覽列排法：split 名稱左、連結右｜center 置中兩行｜menu 只有選單鈕
      navGap: 100, // 頁首資料夾之間的距離（%）
      photoColor: 100, // 照片顏色（%）：100 原色，越小越淡
      navAlign: 'end', // 連結位置：start 緊接名稱｜center 置中｜end 靠右
      navBg: 'blur', // 導覽列背景：blur 毛玻璃｜solid 實色（舊的 clear＝毛玻璃＋在封面上透明）
      navClear: false, // 在封面上透明：最上面時透明，往下捲才出現底色
      menuStyle: 'full', // 選單打開的樣子：full 整頁大字｜drawer 側邊抽屜
      menuSize: 100 as number | string, // 選單文字大小（%，100＝28px）
      menuCollapse: true, // 選單裡的子分頁先收起來，點 ▸ 才展開
      search: true, // 搜尋（放大鏡）
      searchPos: 'nav', // 放大鏡放哪：nav 導覽列｜menu 選單裡（電腦上沒有選單鈕時還是在導覽列）
      smooth: true, // 電腦上用滑鼠、觸控板捲動時更滑順
      preview: true, // 點文章先展開成大張預覽（點旁邊縮回）；關掉＝直接換頁
      postBg: '', // 全部文章頁另外用一個底色（空白＝跟它的資料夾一樣）；頁首、頁尾不跟著變
    },
    themeRaw,
  ),
  home: merge(
    {
      // 封面下面的區塊（後台可新增、拖曳排順序、隱藏、刪除）
      // 內建的 latest（文章）、halls（分類）設定放在下面同名欄位；自己加的區塊設定直接放在區塊裡
      blocks: [] as HomeBlockRaw[],
      order: ['latest', 'halls'], // 舊版的區塊順序（沒有 blocks 時才用）
      // 首頁封面：顯示、背景（圖片／純色、圖片變暗 %）、文字、高度（螢幕 %）、水波互動
      hero: { style: 'image', image: '', color: '#1d1d1f', dim: 25, textColor: '#ffffff', title: '', subtitle: '', titleSize: 100, textPos: 'center', textAlign: 'center', height: 100 as number | string, water: false, idle: 30, ripple: 100, calm: 30, layout: 'center' },
      // 分類區：showCount 顯示幾篇、cardSize 卡片大小 %
      halls: { ...BLOCK_DEFAULTS.halls },
      // What's new!
      latest: { ...BLOCK_DEFAULTS.posts, ...SECTIONS.latest },
      // All articles（資料夾樣子選「直欄輪播」的併成這一區）：標題、停在這區時的底色／字色／淡字色
      all: { ...SECTIONS.all }, // 設定跟 What's new! 同一套（預設值在 theme-css.ts）；speed：All articles 自己的秒數，比精選慢（Ann 12/13：文章量是兩倍，要慢一點）
      photos: { ...SECTIONS.photos }, // All photography（所有相簿）
    },
    homeRaw,
  ),
  footer: merge(
    {
      // 內容
      text: '', links: true, extraLinks: [] as { label: string; url: string }[], icons: false, copyright: '', showCopyright: true,
      // 版面：layout left 置左｜center 置中｜split 左右兩邊；space 上下留白 %、size 文字大小 %、line 上方分隔線
      layout: 'left', space: 100, size: 100, line: true,
      // 外觀：背景圖片、圖片變暗 %、底色、文字顏色、連結顏色
      image: '', dim: 0, color: '', textColor: '', linkColor: '',
    },
    footerRaw,
  ),
  labels: merge(
    { allPosts: '', emptyHall: 'Nothing here yet.', backHome: 'Home', prev: 'Previous', next: 'Next', menu: 'Menu', dateFormat: 'en', search: 'Search', noResults: 'No results', quickLinks: 'Quick links', views: 'views', featured: 'Featured', allStories: 'All stories', navArticle: 'article', allAlbums: 'All albums', allPhotos: 'All photos', notFound: 'page not found,', notFoundText: 'except this one' }, // featured／allStories：分類頁的兩個小標
    labelsRaw,
  ),
  // 選單順序和子分頁：items 依序排，children 是放在它底下的子分頁（最多兩層）；沒列到的照預設順序接在後面
  nav: merge({ items: [] as { file: string; children?: string[] }[] }, navRaw),
};

// 首頁區塊：照後台排的順序；base＝這一區的設定存在 home.json 哪裡（給後台用）
export function homeBlocks() {
  const h = settings.home as any;
  const raw: HomeBlockRaw[] = Array.isArray((homeRaw as any).blocks)
    ? (homeRaw as any).blocks
    : [h.order ?? []].flat().concat(['latest', 'halls']).filter((x: string, i: number, a: string[]) => a.indexOf(x) === i)
        .map((id: string) => ({ id, type: id === 'halls' ? 'halls' : 'posts' }));
  return raw
    .filter((b) => b && b.id && b.type in BLOCK_DEFAULTS)
    .map((b) => {
      const builtin = b.id === 'latest' || b.id === 'halls';
      const opt: any = merge({ ...(BLOCK_DEFAULTS as any)[b.type], ...(b.id === 'latest' ? SECTIONS.latest : {}) }, builtin ? h[b.id] : b);
      // 某一頁的文章區（首頁按主題分區）：沒另外取標題＝用那一頁的名字（改頁名，這裡跟著變）
      if (b.type === 'posts' && !builtin && opt.hall && !b.title) {
        const hl = getHall(opt.hall);
        opt.title = hl.name;
        opt.titleFile = hl.file;
      }
      return { id: b.id, type: b.type, base: builtin ? b.id : `blocks.@${b.id}`, opt };
    })
    // 順序＝後台「資料夾」清單的順序（一個順序全站共用）；不屬於資料夾的區塊（文字、照片…）排在前面
    .map((b, i) => ({ b, i, r: homeRank(b) }))
    .sort((x, y) => x.r - y.r || x.i - y.i)
    .map((x) => x.b);
}
function homeRank(b: { id: string; type: string; opt: any }) {
  const items = (settings.nav.items || []) as { file: string; children?: string[] }[];
  const order = items.flatMap((it) => [it?.file, ...(it?.children || [])]);
  if (b.id === 'latest') { const i = order.indexOf('@latest'); return i < 0 ? -0.5 : i; }
  if (b.type === 'posts' && b.opt.hall) { const i = order.findIndex((f) => f?.endsWith(`/halls/${b.opt.hall}.json`)); return i < 0 ? 1e6 : i; }
  return -1;
}

// 這次建置的編號：預覽網站用它判斷有沒有新版本
export const BUILD_ID = String(Date.now());

// ===== 後台（預覽網站，網址有 /preview）才有的編輯標記 =====
// 正式網站這些函式全部回傳空的，訪客的網頁不會多任何東西
export const IS_PREVIEW = import.meta.env.BASE_URL.replace(/\/$/, '').endsWith('/preview');

// 設定檔的位置（編輯程式透過 GitHub 直接改這些檔案）
export const FILES = {
  site: 'src/data/site.json',
  theme: 'src/data/theme.json',
  home: 'src/data/home.json',
  footer: 'src/data/footer.json',
  labels: 'src/data/labels.json',
  nav: 'src/data/nav.json',
};

// 長按可改的文字：file＝哪個檔案，field＝哪個欄位（例如 hero.title），def＝清空時用的預設字
export function ed(file: string | undefined, field: string, def = ''): Record<string, string> {
  if (!IS_PREVIEW || !file) return {};
  return { 'data-ed': `${file}#${field}`, ...(def ? { 'data-def': def } : {}) };
}

// 有 ⋮ 的區塊：type＝哪一種區塊（決定展開哪些設定），file＝資料存在哪個檔案
export function blk(type: string, file = ''): Record<string, string> {
  if (!IS_PREVIEW) return {};
  return { 'data-blk': type, ...(file ? { 'data-file': file } : {}) };
}

// 後台裡沒填的文字顯示的淡淡提示；multi＝可以換行的文字
export function ph(text: string, multi = false): Record<string, string> {
  if (!IS_PREVIEW) return {};
  return { 'data-ph': text, ...(multi ? { 'data-multi': '' } : {}) };
}

// 點一下可換的照片
export function edImg(file: string | undefined, field: string): Record<string, string> {
  if (!IS_PREVIEW || !file) return {};
  return { 'data-img': `${file}#${field}` };
}

export const SITE = {
  title: settings.site.title,
  intro: settings.site.intro, // 只在搜尋結果、分享連結時顯示
};

// ===== 顏色（只有一組；設定存在 theme.json 的 dark）=====
// bg 整頁背景、text 文字、accent 連結和按鈕、card 卡片背景、muted 日期和說明小字
// 沒選的格子用這裡的原本顏色；每一格都在後台「設計 → 配色」自己選
type Palette = typeof blankColors;
export const BASE_COLORS: Palette = { bg: '#000000', text: '#f5f5f7', accent: '#2997ff', card: '#161617', muted: '#a1a1a6' };
export const COLORS = merge(BASE_COLORS, settings.theme.dark);

// 圓角大小
export const RADIUS = radiusCss(settings.theme.radius);

// ===== 字型（Google Fonts 免費字型）=====
export const FONTS: Record<string, { name: string; css: string }> = {
  system: { name: '', css: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang TC', 'Helvetica Neue', 'Noto Sans TC', sans-serif" },
  'noto-sans': { name: 'Noto Sans TC', css: "'Noto Sans TC', sans-serif" },
  'noto-serif': { name: 'Noto Serif TC', css: "'Noto Serif TC', serif" },
  wenkai: { name: 'LXGW WenKai TC', css: "'LXGW WenKai TC', serif" },
  huninn: { name: 'Huninn', css: "'Huninn', sans-serif" },
  // 內文專用（Ann 12/24：像金萱、帶一點筆畫感的免費中文字），只出現在 Studio 的 Article font
  'chiron-hei': { name: 'Chiron Hei HK', css: "'Chiron Hei HK', 'Noto Sans TC', 'PingFang TC', sans-serif" },
  chocolate: { name: 'Chocolate Classical Sans', css: "'Chocolate Classical Sans', 'Noto Sans TC', 'PingFang TC', sans-serif" },
  'chiron-sung': { name: 'Chiron Sung HK', css: "'Chiron Sung HK', 'Noto Serif TC', serif" },
  cactus: { name: 'Cactus Classical Serif', css: "'Cactus Classical Serif', 'Noto Serif TC', serif" },
  iansui: { name: 'Iansui', css: "'Iansui', 'Noto Sans TC', 'PingFang TC', sans-serif" },
  goround: { name: 'Chiron GoRound TC', css: "'Chiron GoRound TC', 'Noto Sans TC', 'PingFang TC', sans-serif" },
  // 英文字型（Ann 12/21 指定）；中文字由 Noto Sans TC 補上（theme-css.ts 的 googleFonts 會一起載）
  outfit: { name: 'Outfit', css: "'Outfit', 'Noto Sans TC', 'PingFang TC', sans-serif" },
  sora: { name: 'Sora', css: "'Sora', 'Noto Sans TC', 'PingFang TC', sans-serif" },
  archivo: { name: 'Archivo', css: "'Archivo', 'Noto Sans TC', 'PingFang TC', sans-serif" },
  'plus-jakarta': { name: 'Plus Jakarta Sans', css: "'Plus Jakarta Sans', 'Noto Sans TC', 'PingFang TC', sans-serif" },
};
// Site name 用 AME museum 字樣（public/img/ame-logo.svg，A 是星芒）：Studio Header 的 Logo 開著、而且名稱是 AME museum 時
export const LOGO_ART = settings.theme.logo !== false && settings.site.title.trim() === 'AME museum';
export const LOGO_TEXT = 'AME museum';
export const font = (key: string) => FONTS[key] ?? FONTS.system;

// ===== 分類，依 order 排序 =====
export type HallKey = string;
export type Hall = { key: string; file: string; name: string; en: string; tint: string; cover?: string; order: number; nav: boolean; footer: boolean; onCover?: boolean; onHome?: boolean; home: boolean; intro: string; bg: string; showDate: boolean; showSummary: boolean; auto: boolean; speed: number; book?: boolean; shelf?: boolean; album?: boolean; tabs?: string[]; showFeatured?: boolean };
// 順序＝後台「頁面」清單的順序（nav.json，一個順序全站共用）；清單裡沒有的照 order 排在後面
const navOrder = (settings.nav.items || []).flatMap((it: any) => [it?.file, ...(it?.children || [])]).filter(Boolean) as string[];
const rank = (f: string) => { const i = navOrder.indexOf(f); return i < 0 ? 1e6 : i; };
export const HALL_LIST: Hall[] = (await getCollection('halls'))
  .map((h) => ({ key: h.id, file: h.filePath ?? `src/content/halls/${h.id}.json`, ...h.data }))
  .filter((h) => h.name || IS_PREVIEW) // 沒有名稱的頁面不顯示（後台還是看得到，才能改）
  .sort((a, b) => rank(a.file) - rank(b.file) || a.order - b.order);

// 用檔名找分類；找不到（例如分類被刪掉）時回傳空名字，網站不會壞掉
// 內頁的底色（Ann 12/23：內頁用各自的主題色）：資料夾自己選的 → 沒選就跟首頁那一區一樣（文章＝All articles、相冊＝All photography）；about AME 用全站底色
export const pageBg = (h?: { bg?: string; album?: boolean; book?: boolean }): string => h?.bg || (h?.book ? '' : h?.album ? settings.home.photos.bg : settings.home.all.bg);
export const postBg = (hall: string): string => settings.theme.postBg || pageBg(getHall(hall)); // 文章頁
export function getHall(key: string): Hall {
  return HALL_LIST.find((h) => h.key === key) ?? { key, file: '', name: '', en: '', tint: '#8a7a66', order: 99, nav: false, footer: false, home: false, intro: '', bg: '', showDate: true, showSummary: true, auto: true, speed: 2.5 };
}

// 導覽列、選單、頁尾共用的連結：分類 + 分頁，照 nav.json 排順序、分層
// 網站上（後台也一樣）只出現最後的樣子；隱藏的只在後台「選單」側欄裡看得到（變淡）——all＝連隱藏的一起（給側欄用）
export type NavItem = { href: string; label: string; file: string; field: string; off: boolean; foot: boolean; kind: 'hall' | 'page'; children: NavItem[] }; // off＝不在頁首選單｜foot＝在頁尾
export async function getNavTree(withHidden = false): Promise<NavItem[]> {
  const all: NavItem[] = [
    ...HALL_LIST.filter((h) => h.nav || IS_PREVIEW || withHidden).map((h) => ({ href: url(`hall/${h.key}/`), label: h.name, file: h.file, field: 'name', off: !h.nav, foot: h.footer, kind: 'hall' as const, children: [] })),
  ];
  const byFile = new Map(all.map((x) => [x.file, x]));
  const used = new Set<string>();
  const take = (f: string) => { const x = byFile.get(f); if (!x || used.has(f)) return null; used.add(f); return x; };
  const tree: NavItem[] = [];
  for (const it of settings.nav.items || []) {
    const x = it && take(it.file);
    if (!x) continue; // 已經刪掉的就跳過
    for (const c of it.children || []) { const y = take(c); if (y) x.children.push(y); }
    tree.push(x);
  }
  for (const x of all) if (!used.has(x.file)) tree.push(x); // 新的接在最後面
  if (withHidden) return tree;
  const shown = (x: NavItem) => !x.off && !!x.label; // 隱藏的、還沒取名字的都不出現
  return tree.filter(shown).map((x) => ({ ...x, children: x.children.filter(shown) }));
}
// 頁尾的連結：同一份清單，拿掉「頁尾」關掉的
// 頁首選單關掉不影響頁尾；只有還沒公開的分頁、沒名字的不出現
const inFoot = (x: NavItem) => x.foot && !!x.label && !(x.kind === 'page' && x.off);
export const footNav = (tree: NavItem[]) => tree.filter(inFoot).map((x) => ({ ...x, children: x.children.filter(inFoot) }));
// 分組（Ann 12/22 定案）：Header、Footer 都是 about AME｜article｜photo
//   article＝放文章的資料夾（dear diary、reviews）收在一起，點 article 本身進全部文章頁
//   photo＝相冊集資料夾（album），下面列最新幾本相冊，點 photo 本身進相冊集頁
//   小書（about AME）這類自己一項
const isArticles = (x: NavItem) => x.kind === 'hall' && !HALL_LIST.find((h) => h.file === x.file && (h.book || h.album));
const isPhoto = (x: NavItem) => x.kind === 'hall' && !!HALL_LIST.find((h) => h.file === x.file && h.album);
// 一類一個名字（Ann 1/2）：選單、封面、頁尾、首頁那一區、頁面標題都用這裡，改資料夾的名稱就全部一起變
//   文章只有一個資料夾＝直接用它的名稱、點進它的頁面；兩個以上才收成一組（名稱＝Header 的 Articles group）
const artFolders = HALL_LIST.filter((h) => !h.book && !h.album);
export const ONE_ARTICLE = artFolders.length === 1 ? artFolders[0] : null;
export const NAMES = {
  article: ONE_ARTICLE?.name || settings.labels.navArticle || 'article',
  photo: HALL_LIST.find((h) => h.album)?.name || 'photography',
};
export const articleHref = () => url(ONE_ARTICLE ? `hall/${ONE_ARTICLE.key}/` : 'posts/');
// 資料夾在不在選單只看它自己有沒有 Hide、刪除；文章刪光了資料夾還是留著（Ann 1/2）
export type NavGroup = NavItem & { all?: boolean; group?: 'article' | 'photo' };
export function navGroups(items: NavItem[], albums: { href: string; label: string }[] = []): NavGroup[] {
  const out: NavGroup[] = [];
  const kids = items.filter(isArticles).flatMap((x) => [x, ...x.children]).filter((x) => x.label !== NAMES.article); // 跟整組同名的不重複列
  const photo = items.find(isPhoto);
  for (const x of items) {
    if (isArticles(x) && !ONE_ARTICLE) {
      if (out.some((o) => o.group === 'article')) continue;
      out.push({ href: url('posts/'), label: NAMES.article, file: FILES.labels, field: 'navArticle', off: false, foot: true, kind: 'page', children: kids, all: true, group: 'article' });
    } else if (isPhoto(x)) {
      if (x !== photo) continue;
      const children = albums.map((a) => ({ href: a.href, label: a.label, file: '', field: '', off: false, foot: true, kind: 'page' as const, children: [] }));
      out.push({ ...x, label: NAMES.photo, children, group: 'photo' }); // file 留著相冊集資料夾：Studio 的 Show in 關掉時馬上藏起來
    } else out.push(x);
  }
  return out;
}
export const footGroups = navGroups; // 頁尾跟頁首同一套分組
// 「What's new!」在資料夾清單裡排第幾個（nav.json 裡的 @latest；沒有＝最前面）
export const LATEST = '@latest';

// 產生站內連結（自動加上 /ame-museum 前綴）
export function url(path = '') {
  const b = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${b}/${path.replace(/^\//, '')}`;
}

// 正式網站上的路徑（瀏覽數用；後台的網址多了 /preview）
export const livePath = (path = '') => url(path).replace(/\/preview(?=\/)/, '');

// 日期顯示方式，可在後台「General → Date format」選
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const formatDate = (d: Date) => fmtIso(iso(d), settings.labels.dateFormat);
// 後台用：這一格放的是哪天、哪個資料夾（Studio 改 Date format、Folders 時馬上重寫這行字）；正式網站沒有
export function when(d?: Date, hall = '', hideHall = false): Record<string, string> {
  if (!IS_PREVIEW) return {};
  return { 'data-when': d ? iso(d) : '', ...(hall ? { 'data-whall': hall } : {}), ...(hideHall ? { 'data-nohall': '' } : {}) };
}
