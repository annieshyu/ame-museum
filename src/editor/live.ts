// ===== 改完畫面先立刻變成新樣子（網站約 1 分鐘後才真的重建好）=====
import { CFG } from './config';
import { themeCss, radiusCss, menuScale, heroH, navGap, photoFilter, lookCss, fmtIso, SECTIONS, viewOf, toneVars, googleFonts, readingCss } from '../theme-css';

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
  dispatchEvent(new Event('ame:theme')); // All articles 的漸變底色重新記一次
  document.documentElement.style.setProperty('--photo', photoFilter(t.photoColor));
  CFG.postBg = t.postBg || '';
  paintPage();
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
    document.querySelectorAll<HTMLElement>('.pd-search').forEach((b) => (b.style.display = t.search === false ? 'none' : '')); // iPhone 側欄裡的 Search
  }
  // 點文章先展開預覽
  document.querySelector('[data-peek]')?.toggleAttribute('data-on', t.preview !== false);
  if (menu) { menu.dataset.style = t.menuStyle || 'full'; menu.style.setProperty('--menu-scale', menuScale(t.menuSize)); }
  // 字型：選了 Google 字型就載入
  const tf = CFG.fonts[t.titleFont] ?? CFG.fonts.system;
  const bf = CFG.fonts[t.bodyFont] ?? CFG.fonts.system;
  const rd = readingCss(t, bf, (k) => CFG.fonts[k]); // 文章內文、照片說明
  const fams = [...new Set([tf.name, bf.name, 'Outfit', ...rd.fonts].filter(Boolean))];
  let link = document.getElementById('ed-fontlink') as HTMLLinkElement | null;
  if (fams.length) {
    if (!link) { link = document.createElement('link'); link.rel = 'stylesheet'; link.id = 'ed-fontlink'; document.head.append(link); }
    link.onload = () => document.fonts.ready.then(() => { dispatchEvent(new Event('ame:remeasure')); dispatchEvent(new Event('resize')); }); // 字型載好：封面大字、What's new! 大標題重新量
    link.href = googleFonts(fams);
  }
  applyLook(t.look || {});
  document.getElementById('ed-font')!.textContent =
    `:root{--title-font:${tf.css}}html body{font-family:${bf.css}}h1,h2,h3,.display,.headline,.brand{font-family:${tf.css}}` + rd.css;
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
  el.style.setProperty('--name-o', '1');
  // 水波：開關、平常的微波 %、波紋大小 %、平靜下來的速度 %
  el.toggleAttribute('data-water', j.water !== false && (j.style || 'image') === 'image');
  el.dataset.idle = String(num(j.idle, 30));
  el.dataset.ripple = String(num(j.ripple, 100));
  el.dataset.calm = String(num(j.calm, 30));
  const img = el.querySelector<HTMLElement>('.hero-img');
  if (img) { img.hidden = !!j.style && j.style !== 'image'; if (!img.hidden) img.setAttribute('loading', 'eager'); }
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
    isOff ? (x.dataset.tag = 'Hidden') : delete x.dataset.tag;
  };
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
  link.href = googleFonts(fams);
}

// ---- 日期：每一行重新寫（資料夾 · 日期）----
let dateFmt = CFG.dateFormat;
export function applyDates(fmt = dateFmt) {
  dateFmt = fmt;
  document.querySelectorAll<HTMLElement>('[data-when]').forEach((el) => {
    const d = el.dataset.when!;
    el.textContent = [el.dataset.nohall == null && el.dataset.whall, d && fmtIso(d, fmt)].filter(Boolean).join(' · ');
  });
}

// ---- Search 的字：搜尋框、iPhone 側欄裡的 Search ----
export function applySearch(k: string, v: string) {
  const box = document.querySelector<HTMLElement>('[data-search-box]');
  if (!box) return;
  if (k === 'search') {
    const t = v || 'Search';
    box.querySelector('input')!.placeholder = t;
    document.querySelectorAll('.pd-search span, .msearch span').forEach((e) => (e.textContent = t));
  } else box.dataset[k === 'noResults' ? 'empty' : 'quick'] = v || (k === 'noResults' ? 'No results' : 'Quick links');
  dispatchEvent(new Event('ame:search-draw'));
}

// ---- What's new!：View、Folders、Sort、Max posts…（後台的首頁四種 View、全部文章都先放好了）----
const albumKeys = () => new Set(CFG.hallInfo.filter((x) => x.album).map((x) => x.key));
let views: Record<string, number> | null = null; // GoatCounter 的瀏覽數（問過一次就記著）
// GoatCounter 有沒有開放讀次數（沒開＝403，Most viewed 排不出來 → Studio 先不顯示這個選項）
let viewsOk: Promise<boolean> | null = null;
export const canReadViews = () => (viewsOk ??= CFG.goatcounter ? fetch(`https://${CFG.goatcounter}.goatcounter.com/counter/%2F.json`).then((r) => r.ok || r.status === 404, () => false) : Promise.resolve(false));
async function loadViews() {
  if (views) return views;
  const live = CFG.live.replace(/^https?:\/\/[^/]+/, '');
  const out: Record<string, number> = {};
  await Promise.all(CFG.posts.map(async (p) => {
    try {
      const r = await fetch(`https://${CFG.goatcounter}.goatcounter.com/counter/${encodeURIComponent(`${live}posts/${p.id}/`)}.json`);
      out[p.id] = r.ok ? Number(String((await r.json()).count).replace(/\D/g, '')) || 0 : 0;
    } catch { out[p.id] = 0; }
  }));
  return (views = out);
}
// 首頁放文章的區塊：What's new!（latest）、All articles（all）用同一支。cur＝這一區現在的全部設定
export type SecKey = keyof typeof SECTIONS;
export const secOf = (k: SecKey) => document.querySelector<HTMLElement>({ latest: '.sec-latest', all: '.section.allart', photos: '.section.allphoto' }[k]);
const cur: Record<SecKey, any> = { latest: { ...SECTIONS.latest, ...CFG.sections.latest }, all: { ...SECTIONS.all, ...CFG.sections.all }, photos: { ...SECTIONS.photos, ...CFG.sections.photos } };
export const secNow = (k: SecKey) => ({ ...cur[k] });
// 這一區放哪些資料夾：What's new! 記在它的 hall（空白＝全部）；All articles 看每個資料夾的那一塊開著沒
export const artHalls = () => CFG.hallInfo.filter((x) => !x.album && !x.book).map((x) => x.key);
export function secHalls(k: SecKey): string[] {
  if (k === 'photos') return CFG.hallInfo.filter((x) => x.album).map((x) => x.key); // 所有相簿
  const all = artHalls();
  if (k === 'all') return CFG.blocks.filter((b) => b.type === 'posts' && b.id !== 'latest' && b.show && all.includes(b.hall)).map((b) => b.hall);
  const hs = [cur.latest.hall ?? []].flat().filter(Boolean).map(String);
  return hs.length ? hs.filter((x) => all.includes(x)) : all;
}
const turn: Record<SecKey, number> = { latest: 0, all: 0, photos: 0 };
export async function applySec(k: SecKey, change: any = {}) {
  const o = cur[k];
  for (const [f, v] of Object.entries(change)) o[f] = v === '' || v == null ? (SECTIONS[k] as any)[f] ?? v : v; // 空白＝預設值
  if ('bg' in change) paintPage(); // 內頁沒自己選底色時跟著這一區
  const sec = secOf(k);
  if (!sec) return;
  const mine = ++turn[k], hs = secHalls(k);
  let list = CFG.posts.filter((p) => hs.includes(p.hall));
  if (o.sort === 'custom') { const c = [o.custom ?? []].flat(), at = (id: string) => { const i = c.indexOf(id); return i < 0 ? 9999 : i; }; list = [...list].sort((a, b) => at(a.id) - at(b.id)); }
  if (o.sort === 'views' && CFG.goatcounter) { const v = await loadViews(); if (mine !== turn[k]) return; list = [...list].sort((a, b) => (v[b.id] ?? 0) - (v[a.id] ?? 0)); }
  const count = Math.max(1, Number(o.count) || 7);
  const ids = list.slice(0, count).map((p) => p.id);
  const cls = (c: string, on: boolean) => sec.classList.toggle(c, on);
  // 底色
  cls('toned', !!o.bg);
  for (const [n, v] of Object.entries(toneVars(o.bg || ''))) o.bg ? sec.style.setProperty(n, v) : sec.style.removeProperty(n);
  // All photography：名單＋大封面，只有一種排法
  if (k === 'photos') {
    sec.dataset.auto = o.auto === true ? 'on' : 'off'; sec.dataset.speed = String(o.speed ?? 3); sec.dataset.dir = String(o.dir || 'up'); sec.dataset.motion = String(o.motion || 'over');
    if (!sec.matches('.is-empty') && ('sort' in change || 'custom' in change || 'count' in change || 'dir' in change || 'motion' in change)) {
      const ul = sec.querySelector<HTMLElement>('.ap-list')!, rows = [...ul.children] as HTMLElement[];
      rows.forEach((r) => (r.hidden = !ids.includes(r.dataset.id!)));
      ids.forEach((id) => { const r = rows.find((x) => x.dataset.id === id); if (r) ul.append(r); });
      sec.dispatchEvent(new CustomEvent('ame:photos', { detail: 'dir' in change || 'motion' in change ? 'dir' : '' }));
    }
    dispatchEvent(new Event('ame:tone'));
    return;
  }
  const view = viewOf(o.layout);
  sec.dataset.view = view;
  sec.hidden = k === 'all' && !hs.length; // 一個資料夾都沒放：網站上不會有這一區；有放但還沒文章＝照樣出現
  cls('is-empty', !ids.length);
  cls('is-gallery', view === 'gallery'); cls('is-wheel', view === 'wheel'); cls('is-strip', view === 'strip');
  cls('flat', o.bigFirst === false); cls('no-meta', o.showMeta === false); cls('no-sum', o.showSummary === false);
  // 只放一個資料夾：日期前面不寫資料夾名稱
  sec.querySelectorAll<HTMLElement>('[data-when]').forEach((e) => { if (!e.closest('.aa-win, .cols')) e.toggleAttribute('data-nohall', hs.length === 1); });
  applyDates();
  // 三欄錯落：重新分到每一欄
  const shapes = ['4 / 5', '1 / 1', '3 / 4', '4 / 3', '4 / 5', '3 / 4'];
  sec.querySelectorAll<HTMLElement>('[data-cols]').forEach((box) => {
    const n = Number(box.dataset.n) || 3, cols = [...box.querySelectorAll<HTMLElement>('.col')], cards = [...box.querySelectorAll<HTMLElement>('.ccard')];
    cards.forEach((c) => (c.hidden = !ids.includes(c.dataset.i!)));
    ids.forEach((id, i) => { const c = cards.find((x) => x.dataset.i === id); if (!c) return; cols[i % n].append(c); c.querySelector<HTMLElement>('.cthumb')!.style.aspectRatio = shapes[i % 6]; });
  });
  // 格子：第一篇放大
  const grid = sec.querySelector<HTMLElement>(':scope > .posts'), inner = grid?.querySelector<HTMLElement>('.grid');
  if (grid && inner) {
    const cards = [...grid.querySelectorAll<HTMLElement>('.card')];
    cards.forEach((c) => { c.hidden = !ids.includes(c.dataset.id!); c.classList.remove('large'); inner.append(c); });
    ids.forEach((id, i) => { const c = cards.find((x) => x.dataset.id === id); if (!c) return; c.classList.add('in'); if (i) inner.append(c); else { c.classList.add('large'); grid.prepend(c); } });
  }
  // 直欄：一個資料夾一欄，每欄各放幾篇
  const box = sec.querySelector<HTMLElement>(':scope > .strips');
  if (box) {
    let n = 0;
    box.querySelectorAll<HTMLElement>(':scope > .strip').forEach((st) => {
      const mineIds = list.filter((p) => p.hall === st.dataset.hall).slice(0, count).map((p) => p.id);
      st.hidden = !mineIds.length; if (mineIds.length) n++;
      st.querySelectorAll<HTMLElement>('.set').forEach((set) => {
        const cards = [...set.querySelectorAll<HTMLElement>('.ccard')];
        cards.forEach((c) => (c.hidden = !mineIds.includes(c.dataset.k!)));
        mineIds.forEach((id) => { const c = cards.find((x) => x.dataset.k === id); if (c) set.append(c); });
      });
    });
    box.style.setProperty('--n', String(Math.max(1, n)));
    box.querySelectorAll<HTMLElement>('.rail').forEach((r) => { o.auto === false ? (r.dataset.auto = 'off') : delete r.dataset.auto; r.dataset.speed = String(o.speed ?? 3); });
  }
  // 輪盤（畫廊下面那一排也是）
  sec.querySelectorAll<HTMLElement & { _wheel?: { refresh: () => void } }>('[data-wheel]').forEach((w) => {
    w.dataset.ids = ids.join(' ');
    w.dataset.visible = String(o.visible ?? 3);
    w.dataset.speed = String(o.speed ?? 2.5);
    w.toggleAttribute('data-auto', o.auto === true);
    w.classList.toggle('novideo', o.video === false);
    if (w.dataset.look !== 'g') w.classList.toggle('nocover', o.cover === false);
    w._wheel?.refresh();
  });
  // 只改秒數、自動換、底色：直欄留在現在看到的那一篇；其他（換文章、換排法）才從頭排
  const calm = Object.keys(change).length > 0 && Object.keys(change).every((f) => ['bg', 'auto', 'speed', 'video', 'title'].includes(f));
  requestAnimationFrame(() => { dispatchEvent(new Event('resize')); if (!calm) dispatchEvent(new Event('ame:strip')); dispatchEvent(new Event('ame:tone')); });
}

// ---- 首頁的照片、書櫃那一區：開或關（記在資料夾的 onHome）----
export function applyOnHome(file: string, on: boolean) {
  const i = CFG.hallInfo.find((x) => x.file === file);
  if (!i || !(i.album || i.shelf)) return;
  i.onHome = on;
  document.querySelector<HTMLElement>(i.shelf ? '.section.allshelf' : '.section.allphoto')?.toggleAttribute('hidden', !on);
  dispatchEvent(new Event('ame:inside')); // Studio 的 Inside 跟著變
  requestAnimationFrame(() => dispatchEvent(new Event('resize')));
}

// ---- 封面那一排：跟頁首、頁尾同一份清單，由 nav.ts 一起重畫 ----
export const applyCoverNav = () => dispatchEvent(new Event('ame:cover'));

// ---- Site name：Header、封面大字、頁尾 © 一起換；AME museum 而且 Logo 開著才用字樣 ----
export function applyName(name: string, logo: boolean) {
  const t = name || 'AME museum', art = logo && t === 'AME museum', old = CFG.siteTitle;
  document.documentElement.classList.toggle('logo-art', art);
  document.querySelectorAll<HTMLElement>('.nav .brand, .hero-text h1').forEach((e) => { if (e.matches('h1') && e.textContent !== old) return; e.textContent = t; if (e.dataset.def) e.dataset.def = t; });
  document.querySelectorAll<HTMLElement>('.copyright').forEach((e) => { if (e.textContent!.endsWith(old)) e.textContent = e.textContent!.slice(0, -old.length) + t; if (e.dataset.def) e.dataset.def = e.dataset.def.slice(0, -old.length) + t; });
  CFG.siteTitle = t;
  requestAnimationFrame(() => { dispatchEvent(new Event('resize')); dispatchEvent(new Event('ame:remeasure')); });
}

// ---- 資料夾頁、相簿頁自己的底色（Studio：Folders › 資料夾 › Background）----
type Info = (typeof CFG.hallInfo)[number];
const infoOf = (key?: string) => CFG.hallInfo.find((x) => x.key === key);
// 沒自己選底色時：相冊＝All photography 的底色、about AME＝全站底色、其他＝All articles 的底色（跟 site.ts 的 pageBg 同一套）
export const baseBg = (h?: Info) => (h?.book ? '' : String((h?.album ? cur.photos : cur.all).bg || ''));
export const pageBg = (h?: Info) => h?.bg || baseBg(h);
export const postBg = (hall?: string) => CFG.postBg || pageBg(infoOf(hall));
export function applyPageBg(file: string, bg: string) { // Studio 改了一個資料夾的底色
  const h = CFG.hallInfo.find((x) => x.file === file);
  if (h) h.bg = bg;
  paintPage();
}
// 照現在的設定，把這一頁（資料夾、相簿、文章）的底色重新套一次
export function paintPage() {
  const here = location.pathname, same = (href?: string) => !!href && new URL(href, location.href).pathname === here;
  const peek = document.querySelector<HTMLElement>('[data-peek]');
  if (peek) peek.dataset.bgs = JSON.stringify((JSON.parse(peek.dataset.order || '[]') as string[]).map((u) => postBg(CFG.posts.find((p) => p.href && new URL(p.href, location.href).pathname === new URL(u, location.href).pathname)?.hall)));
  const post = document.querySelector<HTMLElement>('.post-page');
  if (post) {
    const bg = postBg(CFG.posts.find((p) => same(p.href))?.hall);
    for (const [n, v] of Object.entries({ '--post-bg': bg, ...toneVars(bg) })) post.style.setProperty(n, v);
    document.documentElement.style.setProperty('--page', bg);
    return;
  }
  const m = document.querySelector<HTMLElement>('main'), key = here.match(/\/hall\/([^/]+)\//)?.[1];
  const h = infoOf(key && decodeURIComponent(key)) ?? infoOf(CFG.posts.find((p) => same(p.href))?.hall);
  if (!m || (!h && !here.startsWith(`${CFG.base}/posts/`))) return; // 首頁、404 不換
  let bg = pageBg(h);
  if (bg.toLowerCase() === getComputedStyle(document.documentElement).getPropertyValue('--bg').trim().toLowerCase()) bg = ''; // 跟全站底色一樣＝不用另外換
  m.classList.toggle('page-toned', !!bg);
  document.documentElement.style.setProperty('--page', bg || 'var(--bg)'); // 換頁時墊的底色
  for (const [n, v] of Object.entries(toneVars(bg))) bg ? m.style.setProperty(n, v) : m.style.removeProperty(n);
}
// 資料夾頁：剛存的設定重新整理後先套回來（網站要一兩分鐘才重建好）
export function applyHall(j: any) {
  const l = document.querySelector<HTMLElement>('section.list');
  document.querySelector('[data-featured]')?.classList.toggle('ed-off', j.showFeatured === false);
  l?.classList.toggle('no-date', j.showDate === false); l?.classList.toggle('no-sum', j.showSummary === false);
  document.querySelectorAll<HTMLElement & { _wheel?: { refresh: () => void } }>('.hfx [data-wheel]').forEach((w) => { w.toggleAttribute('data-auto', j.auto !== false); w.dataset.speed = String(j.speed ?? 2.5); w._wheel?.refresh(); });
}
