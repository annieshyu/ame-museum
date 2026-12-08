// ===== 網站基本資料 =====
// 名稱、展廳名字、顏色都存在 src/data/settings.json，可以在後台「網站設定」直接改

import settings from './data/settings.json';

export const SITE = {
  title: settings.title,
  intro: settings.intro, // 只在搜尋結果、分享連結時顯示
};

// 網站顏色（淺色／深色模式）
export const COLORS = { light: settings.light, dark: settings.dark };

// 四個展廳。key 是文章裡 hall: 要填的英文字（固定不變），名字和顏色可在後台改
export type HallKey = 'video' | 'music' | 'photo' | 'text';
export const HALLS: Record<HallKey, { name: string; en: string; tint: string }> = settings.halls;

// 產生站內連結（自動加上 /ame-museum 前綴）
export function url(path = '') {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}/${path.replace(/^\//, '')}`;
}

// 日期顯示成「2026 年 11 月 13 日」
export function formatDate(d: Date) {
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}
