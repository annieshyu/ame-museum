// 編輯程式的設定：建置網站時由 Editor.astro 寫進頁面（顏色、配色組合、分類清單…）
export type Cfg = {
  repo: string; // annieshyu/ame-museum
  branch: string; // main
  base: string; // 後台網址前綴 /ame-museum/preview
  live: string; // 正式網站網址
  build: string; // 這一頁是哪一次建置
  colors: [string, string, string][]; // 100 色
  palettes: Record<string, { light: Record<string, string>; dark: Record<string, string> }>;
  fonts: Record<string, { name: string; css: string }>;
  radius: Record<string, string>;
  halls: { file: string; key: string; name: string; order: number }[];
  pages: { file: string; title: string; order: number; draft: boolean; href: string }[];
  allHalls: { file: string; name: string }[]; // 文章選分類用
};
export const CFG: Cfg = JSON.parse(document.getElementById('ed-config')!.textContent!);
