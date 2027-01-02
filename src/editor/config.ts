// 編輯程式的設定：建置網站時由 Editor.astro 寫進頁面（顏色、分類清單…）
// 選單裡的一項：分類或分頁；off＝隱藏
// kind：hall 資料夾｜page 舊式頁面｜latest＝What's new!（首頁最新文章那一區，不是連結）；foot＝出現在頁尾
export type NavItem = { href: string; label: string; file: string; field: string; off: boolean; foot?: boolean; kind: 'hall' | 'page' | 'latest'; children: NavItem[] };
export type Cfg = {
  repo: string; // annieshyu/ame-museum
  branch: string; // main
  base: string; // 後台網址前綴 /ame-museum/preview
  live: string; // 正式網站網址
  build: string; // 這一頁是哪一次建置
  colors: [string, string, string][]; // 100 色
  colorBase: Record<string, string>; // 沒選顏色時用的原本顏色
  fonts: Record<string, { name: string; css: string }>;
  nav: NavItem[]; // 資料夾清單（樹狀，最多兩層）
  navLatest: number; // What's new! 排在清單第幾個
  halls: { file: string; key: string; name: string; order: number }[];
  pages: { file: string; title: string; order: number; draft: boolean; href: string }[];
  allHalls: { file: string; key: string; name: string }[]; // 文章選分類用
  siteTitle: string; // 網站名稱
  logo: boolean; // Header 的 Logo 開關
  groups: { article: string; photo: string; all: string; group: string; albums: { href: string; label: string }[] }; // 分組
  dateFormat: string; // 日期顯示方式
  defaultHero: string; // 預設封面照片
  goatcounter: string; // 瀏覽數服務的代碼（空白＝還沒設定）
  posts: { id: string; title: string; hall: string; draft?: boolean; pin?: boolean; vid?: boolean; href?: string; file?: string; cap?: boolean; date?: string; thumb?: string; tags?: string[] }[]; // cap＝內文裡有照片說明
  sections: { latest: Record<string, any>; all: Record<string, any>; photos: Record<string, any> }; // What's new!、All articles 現在的設定
  blocks: { id: string; type: string; name: string; show: boolean; hall: string }[]; // 首頁區塊
  postBg: string;
  hallInfo: { file: string; key: string; album?: boolean; book?: boolean; shelf?: boolean; onHome?: boolean; bg: string; onCover: boolean }[]; // 首頁What's new!「自訂順序」用
};
export const CFG: Cfg = JSON.parse(document.getElementById('ed-config')!.textContent!);
