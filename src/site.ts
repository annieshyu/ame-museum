// ===== 網站設定 =====
// 所有設定都存在 src/data/ 底下，可在後台「網站：…」各區直接改：
//   site.json 基本資料｜theme.json 外觀｜home.json 首頁｜footer.json 頁尾｜labels.json 其他文字
// 分類存在 src/content/halls/，文章在 src/content/posts/，分頁在 src/content/pages/

import { getCollection } from 'astro:content';
import siteRaw from './data/site.json';
import themeRaw from './data/theme.json';
import homeRaw from './data/home.json';
import footerRaw from './data/footer.json';
import labelsRaw from './data/labels.json';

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
    { preset: 'classic', titleFont: 'system', bodyFont: 'system', radius: 'large', light: blankColors, dark: blankColors },
    themeRaw,
  ),
  home: merge(
    {
      order: ['halls', 'latest'], // 封面下面各區的順序（後台可拖曳）
      hero: { style: 'image', image: '', color: '#1d1d1f', textColor: '#ffffff', title: '', subtitle: '', height: 'full', arrow: true },
      halls: { show: true, title: '展廳', countText: '件作品', hideEmpty: false },
      latest: { show: true, title: '最新展覽', count: 7, moreText: '查看全部' },
    },
    homeRaw,
  ),
  footer: merge({ text: '', links: true, color: '', textColor: '', image: '', copyright: '' }, footerRaw),
  labels: merge(
    { allPosts: '所有文章', emptyHall: '這個展廳還在佈展中。', backHome: '回到大廳', prev: '上一間', next: '下一間', menu: '選單', dateFormat: 'zh' },
    labelsRaw,
  ),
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

// ===== 配色組合（淺色／深色模式各一組）=====
// bg 底色、text 文字、accent 連結與強調、card 卡片底色、muted 灰色小字
type Palette = typeof blankColors;
export const PALETTES: Record<string, { light: Palette; dark: Palette }> = {
  classic: { // 經典白（Apple 風）
    light: { bg: '#fbfbfd', text: '#1d1d1f', accent: '#0071e3', card: '#f5f5f7', muted: '#6e6e73' },
    dark: { bg: '#000000', text: '#f5f5f7', accent: '#2997ff', card: '#161617', muted: '#a1a1a6' },
  },
  warm: { // 暖米色
    light: { bg: '#f7f3ec', text: '#3b2f25', accent: '#b5651d', card: '#efe7da', muted: '#7a6a5a' },
    dark: { bg: '#1c1814', text: '#f1e9dd', accent: '#e0a96d', card: '#28221c', muted: '#b0a393' },
  },
  paper: { // 紙本灰（黑白極簡）
    light: { bg: '#f4f4f2', text: '#2b2b2b', accent: '#2b2b2b', card: '#e9e9e6', muted: '#76766f' },
    dark: { bg: '#161616', text: '#ececea', accent: '#ececea', card: '#222221', muted: '#9a9a95' },
  },
  mist: { // 霧藍
    light: { bg: '#f2f5f8', text: '#1f2a36', accent: '#3a6ea5', card: '#e6ecf2', muted: '#66788a' },
    dark: { bg: '#0e141a', text: '#e7eef5', accent: '#7fb0e3', card: '#18212a', muted: '#8fa1b3' },
  },
  sakura: { // 櫻花粉
    light: { bg: '#fbf6f6', text: '#3a2a2e', accent: '#c0587a', card: '#f3e8ea', muted: '#8a7076' },
    dark: { bg: '#1a1214', text: '#f5e9ec', accent: '#e89ab3', card: '#261b1e', muted: '#b39aa1' },
  },
  ink: { // 墨黑（永遠深色）
    light: { bg: '#0b0b0c', text: '#f2f2f2', accent: '#d4af37', card: '#18181a', muted: '#9b9b9b' },
    dark: { bg: '#0b0b0c', text: '#f2f2f2', accent: '#d4af37', card: '#18181a', muted: '#9b9b9b' },
  },
};

// 最後用的顏色：選好的配色組合，再蓋上「自訂顏色」有填的格子
const base = PALETTES[settings.theme.preset] ?? PALETTES.classic;
export const COLORS = {
  light: merge(base.light, settings.theme.light),
  dark: merge(base.dark, settings.theme.dark),
};

// 圓角大小
export const RADIUS = ({ large: '22px', medium: '12px', none: '0px' } as Record<string, string>)[settings.theme.radius] ?? '22px';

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

// 導覽列與頁尾共用的連結：分類 + 分頁
// 後台也列出「先不公開」的分頁（標成半透明），才點得進去改；正式網站不會出現
export async function getPages() {
  return (await getCollection('pages', (p) => IS_PREVIEW || (!p.data.draft && !!p.data.title))).sort((a, b) => a.data.order - b.data.order);
}
export async function getNavLinks() {
  const pages = await getPages();
  return [
    ...HALL_LIST.filter((h) => h.nav).map((h) => ({ href: url(`hall/${h.key}/`), label: h.name, file: h.file, field: 'name', off: false, kind: 'hall' })),
    ...pages.map((p) => ({ href: url(`${p.id}/`), label: p.data.title, file: p.filePath, field: 'title', off: p.data.draft, kind: 'page' })),
  ];
}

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
