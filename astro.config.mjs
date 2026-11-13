// 網站設定：網址與子路徑（GitHub Pages 會放在 /ame-museum 底下）
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://annieshyu.github.io',
  base: '/ame-museum',
  // 文章裡的照片自動產生多種尺寸，手機載入更快
  image: { layout: 'constrained', responsiveStyles: false },
});
