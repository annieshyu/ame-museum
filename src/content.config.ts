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
    hall: z.string().default('article').transform((v) => v.split('/').pop()!.replace(/\.json$/, '')),
    summary: z.string().optional(), // 一句話簡介
    cover: z.string().optional(), // 封面照片，例如 ./cover.jpg
    video: z.union([z.string(), z.array(z.string())]).optional(), // YouTube / Vimeo 網址，或 ./clip.mp4（可放多個）
    audio: z.string().optional(), // 上傳的音檔（舊文章也可能是 SoundCloud 網址）
    audioLink: z.string().optional(), // SoundCloud 網址（後台另一個欄位）
    draft: z.boolean().default(false), // true = 先不公開
    featured: z.boolean().default(false), // true = 放進分類頁最上面的精選輪播
    tags: z.array(z.coerce.string()).nullish().transform((v) => v ?? []), // tag：顯示在介紹下面，點了打開搜尋
    look: z.enum(['rows', 'gallery', 'square']).default('rows').catch('rows'), // 相冊：一進來的排法
    slideshow: z.coerce.number().default(0).catch(0), // 相冊：點開照片後幾秒自動換下一張；0＝不自動換
    hidePlaces: z.boolean().default(false), // 相冊：網站上不顯示照片的地點
    pin: z.boolean().default(false), // true = 置頂：在資料夾裡排最前面（後台文章「⋯」→ Pin）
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
    onHome: z.boolean().optional(), // 相簿、書櫃：首頁要不要有自己那一區（沒設定＝有）
    onCover: z.boolean().optional(), // 是否顯示在封面名稱下面那一排（沒設定＝跟頁首一樣）
    home: z.boolean().default(true), // 是否顯示在首頁的分類卡
    intro: z.string().default(''), // 頁面上的文字（標題下面）
    bg: z.string().default(''), // 這一頁的底色（空白＝全站底色）
    showDate: z.boolean().default(true), // 文章卡片：日期
    showSummary: z.boolean().default(true), // 文章卡片：簡介
    auto: z.boolean().default(true), // Featured 自動換
    speed: z.number().default(2.5), // Featured 幾秒換一篇
    showFeatured: z.boolean().default(true), // Featured 輪播的眼睛
    book: z.boolean().default(false), // 做成一本小書（手撕紙、縫線、便利貼書籤）
    shelf: z.boolean().default(false), // 書櫃（bookshelf）：要跟 book 一起開（book＝自己一種版面、不放文章的資料夾）；書的資料在 src/data/books.json
    album: z.boolean().default(false), // 相冊集（Header、Footer 的 photo）：裡面每一「篇」是一本相冊，內文的照片就是相冊的照片
    tabs: z.array(z.string()).default([]), // 小書的書籤（每個書籤一頁，數量就是頁數）
  }),
});

export const collections = { posts, halls };
