// ===== 網站基本資料 =====
// 名稱、顏色、字型、封面封底存在 src/data/settings.json；分類存在 src/content/halls/
// 兩者都可以在後台直接改

import { getCollection } from 'astro:content';
import settings from './data/settings.json';

export { settings };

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
export type Hall = { key: string; name: string; en: string; tint: string; cover?: string; order: number; nav: boolean };
export const HALL_LIST: Hall[] = (await getCollection('halls'))
  .map((h) => ({ key: h.id, ...h.data }))
  .sort((a, b) => a.order - b.order);

// 用英文檔名找分類；找不到（例如分類被刪掉）時用檔名當名字，網站不會壞掉
export function getHall(key: string): Hall {
  return HALL_LIST.find((h) => h.key === key) ?? { key, name: key, en: '', tint: '#8a7a66', order: 99, nav: false };
}

// 產生站內連結（自動加上 /ame-museum 前綴）
export function url(path = '') {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}/${path.replace(/^\//, '')}`;
}

// 日期顯示成「2026 年 11 月 13 日」
export function formatDate(d: Date) {
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}
