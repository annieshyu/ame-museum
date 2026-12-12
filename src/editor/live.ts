// ===== 改完畫面先立刻變成新樣子（網站約 1 分鐘後才真的重建好）=====
import { CFG } from './config';
import { themeCss } from '../theme-css';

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

// ---- 配色、字型、圓角（和 Base.astro 用同一套算法 src/theme-css.ts）----
const pick = (base: Record<string, string>, over: Record<string, string> = {}) => {
  const out = { ...base };
  for (const k of Object.keys(base)) if (over?.[k]) out[k] = over[k];
  return out;
};

// force：暫時用淺色或深色顯示（在後台改「深色時」的顏色時才看得到效果）
export function applyTheme(t: any, force?: 'light' | 'dark') {
  const light = pick(CFG.colorBase.light, t.light);
  const dark = pick(CFG.colorBase.dark, t.dark);
  const radius = CFG.radius[t.radius] ?? '22px';
  document.getElementById('ed-theme')!.textContent = themeCss(light, dark, radius, force || t.mode || 'auto');
  // 版型
  const nav = document.querySelector<HTMLElement>('.nav');
  const menu = document.querySelector<HTMLElement>('[data-menu]');
  if (nav) { nav.dataset.layout = t.navLayout || 'split'; nav.dataset.bg = t.navBg || 'blur'; }
  if (menu) { menu.dataset.style = t.menuStyle || 'full'; menu.dataset.size = t.menuSize || 'l'; }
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
