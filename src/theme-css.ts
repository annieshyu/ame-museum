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
