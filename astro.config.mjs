// 網站設定：網址與子路徑（GitHub Pages 會放在 /ame-museum 底下）
import { defineConfig } from 'astro/config';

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
  // 文章裡的照片自動產生多種尺寸，手機載入更快
  image: { layout: 'constrained', responsiveStyles: false },
  markdown: { remarkPlugins: [uploadsImages] },
});
