// 幫文章找到同資料夾裡的照片、影片、音樂檔
import { getCollection, type CollectionEntry } from 'astro:content';
import type { ImageMetadata } from 'astro';
import { homeBlocks, HALL_LIST } from './site';

export type Post = CollectionEntry<'posts'>;
// 文章或分頁都可以（只需要知道檔案在哪個資料夾）
type Entry = { filePath?: string };

// 文章資料夾、分頁資料夾、後台上傳資料夾裡的圖片（會自動壓縮、轉成適合手機的大小）
const images = import.meta.glob<{ default: ImageMetadata }>(
  ['/src/content/**/*.{jpg,jpeg,png,webp,avif,gif,JPG,JPEG,PNG,WEBP}', '/src/assets/uploads/**/*.{jpg,jpeg,png,webp,avif,gif,JPG,JPEG,PNG,WEBP}'],
  { eager: true },
);

// 文章資料夾、後台上傳資料夾裡的影音檔（直接複製到網站）
const files = import.meta.glob<string>(
  ['/src/content/**/*.{mp4,mov,webm,m4v,mp3,m4a,wav,aac,ogg,MP4,MOV,MP3,M4A}', '/src/assets/uploads/**/*.{mp4,mov,webm,m4v,mp3,m4a,wav,aac,ogg,MP4,MOV,MP3,M4A}'],
  { eager: true, query: '?url', import: 'default' },
);

// 後台上傳的檔案會寫成 /uploads/檔名，實際放在 src/assets/uploads/
const UPLOAD = /^(?:\/uploads|@uploads)\//;

// 把 ./cover.jpg 或 /uploads/xxx.jpg 轉成完整路徑
function resolvePath(post: Entry, rel: string) {
  if (UPLOAD.test(rel)) return rel.replace(UPLOAD, '/src/assets/uploads/');
  const folder = (post.filePath ?? '').replace(/^\.?\/?/, '/').replace(/\/[^/]+$/, '');
  return `${folder}/${rel.replace(/^\.\//, '')}`;
}

export function getImage(post: Entry, rel?: string): ImageMetadata | undefined {
  if (!rel) return undefined;
  return images[resolvePath(post, rel)]?.default;
}

// 網站設定裡的圖片（例如首頁大圖）
export function getUpload(rel?: string): ImageMetadata | undefined {
  if (!rel || !UPLOAD.test(rel)) return undefined;
  return images[rel.replace(UPLOAD, '/src/assets/uploads/')]?.default;
}

export function getFile(post: Entry, rel?: string): string | undefined {
  if (!rel || /^https?:/.test(rel)) return undefined;
  return files[resolvePath(post, rel)];
}

// 取得公開的文章，新的排前面（後台連「先不公開」的也列出來，標成半透明）
export async function getPosts(opt: { albums?: boolean } = {}) {
  const preview = import.meta.env.BASE_URL.replace(/\/$/, '').endsWith('/preview');
  const all = await getCollection('posts', (p) => (preview || !p.data.draft) && (opt.albums || !isAlbum(p)));
  return all.sort((a, b) => (b.data.date?.getTime() ?? 0) - (a.data.date?.getTime() ?? 0));
}

// ===== 相冊（photo）=====
// 相冊集資料夾（album: true）裡的每一篇＝一本相冊；不算文章，不出現在 What's new!、All articles、上下篇
export const ALBUM_HALLS = new Set(HALL_LIST.filter((h) => h.album).map((h) => h.key));
export const isAlbum = (p: Post) => ALBUM_HALLS.has(p.data.hall);
export async function getAlbums(hall?: string) {
  return (await getPosts({ albums: true })).filter((p) => (hall ? p.data.hall === hall : isAlbum(p)));
}
// 一本相冊的照片：內文裡的每一張照片，照順序；照片下一行的斜體字＝圖說
// 相冊的照片：內文裡每張照片＋作品標籤（Studio 發文的格式：![名稱](網址 "地點|日期")，下一段斜體＝介紹）
export function albumPhotos(p: Post) {
  const out: { img: ImageMetadata; alt: string; cap: string; src: string; place: string; day: string }[] = [];
  const lines = (p.body ?? '').split('\n');
  lines.forEach((ln, i) => {
    for (const m of ln.matchAll(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?[^)]*\)/g)) {
      const img = getImage(p, m[2]);
      if (!img) continue;
      const next = (lines.slice(i + 1).find((x) => x.trim()) ?? '').trim();
      const cap = /^\*[^*].*\*$/.test(next) ? next.slice(1, -1) : '';
      const [place = '', day = ''] = (m[3] ?? '').split('|');
      out.push({ img, alt: m[1], cap, src: m[2], place, day }); // src：內文裡原本寫的路徑
    }
  });
  return out;
}
// 作品標籤上的日期：Dec 6, 2026
export const labelDay = (d: string) => { const t = new Date(d + 'T12:00:00Z'); return d && !isNaN(+t) ? t.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : ''; };

// 首頁文章區的排序：選分類、依照發布時間（已經是新到舊）或自訂順序（後台排的）
export function sortPosts(posts: Post[], opt: any) {
  // hall：一個資料夾（字）或幾個資料夾（陣列，Studio What's new! 的 Folders 複選）；空＝全部
  const hs = [opt.hall ?? []].flat().filter(Boolean);
  let list = hs.length ? posts.filter((p) => hs.includes(p.data.hall)) : posts;
  if (opt.sort === 'custom') {
    const at = (id: string) => { const i = [opt.custom ?? []].flat().indexOf(id); return i < 0 ? 9999 : i; };
    list = [...list].sort((a, b) => at(a.id) - at(b.id));
  }
  return list;
}

// 閱讀順序＝首頁 What's new! 輪播的順序（Ann 2026-12-14：順序由她在後台排）
//   文章頁的 PREVIOUS／NEXT、首頁預覽的左右都照這個：NEXT＝輪播往右的下一張，到最後接回第一張
//   輪播只選某個分類時，其他文章照發布時間接在後面；「瀏覽數」只在瀏覽器裡排，這裡照發布時間
export async function getReadingOrder() {
  const posts = await getPosts();
  const list = sortPosts(posts, homeBlocks().find((b) => b.id === 'latest')?.opt ?? {});
  return [...list, ...posts.filter((p) => !list.includes(p))];
}

// 把 YouTube / Vimeo 網址轉成可以嵌入的播放器網址
export function embedUrl(link?: string): string | undefined {
  if (!link) return undefined;
  const yt = link.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0&playsinline=1`;
  const vm = link.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}?dnt=1`;
  return undefined;
}

// 文章卡片上自動播放的影片：文章裡第一個「上傳的影片檔」（YouTube 不算）
export function cardVideo(post: Post): string | undefined {
  for (const v of [post.data.video ?? []].flat()) {
    const f = /\.(mp4|mov|webm|m4v)$/i.test(v) ? getFile(post, v) : undefined;
    if (f) return f;
  }
  return undefined;
}
