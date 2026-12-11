// ===== 改完畫面先立刻變成新樣子（網站約 1 分鐘後才真的重建好）=====
import { CFG } from './config';

// 文字：畫面上所有同一個欄位的地方一起換；清空就顯示預設字或淡淡的提示
export function applyText(key: string, value: string) {
  document.querySelectorAll<HTMLElement>('[data-ed]').forEach((el) => {
    if (el.dataset.ed !== key) return;
    const def = el.dataset.def || '';
    el.textContent = value || def;
    el.classList.toggle('ed-empty', !value && !def);
  });
}

// 照片：先用手機裡的照片顯示
export function showImage(img: HTMLImageElement, url: string) {
  img.removeAttribute('srcset');
  img.src = url;
}

// ---- 配色、字型、圓角（和 Base.astro 同一套算法）----
const alpha = (hex: string, a: number) => {
  let x = (hex || '').replace('#', '').trim();
  if (x.length === 3) x = [...x].map((c) => c + c).join('');
  const n = parseInt(x.padEnd(6, '0').slice(0, 6), 16) || 0;
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
const vars = (c: Record<string, string>) =>
  `--bg:${c.bg};--text:${c.text};--accent:${c.accent};--bg-alt:${c.card};--muted:${c.muted};` +
  `--nav:${alpha(c.bg, 0.72)};--line:${alpha(c.text, 0.12)}`;
const pick = (base: Record<string, string>, over: Record<string, string> = {}) => {
  const out = { ...base };
  for (const k of Object.keys(base)) if (over?.[k]) out[k] = over[k];
  return out;
};

export function applyTheme(t: any) {
  const p = CFG.palettes[t.preset] ?? CFG.palettes.classic;
  const light = pick(p.light, t.light);
  const dark = pick(p.dark, t.dark);
  const radius = CFG.radius[t.radius] ?? '22px';
  document.getElementById('ed-theme')!.textContent =
    `html:root{${vars(light)};--radius:${radius}}@media (prefers-color-scheme: dark){html:root{${vars(dark)}}}`;
  // 字型：選了 Google 字型就載入
  const tf = CFG.fonts[t.titleFont] ?? CFG.fonts.system;
  const bf = CFG.fonts[t.bodyFont] ?? CFG.fonts.system;
  const fams = [...new Set([tf.name, bf.name].filter(Boolean))];
  let link = document.getElementById('ed-fontlink') as HTMLLinkElement | null;
  if (fams.length) {
    if (!link) { link = document.createElement('link'); link.rel = 'stylesheet'; link.id = 'ed-fontlink'; document.head.append(link); }
    link.href = `https://fonts.googleapis.com/css2?${fams.map((f) => `family=${f.replace(/ /g, '+')}${f === 'Huninn' ? '' : ':wght@400;700'}`).join('&')}&display=swap`;
  }
  document.getElementById('ed-font')!.textContent =
    `body{font-family:${bf.css}}h1,h2,h3,.display,.headline,.brand{font-family:${tf.css}}`;
}
