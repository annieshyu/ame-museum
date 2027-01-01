// 搜尋用的資料：每篇文章的標題、分類、簡介、內文（去掉符號）、小縮圖，加上分類和分頁
// 網站建置時產生 /search.json，按放大鏡時才下載
import type { APIRoute } from 'astro';
import { getImage } from 'astro:assets';
import { getHall, getNavTree, navGroups, url, formatDate } from '../site';
import { getPosts, isAlbum, albumPhotos, getImage as postImage } from '../media';

// Markdown → 純文字
const plain = (md = '') =>
  md.replace(/```[\s\S]*?```/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ').replace(/[#>*_`~|-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 3000);

export const GET: APIRoute = async () => {
  const posts = await getPosts({ albums: true }); // 相冊也找得到
  const items = await Promise.all(posts.map(async (p) => {
    const img = postImage(p, p.data.cover) ?? (isAlbum(p) ? albumPhotos(p)[0]?.img : undefined);
    return {
      t: p.data.title,
      h: getHall(p.data.hall).name,
      d: p.data.date ? formatDate(p.data.date) : '',
      s: p.data.summary || '',
      g: p.data.tags,
      x: plain(p.body),
      u: url(isAlbum(p) ? `album/${p.id}/` : `posts/${p.id}/`),
      i: img ? (await getImage({ src: img, width: 160, format: 'webp' })).src : '',
    };
  }));
  // Quick links：跟頁首選單同一份清單（article 下面只列有文章的資料夾）
  const links = navGroups(await getNavTree()).flatMap((g) => [g, ...g.children]).map((x) => ({ t: x.label, u: x.href }));
  return new Response(JSON.stringify({ posts: items, links }), { headers: { 'Content-Type': 'application/json' } });
};
