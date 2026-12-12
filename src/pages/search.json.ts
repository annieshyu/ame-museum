// 搜尋用的資料：每篇文章的標題、分類、簡介、內文（去掉符號）、小縮圖，加上分類和分頁
// 網站建置時產生 /search.json，按放大鏡時才下載
import type { APIRoute } from 'astro';
import { getImage } from 'astro:assets';
import { getHall, HALL_LIST, getPages, url, formatDate } from '../site';
import { getPosts, getImage as postImage } from '../media';

// Markdown → 純文字
const plain = (md = '') =>
  md.replace(/```[\s\S]*?```/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ').replace(/[#>*_`~|-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 3000);

export const GET: APIRoute = async () => {
  const posts = await getPosts();
  const items = await Promise.all(posts.map(async (p) => {
    const img = postImage(p, p.data.cover);
    return {
      t: p.data.title,
      h: getHall(p.data.hall).name,
      d: p.data.date ? formatDate(p.data.date) : '',
      s: p.data.summary || '',
      x: plain(p.body),
      u: url(`posts/${p.id}/`),
      i: img ? (await getImage({ src: img, width: 160, format: 'webp' })).src : '',
    };
  }));
  const links = [
    ...HALL_LIST.filter((h) => h.name && h.nav).map((h) => ({ t: h.name, u: url(`hall/${h.key}/`) })),
    ...(await getPages()).filter((p) => !p.data.draft && p.data.title).map((p) => ({ t: p.data.title, u: url(`${p.id}/`) })),
  ];
  return new Response(JSON.stringify({ posts: items, links }), { headers: { 'Content-Type': 'application/json' } });
};
