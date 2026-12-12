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
  `--nav:${alpha(c.bg, 0.72)};--line:${alpha(c.text, 0.12)}`;

// mode：auto 跟著裝置的淺色／深色｜light 永遠淺色｜dark 永遠深色
export function themeCss(light: Colors, dark: Colors, radius: string, mode: string) {
  if (mode === 'light') return `html:root{${vars(light)};--radius:${radius};color-scheme:light}`;
  if (mode === 'dark') return `html:root{${vars(dark)};--radius:${radius};color-scheme:dark}`;
  return `html:root{${vars(light)};--radius:${radius}}@media (prefers-color-scheme: dark){html:root{${vars(dark)}}}`;
}

// ===== 大小、程度類的設定：一律存成百分比（後台用滑桿，每 5% 一格）=====
// 舊的文字選項（例如 large、full）自動換成對應的百分比，舊資料不會壞
export const LEVELS: Record<string, { def: number; min: number; max: number; old: Record<string, number> }> = {
  radius: { def: 100, min: 0, max: 200, old: { large: 100, medium: 55, none: 0 } }, // 卡片圓角：100% = 22px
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
