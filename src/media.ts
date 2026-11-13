// 幫文章找到同資料夾裡的照片、影片、音樂檔
import { getCollection, type CollectionEntry } from 'astro:content';
import type { ImageMetadata } from 'astro';

export type Post = CollectionEntry<'posts'>;

// 所有文章資料夾裡的圖片（會自動壓縮、轉成適合手機的大小）
const images = import.meta.glob<{ default: ImageMetadata }>(
  '/src/content/posts/**/*.{jpg,jpeg,png,webp,avif,gif,JPG,JPEG,PNG,WEBP}',
  { eager: true },
);

// 所有文章資料夾裡的影音檔（直接複製到網站）
const files = import.meta.glob<string>(
  '/src/content/posts/**/*.{mp4,mov,webm,m4v,mp3,m4a,wav,aac,ogg,MP4,MOV,MP3,M4A}',
  { eager: true, query: '?url', import: 'default' },
);

// 把 ./cover.jpg 轉成完整路徑
function resolvePath(post: Post, rel: string) {
  const folder = (post.filePath ?? '').replace(/^\.?\/?/, '/').replace(/\/[^/]+$/, '');
  return `${folder}/${rel.replace(/^\.\//, '')}`;
}

export function getImage(post: Post, rel?: string): ImageMetadata | undefined {
  if (!rel) return undefined;
  return images[resolvePath(post, rel)]?.default;
}

export function getFile(post: Post, rel?: string): string | undefined {
  if (!rel || /^https?:/.test(rel)) return undefined;
  return files[resolvePath(post, rel)];
}

// 取得公開的文章，新的排前面
export async function getPosts() {
  const all = await getCollection('posts', (p) => !p.data.draft);
  return all.sort((a, b) => (b.data.date?.getTime() ?? 0) - (a.data.date?.getTime() ?? 0));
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
