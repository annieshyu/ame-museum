// ===== 網站設定 =====
// 所有設定都存在 src/data/ 底下，可在後台「網站：…」各區直接改：
//   site.json 基本資料｜theme.json 外觀｜home.json 首頁｜footer.json 頁尾｜labels.json 其他文字｜nav.json 選單順序和子分頁
// 分類存在 src/content/halls/，文章在 src/content/posts/，分頁在 src/content/pages/

import { getCollection } from 'astro:content';
import siteRaw from './data/site.json';
import themeRaw from './data/theme.json';
import homeRaw from './data/home.json';
import footerRaw from './data/footer.json';
import labelsRaw from './data/labels.json';
import navRaw from './data/nav.json';
import { radiusCss } from './theme-css';

// 把後台存的值蓋在預設值上。後台存檔會刪掉空白欄位，沒填的就用預設，網站不會壞掉
function merge<T>(base: T, over: any): T {
  if (!over || typeof over !== 'object') return base;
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

const blankColors = { bg: '', text: '', accent: '', card: '', muted: '' };

export const settings = {
  site: merge({ title: 'AME museum', intro: '', favicon: '' }, siteRaw),
  theme: merge(
    {
      mode: 'auto', // 外觀：auto 跟著裝置｜light 永遠淺色｜dark 永遠深色
      titleFont: 'system', bodyFont: 'system',
      radius: 100 as number | string, // 卡片圓角（%，100＝22px）
      light: blankColors, dark: blankColors, // 每一格顏色，沒選就用 BASE_COLORS
      navLayout: 'split', // 導覽列排法：split 名稱左、連結右｜center 置中兩行｜menu 只有選單鈕
      navAlign: 'end', // 連結位置：start 緊接名稱｜center 置中｜end 靠右
      brandAlign: 'start', // 手機上名稱位置：start 靠左｜center 置中
      navBg: 'blur', // 導覽列背景：blur 毛玻璃｜solid 實色（舊的 clear＝毛玻璃＋在封面上透明）
      navClear: false, // 在封面上透明：最上面時透明，往下捲才出現底色
      menuStyle: 'full', // 選單打開的樣子：full 整頁大字｜drawer 側邊抽屜
      menuSize: 100 as number | string, // 選單文字大小（%，100＝28px）
      menuCollapse: true, // 選單裡的子分頁先收起來，點 ▸ 才展開
    },
    themeRaw,
  ),
  home: merge(
    {
      order: ['halls', 'latest'], // 封面下面各區的順序（後台可拖曳）
      // 首頁封面：背景（圖片／純色、圖片變暗 %）、文字（顏色、大小 %、上下位置、左右對齊）、高度（螢幕 %）
      hero: { style: 'image', image: '', color: '#1d1d1f', dim: 25, textColor: '#ffffff', title: '', subtitle: '', titleSize: 100, textPos: 'center', textAlign: 'center', height: 100 as number | string, arrow: true },
      // 展廳區：showCount 顯示幾件作品、cardSize 卡片大小 %
      halls: { show: true, title: '展廳', countText: '件作品', hideEmpty: false, showCount: true, cardSize: 100 },
      // 最新文章區：bigFirst 第一篇大卡片、showMeta 分類和日期、showSummary 簡介
      latest: { show: true, title: '最新展覽', count: 7, moreText: '查看全部', bigFirst: true, showMeta: true, showSummary: true },
    },
    homeRaw,
  ),
  footer: merge(
    {
      // 內容
      text: '', showText: true, links: true, extraLinks: [] as { label: string; url: string }[], icons: false, copyright: '', showCopyright: true,
      // 版面：layout left 置左｜center 置中｜split 左右兩邊；space 上下留白 %、size 文字大小 %、line 上方分隔線
      layout: 'left', space: 100, size: 100, line: true,
      // 外觀：背景圖片、圖片變暗 %、底色、文字顏色、連結顏色
      image: '', dim: 0, color: '', textColor: '', linkColor: '',
    },
    footerRaw,
  ),
  labels: merge(
    { allPosts: '所有文章', emptyHall: '這個展廳還在佈展中。', backHome: '回到大廳', prev: '上一間', next: '下一間', menu: '選單', dateFormat: 'zh' },
    labelsRaw,
  ),
  // 選單順序和子分頁：items 依序排，children 是放在它底下的子分頁（最多兩層）；沒列到的照預設順序接在後面
  nav: merge({ items: [] as { file: string; children?: string[] }[] }, navRaw),
};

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

// ===== 顏色（淺色／深色各一組）=====
// bg 整頁背景、text 文字、accent 連結和按鈕、card 卡片背景、muted 日期和說明小字
// 沒選的格子用這裡的原本顏色；每一格都在後台「設計 → 配色」自己選
type Palette = typeof blankColors;
export const BASE_COLORS: { light: Palette; dark: Palette } = {
  light: { bg: '#fbfbfd', text: '#1d1d1f', accent: '#0071e3', card: '#f5f5f7', muted: '#6e6e73' },
  dark: { bg: '#000000', text: '#f5f5f7', accent: '#2997ff', card: '#161617', muted: '#a1a1a6' },
};
export const COLORS = {
  light: merge(BASE_COLORS.light, settings.theme.light),
  dark: merge(BASE_COLORS.dark, settings.theme.dark),
};

// 圓角大小
export const RADIUS = radiusCss(settings.theme.radius);

// ===== 字型（Google Fonts 免費字型）=====
export const FONTS: Record<string, { name: string; css: string }> = {
  system: { name: '', css: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang TC', 'Helvetica Neue', 'Noto Sans TC', sans-serif" },
  'noto-sans': { name: 'Noto Sans TC', css: "'Noto Sans TC', sans-serif" },
  'noto-serif': { name: 'Noto Serif TC', css: "'Noto Serif TC', serif" },
  wenkai: { name: 'LXGW WenKai TC', css: "'LXGW WenKai TC', serif" },
  huninn: { name: 'Huninn', css: "'Huninn', sans-serif" },
};
export const font = (key: string) => FONTS[key] ?? FONTS.system;

// ===== 分類（展廳），依 order 排序 =====
export type HallKey = string;
export type Hall = { key: string; file: string; name: string; en: string; tint: string; cover?: string; order: number; nav: boolean; home: boolean };
export const HALL_LIST: Hall[] = (await getCollection('halls'))
  .map((h) => ({ key: h.id, file: h.filePath ?? `src/content/halls/${h.id}.json`, ...h.data }))
  .filter((h) => h.name || IS_PREVIEW) // 沒有名稱的分類不顯示（後台還是看得到，才能改）
  .sort((a, b) => a.order - b.order);

// 用檔名找分類；找不到（例如分類被刪掉）時回傳空名字，網站不會壞掉
export function getHall(key: string): Hall {
  return HALL_LIST.find((h) => h.key === key) ?? { key, file: '', name: '', en: '', tint: '#8a7a66', order: 99, nav: false, home: false };
}

// 導覽列、選單、頁尾共用的連結：分類 + 分頁，照 nav.json 排順序、分層
// 隱藏的（分類關掉導覽列、分頁先不公開）後台還看得到（變淡、標「已隱藏」），正式網站不會出現
export async function getPages() {
  return (await getCollection('pages', (p) => IS_PREVIEW || (!p.data.draft && !!p.data.title))).sort((a, b) => a.data.order - b.data.order);
}
export type NavItem = { href: string; label: string; file: string; field: string; off: boolean; kind: 'hall' | 'page'; children: NavItem[] };
export async function getNavTree(): Promise<NavItem[]> {
  const pages = await getPages();
  const all: NavItem[] = [
    ...HALL_LIST.filter((h) => h.nav || IS_PREVIEW).map((h) => ({ href: url(`hall/${h.key}/`), label: h.name, file: h.file, field: 'name', off: !h.nav, kind: 'hall' as const, children: [] })),
    ...pages.map((p) => ({ href: url(`${p.id}/`), label: p.data.title, file: p.filePath ?? '', field: 'title', off: p.data.draft, kind: 'page' as const, children: [] })),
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
  if (IS_PREVIEW) return tree;
  return tree.filter((x) => !x.off).map((x) => ({ ...x, children: x.children.filter((c) => !c.off) }));
}
// 攤平成一排（頁尾用）
export const flatNav = (tree: NavItem[]) => tree.flatMap((x) => [x, ...x.children]);

// 產生站內連結（自動加上 /ame-museum 前綴）
export function url(path = '') {
  const b = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${b}/${path.replace(/^\//, '')}`;
}

// 日期顯示方式，可在後台「網站：其他文字」選
export function formatDate(d: Date) {
  const [y, m, day] = [d.getFullYear(), d.getMonth() + 1, d.getDate()];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  switch (settings.labels.dateFormat) {
    case 'dot': return `${y}.${String(m).padStart(2, '0')}.${String(day).padStart(2, '0')}`;
    case 'en': return `${months[m - 1]} ${day}, ${y}`;
    default: return `${y} 年 ${m} 月 ${day} 日`;
  }
}
