// ===== 編輯頁：文章和相冊只在這裡改（Ann 12/24「編輯頁要統一」）=====
// 從哪裡打開都是這一頁：資料夾旁的 ＋、文章「⋯」→ Edit、點網頁上文章的字、iPhone 分享進來的（share.ts）
// 最上面切換，兩頁設定不一樣：
//   相冊 Album｜Photo：Album＝照片列（拖曳排順序、✕ 刪、＋ 加）、標題、說明、Folder、Album（新的／放進已有的）、Date
//   文章 Article｜Photo：Article＝標題、內文（文字和照片在同一個框，article.ts）、Summary、Folder、Cover、Date、Video、Music、SoundCloud、Featured
//   Photo＝一張一張：深藍底的大圖、‹ › 換張、比例（Original、1:1、5:4、4:3、16:9＋橫／直、Same ratio）、名稱、介紹、Place、Date
//   Preview 跟著切：Album→相冊頁、Photo→點開的單張、Article→文章頁（在 Photo 就捲到那一張）
//   Mac：左邊 Preview、右邊編輯（網站真的頁面，邊改邊變）；iPhone 上面切換 Edit／Preview
//   右上 Save＝存著（新文章是草稿）；下面 Share＝發出去
// 照片一選好就先傳到 GitHub（看得到進度）；按 Share 才一起存進網站（一次存好，約 1 分鐘後網站更新）
import { workTitle, workMeta } from '../work-label.mjs';
import { CFG } from './config';
import { h, toast, canEdit, icon } from './ui';
import { seg, slider } from './controls';
import { save, flush, load, getStatus, serialize, type Doc } from './store';
import { uploadBlob, readBlob } from './gh';
import { pickMany, uploadAudio, uploadVideo, uploadImage, stamp, IMAGE_TYPES } from './files';
import { articleEditor, parseBody, type Shot, type Block } from './article';
import type { Shared } from './share';
import { keepPut, keepDrop, hold, type Kept } from './keep';
import { readExif, stripExif, placeOf } from './exif';
import { HOLD } from './gesture';
import { fmtIso } from '../theme-css';
import { isPhone } from '../phone';

type Level = 'city' | 'cc' | 'country' | 'hide';
type Ph = {
  key: string;
  src?: Blob; // 這台裝置上的照片（已整理好：轉正、縮到 3200、拿掉 GPS）
  url: string; // 畫面上顯示用
  w: number; h: number;
  ratio: string; v?: boolean; z: number; cx: number; cy: number; // 比例、直的（沒選＝照片原本的方向）、放大、中心點（0–1）
  title: string; about: string; day: string; place: string;
  geo?: { city: string; country: string }; level: Level; autoDay?: boolean; autoPlace?: boolean;
  state: 'up' | 'ok' | 'bad';
  name?: string; sha?: string; // 先傳好的檔案
  md?: string; // 已經在網站上的照片（/uploads/…）
  job?: Promise<void>;
  geoJob?: Promise<void>; // 正在查地點
  raw?: { md: string; snap: string }; // 舊照片原本的寫法：沒改就原樣存回去
  old?: boolean; // 本來就在網站上的
  file?: File; // 沒傳成功的：點一下重傳
  seen?: { k: string; url: string }; // Preview 用的裁好小圖
  mini?: { url: string; c: HTMLCanvasElement }; // Preview 用的縮小原圖（解一次就好，換比例才快）
  md0?: string; // 沒裁過的那張在網站上的檔名
  at?: string; // md 是哪一種裁法（空的＝沒裁）
  cut?: { k: string; name: string; sha?: string; job: Promise<string> }; // 裁好、先傳好的那張（停手一下就先做，按 Save 不用等）
};
const RATIOS: [string, string][] = [['orig', 'Original'], ['1:1', '1:1'], ['5:4', '5:4'], ['4:3', '4:3'], ['16:9', '16:9']];
const LEVELS: [Level, string][] = [['city', 'City'], ['cc', 'City, Country'], ['country', 'Country'], ['hide', 'Hide']];
const svg = (d: string) => { const s = h('span'); s.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`; return s.firstElementChild!; };
const LONG = 3200;
const MAX = 20; // 一篇最多幾張
const upright = (p: Ph) => p.v ?? p.h > p.w; // 直的
const aspect = (p: Ph) => { // 寬 ÷ 高
  const [a, b] = p.ratio === 'orig' ? [p.w, p.h] : p.ratio.split(':').map(Number);
  const wide = Math.max(a, b) / Math.min(a, b);
  return upright(p) ? 1 / wide : wide;
};
const placeText = (g: Ph['geo'], l: Level) => (!g || l === 'hide' ? '' : l === 'city' ? g.city : l === 'country' ? g.country : [g.city, g.country].filter(Boolean).join(', '));
const today = () => new Date().toLocaleDateString('sv-SE');
const toB64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(b); });
// 照片在 GitHub 上的網址：/uploads/…＝後台上傳的；./x.jpg＝舊文章，照片和文章放在同一個資料夾
const rawUrl = (md: string, file = '') => `https://raw.githubusercontent.com/${CFG.repo}/${CFG.branch}/${md.startsWith('/uploads/') ? `src/assets${md}` : `${file.replace(/\/[^/]+$/, '')}/${md.replace(/^\.\//, '')}`}`;
const labelSnap = (p: Ph) => JSON.stringify([p.title, p.place, p.day, p.about]);
const isAlbum = (hall: string) => !!CFG.hallInfo.find((x) => x.key === hall)?.album;
const keyOf = (f: string) => String(f || '').split('/').pop()!.replace(/\.json$/, '');

// ---- 照片整理：轉正、太大縮到 3200、拿掉 EXIF（GPS）；JPEG 不用縮的話畫質完全不變 ----
async function prepare(file: File): Promise<{ blob: Blob; w: number; h: number; ext: string; exif: Awaited<ReturnType<typeof readExif>> }> {
  const exif = await readExif(file);
  const bmp = await createImageBitmap(file);
  const { width: w, height: h } = bmp;
  const jpeg = /jpe?g/i.test(file.type) || /\.jpe?g$/i.test(file.name);
  if (jpeg && exif.orientation === 1 && Math.max(w, h) <= LONG && file.size < 20e6) return { blob: await stripExif(file), w, h, ext: 'jpg', exif };
  const s = Math.min(1, LONG / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * s); c.height = Math.round(h * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  const png = /png/i.test(file.type) && file.size < 6e6;
  const blob = await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), png ? 'image/png' : 'image/jpeg', 0.92));
  return { blob, w: c.width, h: c.height, ext: png ? 'png' : 'jpg', exif };
}

// ---- 裁切：照 Edit 裡選的比例、放大、位置，做成新的照片 ----
const cropRect = (p: Ph) => {
  const A = aspect(p);
  let cw = p.w, ch = p.h;
  if (p.w / p.h > A) cw = p.h * A; else ch = p.w / A;
  cw /= p.z; ch /= p.z;
  const x = Math.min(Math.max(p.cx * p.w - cw / 2, 0), p.w - cw);
  const y = Math.min(Math.max(p.cy * p.h - ch / 2, 0), p.h - ch);
  return { x, y, cw, ch };
};
// 選的比例剛好就是照片原本的（iPhone 照片本來就是 4:3）：不用裁，原檔直接用
const cropped = (p: Ph) => { const r = cropRect(p); return p.w - r.cw > p.w * .004 || p.h - r.ch > p.h * .004; };
const bakeKey = (p: Ph) => `${p.ratio}|${upright(p)}|${p.z}|${p.cx}|${p.cy}`;
async function cropBlob(p: Ph): Promise<Blob> {
  const src = p.src ?? (await (await fetch(p.url)).blob());
  const bmp = await createImageBitmap(src);
  const k = bmp.width / p.w; // 原檔和畫面上量的大小不同時（網站上的照片）
  const r = cropRect(p);
  const s = Math.min(1, LONG / Math.max(r.cw * k, r.ch * k));
  const c = document.createElement('canvas');
  c.width = Math.round(r.cw * k * s); c.height = Math.round(r.ch * k * s);
  c.getContext('2d')!.drawImage(bmp, r.x * k, r.y * k, r.cw * k, r.ch * k, 0, 0, c.width, c.height);
  return new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), 'image/jpeg', 0.92));
}
// Preview 用：從縮小的圖裁，換比例馬上看得到（存檔還是用上面的原圖裁）
async function cropMini(p: Ph): Promise<Blob> {
  if (p.mini?.url !== p.url) {
    const url = p.url, i = new Image();
    i.crossOrigin = 'anonymous'; i.src = url; await i.decode();
    const s = Math.min(1, (isPhone() ? 900 : 1400) / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(i.naturalWidth * s); c.height = Math.round(i.naturalHeight * s);
    c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height);
    p.mini = { url, c };
  }
  const m = p.mini!.c, k = m.width / p.w, r = cropRect(p), c = document.createElement('canvas');
  c.width = Math.round(r.cw * k); c.height = Math.round(r.ch * k);
  c.getContext('2d')!.drawImage(m, r.x * k, r.y * k, r.cw * k, r.ch * k, 0, 0, c.width, c.height);
  return new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), 'image/jpeg', 0.85));
}

// ======================================================================
export type Done = { id: string; file: string; title: string; hall: string; draft: boolean; href: string; isNew: boolean; summary: string };
let open = false;
const LOOKS: [string, string][] = [['rows', 'Rows'], ['gallery', 'Gallery'], ['square', 'Square']]; // 相冊頁的三種排法

// 打開編輯頁：hall＝新文章放哪個資料夾；file＝修改這篇；shared＝iPhone 分享進來的
export async function openCompose(opt: { hall?: string; file?: string; shared?: Shared; kept?: Kept }, onDone?: (d: Done) => void): Promise<void> {
  if (open || !canEdit()) return;
  open = true;
  // iPhone：要在按 ＋ 的當下打開「照片」。只有相冊才先選照片；文章直接開始寫
  const first: Promise<File[]> | null = opt.file || opt.shared || opt.kept || !isAlbum(keyOf(opt.hall || '')) ? null : pickMany(IMAGE_TYPES);
  let doc: Doc | null = null;
  const kept = opt.kept?.state;
  if (kept?.path) try { doc = await load(kept.path); if (!Object.keys(doc.fm || {}).length) doc = null; } catch { open = false; toast('Cannot open your unsaved changes. Check the connection and try again'); return; }
  if (opt.file) try { doc = await load(opt.file); } catch { open = false; toast('Cannot open this post. Check the connection and try again'); return; }

  const file0 = opt.file || kept?.from || ''; // 一打開就是在改這一篇（空的＝新的）
  const hall0 = keyOf(kept?.st.hall || doc?.fm?.hall || opt.hall || '');
  const st = {
    step: 'edit' as 'edit' | 'done', view: 'edit' as 'edit' | 'preview',
    tab: 'post' as 'photo' | 'post', // 最上面切到哪一頁：照片／整本（整篇）
    sel: 0, same: false, busy: '',
    title: '', summary: '', hall: hall0, date: '', featured: false, audio: '', audioLink: '', video: [] as string[],
    tags: [] as string[],
    cover: '', // 另外放的封面；空的＝第一張照片
    draft: false, join: '', // join＝放進哪一本已有的相冊
    noPlace: false, // 網站上不顯示照片的地點
    look: 'rows', play: false, speed: 3, // 相冊：一進來的排法、點開照片自動換下一張、每張停幾秒
    moved: '', // 文章換成相冊時，內文變成說明的那段字
  };
  const P: Ph[] = []; // 照片，照順序
  const all = new Map<string, Ph>(); // 這次出現過的每一張（內文裡刪掉又復原，找得回來）
  let first0 = ''; // 打開時的第一張
  let count = 0;
  const album = () => isAlbum(st.hall);
  // 只有一張的相冊：沒取名稱就跟標題一樣（舊照片原本沒有名稱就不加）
  const titleOf = (p: Ph) => (P.length === 1 && album() && !p.old && !p.title.trim() ? st.title.trim() : p.title);
  // 內文放照片的框
  const url0 = new Map<string, string>(); // 內文裡的照片：網站上的檔名 → 網址
  const art = articleEditor({
    look: (k) => { const p = all.get(k); return p ? { src: p.url, ar: aspect(p), pos: `${p.cx * 100}% ${p.cy * 100}%`, state: p.state } : null; },
    md: (keys) => picMd(keys.map((k) => all.get(k)!).filter(Boolean)),
    open: (k) => { st.sel = Math.max(0, P.findIndex((p) => p.key === k)); st.tab = 'photo'; render(); },
    retry: (k) => { const p = all.get(k); if (p?.file) p.job = upload(p, p.file); },
    replace: (k) => pickMany(IMAGE_TYPES).then(([f]) => { const p = all.get(k); if (f && p) { Object.assign(p, { ratio: 'orig', v: undefined, z: 1, cx: .5, cy: .5, md: undefined, md0: undefined, at: undefined, cut: undefined, sha: undefined, name: undefined, raw: undefined, mini: undefined, w: 1, h: 1 }); p.job = upload(p, f); live(); } }),
    pick: (put, max) => pickMany(IMAGE_TYPES).then((fs) => put(take(fs.slice(0, max)).map((p) => p.key))),
    paste: (fs, put) => put(take(fs).map((p) => p.key)),
    changed: () => { const had = P.length; pull(); if (!had !== !P.length) topTabs(); live(); },
    src: (md) => { if (!url0.has(md)) url0.set(md, rawUrl(md, doc?.path || file0)); return url0.get(md)!; },
  });
  // 文章：照片的順序就是內文裡的順序
  const pull = () => { if (album()) return; const cur = P[st.sel]?.key; P.splice(0, P.length, ...art.keys().map((k) => all.get(k)!).filter(Boolean)); const i = P.findIndex((p) => p.key === cur); st.sel = i >= 0 ? i : Math.min(st.sel, Math.max(0, P.length - 1)); };
  const picMd = (ps: Ph[]) => {
    const clean = (t: string, bad: RegExp) => t.replace(bad, '').replace(/\s+/g, ' ').trim();
    const one = (q: Ph, tail = '') => `![${clean(titleOf(q), /[[\]]/g)}](${q.md || q.key} "${clean(q.place, /["|]/g)}|${q.day}${tail}")`;
    if (ps.length === 1) { const q = ps[0]; return q.raw && q.raw.snap === labelSnap(q) ? q.raw.md : one(q) + (q.about.trim() ? `\n\n*${clean(q.about, /\*/g)}*` : ''); }
    // 並排：介紹跟著寫在同一格；都沒有說明就只寫照片
    return ps.map((q) => { const about = clean(q.about, /[|]/g).replace(/"/g, '”'); return q.title || q.place || q.day || about ? one(q, about && `|${about}`) : `![](${q.md || q.key})`; }).join('');
  };
  // 網站上的照片 → 這裡的照片
  const oldPh = (x: Shot, file: string, raw = ''): Ph => {
    const p: Ph = { key: 'm' + count++, old: true, url: rawUrl(x.md, file), w: 1, h: 1, ratio: 'orig', z: 1, cx: .5, cy: .5, title: x.alt, about: x.about, day: x.day, place: x.place, level: 'cc', state: 'ok', md: x.md, md0: x.md };
    if (raw) p.raw = { md: raw, snap: labelSnap(p) };
    all.set(p.key, p);
    const i = new Image(); i.onload = () => { p.w = i.naturalWidth; p.h = i.naturalHeight; strip(); art.sync(); if (P[st.sel] === p) paint(); }; i.src = p.url;
    return p;
  };
  // 把一篇的內容放進畫面
  const fillFrom = (d: Doc) => {
    const f = d.fm || {};
    Object.assign(st, { title: String(f.title || ''), summary: String(f.summary || ''), date: f.date ? String(f.date).slice(0, 10) : '', featured: f.featured === true, audio: String(f.audio || ''), audioLink: String(f.audioLink || ''), video: [f.video ?? []].flat().map(String), draft: f.draft === true,
      tags: [f.tags ?? []].flat().map(String), look: LOOKS.some(([k]) => k === f.look) ? f.look : 'rows', play: Number(f.slideshow) > 0, speed: Number(f.slideshow) || 3, noPlace: f.hidePlaces === true });
    const blocks = parseBody(d.body || '').map((b: Block) => ('md' in b ? b : { ps: b.shots.map((x) => oldPh(x, d.path, b.shots.length === 1 && !/"[^"]*\|[^"]*"\)/.test(b.raw) ? b.raw : '')) }));
    P.splice(0, P.length, ...blocks.flatMap((b) => ('ps' in b ? b.ps : [])));
    art.load(blocks.map((b) => ('ps' in b ? { keys: b.ps.map((p) => p.key) } : b)));
    const c = String(f.cover || '');
    st.cover = !c || c === P[0]?.md ? '' : (isAlbum(keyOf(f.hall || '')) && P.find((p) => p.md === c)?.key) || c; first0 = P[0]?.key || ''; st.sel = 0;
  };
  if (doc) fillFrom(doc); else art.load([]);

  // ---- 改到一半的內容留在這台裝置（keep.ts）----
  const id0 = kept?.id || stamp(); // 新的一篇：一開始就決定編號，回來接著存還是同一篇
  const keepKey = opt.kept?.key || opt.shared?.key || file0 || `new:${id0}`;
  let free: (() => void) | null = null, keepTimer = 0, gone = false;
  hold(keepKey).then((f) => { free = f; if (gone) f?.(); });
  const shareDone = () => { if (keepKey.startsWith('share:')) sessionStorage.removeItem('ame-share'); };
  const FIELDS = ['key', 'w', 'h', 'ratio', 'v', 'z', 'cx', 'cy', 'title', 'about', 'day', 'place', 'geo', 'level', 'autoDay', 'autoPlace', 'name', 'sha', 'md', 'md0', 'at', 'raw', 'old'] as const;
  const keepNow = () => {
    clearTimeout(keepTimer);
    if (gone) return;
    if (!dirty()) { keepDrop(keepKey); return; }
    keepPut({ key: keepKey, at: Date.now(), state: { id: id0, path: doc?.path || '', from: file0, st: { ...st, busy: '', step: 'edit', view: 'edit' }, mine, first0, made, body: art.md((k) => `PHOTO⟦${k}⟧`),
      ps: P.map((q) => ({ ...Object.fromEntries(FIELDS.map((f) => [f, q[f]])), blob: q.sha || q.md ? undefined : q.src || q.file })) } }); // 還沒傳好的照片：連照片一起留
  };
  const keepSoon = () => { clearTimeout(keepTimer); keepTimer = window.setTimeout(keepNow, 500); };
  const onHide = () => { if (document.hidden) keepNow(); };
  document.addEventListener('visibilitychange', onHide); addEventListener('pagehide', keepNow);
  function restore() {
    Object.assign(st, kept.st); mine = kept.mine; first0 = kept.first0; made = kept.made;
    P.splice(0, P.length); all.clear();
    for (const { blob, ...q } of kept.ps) {
      const p: Ph = { ...q, url: q.old ? rawUrl(q.md0, doc?.path || kept.path) : '', state: q.sha || q.md ? 'ok' : 'up' };
      count = Math.max(count, Number(p.key.slice(1)) + 1 || 0);
      all.set(p.key, p); P.push(p);
      if (p.state === 'up') { if (blob) { p.url = URL.createObjectURL(blob); p.job = upload(p, blob); } else p.state = 'bad'; }
      else if (p.old) { if (p.w === 1) { const i = new Image(); i.onload = () => { p.w = i.naturalWidth; p.h = i.naturalHeight; strip(); art.sync(); paint(); }; i.src = p.url; } }
      else readBlob(p.sha!).then((b) => { p.src = b; p.url = URL.createObjectURL(b); strip(); art.sync(); paint(); live(); }).catch(() => { p.state = 'bad'; strip(); art.sync(); sync(); });
    }
    art.load(String(kept.body).split(/(?:^|\n\n)PHOTO⟦([^⟧]*)⟧(?=\n\n|$)/).flatMap((x, i): ({ keys: string[] } | { md: string })[] => (i % 2 ? [{ keys: x.split(',').filter((k) => all.has(k)) }].filter((b) => b.keys.length) : parseBody(x).map((b) => ({ md: 'md' in b ? b.md : b.raw })))));
    pull();
  }

  // ---- 畫面 ----
  const root = h('div.ed-cmp', { role: 'dialog', 'aria-modal': 'true' });
  const box = h('div.ed-cmp-box');
  root.append(box);
  document.body.append(root);
  document.documentElement.classList.add('ed-cmp-open');
  // 有沒有還沒存的改動：跟上次存檔（或剛打開）時的樣子比
  const snap = () => JSON.stringify([st.title, st.summary, st.tags, st.noPlace, st.look, st.play && st.speed, st.hall, st.date, st.featured, st.audio, st.audioLink, st.video, st.cover, st.join, album() ? '' : art.md((k) => `[${k}]`), P.map((q) => [q.key, q.ratio, q.v ?? null, q.z, q.cx, q.cy, q.title, q.about, q.day, q.place])]);
  let savedSnap = snap();
  const dirty = () => st.step !== 'done' && snap() !== savedSnap;
  const shut = (drop = true) => { gone = true; clearTimeout(keepTimer); vv?.removeEventListener('resize', typingFit); vv?.removeEventListener('scroll', typingFit); if (drop) keepDrop(keepKey); free?.(); document.removeEventListener('visibilitychange', onHide); removeEventListener('pagehide', keepNow); root.remove(); document.documentElement.classList.remove('ed-cmp-open'); removeEventListener('keydown', onKey, true); removeEventListener('resize', onResize); open = false; shareDone(); document.removeEventListener('click', onSide, true); const t = after; after = null; if (t?.isConnected) t.click(); };
  const pvSize = new ResizeObserver(() => fit()); // iPhone 面板拉高、收下去時，預覽跟著變高
  const onResize = () => { fit(); if (phone !== isPhone()) render(); else paint(); };
  // 關閉（✕、往下滑、Esc、點視窗外面）：有還沒存的改動就像 Word 一樣問：Save／Don't Save／Cancel
  let asking: HTMLElement | null = null;
  const close = () => {
    if (asking) return;
    if (st.busy) { shut(false); toast('Saving…', 60000); return; } // 正在存：直接關，後面會存完
    if (!dirty()) return shut();
    const msg = h('p', {}, P.some((q) => q.state === 'up') ? 'Photos are still uploading. Save waits until they finish.' : doc && !st.draft ? 'The post stays public. Only your changes are saved.' : 'It is saved as a draft (hidden).');
    const btns: HTMLButtonElement[] = [];
    const b = (label: string, cls: string, act: () => void) => { const x = h(`button.${cls}`, { type: 'button', onclick: act }, label) as HTMLButtonElement; btns.push(x); return x; };
    asking = h('div.ed-cmp-ask', { role: 'alertdialog', 'aria-modal': 'true' }, h('div.ed-cmp-askbox', {},
      h('b', {}, doc ? 'Save changes?' : 'Save this post?'), msg,
      b('Save', 'save', async () => {
        btns.forEach((x) => (x.disabled = true));
        msg.textContent = P.some((q) => q.state === 'up') ? 'Waiting for photos to finish uploading…' : 'Saving…';
        if (await persist(doc ? st.draft : true, 'close')) shut();
        else { asking?.remove(); asking = null; after = null; }
      }),
      b("Don't Save", 'nosave', () => { asking?.remove(); asking = null; shut(); }),
      b('Cancel', 'cancel', () => { asking?.remove(); asking = null; after = null; })));
    root.append(asking);
    btns[0].focus();
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); if (asking) { asking.remove(); asking = null; after = null; } else close(); }
    // Mac：← → 換照片（正在打字時不算）
    else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !asking && st.view === 'edit' && st.tab === 'photo' && !(e.target as HTMLElement).matches?.('input, textarea, select, [contenteditable="true"]')) step(e.key === 'ArrowLeft' ? -1 : 1);
  };
  addEventListener('keydown', onKey, true);
  // Mac：點視窗外面＝關閉（一樣會問）
  root.addEventListener('click', (e) => { if (e.target === root) close(); });
  // iPhone：面板上緣往下拖＝看整頁，往上拖＝回來改（也可以按 Preview／Edit）
  let y0: number | null = null;
  box.addEventListener('touchstart', (e) => { y0 = e.touches.length === 1 && isPhone() && (e.target as HTMLElement).closest('.ed-cmp-head') ? e.touches[0].clientY : null; }, { passive: true });
  box.addEventListener('touchmove', (e) => {
    if (y0 === null) return;
    const dy = e.touches[0].clientY - y0; if (Math.abs(dy) > 6 && e.cancelable) e.preventDefault();
    if (template() && Math.abs(dy) > 36) { y0 = null; setView(dy > 0 ? 'preview' : 'edit'); }
  }, { passive: false });
  // Mac：正在改的時候點左邊的 Studio：先問要不要存，再做點的那件事
  let after: HTMLElement | null = null;
  const onSide = (e: MouseEvent) => {
    const t = e.target as HTMLElement; if (!e.isTrusted || !t.closest('.ed-side') || asking) return;
    e.preventDefault(); e.stopPropagation(); after = t; close();
  };
  document.addEventListener('click', onSide, true);

  // 加照片（選好的、拖進來的）：先出現，背景整理、上傳
  const take = (files: File[], info: { day?: string; sha?: string }[] = []): Ph[] => {
    const list = files.filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|heic)$/i.test(f.name)).slice(0, Math.max(0, MAX - P.length));
    if (files.length && P.length + files.length > MAX) toast(`Up to ${MAX} photos in one post`);
    return list.map((f, i) => {
      const p: Ph = { key: 'n' + count++, url: URL.createObjectURL(f), w: 1, h: 1, ratio: st.same && P[0] ? P[0].ratio : 'orig', z: 1, cx: .5, cy: .5, title: '', about: '', day: info[i]?.day || '', place: '', level: 'cc', state: 'up' };
      all.set(p.key, p);
      p.job = upload(p, f, info[i]?.sha);
      return p;
    });
  };
  const add = (files: File[]) => {
    const ps = take(files); if (!ps.length) return;
    if (album()) P.push(...ps); else art.append(ps.map((p) => p.key));
    render();
  };
  async function upload(p: Ph, f: File, sha = '') { // sha＝iPhone 捷徑已經先傳好的
    p.state = 'up'; p.file = f; strip(); art.sync();
    try {
      const r = await prepare(f);
      p.src = r.blob; p.w = r.w; p.h = r.h; URL.revokeObjectURL(p.url); p.url = URL.createObjectURL(r.blob);
      if (r.exif.date && !p.day) { p.day = r.exif.date; p.autoDay = true; }
      if (r.exif.lat != null && r.exif.lon != null) p.geoJob = placeOf(r.exif.lat, r.exif.lon).then((g) => { if (g && !p.place) { p.geo = g; p.place = placeText(g, p.level); p.autoPlace = true; refresh(); } });
      art.sync(); refresh(); if (P[st.sel] === p) paint();
      p.name = `${stamp()}-${Math.random().toString(36).slice(2, 6)}.${r.ext}`;
      p.sha = sha && r.blob.size === f.size ? sha : await uploadBlob(await toB64(r.blob)); // 不用再整理的：直接用傳好的那一份
      p.state = 'ok'; p.file = undefined;
    } catch {
      p.state = 'bad';
    }
    strip(); art.sync(); sync(); live(); keepSoon();
  }

  // 頂端：✕、Edit／Preview、Save（存了不關，像 Word 的存檔）
  // 標題列跟 Studio 的面板同一個樣子：‹ 回 Studio；點進下一頁時 ‹ 回 Album。iPhone 上面多一條把手：點一下看整頁／拉回來
  const head = () => h('div.ed-cmp-head', {},
    isPhone() && template() && st.step !== 'done' ? h('button.ed-cmp-grab', { type: 'button', 'aria-label': st.view === 'preview' ? 'Edit' : 'Preview', onclick: () => setView(st.view === 'preview' ? 'edit' : 'preview') }) : null,
    h('button.l', { type: 'button', 'aria-label': 'Close', onclick: close }, '‹ Studio'),
    h('b', {}, st.step === 'done' ? '' : `${doc ? 'Edit' : 'New'} ${album() ? 'album' : 'post'}`),
    h('span.rs', {}, isPhone() && template() && st.step !== 'done' ? h('button.r', { type: 'button', onclick: () => setView(st.view === 'preview' ? 'edit' : 'preview') }, st.view === 'preview' ? 'Edit' : 'Preview') : null));

  // ---- 照片列：拖曳排順序、✕ 刪、狀態 ----
  let stripEl: HTMLElement | null = null;
  function strip() {
    const up = P.filter((p) => p.state === 'up').length;
    const bar = box.querySelector<HTMLElement>('.ed-cmp-up');
    if (bar) {
      bar.hidden = !up;
      bar.querySelector('span')!.textContent = `Uploading ${Math.min(P.length, P.length - up + 1)} of ${P.length}…`;
      (bar.querySelector('i') as HTMLElement).style.width = `${((P.length - up) / Math.max(1, P.length)) * 100}%`;
    }
    if (!stripEl) return;
    stripEl.replaceChildren(...P.map((p, i) => {
      const t = h('div.ed-cmp-th', { 'data-i': i, style: `aspect-ratio:${Math.min(1.9, Math.max(.56, aspect(p)))}` },
        h('img', { src: p.url, alt: '', draggable: 'false', style: `object-position:${p.cx * 100}% ${p.cy * 100}%` }),
        P.length > 1 ? h(`button.cov${i === coverAt() ? '.on' : ''}`, { type: 'button', 'aria-label': 'Cover', 'aria-pressed': String(i === coverAt()), onclick: (e: Event) => { e.stopPropagation(); st.cover = st.cover === p.key ? '' : p.key; render(); } }, i === coverAt() ? '★' : '☆') : null,
        h('button.x', { type: 'button', 'aria-label': 'Delete photo', onclick: (e: Event) => { e.stopPropagation(); P.splice(i, 1); if (st.cover === p.key) st.cover = ''; if (st.sel >= P.length) st.sel = Math.max(0, P.length - 1); render(); } }, '✕'),
        p.state === 'ok' ? null : p.state === 'up' ? h('span.prog') : h('span.bad', {}, h('b', {}, '!'), 'Retry'));
      return t;
    }), P.length < MAX ? h('button.ed-cmp-th.add', { type: 'button', 'aria-label': 'Add photos', onclick: () => pickMany(IMAGE_TYPES).then(add) }, '＋') : '');
  }
  // 點照片＝到 Photo 那一頁改它；失敗的點一下重傳；按住拖曳＝換順序（Mac 直接拖）
  function wireStrip(el: HTMLElement) {
    let drag: { i: number; el: HTMLElement; x0: number; to: number; on: boolean; timer: number } | null = null;
    el.addEventListener('pointerdown', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('.ed-cmp-th[data-i]');
      if (!t || (e.target as HTMLElement).closest('.x, .cov')) return;
      const i = Number(t.dataset.i);
      drag = { i, el: t, x0: e.clientX, to: i, on: false, timer: 0 };
      const start = () => { if (!drag) return; drag.on = true; t.classList.add('lift'); el.classList.add('dragging'); t.setPointerCapture(e.pointerId); };
      if (e.pointerType === 'mouse') drag.timer = 0; else drag.timer = window.setTimeout(start, HOLD);
      (drag as any).start = start;
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x0;
      if (!drag.on) {
        if (Math.abs(dx) > 8) { if (e.pointerType === 'mouse') (drag as any).start(); else { clearTimeout(drag.timer); drag = null; return; } } // 手機：沒按住就是在捲動照片列
        else return;
      }
      e.preventDefault();
      drag.el.style.transform = `translateX(${dx}px) translateY(-8px) rotate(-3deg) scale(1.06)`;
      const kids = [...el.querySelectorAll<HTMLElement>('.ed-cmp-th[data-i]')];
      const x = e.clientX;
      let to = kids.length - 1;
      for (let k = 0; k < kids.length; k++) { const r = kids[k].getBoundingClientRect(); if (x < r.left + r.width / 2) { to = k > drag.i ? k - 1 : k; break; } }
      drag.to = Math.max(0, to);
      kids.forEach((k, j) => k.classList.toggle('gapl', j !== drag!.i && j === (drag!.to >= drag!.i ? drag!.to + 1 : drag!.to)));
      el.classList.toggle('gapend', drag.to === kids.length - 1 && drag.to !== drag.i);
    });
    const end = () => {
      if (!drag) return;
      clearTimeout(drag.timer);
      const d = drag; drag = null;
      el.classList.remove('dragging', 'gapend');
      if (!d.on) { // 點一下
        const p = P[d.i];
        if (p.state === 'bad' && p.file) { p.job = upload(p, p.file); return; }
        st.sel = d.i; st.tab = 'photo'; render(); return;
      }
      const [m] = P.splice(d.i, 1); P.splice(d.to, 0, m);
      render();
    };
    el.addEventListener('pointerup', end);
    // 被瀏覽器拿去捲動（手機在照片列左右滑）：不算點
    el.addEventListener('pointercancel', () => { if (drag) { clearTimeout(drag.timer); drag.el.style.transform = ''; drag.el.classList.remove('lift'); drag = null; el.classList.remove('dragging', 'gapend'); } });
    // iPhone：按住之後拖，不要讓照片列跟著捲
    el.addEventListener('touchmove', (e) => { if (drag?.on) e.preventDefault(); }, { passive: false });
  }

  // ---- 大圖：框裡放大縮小、拖曳挪位置 ----
  let frame: HTMLElement | null = null, img: HTMLImageElement | null = null;
  function paint() {
    const p = P[st.sel];
    if (!frame || !img || !p) return;
    const stage = frame.parentElement!;
    const W = stage.clientWidth, H = stage.clientHeight, A = aspect(p);
    if (!W || !H) return;
    const fw = Math.min(W, H * A), fh = fw / A;
    frame.style.width = fw + 'px'; frame.style.height = fh + 'px';
    const r = cropRect(p), s = fw / r.cw;
    if (img.getAttribute('src') !== p.url) img.src = p.url;
    img.style.width = p.w * s + 'px'; img.style.height = p.h * s + 'px';
    img.style.transform = `translate(${-r.x * s}px, ${-r.y * s}px)`;
  }
  function wireStage(stage: HTMLElement) {
    const pts = new Map<number, { x: number; y: number }>();
    let base: { d: number; z: number } | null = null;
    const clampC = (p: Ph) => { const r = cropRect(p); p.cx = (r.x + r.cw / 2) / p.w; p.cy = (r.y + r.ch / 2) / p.h; };
    stage.addEventListener('pointerdown', (e) => { if ((e.target as HTMLElement).closest('button')) return; stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); base = null; });
    stage.addEventListener('pointermove', (e) => {
      const p = P[st.sel]; const was = pts.get(e.pointerId);
      if (!p || !was) return;
      e.preventDefault();
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) { // 兩指：放大縮小
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (!base) base = { d, z: p.z };
        p.z = Math.min(5, Math.max(1, base.z * d / base.d));
      } else { // 一指：挪位置
        const r = cropRect(p), s = frame!.clientWidth / r.cw;
        p.cx -= (e.clientX - was.x) / s / p.w; p.cy -= (e.clientY - was.y) / s / p.h;
      }
      clampC(p); paint();
    });
    const up = (e: PointerEvent) => { pts.delete(e.pointerId); base = null; };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    stage.addEventListener('wheel', (e) => { const p = P[st.sel]; if (!p) return; e.preventDefault(); p.z = Math.min(5, Math.max(1, p.z * Math.exp(-e.deltaY * 0.0025))); clampC(p); paint(); }, { passive: false });
  }

  // ---- 編輯那一邊：最上面切換，下面是那一頁自己的設定 ----
  let phone = isPhone();
  let ui: { place?: HTMLElement; day?: HTMLInputElement; pday?: HTMLInputElement; status?: HTMLElement; share?: HTMLButtonElement; save?: HTMLButtonElement } = {};
  const typing = (el?: HTMLElement) => !!el && el.contains(document.activeElement);

  const levels = (p: Ph, redo: () => void) => p.geo ? h('select.lv', { 'aria-label': 'Place format', onchange: (e: Event) => { p.level = (e.target as HTMLSelectElement).value as Level; p.place = placeText(p.geo, p.level); redo(); } },
    ...LEVELS.map(([k, n]) => h('option', { value: k, selected: k === p.level || undefined }, n))) : null;
  const setPlace = (p: Ph) => (v: string) => { p.place = v; p.autoPlace = false; };
  const field = (k: string, ...right: (Node | null)[]) => h('label.ed-cmp-f', {}, h('span.k', {}, k), ...right);
  const input = (v: string, ph: string, set: (v: string) => void, type = 'text') => h('input.v', { type, value: v, placeholder: ph, oninput: (e: Event) => { set((e.target as HTMLInputElement).value); } }) as HTMLInputElement;
  const placeRow = (p: Ph): HTMLElement => (ui.place = field('Place', input(p.place, 'City', setPlace(p)), levels(p, () => ui.place!.replaceWith(placeRow(p)))));
  // 照片的日期、地點晚一點才讀到：只換那兩格，不動正在打的字
  function refresh() {
    const p = P[st.sel];
    if (p && ui.place?.isConnected && !typing(ui.place)) ui.place.replaceWith(placeRow(p));
    if (ui.day?.isConnected && !typing(ui.day)) ui.day.value = p?.day || '';
    if (ui.pday?.isConnected && !typing(ui.pday)) ui.pday.value = postDay();
  }
  const postDay = () => st.date || P.find((q) => q.day)?.day || today();

  // 最上面切換：Album（Article）｜Photo；還沒有照片就不用切
  const tabs = () => !P.length ? '' : h('div.ed-seg.of', { role: 'radiogroup' }, ...([['post', album() ? 'Album' : 'Article'], ['photo', 'Photo']] as const).map(([k, n]) =>
    h('button', { type: 'button', role: 'radio', 'aria-checked': String(st.tab === k), onclick: () => { st.view = 'edit'; st.tab = k; render(); box.querySelector('.ed-cmp-edit')!.scrollTop = 0; } }, n)));
  // 文章放進第一張照片、刪掉最後一張：只換最上面的切換，不重畫（正在打字）
  const topTabs = () => { const e = box.querySelector('.ed-cmp-edit'); if (!e) return; e.querySelector(':scope > .of')?.remove(); e.prepend(tabs()); };
  const status = () => (ui.status = h('p.ed-cmp-status', { role: 'status' }));
  const titleBox = (v: string, ph: string, set: (v: string) => void) => h('input.t', { value: v, placeholder: ph, oninput: (e: Event) => set((e.target as HTMLInputElement).value) });
  const textBox = (v: string, ph: string, set: (v: string) => void) => h('textarea.cap', { rows: '2', placeholder: ph, oninput: (e: Event) => set((e.target as HTMLTextAreaElement).value) }, v);
  const link = (label: string, act: () => unknown) => h('button.ed-cmp-link', { type: 'button', onclick: act }, label);

  function photoForm(p: Ph) {
    return h('div.ed-cmp-form', {}, h('div.ed-cmp-g', {},
      field('Name', input(p.title, 'Photo name', (v) => (p.title = v))),
      field('Caption', h('textarea.v', { rows: '1', placeholder: 'About this photo', oninput: (e: Event) => { p.about = (e.target as HTMLTextAreaElement).value; } }, p.about)),
      placeRow(p),
      field('Date', (ui.day = input(p.day, '', (v) => (p.day = v), 'date')))),
      status());
  }
  function setHall(k: string) {
    const was = album();
    if (st.join) setJoin('');
    st.hall = k;
    if (was && !album()) { if (all.has(st.cover)) st.cover = ''; //  文章的封面另外選
      art.order(P.map((p) => p.key)); if (st.moved && st.moved === st.summary) st.summary = ''; st.moved = ''; }
    if (!was && album() && !st.summary.trim()) st.summary = st.moved = art.text();
    pull(); render();
  }
  const folderRow = () => field('Folder', h('select.v', { onchange: (e: Event) => setHall((e.target as HTMLSelectElement).value) },
    ...CFG.hallInfo.filter((x) => !x.book || x.key === st.hall).map((x) => h('option', { value: x.key, selected: x.key === st.hall || undefined }, CFG.allHalls.find((a) => a.key === x.key)?.name || x.key))));
  const dateRow = () => field('Date', (ui.pday = input(postDay(), '', (v) => { st.date = v; }, 'date')));

  // Album 欄（新的照片才有）：開新的一本，或放進已有的（照片接在那本後面）
  let mine: Partial<typeof st> | null = null; // 選已有的之前，自己打的字
  async function setJoin(file: string) {
    if (file === st.join) return;
    const fresh = P.filter((p) => !p.old);
    if (!file) { doc = null; Object.assign(st, mine, { join: '' }); mine = null; P.splice(0, P.length, ...fresh); art.load([]); first0 = ''; return; }
    let d: Doc; try { d = await load(file); } catch { toast('Cannot open this album. Try again'); return render(); }
    if (!mine) mine = { title: st.title, summary: st.summary, date: st.date, featured: st.featured, audio: st.audio, audioLink: st.audioLink, video: st.video, cover: st.cover, draft: st.draft, moved: st.moved, tags: st.tags, look: st.look, play: st.play, speed: st.speed, noPlace: st.noPlace };
    doc = d; fillFrom(d); st.moved = ''; st.join = file; P.push(...fresh);
  }
  // Album 的設定一組一組放；點有 › 的那一列＝進那一頁，左上 ‹ 回來
  const group = (...kids: (Node | null)[]) => h('div.ed-cmp-g', {}, ...kids);
  const head3 = (n: string) => h('h3.ed-dh', {}, n);
  const sw = (k: string, on: boolean, set: (v: boolean) => void) => h('label.ed-cmp-f', {}, h('span.k.w', {}, k), h('input', { type: 'checkbox', role: 'switch', checked: on || undefined, onchange: (e: Event) => { set((e.target as HTMLInputElement).checked); render(); } }));
  // Album 列：跟 Folder 一樣點了才選；＋ New album、選中那本的鉛筆 → 那一格才變成打字（return 完成）
  let openList = false, naming = false;
  const albumRow = (): HTMLElement => {
    const list = CFG.posts.filter((x) => x.file && x.hall === st.hall && x.file !== file0), can = !file0 && !made && list.length > 0;
    const again = () => { const n = albumRow(); box.replaceWith(n); n.querySelector('input')?.focus(); live(); };
    const name = () => {
      let done = false; const end = (shut: boolean) => { if (done) return; done = true; naming = false; if (shut) openList = false; again(); };
      return h('input.v', { value: st.title, placeholder: 'Album name', 'aria-label': 'Album name', enterkeyhint: 'done', oninput: (e: Event) => { st.title = (e.target as HTMLInputElement).value; },
        onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter' && !e.isComposing) end(true); }, onblur: () => { if (box.isConnected) end(false); } });
    };
    const pen = () => { naming = true; again(); };
    const now = st.title.trim() || (st.join || file0 ? 'Untitled' : 'New album'), p0 = P.find((p) => !p.old);
    const fresh = (st.join ? mine?.title || '' : st.title).trim(); // 這次新開的那本的名字；還沒取＝＋ New album
    const pick = (file: string, pic: Node, t: string, d = '') => {
      const on = st.join === file, plus = !file && !fresh;
      return h(`div.al${on && !plus ? '.on' : ''}`, {}, pic,
        on && naming ? name() : h('button.t', { type: 'button', onclick: async () => { naming = plus; openList = plus; await setJoin(file); render(); document.querySelector<HTMLInputElement>('.als input')?.focus(); } }, t, d ? h('small', {}, d) : null),
        on && !plus && !naming ? h('button.pen', { type: 'button', 'aria-label': 'Rename', onclick: pen }, icon('pen')) : null, on && !plus ? h('i', {}, '✓') : null);
    };
    const box: HTMLElement = h('div.ed-cmp-many', {},
      h('div.ed-cmp-f.nmr', {}, h('span.k', {}, 'Album'),
        naming && !can ? name() : h('button.v', { type: 'button', 'aria-label': 'Album', 'aria-expanded': can ? String(openList) : undefined, onclick: () => { if (!can) return pen(); openList = !openList; naming = false; again(); } }, now, can ? h('i') : icon('pen'))),
      can && openList ? h('div.als', { onmousedown: (e: Event) => { if (!(e.target as HTMLElement).closest('input')) e.preventDefault(); } },
        pick('', fresh && p0 ? h('img', { src: p0.url, alt: '' }) : h('b', {}, fresh ? '' : '＋'), fresh || 'New album', fresh ? 'New album' : ''),
        ...list.map((x) => pick(x.file!, x.thumb ? h('img', { src: x.thumb, alt: '' }) : h('b', {}), (st.join === x.file ? st.title.trim() : x.title) || 'Untitled', x.date ? fmtIso(x.date, CFG.dateFormat) : ''))) : null);
    return box;
  };
  // Tags：打字按 return（或逗號）就加一個，點 ✕ 拿掉；打字時會出現用過的 tag
  const tagsRow = () => {
    const used = [...new Set(CFG.posts.flatMap((x) => x.tags || []))].filter((t) => !st.tags.includes(t));
    const box = h('div.ed-cmp-f.tg', {});
    let old = false; // 換掉這一列時，輸入框還會再丟一次 change
    const again = (focus = false) => { old = true; const n = tagsRow(); box.replaceWith(n); live(); if (focus) n.querySelector('input')!.focus(); };
    const add = (v: string) => { const t = v.replace(/[#,，]/g, '').trim(); if (old || !t) return; if (!st.tags.includes(t)) st.tags = [...st.tags, t]; again(true); };
    const inp = h('input.v', { placeholder: st.tags.length ? 'Add' : 'Add a tag', 'aria-label': 'Add a tag', list: 'ed-tags', enterkeyhint: 'done', onkeydown: (e: KeyboardEvent) => {
      const i = e.target as HTMLInputElement; if (e.isComposing) return;
      if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(i.value); } else if (e.key === 'Backspace' && !i.value && st.tags.length) { st.tags = st.tags.slice(0, -1); again(true); }
    }, onchange: (e: Event) => add((e.target as HTMLInputElement).value) });
    box.append(h('span.k', {}, 'Tags'), h('div.tgs', {}, ...st.tags.map((t) => h('button', { type: 'button', 'aria-label': `Remove ${t}`, onclick: () => { st.tags = st.tags.filter((x) => x !== t); again(); } }, t, h('i', {}, '✕'))), inp), h('datalist', { id: 'ed-tags' }, ...used.map((t) => h('option', { value: t }))));
    return box;
  };
  // 封面：照片左下角的 ☆（再按一次取消；沒選＝第一張）
  const coverAt = () => Math.max(0, P.findIndex((p) => p.key === st.cover));
  const speedRow = () => slider('Speed', st.speed, { min: 1, max: 10, def: 3, unit: 's', step: .5 }, (v) => { st.speed = v; }, () => { demo = true; live(); });
  // 地點要不要出現在網站上：整本（整篇）一個開關
  const placesRow = () => sw('Show places', !st.noPlace, (v) => { st.noPlace = !v; });
  let made = false; // 新的已經存過一次

  function albumForm() {
    if (!P.length) stripEl = null; else { stripEl = h('div.ed-cmp-strip', { 'data-noswipe': '' }); wireStrip(stripEl); }
    return h('div.ed-cmp-form', {}, upBar(), stripEl ?? drop(),
      head3('Content'),
      // 順序跟網頁上看到的一樣：資料夾、名稱、日期、介紹、tag
      group(folderRow(), albumRow(), dateRow(),
        field('Caption', h('textarea.v', { rows: '1', placeholder: 'About this album', oninput: (e: Event) => { st.summary = (e.target as HTMLTextAreaElement).value; } }, st.summary)),
        tagsRow(), placesRow()),
      head3('Style'),
      group(seg('Layout', LOOKS, st.look, (v) => { st.look = v; live(); }),
        sw('Slideshow', st.play, (v) => { st.play = v; demo = v; }), st.play ? speedRow() : null),
      status());
  }

  function articleForm() {
    const cover = () => { // 封面：沒有另外放就用第一張照片
      const src = st.cover ? coverUrl(st.cover) : P[0]?.url;
      const row: HTMLElement = h('div.ed-cmp-f', {}, h('span.k', {}, 'Cover'), src ? h('img.cv', { src, alt: '' }) : null, h('span.v', {}, st.cover ? '' : P[0] ? 'First photo' : ''),
        st.cover ? link(P[0] ? 'Use first photo' : 'Remove', () => { st.cover = ''; row.replaceWith(cover()); live(); }) : null,
        link(src ? 'Change' : 'Add', async () => { const a = await uploadImage(); if (a) { st.cover = a.value; url0.set(a.value, a.url); row.replaceWith(cover()); live(); } }));
      return row;
    };
    const video = () => {
      const again = () => { all.replaceWith(video()); live(); };
      const all = h('div.ed-cmp-many', {},
        ...st.video.map((v, i) => h('div.ed-cmp-f', {}, h('span.k', {}, i ? '' : 'Video'), h('span.v', {}, v.replace(/^https?:\/\/(www\.)?/, '').replace(/^\/uploads\//, '')), link('Remove', () => { st.video = st.video.filter((_, j) => j !== i); again(); }))),
        h('div.ed-cmp-f', {}, h('span.k', {}, st.video.length ? '' : 'Video'), h('input.v', { type: 'url', placeholder: 'YouTube or Vimeo link', onchange: (e: Event) => { const v = (e.target as HTMLInputElement).value.trim(); if (v) { st.video = [...st.video, v]; again(); } } }),
          link('Upload', async () => { const a = await uploadVideo(); if (a) { st.video = [...st.video, a.value]; again(); } })));
      return all;
    };
    const music = () => {
      const row: HTMLElement = h('div.ed-cmp-f', {}, h('span.k', {}, 'Music'), h('span.v', {}, st.audio ? st.audio.split('/').pop()! : ''),
        st.audio ? link('Remove', () => { st.audio = ''; row.replaceWith(music()); }) : null,
        link(st.audio ? 'Change' : 'Add music', async () => { const a = await uploadAudio(); if (a) { st.audio = a.value; row.replaceWith(music()); } }));
      return row;
    };
    return h('div.ed-cmp-form', {}, upBar(),
      titleBox(st.title, 'Title', (v) => (st.title = v)),
      art.bar, art.el,
      head3('Content'),
      group(folderRow(), dateRow(), field('Summary', input(st.summary, 'One line about this post', (v) => (st.summary = v))), tagsRow(), cover()),
      head3('Media'),
      group(video(), music(), field('SoundCloud', input(st.audioLink, 'Paste a link', (v) => (st.audioLink = v.trim()), 'url'))),
      group(sw('Featured', st.featured, (v) => { st.featured = v; })),
      status());
  }
  const coverUrl = (md: string) => (/^https?:/.test(md) ? md : url0.get(md) || rawUrl(md, doc?.path));

  // 存檔中、上傳中的字和按鈕：只改這幾個地方，不重畫整頁
  function sync() {
    const bad = P.filter((q) => q.state === 'bad').length;
    if (ui.status) ui.status.textContent = st.busy || (bad ? `${bad} photo${bad > 1 ? 's' : ''} failed. Tap ! to retry` : '');
    if (ui.share) ui.share.disabled = !!st.busy;
    if (ui.save) { ui.save.disabled = !!st.busy; box.querySelector('.ed-cmp-foot')!.classList.toggle('busy', !!st.busy); box.querySelector<HTMLElement>('.ed-cmp-foot')!.dataset.t = st.busy; }
  }

  const step = (d: number) => { if (P.length < 2) return; st.sel = (st.sel + d + P.length) % P.length; render(); };
  const arrow = (d: number) => h(`button.rb.${d < 0 ? 'l' : 'r'}`, { type: 'button', 'aria-label': d < 0 ? 'Previous photo' : 'Next photo', onclick: () => step(d) }, svg(d < 0 ? 'm15 5-7 7 7 7' : 'm9 5 7 7-7 7'));

  const upBar = () => h('div.ed-cmp-up', { hidden: true }, h('span'), h('em', {}, h('i')));
  const drop = () => h('div.ed-cmp-drop', {},
    h('b', {}, 'Add photos'),
    h('p', {}, isPhone() ? 'Up to 20 at once' : 'Choose up to 20 at once, or drag them here from Finder or Photos.'),
    h('button.ed-btn', { type: 'button', onclick: () => pickMany(IMAGE_TYPES).then(add) }, 'Choose photos'));
  function photoSide() {
    const p = P[st.sel];
    const many = P.length > 1;
    const area = h('div.ed-cmp-area', {}, frame = h('div.ed-cmp-frame', {}, img = h('img', { alt: '', draggable: 'false' }) as HTMLImageElement, h('i.grid')),
      many ? arrow(-1) : null, many ? arrow(1) : null, many ? h('span.n', {}, `${st.sel + 1} / ${P.length}`) : null);
    wireStage(area);
    const reset = (q: Ph) => { q.z = 1; q.cx = .5; q.cy = .5; };
    const chips = h('div.ed-cmp-chips', {},
      ...RATIOS.map(([k, n]) => h(`button${p.ratio === k ? '.on' : ''}`, { type: 'button', onclick: () => { (st.same ? P : [p]).forEach((q) => { q.ratio = k; reset(q); }); render(); } }, n)),
      h('span.ori', { role: 'group', 'aria-label': 'Orientation' }, ...[false, true].map((v) => h(`button${v ? '.v' : '.h'}${upright(p) === v && p.ratio !== '1:1' ? '.on' : ''}`, { type: 'button', 'aria-label': v ? 'Portrait' : 'Landscape', disabled: p.ratio === '1:1' || undefined, onclick: () => { p.v = v; reset(p); render(); } }))));
    const same = many ? h('label.ed-cmp-sw', {}, h('span', {}, 'Same ratio for all photos'), h('input', { type: 'checkbox', role: 'switch', checked: st.same || undefined, onchange: (e: Event) => {
      st.same = (e.target as HTMLInputElement).checked;
      if (st.same) P.forEach((q) => { if (q !== p && q.ratio !== p.ratio) { q.ratio = p.ratio; reset(q); } });
      render();
    } })) : null;
    return h('div.ed-cmp-photo', {}, h('div.ed-cmp-stage', {}, area), chips, same);
  }

  function render() {
    if (st.step === 'done') return;
    const at = [...box.querySelectorAll<HTMLElement>('.ed-cmp-edit, .ed-cmp-strip')].map((e) => [e.classList[0], e.scrollTop, e.scrollLeft] as const);
    stripEl = null; frame = null; img = null; ui = {};
    phone = isPhone();
    if (!phone) st.view = 'edit';
    if (!P.length) st.tab = 'post';
    const page = st.tab === 'photo' ? [photoSide(), photoForm(P[st.sel])] : [album() ? albumForm() : articleForm()];
    // 存檔都在下面：Save draft＝先存著、別人看不到；Share＝公開。已經公開的只有一個 Save
    const pub = !!doc && !st.draft && !st.join;
    const go = (cls: string, name: string, sub: string, act: () => void) => h(`button.${cls}`, { type: 'button', onclick: act }, h('b', {}, name), sub ? h('small', {}, sub) : null) as HTMLButtonElement;
    ui.save = go(pub ? 'ed-cmp-share.sv' : 'ed-cmp-share.sv.two', pub ? 'Save' : 'Save draft', pub ? '' : 'Only you can see it', () => persist(!pub, 'stay'));
    ui.share = pub ? undefined : go('ed-cmp-share', 'Share', 'Public after you Publish', () => persist(false, 'done'));
    // Preview 不重畫（重畫會重新載入網頁），只換編輯那邊
    if (!pv.isConnected) box.replaceChildren(h('div.ed-cmp-head'), h('div.ed-cmp-edit'), pv, h('div.ed-cmp-foot'));
    box.classList.toggle('pvon', st.view === 'preview');
    box.classList.toggle('onphoto', st.tab === 'photo');
    box.classList.toggle('nopv', !template());
    const [hd, lf, , ft] = [...box.children] as HTMLElement[];
    hd.replaceWith(head());
    lf.replaceChildren(tabs(), ...page.filter((x) => x) as HTMLElement[]);
    if (st.tab === 'post' && !album()) art.sync();
    ft.replaceChildren(ui.save, ui.share || '');
    strip(); sync(); paint();
    for (const [c, y, x] of at) { const e = box.querySelector<HTMLElement>('.' + c); if (e) { e.scrollTop = y; e.scrollLeft = x; } }
    requestAnimationFrame(paint);
    live();
  }

  // ---- Preview：用網站真的頁面（相冊頁或文章頁），把還沒存的內容放進去看 ----
  // 借一頁已經建好的當版型：同一種頁面都長一樣，網站改版面時這裡會自動跟著變
  const built: typeof CFG.posts = JSON.parse(document.getElementById('ed-config')!.textContent!).posts;
  const template = () => built.find((x) => x.file && x.file === doc?.path && x.hall === st.hall) || built.find((x) => x.href && x.hall === st.hall) || // 底色跟著資料夾：先找同一個資料夾的
     built.find((x) => x.href && isAlbum(x.hall) === isAlbum(st.hall));
  async function shown(p: Ph) { // 裁過的照片：先做一張小的來看
    const k = bakeKey(p);
    if (!cropped(p)) return p.url;
    if (p.seen?.k !== k) { if (p.seen) URL.revokeObjectURL(p.seen.url); p.seen = { k, url: URL.createObjectURL(await cropMini(p)) }; }
    return p.seen.url;
  }
  const pv = h('div.ed-cmp-pv', {}, h('p', { role: 'status' }, 'Loading preview…'));
  let page: { href: string; fr: HTMLIFrameElement; ready: Promise<unknown>; keep: Map<string, HTMLElement>; tile?: HTMLElement; look?: string } | null = null;
  let demo = false; // 下一次更新 Preview 時播一次輪播
  let timer = 0, turn = 0, at0 = '', lbOn = false, quiet = false; // quiet＝正在換 Preview 的內容，不是 Ann 點的
  // 改了什麼，預覽跟著變（停 0.2 秒才更新，打字不會卡）
  // 停手 1 秒：要裁的照片先裁好、傳好，按 Save 就不用等
  let cutTimer = 0;
  const cutSoon = () => { clearTimeout(cutTimer); cutTimer = window.setTimeout(() => { if (gone || st.busy) return; P.filter((q) => q.state === 'ok' && q.w > 1 && cropped(q) && (q.at !== bakeKey(q) || !q.md)).slice(0, 3).forEach((q) => { if (q.cut?.k !== bakeKey(q)) cut(q).job.then(cutSoon, () => {}); }); }, 1000); };
  function live() { keepSoon(); cutSoon(); clearTimeout(timer); timer = window.setTimeout(() => { draw().catch(() => { pv.classList.remove('on'); pv.querySelector('p')!.textContent = 'Preview is not available right now'; }); }, 200); }
  async function draw() {
    const t = template(), my = ++turn;
    if (!t?.href || st.step === 'done' || !pv.isConnected) return;
    if (page?.href !== t.href) {
      page?.fr.remove(); pv.classList.remove('on'); at0 = ''; lbOn = false;
      const fr = h('iframe', { title: 'Preview', src: t.href }) as HTMLIFrameElement;
      page = { href: t.href, fr, keep: new Map(), ready: new Promise((ok) => fr.addEventListener('load', () => {
        const d = fr.contentDocument!;
        d.addEventListener('click', (e) => { if ((e.target as Element).closest?.('a')) { e.preventDefault(); e.stopPropagation(); } }, true); // 預覽裡不換頁
        d.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !d.querySelector('[data-lb]:not([hidden])')) close(); });
        // 在 Preview 點開、換一張照片：編輯那邊跟著到同一張；關掉就回 Album
        d.querySelector('[data-album]')?.addEventListener('ame:at', (e) => {
          const i = (e as CustomEvent).detail as number, tab = i < 0 ? 'post' : 'photo';
          if (!album() || quiet || (tab === st.tab && (i < 0 || i === st.sel))) return;
          st.tab = tab; if (i >= 0) st.sel = i; render();
        });
        ok(0);
      }, { once: true })) };
      pv.append(fr); fit();
    }
    const now = page;
    const [urls] = await Promise.all([Promise.all(P.map(shown)), now.ready]);
    if (my !== turn || now !== page || !now.fr.isConnected) return; // 等的時候又改了：交給下一次
    quiet = true;
    const shots = fillPage(now.fr.contentDocument!, urls);
    pv.classList.add('on');
    // 相冊：Photo 那一頁＝點開那一張；Album＝整本
    if (album()) {
      const wall = now.fr.contentDocument!.querySelector('[data-album]')!, i = st.tab === 'photo' && P.length && !isPhone() ? st.sel : -1; // iPhone 改一張照片時，大圖就在面板裡
      if (demo && P.length > 1 && i < 0) { // 剛開 Slideshow、調秒數：直接播給她看
        (wall as HTMLElement).dataset.play = String(st.speed); wall.dispatchEvent(new (now.fr.contentWindow as any).Event('ame:demo')); demo = false; lbOn = true; quiet = false; return;
      }
      if (i >= 0 || lbOn) wall.dispatchEvent(new (now.fr.contentWindow as any).CustomEvent('ame:show', { detail: i }));
      lbOn = i >= 0; quiet = false; return;
    }
    quiet = false;
    // 文章：Photo 那一頁捲到那一張（只在換張時捲，打字時不動）；回到 Article 不動
    const cur = st.tab === 'photo' ? P[st.sel]?.key || '' : '';
    if (cur && cur !== at0) {
      const w = now.fr.contentWindow!, b = shots[st.sel]?.getBoundingClientRect();
      if (b) w.scrollTo({ top: w.scrollY + b.top - Math.max(0, (w.innerHeight - b.height) / 2), behavior: 'smooth' });
    }
    at0 = cur;
  }
  // iPhone：Edit／Preview 切換；Mac 左右並排，不用切
  function setView(v: 'edit' | 'preview') {
    if (st.view === v) return;
    st.view = v;
    box.classList.toggle('pvon', v === 'preview');
    box.querySelector('.ed-cmp-head')!.replaceWith(head());
    fit(); paint(); live();
  }
  pvSize.observe(pv);
  // iPhone 打字時：整個面板剛好放在鍵盤上面看得到的地方，網頁預覽先收起來；鍵盤收掉就回原樣
  const vv = window.visualViewport;
  const typingFit = () => {
    if (!vv) return;
    const on = isPhone() && vv.scale < 1.05 && innerHeight - vv.height > 150, was = root.classList.contains('kb');
    root.classList.toggle('kb', on);
    root.style.top = on ? `${vv.offsetTop}px` : ''; root.style.height = on ? `${vv.height}px` : '';
    if (on && !was) requestAnimationFrame(seeCaret);
  };
  // 面板變矮後，正在打的那一行要看得到
  function seeCaret() {
    const e = box.querySelector<HTMLElement>('.ed-cmp-edit'), a = document.activeElement as HTMLElement | null;
    if (!e || !a || !e.contains(a)) return;
    const s = getSelection(), c = a.isContentEditable && s?.rangeCount ? s.getRangeAt(0).getClientRects()[0] || (s.anchorNode instanceof Element ? s.anchorNode : s.anchorNode?.parentElement)?.getBoundingClientRect() : a.getBoundingClientRect();
    const r = e.getBoundingClientRect(); if (!c) return;
    if (c.bottom > r.bottom - 24) e.scrollTop += c.bottom - r.bottom + 60; else if (c.top < r.top + 60) e.scrollTop -= r.top + 60 - c.top;
  }
  vv?.addEventListener('resize', typingFit); vv?.addEventListener('scroll', typingFit);
  // 打字、選項、放大和挪位置：都會更新預覽
  for (const ev of ['input', 'change', 'pointerup', 'wheel']) box.addEventListener(ev, live, { passive: true });
  // Mac：網站用電腦寬度排，再縮小放進視窗；iPhone 直接照手機寬度
  function fit() {
    const w = pv, fr = w.querySelector('iframe');
    if (!fr || !w.clientWidth || root.classList.contains('kb')) return; // 打字時預覽收起來，回來時停在原來的地方
    const s = isPhone() ? 1 : Math.min(1, w.clientWidth / 1280);
    fr.style.cssText = `width:${w.clientWidth / s}px;height:${w.clientHeight / s}px;transform:scale(${s})`;
  }
  // 照片的格子重複使用（同一張不重新載入，不會閃）；回傳每張照片在頁面上的位置
  function fillPage(d: Document, urls: string[]): HTMLElement[] {
    const { keep } = page!;
    const once = (k: string, make: () => HTMLElement) => { let e = keep.get(k); if (!e) keep.set(k, (e = make())); return e; };
    const pic = (i: number, k = '') => once(`${k}${P[i].key}|${urls[i]}`, () => Object.assign(d.createElement('img'), { src: urls[i] }));
    const isAl = album(), title = st.title.trim() || P[0]?.title || 'Untitled', text = st.summary.trim();
    d.documentElement.classList.remove('ed-side-on');
    d.querySelector('.totop')?.remove(); // 預覽很矮，回到最上面的按鈕會蓋住畫面
    const hd = d.querySelector('.head')!;
    hd.classList.remove('ed-off'); hd.removeAttribute('data-tag');
    const h1 = hd.querySelector('h1')!; (h1.querySelector('span') || h1).textContent = title;
    const when = hd.querySelector<HTMLElement>('[data-when]');
    if (when) when.textContent = fmtIso(postDay(), CFG.dateFormat);
    const name = CFG.allHalls.find((x) => x.key === st.hall)?.name || st.hall;
    const back = hd.querySelector('.back, .eyebrow a');
    if (back) back.textContent = isAl ? `‹ ${name}` : name;
    const labels = P.map((p) => ({ title: titleOf(p), work: workTitle(titleOf(p), p.day), meta: workMeta(titleOf(p), isAl && st.noPlace ? '' : p.place, p.day), about: p.about.trim() }));
    const lead = hd.querySelector<HTMLElement>('.intro, .lead');
    // tag：標題區最後一行（介紹下面）；點了打開網站的搜尋，找到有這個 tag 的文章和相簿
    hd.querySelector('.tags')?.remove();
    const tags = Object.assign(d.createElement('p'), { className: `tags${isAl ? ' center' : ''}` });
    tags.append(...st.tags.map((x) => Object.assign(d.createElement('button'), { type: 'button', textContent: `#${x}` })));
    if (isAl) {
      if (lead) { lead.textContent = text; lead.hidden = !text; } else if (text) hd.append(Object.assign(d.createElement('p'), { className: 'lead intro', textContent: text }));
      if (st.tags.length) hd.append(tags);
      const wall = d.querySelector('[data-album]')!, tile = (page!.tile ||= wall.querySelector<HTMLElement>('.tile') || undefined);
      if (!tile) throw new Error('no tile');
      const tiles = P.map((p, i) => {
        const l = labels[i], t = once(`t${p.key}|${urls[i]}`, () => {
          const t = tile.cloneNode(true) as HTMLElement, im = t.querySelector('img')!;
          for (const a of ['srcset', 'sizes', 'width', 'height', 'loading', 'style']) im.removeAttribute(a);
          im.src = urls[i]; return t;
        });
        t.dataset.i = String(i); t.dataset.full = urls[i]; t.dataset.title = l.work; t.dataset.meta = l.meta; t.dataset.cap = l.about; t.dataset.day = p.day || postDay(); // 排新舊用
        return t;
      });
      wall.replaceChildren(...tiles); delete (wall as HTMLElement).dataset.play;
      if (page!.look !== st.look) { page!.look = st.look; d.querySelector<HTMLElement>(`[data-vs] [data-o="${st.look}"]`)?.click(); }
      wall.dispatchEvent(new (d.defaultView as any).Event('ame:photos')); // 相冊頁照現在選的看法重排
      return tiles;
    }
    if (lead) { lead.textContent = text; lead.hidden = !text; lead.classList.remove('ed-empty'); }
    if (st.tags.length) lead ? lead.after(tags) : hd.append(tags);
    d.querySelectorAll('.pw > .media, .pw > .pv, .endband').forEach((x) => x.remove());
    const cv = d.querySelector<HTMLElement>('figure.cover'), src = st.cover ? coverUrl(st.cover) : urls[0];
    if (cv) { cv.hidden = !src; cv.classList.remove('ed-addimg'); if (src) cv.replaceChildren(once(`c${src}`, () => Object.assign(d.createElement('img'), { src }))); }
    // 內文：照編輯框裡的順序，樣子跟網站做出來的一樣（astro.config.mjs 的 photoLabels）
    const label = (i: number) => {
      const l = labels[i]; if (!(l.title || l.meta || l.about)) return null;
      const c = d.createElement('div'); c.className = 'plabel';
      for (const [tag, cls, v] of [['cite', '', l.work], ['span', 'pl-m', l.meta], ['span', 'pl-a', l.about]]) if (v) c.append(Object.assign(d.createElement(tag), { className: cls, [tag === 'cite' ? 'innerHTML' : 'textContent']: v }));
      return c;
    };
    const out: Node[] = [];
    for (const b of art.parts()) {
      if ('html' in b) { const t = d.createElement('template'); t.innerHTML = b.html; t.content.querySelectorAll('[contenteditable]').forEach((x) => x.removeAttribute('contenteditable')); out.push(...t.content.children); continue; }
      const is = b.keys.map((k) => P.findIndex((p) => p.key === k)).filter((i) => i >= 0), ls = is.map(label);
      if (!is.length) continue;
      if (is.length > 1 && ls.some(Boolean)) { // 並排、有說明：說明在自己那張下面
        const row = d.createElement('div'); row.className = 'side';
        is.forEach((i, n) => { const f = d.createElement('figure'); f.append(pic(i), ...(ls[n] ? [ls[n]!] : [])); row.append(f); });
        out.push(row); continue;
      }
      const pp = d.createElement('p'); pp.append(...is.map((i) => pic(i))); out.push(pp);
      const q = P[is[0]];
      if (is.length === 1 && q.raw && q.raw.snap === labelSnap(q)) { if (q.about) { const x = d.createElement('p'); x.append(Object.assign(d.createElement('em'), { textContent: q.about })); out.push(x); } } // 舊的寫法：只有圖說
      else if (is.length === 1 && ls[0]) out.push(ls[0]);
    }
    d.querySelector('.post-body')!.replaceChildren(...out);
    return P.map((_, i) => pic(i));
  }

  // 裁一張、傳上去；同一種裁法只做一次
  function cut(q: Ph) {
    const k = bakeKey(q);
    if (q.cut?.k === k) return q.cut;
    const c: NonNullable<Ph['cut']> = (q.cut = { k, name: `${stamp()}-${Math.random().toString(36).slice(2, 6)}.jpg`, job: cropBlob(q).then(toB64).then(uploadBlob).then((sha) => (c.sha = sha)) });
    c.job.catch(() => { if (q.cut === c) q.cut = undefined; }); // 沒傳成功：下次重做
    return c;
  }

  // ---- Share／Save：等照片傳完 → 裁切 → 一次存好 ----
  // how：done＝存好顯示「Shared」畫面；stay＝存好留在原地（右上 Save）；close＝存好就關（關閉時問的 Save）
  // 已公開的文章按 Save：draft＝st.draft（維持公開），不會變草稿
  async function persist(draft: boolean, how: 'done' | 'stay' | 'close'): Promise<boolean> {
    if (st.busy) return false;
    if (!st.title.trim() && !P.length && !st.summary.trim() && !art.md().trim()) { toast('Add a photo or write something first'); return false; }
    if (!draft && album() && !st.title.trim()) { // 相簿要公開，先取名字
      setView('edit'); naming = true; openList = true; render();
      const i = box.querySelector<HTMLInputElement>('.nmr input, .als input'); i?.scrollIntoView({ block: 'center' }); i?.focus();
      toast('Name this album first'); return false;
    }
    const set = (t: string) => { st.busy = t; sync(); };
    try {
      if (P.some((q) => q.state === 'up')) { set('Waiting for photos to finish uploading…'); await Promise.all(P.map((q) => q.job)); }
      if (P.some((q) => q.state === 'bad')) { st.busy = ''; sync(); toast('A photo failed to upload. Tap ! to retry'); return false; }
      if (P.some((q) => q.geoJob && !q.place)) { set('Finding places…'); await Promise.all(P.map((q) => q.geoJob)); } // 地點還在查：等查完，不然會存成空的
      const ops: { path: string; sha: string }[] = [];
      // 每張要用的檔案：裁過的用裁好的，沒裁的用原檔；已經在網站上的不重傳
      const todo = P.filter((q) => !q.md || (q.at || '') !== (cropped(q) ? bakeKey(q) : '')), cuts = todo.filter((q) => cropped(q)), total = cuts.length;
      let ready = 0;
      if (total) set(`Preparing photos 1 / ${total}…`);
      await Promise.all([0, 1, 2].map(async (n) => { for (let i = n; i < cuts.length; i += 3) { await cut(cuts[i]).job; if (++ready < total) set(`Preparing photos ${ready + 1} / ${total}…`); } }));
      for (const q of todo) {
        const c = cropped(q) ? q.cut! : null;
        if (!c && q.md0) q.md = q.md0; // 改回原本的比例
        else {
          const name = c?.name || q.name!;
          ops.push({ path: `src/assets/uploads/${name}`, sha: c?.sha || q.sha! }); q.md = `/uploads/${name}`;
          if (!c) q.md0 = q.md;
        }
        q.at = c ? c.k : ''; if (q.old) q.raw = undefined;
      }
      set(draft ? 'Saving…' : 'Sharing…');
      const isAl = album(), now = snap(); // 存的這一刻的樣子：存檔時又改的，還算沒存
      // 相冊：內文只有照片（原本就寫在內文裡的字留著，不顯示）；文章：照編輯框裡的樣子
      const body = isAl ? [st.moved ? '' : art.textMd(), ...P.map((q) => picMd([q]))].filter(Boolean).join('\n\n') : art.md();
      const fill = (d: Doc) => {
        d.fm ||= {};
        d.fm.title = st.title.trim() || P[0]?.title || 'Untitled';
        d.fm.date = st.date || P.find((q) => q.day)?.day || today();
        d.fm.hall = CFG.hallInfo.find((x) => x.key === st.hall)?.file || st.hall;
        // 封面＝第一張照片，或另外選的；舊相冊另外放的封面（不是裡面的照片）：沒有換第一張就留著
        const own = isAl ? P.find((q) => q.key === st.cover)?.md : '';
        const cover = own || (st.cover && (!isAl || (P[0]?.key === first0 && !all.has(st.cover))) ? st.cover : P[0]?.md);
        if (cover) d.fm.cover = cover; else delete d.fm.cover;
        if (st.summary.trim()) d.fm.summary = st.summary.trim(); else delete d.fm.summary;
        for (const k of ['audio', 'audioLink'] as const) if (st[k]) d.fm[k] = st[k]; else delete d.fm[k];
        if (!st.video.length) delete d.fm.video; else if (JSON.stringify([d.fm.video ?? []].flat()) !== JSON.stringify(st.video)) d.fm.video = st.video.length === 1 ? st.video[0] : st.video;
        d.fm.featured = st.featured || undefined; if (!d.fm.featured) delete d.fm.featured;
        if (st.tags.length) d.fm.tags = [...st.tags]; else delete d.fm.tags;
        if (isAl) { // 相冊才有的設定；跟預設一樣的不寫
          for (const [k, on, v] of [['look', st.look !== 'rows', st.look], ['slideshow', st.play, st.speed], ['hidePlaces', st.noPlace, true]] as const) if (on) d.fm[k] = v; else delete d.fm[k];
        }
        d.fm.draft = draft;
        d.body = `\n${body}\n`;
      };
      ops.forEach((o) => save({ kind: 'put', path: o.path, sha: o.sha }, '上傳照片'));
      const id = doc ? doc.path.split('/').slice(-2, -1)[0] : id0;
      const path = doc?.path || `src/content/posts/${id}/index.md`;
      if (doc) save({ kind: 'edit', path, fn: fill }, '修改文章');
      else { const d: Doc = { path, fm: {}, body: '' }; fill(d); save({ kind: 'put', path, text: serialize(d) }, '發文'); }
      await flush();
      if (getStatus() === 'error' || getStatus() === 'auth') throw new Error('save');
      const href = `${CFG.base}/${isAl ? 'album' : 'posts'}/${id}/`;
      onDone?.({ id, file: path, title: st.title.trim() || P[0]?.title || 'Untitled', hall: st.hall, draft, href, isNew: !doc, summary: st.summary.trim() });
      if (!doc) { doc = { path, fm: {}, body: '' }; made = true; } // 存過一次：之後再存就是改這一篇
      shareDone();
      st.draft = draft; st.busy = ''; savedSnap = now; if (gone) { keepDrop(keepKey); toast(draft ? 'Saved as draft' : 'Saved. Updates in about a minute'); return true; }
      keepNow();
      if (how !== 'done') { if (how === 'stay') { sync(); toast(draft ? 'Saved as draft' : 'Saved. Updates in about a minute'); } return true; }
      st.step = 'done';
      box.className = 'ed-cmp-box';
      box.replaceChildren(head(), h('div.ed-cmp-done', {},
        h('div.ok', {}, '✓'), h('b', {}, draft ? 'Saved as draft' : doc ? 'Saved' : 'Shared'),
        h('p', {}, 'The site updates in about a minute.'),
        h('a.ed-btn', { href }, 'View post'), h('button.ed-cmp-link', { type: 'button', onclick: close }, 'Close')));
      return true;
    } catch {
      st.busy = ''; sync();
      toast(gone ? 'Not saved. Open Studio again to continue where you left off' : 'Not saved. Check the connection and try again');
      return false;
    }
  }

  // Mac：照片直接拖進這個視窗
  root.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); root.classList.add('drop'); } });
  root.addEventListener('dragleave', (e) => { if (e.target === root || !root.contains(e.relatedTarget as Node)) root.classList.remove('drop'); });
  root.addEventListener('drop', (e) => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); root.classList.remove('drop'); if (st.step === 'edit') { setView('edit'); add([...e.dataTransfer.files]); } });
  addEventListener('resize', onResize);

  if (kept) restore();
  render();
  if (kept) { if (kept.ps.length || kept.st.title) savedSnap = ''; toast('Your unsaved changes are back'); }
  if (first) first.then((fs) => { if (fs.length) add(fs); });
  // iPhone 分享進來的：字和照片照原本的位置放好
  if (opt.shared) {
    const sh = opt.shared, ps = take(sh.photos.map((x) => x.file), sh.photos);
    st.title = sh.title;
    const used = new Set<number>(), blocks = sh.blocks.map((b) => (typeof b === 'string' ? { md: b } : (used.add(b.photo), { keys: [ps[b.photo]?.key].filter(Boolean) as string[] })));
    P.push(...ps);
    art.load([...blocks, ...ps.filter((_, i) => !used.has(i)).map((p) => ({ keys: [p.key] }))]);
    if (album()) st.summary = st.moved = art.text(); else pull();
    render();
  }
}
