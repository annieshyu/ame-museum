// 定義「文章」的格式：每篇文章是 src/content/posts/資料夾名/index.md
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const posts = defineCollection({
  // 只讀 index.md，並略過 _template 範本資料夾
  loader: glob({ pattern: ['**/index.md', '!_template/**'], base: './src/content/posts' }),
  schema: z.object({
    title: z.string().default(''), // 標題
    date: z.coerce.date().optional(), // 日期，例如 2026-11-13
    // 展廳（分類）：填分類的英文檔名，例如 diary；後台會存成檔案路徑，這裡只取檔名
    hall: z.string().default('text').transform((v) => v.split('/').pop()!.replace(/\.json$/, '')),
    summary: z.string().optional(), // 一句話簡介
    cover: z.string().optional(), // 封面照片，例如 ./cover.jpg
    video: z.union([z.string(), z.array(z.string())]).optional(), // YouTube / Vimeo 網址，或 ./clip.mp4（可放多個）
    audio: z.string().optional(), // 上傳的音檔（舊文章也可能是 SoundCloud 網址）
    audioLink: z.string().optional(), // SoundCloud 網址（後台另一個欄位）
    draft: z.boolean().default(false), // true = 先不公開
    featured: z.boolean().default(false), // true = 放進分類頁最上面的精選輪播
  }),
});

// 分頁（例如「關於我」）：每頁是 src/content/pages/資料夾名/index.md，網址是 /資料夾名/
const pages = defineCollection({
  loader: glob({ pattern: '**/index.md', base: './src/content/pages' }),
  schema: z.object({
    title: z.string().default(''), // 分頁標題，也是導覽列上顯示的名字
    order: z.number().default(1), // 導覽列排序，數字小的在前
    cover: z.string().optional(), // 封面照片
    draft: z.boolean().default(false), // true = 先不公開
  }),
});

// 頁面（分類和一般頁面合在一起）：每一頁是 src/content/halls/檔名.json，在後台「頁面」新增
const halls = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/halls' }),
  schema: z.object({
    name: z.string().default(''), // 名稱
    en: z.string().default(''), // 名稱上方的小字（可留空）
    tint: z.string().default('#8a7a66'), // 沒有封面時的底色
    cover: z.string().optional(), // 入口圖片，留空就用最新一篇的封面
    order: z.number().default(1), // 排序，數字小的在前
    nav: z.boolean().default(true), // 是否顯示在導覽列
    footer: z.boolean().default(true), // 是否顯示在頁尾的連結
    home: z.boolean().default(true), // 是否顯示在首頁的分類卡
    posts: z.boolean().default(true), // 這一頁放文章（像分類）；關掉＝只有文字的頁面（像「關於」）
    intro: z.string().default(''), // 頁面上的文字（標題下面）
    book: z.boolean().default(false), // 做成一本小書（手撕紙、縫線、便利貼書籤）
    tabs: z.array(z.string()).default([]), // 小書的書籤（每個書籤一頁，數量就是頁數）
  }),
});

export const collections = { posts, pages, halls };
