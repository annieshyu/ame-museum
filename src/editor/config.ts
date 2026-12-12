// 編輯程式的設定：建置網站時由 Editor.astro 寫進頁面（顏色、分類清單…）
// 選單裡的一項：分類或分頁；off＝隱藏
export type NavItem = { href: string; label: string; file: string; field: string; off: boolean; kind: 'hall' | 'page'; children: NavItem[] };
export type Cfg = {
  repo: string; // annieshyu/ame-museum
  branch: string; // main
  base: string; // 後台網址前綴 /ame-museum/preview
  live: string; // 正式網站網址
  build: string; // 這一頁是哪一次建置
  colors: [string, string, string][]; // 100 色
  colorBase: { light: Record<string, string>; dark: Record<string, string> }; // 沒選顏色時用的原本顏色
  fonts: Record<string, { name: string; css: string }>;
  nav: NavItem[]; // 選單（樹狀，最多兩層）
  halls: { file: string; key: string; name: string; order: number }[];
  pages: { file: string; title: string; order: number; draft: boolean; href: string }[];
  allHalls: { file: string; key: string; name: string }[]; // 文章選分類用
  goatcounter: string; // 瀏覽數服務的代碼（空白＝還沒設定）
  posts: { id: string; title: string; hall: string }[]; // 首頁What's new!「自訂順序」用
};
export const CFG: Cfg = JSON.parse(document.getElementById('ed-config')!.textContent!);
