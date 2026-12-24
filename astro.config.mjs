// 網站設定：網址與子路徑（GitHub Pages 會放在 /ame-museum 底下）
import { defineConfig } from 'astro/config';
import { workTitle, workMeta } from './src/work-label.mjs';

// 內文裡後台上傳的照片寫成 /uploads/xxx.jpg，這裡改指向 src/assets/uploads，讓照片也會自動壓縮
function uploadsImages() {
  return (tree) => {
    const walk = (node) => {
      if (node.type === 'image' && node.url.startsWith('/uploads/')) node.url = node.url.replace('/uploads/', '@uploads/');
      node.children?.forEach(walk);
    };
    walk(tree);
  };
}

// 照片的作品標籤（Studio 編輯頁寫的格式，像攝影展牆上的說明牌）：
//   ![作品名稱](/uploads/x.jpg "地點|2026-12-06")   ← 照片（名稱、地點、日期）
//   *介紹文字*                                      ← 下一段斜體＝介紹（可以沒有）
//   ![A](a.jpg "地點|日期|介紹")![B](b.jpg "…")      ← 並排：同一段放兩三張，介紹寫在同一格
// 照片下面顯示：作品名稱, 年份／地點／介紹（格式在 src/work-label.mjs；Studio 的 Preview 在 compose.ts fillPage 照同一個樣子）
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const textOf = (n) => (n.value ?? '') + (n.children ?? []).map(textOf).join('');
const labelOf = (alt, place, day, about) => {
  const meta = workMeta(alt, place, day);
  return alt || meta || about
    ? `<div class="plabel" data-label="${esc(String(place) + '|' + String(day))}">${alt ? `<cite>${workTitle(alt, day)}</cite>` : ''}${meta ? `<span class="pl-m">${esc(meta)}</span>` : ''}${about ? `<span class="pl-a">${esc(about)}</span>` : ''}</div>`
    : '';
};
function photoLabels() {
  return (tree) => {
    const kids = tree.children;
    for (let i = 0; i < kids.length; i++) {
      const p = kids[i];
      const imgs = p.type === 'paragraph' ? p.children.filter((c) => !(c.type === 'text' && !c.value.trim())) : [];
      if (!imgs.length || imgs.some((x) => x.type !== 'image') || !imgs.some((x) => String(x.title ?? '').includes('|'))) continue;
      const read = (img) => { const [place = '', day = '', ...more] = String(img.title ?? '').split('|'); img.title = null; return [img.alt, place, day, more.join('|')]; };
      if (imgs.length > 1) { // 並排：說明在自己那張下面
        const cells = imgs.map((img) => { const html = labelOf(...read(img)); return { type: 'paragraph', data: { hName: 'figure' }, children: [img, ...(html ? [{ type: 'html', value: html }] : [])] }; });
        kids[i] = { type: 'paragraph', data: { hName: 'div', hProperties: { className: ['side'] } }, children: cells };
        continue;
      }
      const [alt, place, day, own] = read(imgs[0]);
      const nx = kids[i + 1];
      const isAbout = nx?.type === 'paragraph' && nx.children.length === 1 && nx.children[0].type === 'emphasis';
      const html = labelOf(alt, place, day, isAbout ? textOf(nx.children[0]) : own);
      kids.splice(i + 1, isAbout ? 1 : 0, ...(html ? [{ type: 'html', value: html }] : []));
    }
  };
}

// 正式網站用不到後台編輯程式：建置完把它的檔案刪掉，訪客的網站裡完全沒有
const base = process.env.SITE_BASE || '/ame-museum';
const noEditorOnLive = {
  name: 'no-editor-on-live',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      if (base.endsWith('/preview')) return;
      const fs = await import('node:fs');
      const assets = new URL('_astro/', dir);
      for (const f of fs.readdirSync(assets)) if (f.startsWith('Editor')) fs.rmSync(new URL(f, assets));
    },
  },
};

export default defineConfig({
  integrations: [noEditorOnLive],
  // 網站網址：Cloudflare 版建置時由 deploy.yml 給（SITE_URL），沒給就是 GitHub Pages
  site: process.env.SITE_URL || 'https://annieshyu.github.io',
  // 預覽網站建置時會改成 /ame-museum/preview（見 .github/workflows/deploy.yml）
  base,
  // 毛玻璃（Header Blur）：壓縮 CSS 時 Safari 和 Chrome 兩種寫法都要留著，不然 Chrome 看不到
  vite: { build: { cssTarget: ['safari16', 'chrome111', 'firefox113'] } },
  // 文章裡的照片自動產生多種尺寸，手機載入更快
  image: { layout: 'constrained', responsiveStyles: false },
  markdown: { remarkPlugins: [uploadsImages, photoLabels] },
});
