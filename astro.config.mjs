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

export default defineConfig({
  site: 'https://annieshyu.github.io',
  // 預覽網站建置時會改成 /ame-museum/preview（見 .github/workflows/deploy.yml）
  base: process.env.SITE_BASE || '/ame-museum',
  // 文章裡的照片自動產生多種尺寸，手機載入更快
  image: { layout: 'constrained', responsiveStyles: false },
  markdown: { remarkPlugins: [uploadsImages] },
});
