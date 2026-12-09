// ===== 網站基本資料 =====
// 名稱、顏色、字型、封面封底存在 src/data/settings.json；分類存在 src/content/halls/
// 兩者都可以在後台直接改

import { getCollection } from 'astro:content';
import raw from './data/settings.json';

// 預設值：後台把某一格清空時（存檔會刪掉空白欄位），就用這裡的值，網站不會壞掉
const DEFAULTS = {
  title: 'AME museum',
  intro: '',
  favicon: '',
  titleFont: 'system',
  bodyFont: 'system',
  hero: { style: 'image', image: '', color: '#1d1d1f', textColor: '#ffffff', title: '', subtitle: '', arrow: true },
  light: { bg: '#fbfbfd', text: '#1d1d1f', accent: '#0071e3', card: '#f5f5f7', muted: '#6e6e73' },
  dark: { bg: '#000000', text: '#f5f5f7', accent: '#2997ff', card: '#161617', muted: '#a1a1a6' },
  home: { showHalls: true, hallsTitle: '展廳', countText: '件作品', showLatest: true, latestTitle: '最新展覽' },
  labels: { emptyHall: '這個展廳還在佈展中。', backHome: '回到大廳', prev: '上一間', next: '下一間', dateFormat: 'zh' },
  footer: { text: '', color: '', textColor: '', image: '', copyright: '' },
};

// 把後台存的值蓋在預設值上（只蓋有填的欄位）
function merge<T>(base: T, over: any): T {
  if (!over || typeof over !== 'object') return base;
  const out: any = { ...base };
  for (const k of Object.keys(base as any)) {
    const v = over[k];
    if (v === undefined || v === null || v === '') continue;
    out[k] = typeof (base as any)[k] === 'object' ? merge((base as any)[k], v) : v;
  }
  return out;
}

export const settings = merge(DEFAULTS, raw);

export const SITE = {
  title: settings.title,
  intro: settings.intro, // 只在搜尋結果、分享連結時顯示
};

// 網站顏色（淺色／深色模式）
export const COLORS = { light: settings.light, dark: settings.dark };

// 可選的字型（Google Fonts 免費字型）。key 是後台選單存的值
export const FONTS: Record<string, { name: string; css: string }> = {
  system: { name: '', css: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang TC', 'Helvetica Neue', 'Noto Sans TC', sans-serif" },
  'noto-sans': { name: 'Noto Sans TC', css: "'Noto Sans TC', sans-serif" },
  'noto-serif': { name: 'Noto Serif TC', css: "'Noto Serif TC', serif" },
  wenkai: { name: 'LXGW WenKai TC', css: "'LXGW WenKai TC', serif" },
  huninn: { name: 'Huninn', css: "'Huninn', sans-serif" },
};
export const font = (key: string) => FONTS[key] ?? FONTS.system;

// 分類（展廳），依 order 排序
export type HallKey = string;
export type Hall = { key: string; name: string; en: string; tint: string; cover?: string; order: number; nav: boolean; home: boolean };
export const HALL_LIST: Hall[] = (await getCollection('halls'))
  .map((h) => ({ key: h.id, ...h.data }))
  .sort((a, b) => a.order - b.order);

// 用英文檔名找分類；找不到（例如分類被刪掉）時用檔名當名字，網站不會壞掉
export function getHall(key: string): Hall {
  return HALL_LIST.find((h) => h.key === key) ?? { key, name: '', en: '', tint: '#8a7a66', order: 99, nav: false, home: false };
}

// 產生站內連結（自動加上 /ame-museum 前綴）
export function url(path = '') {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}/${path.replace(/^\//, '')}`;
}

// 日期顯示方式，可在後台「網站設定 → 前台文字」選
export function formatDate(d: Date) {
  const [y, m, day] = [d.getFullYear(), d.getMonth() + 1, d.getDate()];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  switch (settings.labels.dateFormat) {
    case 'dot': return `${y}.${String(m).padStart(2, '0')}.${String(day).padStart(2, '0')}`;
    case 'en': return `${months[m - 1]} ${day}, ${y}`;
    default: return `${y} 年 ${m} 月 ${day} 日`;
  }
}
