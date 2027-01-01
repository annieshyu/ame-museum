// ===== 把顏色設定變成網頁用的 CSS（網站和後台編輯程式共用同一套算法）=====
type Colors = Record<string, string>;

// 由底色和文字顏色自動算出導覽列半透明底、分隔線
export const alpha = (hex: string, a: number) => {
  let x = (hex || '').replace('#', '').trim();
  if (x.length === 3) x = [...x].map((c) => c + c).join(''); // #abc 也能用
  const n = parseInt(x.padEnd(6, '0').slice(0, 6), 16) || 0;
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
const vars = (c: Colors) =>
  `--bg:${c.bg};--text:${c.text};--accent:${c.accent};--bg-alt:${c.card};--muted:${c.muted};` +
  `--nav:${alpha(c.bg, 0.9)};--line:${alpha(c.text, 0.12)}`; // 頁首：深藍只透一點點（90%），全站一樣

// 網站只有一組顏色（深色），不跟著裝置切換
export function themeCss(colors: Colors, radius: string) {
  return `html:root{${vars(colors)};--radius:${radius};color-scheme:dark}`;
}

// ===== 大小、程度類的設定：一律存成百分比（後台用滑桿，每 5% 一格）=====
// 舊的文字選項（例如 large、full）自動換成對應的百分比，舊資料不會壞
export const LEVELS: Record<string, { def: number; min: number; max: number; old: Record<string, number> }> = {
  radius: { def: 10, min: 0, max: 200, old: { large: 100, medium: 55, none: 0 } }, // 卡片圓角：100% = 22px
  menuSize: { def: 100, min: 50, max: 150, old: { l: 100, m: 82, s: 68 } }, // 選單文字：100% = 28px
  navGap: { def: 100, min: 0, max: 300, old: {} }, // 頁首資料夾之間的距離：100% = 電腦約 32px、手機 16px
  photoColor: { def: 100, min: 30, max: 100, old: {} }, // 照片顏色：100% 原色，越小越淡
  heroHeight: { def: 100, min: 30, max: 100, old: { full: 100, tall: 75, medium: 55 } }, // 首頁封面：螢幕高度的 %
};
export function pct(kind: string, v: unknown): number {
  const L = LEVELS[kind];
  if (typeof v === 'string' && v in L.old) return L.old[v];
  const n = Number(v);
  if (v === '' || v == null || !Number.isFinite(n)) return L.def;
  return Math.min(L.max, Math.max(L.min, n));
}
export const radiusCss = (v: unknown) => `${Math.round((22 * pct('radius', v)) / 100)}px`;
export const menuScale = (v: unknown) => String(pct('menuSize', v) / 100);
export const navGap = (v: unknown) => String(pct('navGap', v) / 100);
// 照片變淡：降低彩度、同時稍微提亮（才不會變灰、變暗）
export const photoFilter = (v: unknown) => { const s = pct('photoColor', v) / 100; return s >= 1 ? 'none' : `saturate(${s}) brightness(${(1 + (1 - s) * 0.15).toFixed(3)})`; };
export const heroH = (v: unknown) => `${pct('heroHeight', v)}svh`;

// ===== 首頁放文章的區塊（What's new!、All articles…）：同一套設定、同一份預設值（網站和 Studio 共用）=====
const POSTS = {
  layout: 'wheel', // gallery 畫廊｜columns 三欄錯落｜wheel 輪盤｜grid 格子｜strip 直欄（Studio 叫 Columns）
  bg: '', // 底色（空白＝全站底色）
  hall: '' as string | string[], sort: 'date', custom: [] as string[], count: 7, // 放哪些資料夾（空白＝全部）、排序、最多幾篇（直欄＝每個資料夾各幾篇）
  visible: 3, bigFirst: true, cover: true, showMeta: true, showSummary: true, auto: false, speed: 2.5, video: true,
};
export const SECTIONS = { // title 空白＝跟資料夾同名（site.ts 的 NAMES）
  latest: { ...POSTS, title: "What's new!" },
  all: { ...POSTS, title: '', layout: 'strip', bg: '#DDCFB5', auto: true, speed: 3 },
  photos: { ...POSTS, title: '', layout: 'cover', bg: '#EAEEEE', count: 50, auto: true, speed: 3, motion: 'over', dir: 'left' }, // 所有相簿：名單＋大封面
};
export const viewOf = (v: unknown) => (['gallery', 'columns', 'grid', 'strip'].includes(String(v)) ? String(v) : 'wheel');
// 一區自己的底色：底色淺就配深色字、底色深就配淺色字（怎麼選都看得清楚）
// 釘在選色最前面的三個主題色（Ann 12/23）：網站的深藍、All articles 的米色、All photography 的冰藍灰
export const THEME_COLORS: [string, string][] = [['#0b1320', 'Navy'], ['#ddcfb5', 'Sand'], ['#eaeeee', 'Ice']];
const MUTED: Record<string, string> = { '#0b1320': '#a1a1a6', '#ddcfb5': '#5d5444', '#eaeeee': '#5b6771' }; // Ann 定的兩個主題色：淡字色也是定好的
export function toneVars(bg: string): Record<string, string> {
  const x = parseInt((bg || '').replace('#', '').slice(0, 6), 16) || 0;
  const light = (0.299 * (x >> 16) + 0.587 * ((x >> 8) & 255) + 0.114 * (x & 255)) / 255 > 0.5;
  const text = light ? '#1c2430' : '#f5f5f7';
  return { '--aa-bg': bg, '--aa-text': text, '--aa-muted': MUTED[bg.toLowerCase()] ?? `color-mix(in srgb, ${text} 68%, ${bg})` };
}

// 日期顯示方式（網站和 Studio 共用）：iso＝2026-12-09
export function fmtIso(iso: string, fmt: string) {
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (fmt === 'dot') return `${y}.${String(m).padStart(2, '0')}.${String(d).padStart(2, '0')}`;
  if (fmt === 'en') return `${months[m - 1]} ${d}, ${y}`;
  return `${y} 年 ${m} 月 ${d} 日`;
}

// ===== 各區的字型、大小、顏色、圓角、Header／Footer 底色（theme.json 的 look；網站和 Studio 共用）=====
// Size 用 zoom：每一處原本的大小（電腦、手機不同）都照比例放大縮小
export const TYPE: Record<string, string> = {
  name: '.nav .brand', // Site name（Cover 大字跟它同一個 Font、Color：見下面）
  links: '.nav .links > li > a', // Header 的 Folders
  search: '.search .sbox input', // Search 提示字
  hallName: '[data-head] .display', // 資料夾頁 Name
  hallSub: '[data-head] .eyebrow', // Subtitle
  hallIntro: '[data-head] .intro', // Intro
  footText: '.footer .footer-text', // Footer text
  copy: '.footer .copyright', // Copyright
};
export const CORNERS: Record<string, string> = {
  latest: '.sec-latest', allart: '.section.allart', photos: '.section.allphoto', album: '.aw', featured: '.hfx', stories: '[data-list]',
};
type Look = Record<string, any>;
const n = (v: any, d: number) => (v === '' || v == null || !Number.isFinite(Number(v)) ? d : Number(v));
export function lookCss(look: Look = {}, fontCss: (k: string) => string = () => '') {
  const out: string[] = [];
  for (const [k, sel] of Object.entries(TYPE)) {
    const t = look[k] || {};
    const r: string[] = [];
    if (t.font) r.push(`font-family:${fontCss(t.font)}`);
    if (t.color) r.push(`color:${t.color}`);
    // 網站名稱、Header 連結在首頁會跟著捲動縮放，zoom 會讓那個動畫算錯位置（字飛出畫面）→ 改字級（--fs-k，Base.astro）
    if (n(t.size, 100) !== 100) r.push(`${k === 'name' || k === 'links' ? '--fs-k' : 'zoom'}:${n(t.size, 100) / 100}`);
    if (r.length) out.push(`${sel}{${r.join(';')}}`);
    if (k === 'name' && t.font) out.push(`.hero-text h1{font-family:${fontCss(t.font)}}`);
    if (k === 'name' && t.color) out.push(`.hero{--hero-text:${t.color}}`);
  }
  for (const [k, sel] of Object.entries(CORNERS)) {
    const c = look.corners?.[k];
    if (c !== undefined && c !== '') out.push(`${sel}{--radius:${radiusCss(c)}}`);
  }
  // Header：Background、Opacity（預設 90%）、Height（100% = 48px）
  const hd = look.head || {};
  const op = n(hd.opacity, 90);
  out.push(`.nav{--nav:color-mix(in srgb, ${hd.bg || 'var(--bg)'} ${op}%, transparent)}`);
  if (op >= 100) out.push('.nav{backdrop-filter:none;-webkit-backdrop-filter:none}');
  const hh = n(hd.height, 100) / 100;
  if (hh !== 1) out.push(`.nav .nav-inner{height:${Math.round(48 * hh)}px}@media (max-width: 833px) and (min-height: 501px){html:root .nav .nav-inner{height:auto}.nav[data-layout] .nav-inner .brand{line-height:${Math.round(44 * hh)}px}}`);
  // Centered、Logo only：高度跟著內容，改上下留白
  const pad = (px: number) => `${Math.max(0, px + (hh - 1) * 24).toFixed(1)}px`;
  if (hh !== 1) out.push(`@media (min-width: 834px), (max-height: 500px){html:root .nav[data-layout='center'] .nav-inner{height:auto;min-height:0;padding-top:${pad(10)};padding-bottom:${pad(8)}}.nav[data-layout='logo'] .nav-inner{height:auto;min-height:0}.nav[data-layout='logo'] .brand{padding:${pad(12)} 0}}`);
  // Footer：Opacity（100% = 不透）
  const fo = n(look.foot?.opacity, 100);
  if (fo < 100) out.push(`.footer{background-color:color-mix(in srgb, var(--footer-bg, var(--bg-alt)) ${fo}%, transparent)}`);
  // 每條規則前面加 html:root，蓋過各元件自己的樣式
  return out.join('').replace(/(^|})([^@{}][^{}]*?)\{/g, (_, a, sel) => `${a}${sel.split(',').map((x: string) => `html:root ${x.trim()}`).join(',')}{`);
}

// ===== Google Fonts 的網址（網站和 Studio 共用）=====
// 英文字型沒有中文字：一起載 Noto Sans TC 補中文（iPhone、Mac、別台電腦看到的才一樣）
const LATIN = ['Outfit', 'Sora', 'Archivo', 'Plus Jakarta Sans'];
const WEIGHTS: Record<string, string> = {
  Huninn: '', 'Chocolate Classical Sans': '', 'Cactus Classical Serif': '', Iansui: '', // 只有一種粗細
  'Chiron Hei HK': ':wght@350..700', // 內文用 350（細一點）
  'Source Sans 3': ':ital,wght@1,350..700', 'Source Serif 4': ':ital,wght@1,350..700', // 內文斜體只給英文用
  'Chiron Sung HK': ':ital,wght@0,400..700;1,400..700', Jost: ':ital,wght@0,400..700;1,400..700', // 作品名稱要真的斜體
  'LXGW WenKai TC': ':wght@400;700', Newsreader: ':ital,opsz,wght@0,6..72,400..700;1,6..72,400..700',
}; // 其他都是可變粗細
export function googleFonts(names: string[]) {
  const all = [...new Set([...names, ...(names.some((f) => LATIN.includes(f)) ? ['Noto Sans TC'] : [])])];
  return `https://fonts.googleapis.com/css2?${all.map((f) => `family=${f.replace(/ /g, '+')}${WEIGHTS[f] ?? ':wght@400..700'}`).join('&')}&display=swap`;
}

// ===== 文章內文的字、照片說明的樣子（General › Theme；網站和 Studio 共用）=====
// 照片說明的樣子（Ann 12/24 指定的四種，第一個是預設）：全站的照片說明（文章、相簿、點開照片、首頁照片區塊）都讀這一組變數
export const PHOTO_TEXT: Record<string, { label: string; fonts: string[]; font: string; css: string }> = {
  sung: { label: 'Chiron Sung', fonts: ['Chiron Sung HK'], font: "'Chiron Sung HK', 'Noto Serif TC', serif", css: '--pt-title:15px;--pt-meta:13px;--pt-about:14px;--pt-ls:.03em' },
  article: { label: 'Same as article', fonts: [], font: 'var(--article-font)', css: '--pt-title:14px;--pt-meta:13px;--pt-about:13px;--pt-ls:.03em' },
  serif: { label: 'Serif', fonts: ['Newsreader', 'Noto Serif TC'], font: "Newsreader, 'Noto Serif TC', serif", css: '--pt-title:16px;--pt-meta:14px;--pt-about:15px;--pt-ls:.01em' },
  geometric: { label: 'Geometric', fonts: ['Jost', 'Noto Sans TC'], font: "Jost, 'Noto Sans TC', 'PingFang TC', sans-serif", css: '--pt-title:15px;--pt-meta:13px;--pt-about:14px;--pt-ls:.01em;--pt-align:center;--pt-ml:0px;--pt-max:none;--pt-soft:currentColor' },
};
type FontInfo = { name: string; css: string };
export function readingCss(t: { articleFont?: string; photoText?: string }, body: FontInfo, get: (k: string) => FontInfo | undefined) {
  const own = t.articleFont === 'body' ? undefined : get(t.articleFont || 'chiron-hei');
  // 斜體：英文用真的斜體字，中文不斜（中文沒有斜體，硬斜很醜）→ 中文接一個沒有斜體的字
  const serif = ['chiron-sung', 'cactus'].includes(t.articleFont || '');
  const em = serif ? ['Source Serif 4', 'Noto Serif TC'] : ['Source Sans 3'];
  const p = PHOTO_TEXT[t.photoText || ''] ?? PHOTO_TEXT.sung;
  return {
    css: `:root{--article-font:${(own ?? body).css};--article-em:${em.map((f) => `'${f}'`).join(',')},${serif ? 'serif' : (own ?? body).css};${own?.name === 'Chiron Hei HK' ? '--article-w:350;' : ''}--pt-font:${p.font};${p.css}}`,
    fonts: [(own ?? body).name, ...em, ...p.fonts].filter(Boolean),
  };
}
