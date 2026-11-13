// ===== 網站基本資料：想改名稱、標語、展廳名字，改這裡就好 =====

export const SITE = {
  title: 'AME museum',
  tagline: '我的雲端美術館',
  intro: '收藏影像、聲音、畫面與文字。每一篇文章，都是一間展覽室。',
};

// 四個展廳。key 是文章裡 hall: 要填的英文字
export const HALLS = {
  video: { name: '影像', en: 'Film', tint: '#5b2a86' },
  music: { name: '音樂', en: 'Sound', tint: '#1e5f8c' },
  photo: { name: '圖片', en: 'Image', tint: '#e8915a' },
  text: { name: '文字', en: 'Words', tint: '#8a7a66' },
} as const;

export type HallKey = keyof typeof HALLS;

// 產生站內連結（自動加上 /ame-museum 前綴）
export function url(path = '') {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}/${path.replace(/^\//, '')}`;
}

// 日期顯示成「2026 年 11 月 13 日」
export function formatDate(d: Date) {
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}
