// 定義「文章」的格式：每篇文章是 src/content/posts/資料夾名/index.md
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const posts = defineCollection({
  // 只讀 index.md，並略過 _template 範本資料夾
  loader: glob({ pattern: ['**/index.md', '!_template/**'], base: './src/content/posts' }),
  schema: z.object({
    title: z.string(), // 標題（必填）
    date: z.coerce.date().optional(), // 日期，例如 2026-11-13
    hall: z.enum(['video', 'music', 'photo', 'text']).default('text'), // 展廳
    summary: z.string().optional(), // 一句話簡介
    cover: z.string().optional(), // 封面照片，例如 ./cover.jpg
    video: z.union([z.string(), z.array(z.string())]).optional(), // YouTube / Vimeo 網址，或 ./clip.mp4（可放多個）
    audio: z.string().optional(), // ./song.mp3 或 SoundCloud 網址
    draft: z.boolean().default(false), // true = 先不公開
  }),
});

export const collections = { posts };
