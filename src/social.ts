// ===== 頁尾「自己加的連結」的小圖示：照網址自動認出是哪個網站 =====
// 線條風格的簡單圖示（顏色跟著頁尾連結顏色），認不出來的用「箭頭連結」圖示
const P: Record<string, string> = {
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="0.6" fill="currentColor"/>',
  youtube: '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="M10 9.2v5.6l4.8-2.8z" fill="currentColor"/>',
  threads: '<path d="M16.5 11.2c-.4-2.6-2.2-3.7-4.4-3.7-2.6 0-4.3 1.8-4.3 4.6 0 2.9 1.8 4.6 4.4 4.6 2 0 3.6-1.1 3.6-3 0-1.9-1.6-2.8-3.6-2.8-1.6 0-2.6.8-2.6 1.9 0 1 .8 1.6 1.9 1.6 1.7 0 2.7-1.4 2.7-3.6 0-3.7-1.9-6.3-5.4-6.3C5.6 4.5 3.5 7.6 3.5 12s2.2 7.5 6.6 7.5c2.6 0 4.6-1 5.8-2.6"/>',
  x: '<path d="M4 4l16 16M20 4L4 20"/>',
  facebook: '<path d="M14 21v-8h3l.5-3.5H14V7.6c0-1 .3-1.7 1.8-1.7h1.8V2.8c-.3 0-1.4-.1-2.6-.1-2.6 0-4.3 1.6-4.3 4.5v2.3H7.7V13h3V21"/>',
  spotify: '<circle cx="12" cy="12" r="9.5"/><path d="M7 9.5c3.5-1 7.3-.7 10 .9M7.6 12.6c2.9-.8 5.8-.5 8.1.8M8.2 15.5c2.2-.6 4.4-.4 6.2.6"/>',
  soundcloud: '<path d="M8 17.5h10a3.5 3.5 0 0 0 0-7 5.5 5.5 0 0 0-10-2.5zM5 10v7.5M2.5 12.5v5"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/>',
  link: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
};
export function socialKind(url: string) {
  const u = url.toLowerCase();
  if (u.startsWith('mailto:')) return 'mail';
  if (u.includes('instagram.')) return 'instagram';
  if (u.includes('youtube.') || u.includes('youtu.be')) return 'youtube';
  if (u.includes('threads.')) return 'threads';
  if (u.includes('twitter.') || /\/\/(www\.)?x\.com/.test(u)) return 'x';
  if (u.includes('facebook.') || u.includes('fb.com')) return 'facebook';
  if (u.includes('spotify.')) return 'spotify';
  if (u.includes('soundcloud.')) return 'soundcloud';
  return 'link';
}
export const socialSvg = (url: string) =>
  `<svg class="ico" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[socialKind(url)]}</svg>`;
