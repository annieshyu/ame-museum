// ===== 改完畫面先立刻變成新樣子（網站約 1 分鐘後才真的重建好）=====
import { CFG } from './config';
import { themeCss, radiusCss, menuScale, heroH, navGap, photoFilter, lookCss } from '../theme-css';

// 文字改了要通知的地方（例如選單記住新名字）
export const textHooks: ((key: string, value: string) => void)[] = [];
// 文字：畫面上所有同一個欄位的地方一起換；清空就顯示預設字或淡淡的提示
export function applyText(key: string, value: string) {
  textHooks.forEach((f) => f(key, value));
  document.querySelectorAll<HTMLElement>('[data-ed]').forEach((el) => {
    if (el.dataset.ed !== key) return;
    const def = el.dataset.def || '';
    el.textContent = value || def;
    el.classList.toggle('ed-empty', !value && !def);
  });
  // 字變了，排版跟字寬有關的地方（例：What's new! 大標題排成一行剛好的大小）重新算一次
  requestAnimationFrame(() => dispatchEvent(new Event('resize')));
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

export function applyTheme(t: any) {
  const colors = pick(CFG.colorBase, t.dark);
  const radius = radiusCss(t.radius);
  document.getElementById('ed-theme')!.textContent = themeCss(colors, radius);
  document.documentElement.style.setProperty('--photo', photoFilter(t.photoColor));
  // 版型
  const nav = document.querySelector<HTMLElement>('.nav');
  const menu = document.querySelector<HTMLElement>('[data-menu]');
  if (nav) {
    nav.dataset.layout = t.navLayout || 'split';
    nav.dataset.bg = t.navBg === 'solid' ? 'solid' : 'blur';
    nav.toggleAttribute('data-clear', t.navClear === true || t.navBg === 'clear');
    nav.dataset.align = t.navAlign || 'end';
    nav.style.setProperty('--nav-gap', navGap(t.navGap));
    nav.dataset.search = t.search === false ? 'off' : t.searchPos === 'menu' ? 'menu' : 'nav';
  }
  // 點文章先展開預覽
  document.querySelector('[data-peek]')?.toggleAttribute('data-on', t.preview !== false);
  if (menu) { menu.dataset.style = t.menuStyle || 'full'; menu.style.setProperty('--menu-scale', menuScale(t.menuSize)); }
  // 字型：選了 Google 字型就載入
  const tf = CFG.fonts[t.titleFont] ?? CFG.fonts.system;
  const bf = CFG.fonts[t.bodyFont] ?? CFG.fonts.system;
  const fams = [...new Set([tf.name, bf.name].filter(Boolean))];
  let link = document.getElementById('ed-fontlink') as HTMLLinkElement | null;
  if (fams.length) {
    if (!link) { link = document.createElement('link'); link.rel = 'stylesheet'; link.id = 'ed-fontlink'; document.head.append(link); }
    link.onload = () => document.fonts.ready.then(() => dispatchEvent(new Event('ame:remeasure'))); // 字型載好：封面大字重新量
    link.href = `https://fonts.googleapis.com/css2?${fams.map((f) => `family=${f.replace(/ /g, '+')}${f === 'Huninn' ? '' : ':wght@400;700'}`).join('&')}&display=swap`;
  }
  applyLook(t.look || {});
  document.getElementById('ed-font')!.textContent =
    `:root{--title-font:${tf.css}}body{font-family:${bf.css}}h1,h2,h3,.display,.headline,.brand{font-family:${tf.css}}`;
}

// ---- 首頁封面、頁尾：把設定套到畫面上（抽屜裡改、重新整理後套用剛存的，都用這兩個）----
const num = (v: any, def: number) => (v === '' || v == null || !Number.isFinite(Number(v)) ? def : Number(v));
export function applyHero(el: HTMLElement, j: any = {}) {
  const set = (k: string, v: string) => el.style.setProperty(k, v);
  set('--hero-bg', j.color || '#1d1d1f');
  set('--hero-text', j.textColor || '#ffffff');
  set('--hero-h', heroH(j.height));
  set('--hero-dim', String(num(j.dim, 25) / 100));
  set('--hero-fs', String(num(j.titleSize, 100) / 100));
  el.dataset.pos = j.textPos || 'center';
  el.dataset.align = j.textAlign || 'center';
  el.classList.toggle('solid', j.style === 'color' || j.style === 'mist');
  el.classList.toggle('mist', j.style === 'mist');
  el.dataset.layout = j.layout === 'c' ? 'c' : 'center';
  el.style.setProperty('--name-o', j.layout === 'c' ? '1' : '.4');
  el.toggleAttribute('data-intro', j.intro !== false);
  // 水波：開關、平常的微波 %、波紋大小 %、平靜下來的速度 %
  el.toggleAttribute('data-water', j.water !== false && (j.style || 'image') === 'image');
  el.dataset.idle = String(num(j.idle, 30));
  el.dataset.ripple = String(num(j.ripple, 100));
  el.dataset.calm = String(num(j.calm, 30));
  // 整個封面關掉：後台變淡＋「已隱藏」
  el.classList.toggle('ed-off', j.show === false);
  j.show === false ? (el.dataset.tag = '已隱藏') : delete el.dataset.tag;
  const img = el.querySelector<HTMLElement>('.hero-img');
  if (img) { img.hidden = !!j.style && j.style !== 'image'; if (!img.hidden) img.setAttribute('loading', 'eager'); }
  const a = el.querySelector<HTMLElement>('.scroll');
  if (a) a.hidden = j.arrow === false;
  requestAnimationFrame(() => dispatchEvent(new Event('ame:remeasure'))); // 封面大字＝放大的網站名稱：重新量顏色、大小
}
export function applyFooter(el: HTMLElement, j: any = {}) {
  const set = (k: string, v: any) => (v ? el.style.setProperty(k, v) : el.style.removeProperty(k));
  set('--footer-bg', j.color);
  set('--footer-text', j.textColor);
  set('--footer-link', j.linkColor);
  set('--footer-dim', String(num(j.dim, 0) / 100));
  set('--footer-space', String(num(j.space, 100) / 100));
  set('--footer-size', String(num(j.size, 100) / 100));
  el.dataset.layout = j.layout || 'left';
  el.toggleAttribute('data-line', j.line !== false);
  el.toggleAttribute('data-icons', j.icons === true);
  const off = (sel: string, isOff: boolean) => {
    const x = el.querySelector<HTMLElement>(sel);
    if (!x) return;
    x.classList.toggle('ed-off', isOff);
    isOff ? (x.dataset.tag = '已隱藏') : delete x.dataset.tag;
  };
  off('.footer-text', j.showText === false);
  off('.footer-links', j.links === false);
  off('.copyright', j.showCopyright === false);
}

// ---- 各區的 Font、Size、Color、Corners、Header／Footer 底色（theme.json 的 look）----
export function applyLook(look: any) {
  const el = document.getElementById('ed-look');
  if (el) el.textContent = lookCss(look, (k) => (CFG.fonts[k] ?? CFG.fonts.system).css);
  const re = () => requestAnimationFrame(() => dispatchEvent(new Event('ame:remeasure'))); // Site name 改了：封面大字重新量
  re();
  // 用到的 Google 字型載進來
  const fams = [...new Set(Object.values(look || {}).map((x: any) => x?.font && CFG.fonts[x.font]?.name).filter(Boolean))] as string[];
  let link = document.getElementById('ed-looklink') as HTMLLinkElement | null;
  if (!fams.length) { link?.remove(); return; }
  if (!link) { link = document.createElement('link'); link.rel = 'stylesheet'; link.id = 'ed-looklink'; document.head.append(link); }
  link.onload = () => document.fonts.ready.then(re); // 字型載好再量一次
  link.href = `https://fonts.googleapis.com/css2?${fams.map((f) => `family=${f.replace(/ /g, '+')}${f === 'Huninn' ? '' : ':wght@400;700'}`).join('&')}&display=swap`;
}
