// ===== 發文（像 IG）：Studio 資料夾旁的 ＋，或文章「⋯」→ Edit =====
// Ann 12/22：上傳照片只有這一個入口；網站頁面上不放上傳。文章和相冊用同一套。
// 選照片（iPhone 打開「照片」複選；Mac 也可以拖進來）→ 全部在一頁完成（Ann 12/23，取代 Edit → Label → New post 三步）：
//   深藍底的大圖、‹ › 換張（預覽捲到那一張）；只有一個編輯區，上面切換 This photo／Album（日期、地點從照片自動帶）
//   比例只有一組（Original、1:1、5:4、4:3、16:9），右邊橫／直按鈕決定方向；Same ratio for all 時各張維持自己的方向
//   照片列：拖曳排順序、✕ 刪掉、看得到傳好沒（✓ 好了、轉圈 傳送中、! 失敗點一下重傳）；第一張＝Cover
//   標題、文字、資料夾、日期、音樂、Featured；只有一張照片時只放一組欄位
//   Mac：左邊 Preview、右邊編輯（網站真的頁面，邊改邊變）；iPhone 上面切換 Edit／Preview
//   右上 Save＝存著（新文章是草稿）；下面 Share＝發出去
// 照片一選好就先傳到 GitHub（看得到進度）；按 Share 才一起存進網站（一次存好，約 1 分鐘後網站更新）
import { CFG } from './config';
import { h, toast, canEdit } from './ui';
import { save, flush, load, getStatus, serialize, type Doc } from './store';
import { uploadBlob } from './gh';
import { pickMany, uploadAudio, stamp, IMAGE_TYPES } from './files';
import { readExif, stripExif, placeOf } from './exif';
import { HOLD } from './gesture';
import { swipeSheet } from './swipe';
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
  own?: boolean; // 只有一張照片，但標題、日期或介紹跟文章不一樣：分開顯示
  seen?: { k: string; url: string }; // Preview 用的裁好小圖
  mini?: { url: string; c: HTMLCanvasElement }; // Preview 用的縮小原圖（解一次就好，換比例才快）
  baked?: string; // 上次存的時候已經照這個比例、位置裁好了（再存不用重做）
};
const RATIOS: [string, string][] = [['orig', 'Original'], ['1:1', '1:1'], ['5:4', '5:4'], ['4:3', '4:3'], ['16:9', '16:9']];
const LEVELS: [Level, string][] = [['city', 'City'], ['cc', 'City, Country'], ['country', 'Country'], ['hide', 'Hide']];
const svg = (d: string) => { const s = h('span'); s.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`; return s.firstElementChild!; };
const LONG = 3200;
const upright = (p: Ph) => p.v ?? p.h > p.w; // 直的
const aspect = (p: Ph) => { // 寬 ÷ 高
  const [a, b] = p.ratio === 'orig' ? [p.w, p.h] : p.ratio.split(':').map(Number);
  const wide = Math.max(a, b) / Math.min(a, b);
  return upright(p) ? 1 / wide : wide;
};
const placeText = (g: Ph['geo'], l: Level) => (!g || l === 'hide' ? '' : l === 'city' ? g.city : l === 'country' ? g.country : [g.city, g.country].filter(Boolean).join(', '));
const today = () => new Date().toLocaleDateString('sv-SE');
const labelDay = (d: string) => { const t = new Date(d + 'T12:00:00Z'); return d && !isNaN(+t) ? t.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : ''; };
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
const cropped = (p: Ph) => p.ratio !== 'orig' || p.z > 1.001 || upright(p) !== p.h > p.w;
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

// ---- 讀已經發過的文章（Edit）：只有「Studio 發文的格式」才用這個畫面 ----
const PHOTO = /^!\[([^\]]*)\]\(((?!https?:|\/(?!uploads\/))[^)\s]+)(?:\s+"([^"]*)")?\)\s*$/;
function parseBody(body: string) {
  const paras = String(body || '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
  const text: string[] = [];
  const photos: { alt: string; md: string; place: string; day: string; about: string; raw?: string }[] = [];
  for (let i = 0; i < paras.length; i++) {
    const m = paras[i].match(PHOTO);
    if (!m) { if (photos.length) return null; text.push(paras[i]); continue; } // 照片後面又有文字：舊的寫法，不用這個畫面
    const [place = '', day = ''] = (m[3] ?? '').split('|');
    const nx = paras[i + 1];
    const about = nx && /^\*[^*][\s\S]*\*$/.test(nx) ? (i++, nx.slice(1, -1)) : '';
    photos.push({ alt: m[1], md: m[2], place, day, about, raw: m[3]?.includes('|') ? undefined : [paras[about ? i - 1 : i], about && nx].filter(Boolean).join('\n\n') });
  }
  return { text: text.join('\n\n'), photos };
}

// ======================================================================
export type Done = { id: string; file: string; title: string; hall: string; draft: boolean; href: string; isNew: boolean };
let open = false;

// 打開發文：hall＝新文章放哪個資料夾；file＝修改這篇（Edit）。回傳 false＝這篇不是這個格式（用原本的方式改）
export async function openCompose(opt: { hall?: string; file?: string }, onDone?: (d: Done) => void): Promise<boolean> {
  if (open || !canEdit()) return true;
  let doc: Doc | null = null;
  let parsed: ReturnType<typeof parseBody> = { text: '', photos: [] };
  let first: Promise<File[]> | null = null;
  if (opt.file) {
    doc = await load(opt.file);
    parsed = parseBody(doc.body || '');
    if (!parsed) return false;
  } else first = pickMany(IMAGE_TYPES); // iPhone：要在按 ＋ 的當下打開「照片」
  open = true;

  const hall0 = keyOf(doc?.fm?.hall || opt.hall || '');
  const st = {
    step: 'edit' as 'edit' | 'done', view: 'edit' as 'edit' | 'preview',
    tab: 'post' as 'photo' | 'post', // 編輯區現在改的是：這張照片／整本（整篇）
    sel: 0, same: false, busy: '',
    title: String(doc?.fm?.title || ''),
    text: isAlbum(hall0) ? String(doc?.fm?.summary || '') : parsed!.text,
    hall: hall0,
    date: doc?.fm?.date ? String(doc.fm.date).slice(0, 10) : '',
    featured: doc?.fm?.featured === true,
    audio: String(doc?.fm?.audio || ''),
    draft: doc ? doc.fm?.draft === true : false,
  };
  // 舊內容要留著：相冊內文裡的字（這個畫面不顯示）、跟照片分開的封面
  const keepText = isAlbum(hall0) ? parsed!.text : '';
  const cover0 = String(doc?.fm?.cover || '');
  const ownCover = !!cover0 && !parsed!.photos.some((x) => x.md === cover0);
  const P: Ph[] = parsed!.photos.map((x, i) => ({
    key: 'm' + i, url: rawUrl(x.md, opt.file), w: 1, h: 1, ratio: 'orig', z: 1, cx: .5, cy: .5,
    title: x.alt, about: x.about, day: x.day, place: x.place, level: 'cc' as Level, state: 'ok' as const, md: x.md,
  }));
  P.forEach((p, i) => { const raw = parsed!.photos[i].raw; if (raw) p.raw = { md: raw, snap: labelSnap(p) }; });
  const first0 = P[0]?.key;
  if (P.length === 1) { const p = P[0]; p.own = !!p.about || (!!p.title && p.title !== st.title) || (!!p.day && !!st.date && p.day !== st.date); }
  // 只有一張的相冊：照片的名稱跟標題一樣（舊照片原本沒有名稱就不加）
  const titleOf = (p: Ph) => (P.length === 1 && !p.own && isAlbum(st.hall) && (p.title || p.key[0] !== 'm') ? st.title.trim() || p.title : p.title);
  P.forEach((p) => { const i = new Image(); i.onload = () => { p.w = i.naturalWidth; p.h = i.naturalHeight; strip(); if (P[st.sel] === p) paint(); }; i.src = p.url; });

  // ---- 畫面 ----
  const root = h('div.ed-cmp', { role: 'dialog', 'aria-modal': 'true' });
  const box = h('div.ed-cmp-box');
  root.append(box);
  document.body.append(root);
  document.documentElement.classList.add('ed-cmp-open');
  // 有沒有還沒存的改動：跟上次存檔（或剛打開）時的樣子比
  const snap = () => JSON.stringify([st.title, st.text, st.hall, st.date, st.featured, st.audio, P.map((q) => [q.key, q.ratio, q.v ?? null, q.z, q.cx, q.cy, q.title, q.about, q.day, q.place])]);
  let savedSnap = snap();
  const dirty = () => st.step !== 'done' && snap() !== savedSnap;
  const shut = () => { root.remove(); document.documentElement.classList.remove('ed-cmp-open'); removeEventListener('keydown', onKey, true); removeEventListener('resize', onResize); open = false; };
  const onResize = () => { fit(); if (phone !== isPhone()) render(); else paint(); };
  // 關閉（✕、往下滑、Esc、點視窗外面）：有還沒存的改動就像 Word 一樣問：Save／Don't Save／Cancel
  let asking: HTMLElement | null = null;
  const close = () => {
    if (asking) return;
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
        else { asking?.remove(); asking = null; }
      }),
      b("Don't Save", 'nosave', () => { asking?.remove(); asking = null; shut(); }),
      b('Cancel', 'cancel', () => { asking?.remove(); asking = null; })));
    root.append(asking);
    btns[0].focus();
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); if (asking) { asking.remove(); asking = null; } else close(); }
    // Mac：← → 換照片（正在打字時不算）
    else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !asking && st.view === 'edit' && !(e.target as HTMLElement).matches?.('input, textarea, select')) step(e.key === 'ArrowLeft' ? -1 : 1);
  };
  addEventListener('keydown', onKey, true);
  // Mac：點視窗外面＝關閉（一樣會問）
  root.addEventListener('click', (e) => { if (e.target === root) close(); });
  // iPhone：往下滑關閉（跟 Studio 其他面板同一套）；有改動就彈回來問。照片列、裁切框、欄位裡不算
  swipeSheet(box, { close, keep: dirty });

  // 加照片（選好的、拖進來的）：先出現在照片列，背景整理、上傳
  const add = (files: File[]) => {
    const list = files.filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|heic)$/i.test(f.name)).slice(0, Math.max(0, 20 - P.length));
    if (files.length && P.length + files.length > 20) toast('Up to 20 photos in one post');
    for (const f of list) {
      const p: Ph = { key: Math.random().toString(36).slice(2), url: URL.createObjectURL(f), w: 1, h: 1, ratio: st.same && P[0] ? P[0].ratio : 'orig', z: 1, cx: .5, cy: .5, title: '', about: '', day: '', place: '', level: 'cc', state: 'up' };
      P.push(p);
      p.job = upload(p, f);
    }
    if (list.length) { if (!P[st.sel]) st.sel = 0; render(); }
  };
  async function upload(p: Ph, f: File) {
    p.state = 'up'; strip();
    try {
      const r = await prepare(f);
      p.src = r.blob; p.w = r.w; p.h = r.h; URL.revokeObjectURL(p.url); p.url = URL.createObjectURL(r.blob);
      if (r.exif.date && !p.day) { p.day = r.exif.date; p.autoDay = true; }
      if (r.exif.lat != null && r.exif.lon != null) p.geoJob = placeOf(r.exif.lat, r.exif.lon).then((g) => { if (g && !p.place) { p.geo = g; p.place = placeText(g, p.level); p.autoPlace = true; refresh(); } });
      refresh(); if (P[st.sel] === p) paint();
      p.name = `${stamp()}-${Math.random().toString(36).slice(2, 6)}.${r.ext}`;
      p.sha = await uploadBlob(await toB64(r.blob));
      p.state = 'ok';
    } catch {
      p.state = 'bad';
      (p as any).file = f; // 點一下重傳
    }
    strip(); sync(); live();
  }

  // 頂端：✕、Edit／Preview、Save（存了不關，像 Word 的存檔）
  const head = () => h('div.ed-cmp-head', {},
    h('button.l', { type: 'button', 'aria-label': 'Close', onclick: close }, '✕'),
    st.step !== 'done' && isPhone() && template() ? h('div.ed-cmp-tabs', { role: 'group' }, ...(['edit', 'preview'] as const).map((v) => // iPhone 放不下左右兩邊：上面切換
      h(`button${st.view === v ? '.on' : ''}`, { type: 'button', onclick: () => setView(v) }, v === 'edit' ? 'Edit' : 'Preview'))) : h('b', {}, st.step === 'done' ? '' : doc ? 'Edit post' : 'New post'),
    h('span.rs', {}, st.step === 'done' ? null : h('button.sv', { type: 'button', disabled: !!st.busy || undefined, onclick: () => persist(doc ? st.draft : true, 'stay') }, st.busy ? 'Saving…' : 'Save')));

  // ---- 照片列：拖曳排順序、✕ 刪、狀態 ----
  let stripEl: HTMLElement | null = null;
  function strip() {
    if (!stripEl) return;
    const up = P.filter((p) => p.state === 'up').length;
    const bar = stripEl.previousElementSibling as HTMLElement | null;
    if (bar?.classList.contains('ed-cmp-up')) {
      bar.hidden = !up;
      bar.querySelector('span')!.textContent = `Uploading ${Math.min(P.length, P.length - up + 1)} of ${P.length}…`;
      (bar.querySelector('i') as HTMLElement).style.width = `${((P.length - up) / Math.max(1, P.length)) * 100}%`;
    }
    stripEl.replaceChildren(...P.map((p, i) => {
      const t = h(`div.ed-cmp-th${i === st.sel ? '.sel' : ''}`, { 'data-i': i, style: `aspect-ratio:${Math.min(1.9, Math.max(.56, aspect(p)))}` },
        h('img', { src: p.url, alt: '', draggable: 'false', style: `object-position:${p.cx * 100}% ${p.cy * 100}%` }),
        i === 0 && P.length > 1 ? h('span.cov', {}, 'Cover') : null,
        h('button.x', { type: 'button', 'aria-label': 'Remove photo', onclick: (e: Event) => { e.stopPropagation(); P.splice(i, 1); if (st.sel >= P.length) st.sel = Math.max(0, P.length - 1); render(); } }, '✕'),
        p.state === 'ok' ? h('span.ok', {}, '✓') : p.state === 'up' ? h('span.prog') : h('span.bad', {}, h('b', {}, '!'), 'Retry'));
      return t;
    }), P.length < 20 ? h('button.ed-cmp-th.add', { type: 'button', 'aria-label': 'Add photos', onclick: () => pickMany(IMAGE_TYPES).then(add) }, '＋') : '');
  }
  // 點照片＝選它；失敗的點一下重傳；按住拖曳＝換順序（Mac 直接拖）
  function wireStrip(el: HTMLElement) {
    let drag: { i: number; el: HTMLElement; x0: number; to: number; on: boolean; timer: number } | null = null;
    el.addEventListener('pointerdown', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('.ed-cmp-th[data-i]');
      if (!t || (e.target as HTMLElement).closest('.x')) return;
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
        if (p.state === 'bad' && (p as any).file) { p.job = upload(p, (p as any).file); return; }
        if (st.sel !== d.i) { st.sel = d.i; render(); } return;
      }
      const [m] = P.splice(d.i, 1); P.splice(d.to, 0, m);
      st.sel = d.to; render();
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

  // ---- 一頁的畫面：左（iPhone 在上）＝照片、比例、照片列；右（下）＝文字和設定；最下面 Share ----
  // 只有一張、照片沒有自己另外的標題或介紹：只放一組欄位（不用填兩次）
  const solo = () => P.length === 1 && !P[0].own;
  let phone = isPhone();
  let ui: { place?: HTMLElement; day?: HTMLInputElement; pday?: HTMLInputElement; status?: HTMLElement; share?: HTMLButtonElement } = {};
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

  // 只有一個編輯區（Ann 12/23）：多張時上面切換「這張照片／整本相冊」，下面是同一組位置的欄位
  const tabs = () => h('div.ed-cmp-tabs.of', { role: 'group' }, ...([['photo', 'This photo'], ['post', isAlbum(st.hall) ? 'Album' : 'Post']] as const).map(([k, n]) =>
    h(`button${st.tab === k ? '.on' : ''}`, { type: 'button', onclick: () => { if (st.tab !== k) { st.tab = k; render(); } } }, n)));
  function photoForm(p: Ph) {
    return h('div.ed-cmp-form', {}, tabs(),
      h('input.t', { value: p.title, placeholder: 'Photo title', oninput: (e: Event) => (p.title = (e.target as HTMLInputElement).value) }),
      h('textarea.cap', { rows: '2', placeholder: 'Write about this photo…', oninput: (e: Event) => (p.about = (e.target as HTMLTextAreaElement).value) }, p.about),
      placeRow(p),
      field('Date', (ui.day = input(p.day, '', (v) => (p.day = v), 'date'))),
      (ui.status = h('p.ed-cmp-status', { role: 'status' })));
  }

  function postForm() {
    const one = solo(), p = P[0];
    const folders = CFG.hallInfo.filter((x) => x.posts !== false).map((x) => CFG.allHalls.find((a) => a.key === x.key) || { key: x.key, name: x.key, file: x.file });
    const audioName = h('span.v', {}, st.audio ? st.audio.split('/').pop()! : '');
    const date = input(postDay(), '', (v) => { st.date = v; if (one && p && (p.day || !p.raw)) p.day = v; }, 'date');
    ui.pday = date;
    return h('div.ed-cmp-form', {},
      P.length && !one ? tabs() : null,
      h('input.t', { value: st.title, placeholder: isAlbum(st.hall) && !one ? 'Album title' : 'Title', oninput: (e: Event) => (st.title = (e.target as HTMLInputElement).value) }),
      h('textarea.cap', { rows: '2', placeholder: 'Write a caption…', oninput: (e: Event) => (st.text = (e.target as HTMLTextAreaElement).value) }, st.text),
      one ? placeRow(p) : null,
      field('Folder', h('select.v', { onchange: (e: Event) => { st.hall = (e.target as HTMLSelectElement).value; render(); } }, ...folders.map((f) => h('option', { value: f.key, selected: f.key === st.hall || undefined }, f.name)))),
      field('Date', date),
      h('div.ed-cmp-f', {}, h('span.k', {}, 'Music'), audioName, h('button.ed-cmp-link', { type: 'button', onclick: async (e: Event) => { const b = e.currentTarget as HTMLElement; const a = await uploadAudio(); if (a) { st.audio = a.value; audioName.textContent = a.name; b.textContent = 'Change'; } } }, st.audio ? 'Change' : 'Add music')),
      field('Featured', h('span.v'), h('input', { type: 'checkbox', role: 'switch', checked: st.featured || undefined, onchange: (e: Event) => (st.featured = (e.target as HTMLInputElement).checked) })),
      (ui.status = h('p.ed-cmp-status', { role: 'status' })));
  }

  // 存檔中、上傳中的字和按鈕：只改這幾個地方，不重畫整頁
  function sync() {
    const bad = P.filter((q) => q.state === 'bad').length;
    if (ui.status) ui.status.textContent = st.busy || (bad ? `${bad} photo${bad > 1 ? 's' : ''} failed. Tap ! to retry` : '');
    if (ui.share) ui.share.disabled = !!st.busy;
    const sv = box.querySelector<HTMLButtonElement>('.ed-cmp-head .sv');
    if (sv) { sv.disabled = !!st.busy; sv.textContent = st.busy ? 'Saving…' : 'Save'; }
  }

  const step = (d: number) => { if (P.length < 2) return; st.sel = (st.sel + d + P.length) % P.length; render(); };
  const arrow = (d: number) => h(`button.rb.${d < 0 ? 'l' : 'r'}`, { type: 'button', 'aria-label': d < 0 ? 'Previous photo' : 'Next photo', onclick: () => step(d) }, svg(d < 0 ? 'm15 5-7 7 7 7' : 'm9 5 7 7-7 7'));

  function photoSide() {
    const p = P[st.sel];
    if (!p) return h('div.ed-cmp-drop', {},
      h('b', {}, 'Add photos'),
      h('p', {}, 'Choose up to 20 at once. On a Mac you can also drag them here from Finder or Photos.'),
      h('button.ed-btn', { type: 'button', onclick: () => pickMany(IMAGE_TYPES).then(add) }, 'Choose photos'));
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
    stripEl = h('div.ed-cmp-strip', { 'data-noswipe': '' });
    wireStrip(stripEl);
    return h('div.ed-cmp-photo', {},
      h('div.ed-cmp-stage', {}, area),
      chips, same, h('div.ed-cmp-up', { hidden: true }, h('span'), h('em', {}, h('i'))), stripEl);
  }

  function render() {
    if (st.step === 'done') return;
    const at = [...box.querySelectorAll<HTMLElement>('.ed-cmp-edit, .ed-cmp-strip')].map((e) => [e.classList[0], e.scrollTop, e.scrollLeft] as const);
    stripEl = null; frame = null; img = null; ui = {};
    phone = isPhone();
    if (!phone) st.view = 'edit';
    const left = photoSide();
    const form = st.tab === 'photo' && P.length && !solo() ? photoForm(P[st.sel]) : postForm();
    // 已公開的文章：右上 Save 就是存，下面不再放第二個存檔鈕
    if (!doc || st.draft) ui.share = h('button.ed-cmp-share', { type: 'button', onclick: () => persist(false, 'done') }, 'Share') as HTMLButtonElement;
    // Preview 不重畫（重畫會重新載入網頁），只換編輯那邊
    if (!pv.isConnected) box.replaceChildren(h('div.ed-cmp-head'), h('div.ed-cmp-edit'), pv, h('div.ed-cmp-foot'));
    box.classList.toggle('pvon', st.view === 'preview');
    box.classList.toggle('nopv', !template());
    const [hd, lf, , ft] = [...box.children] as HTMLElement[];
    hd.replaceWith(head());
    lf.replaceChildren(left, form);
    ft.hidden = !ui.share; ft.replaceChildren(ui.share || '');
    strip(); sync(); paint();
    for (const [c, y, x] of at) { const e = box.querySelector<HTMLElement>('.' + c); if (e) { e.scrollTop = y; e.scrollLeft = x; } }
    box.querySelector('.ed-cmp-th.sel')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    requestAnimationFrame(paint);
    live();
  }

  // ---- Preview：用網站真的頁面（相冊頁或文章頁），把還沒存的內容放進去看 ----
  // 借一頁已經建好的當版型：同一種頁面都長一樣，網站改版面時這裡會自動跟著變
  const built: typeof CFG.posts = JSON.parse(document.getElementById('ed-config')!.textContent!).posts;
  const template = () => built.find((x) => x.file === doc?.path && x.hall === st.hall) || built.find((x) => x.href && x.hall === st.hall) || // 底色跟著資料夾：先找同一個資料夾的
     built.find((x) => x.href && isAlbum(x.hall) === isAlbum(st.hall));
  async function shown(p: Ph) { // 裁過的照片：先做一張小的來看
    const k = bakeKey(p);
    if (!cropped(p) || p.baked === k && !p.src) return p.url;
    if (p.seen?.k !== k) { if (p.seen) URL.revokeObjectURL(p.seen.url); p.seen = { k, url: URL.createObjectURL(await cropMini(p)) }; }
    return p.seen.url;
  }
  const pv = h('div.ed-cmp-pv', {}, h('p', { role: 'status' }, 'Loading preview…'));
  let page: { href: string; fr: HTMLIFrameElement; ready: Promise<unknown>; keep: Map<string, HTMLElement>; tile?: HTMLElement } | null = null;
  let timer = 0, turn = 0, at0 = '';
  // 改了什麼，預覽跟著變（停 0.2 秒才更新，打字不會卡）
  function live() { clearTimeout(timer); timer = window.setTimeout(() => { draw().catch(() => { pv.classList.remove('on'); pv.querySelector('p')!.textContent = 'Preview is not available right now'; }); }, 200); }
  async function draw() {
    const t = template(), my = ++turn;
    if (!t?.href || st.step === 'done' || !pv.isConnected || (isPhone() && st.view === 'edit')) return; // iPhone：按了 Preview 才載入
    if (page?.href !== t.href) {
      page?.fr.remove(); pv.classList.remove('on'); at0 = '';
      const fr = h('iframe', { title: 'Preview', src: t.href }) as HTMLIFrameElement;
      page = { href: t.href, fr, keep: new Map(), ready: new Promise((ok) => fr.addEventListener('load', () => {
        const d = fr.contentDocument!;
        d.addEventListener('click', (e) => { if ((e.target as Element).closest?.('a')) { e.preventDefault(); e.stopPropagation(); } }, true); // 預覽裡不換頁
        d.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !d.querySelector('[data-lb]:not([hidden])')) close(); });
        ok(0);
      }, { once: true })) };
      pv.append(fr); fit();
    }
    const now = page;
    const [urls] = await Promise.all([Promise.all(P.map(shown)), now.ready]);
    if (my !== turn || now !== page || !now.fr.isConnected) return; // 等的時候又改了：交給下一次
    const shots = fillPage(now.fr.contentDocument!, urls);
    pv.classList.add('on');
    // 換照片：預覽捲到那一張（只在換張時捲，打字時不動）
    const cur = P.length > 1 ? P[st.sel]?.key || '' : '';
    if (at0 && cur && cur !== at0) {
      const w = now.fr.contentWindow!, b = shots[st.sel]?.getBoundingClientRect();
      if (b) w.scrollTo({ top: w.scrollY + b.top - Math.max(0, (w.innerHeight - b.height) / 2), behavior: 'smooth' });
    }
    if (cur) at0 = cur;
  }
  // iPhone：Edit／Preview 切換；Mac 左右並排，不用切
  function setView(v: 'edit' | 'preview') {
    if (st.view === v) return;
    st.view = v;
    box.classList.toggle('pvon', v === 'preview');
    box.querySelector('.ed-cmp-head')!.replaceWith(head());
    fit(); paint(); live();
  }
  // 打字、選項、放大和挪位置：都會更新預覽
  for (const ev of ['input', 'change', 'pointerup', 'wheel']) box.addEventListener(ev, live, { passive: true });
  // Mac：網站用電腦寬度排，再縮小放進視窗；iPhone 直接照手機寬度
  function fit() {
    const w = pv, fr = w.querySelector('iframe');
    if (!fr || !w.clientWidth) return;
    const s = isPhone() ? 1 : Math.min(1, w.clientWidth / 1280);
    fr.style.cssText = `width:${w.clientWidth / s}px;height:${w.clientHeight / s}px;transform:scale(${s})`;
  }
  // 照片的格子重複使用（同一張不重新載入，不會閃）；回傳每張照片在頁面上的位置
  function fillPage(d: Document, urls: string[]): HTMLElement[] {
    const { keep } = page!;
    const once = (k: string, make: () => HTMLElement) => { let e = keep.get(k); if (!e) keep.set(k, (e = make())); return e; };
    const pic = (i: number, k = '') => once(`${k}${P[i].key}|${urls[i]}`, () => Object.assign(d.createElement('img'), { src: urls[i] }));
    const album = isAlbum(st.hall), title = st.title.trim() || P[0]?.title || 'Untitled', text = st.text.trim();
    d.documentElement.classList.remove('ed-side-on');
    const hd = d.querySelector('.head')!;
    hd.classList.remove('ed-off'); hd.removeAttribute('data-tag');
    const h1 = hd.querySelector('h1')!; (h1.querySelector('span') || h1).textContent = title;
    const when = hd.querySelector<HTMLElement>('[data-when]');
    if (when) when.textContent = fmtIso(postDay(), CFG.dateFormat);
    const name = CFG.allHalls.find((x) => x.key === st.hall)?.name || st.hall;
    const back = hd.querySelector('.back, .eyebrow a');
    if (back) back.textContent = album ? `‹ ${name}` : name;
    const labels = P.map((p) => ({ title: titleOf(p), meta: [p.place, labelDay(p.day)].filter(Boolean).join(' · '), about: p.about.trim() }));
    const lead = hd.querySelector<HTMLElement>('.intro, .lead');
    const md = (t: string) => { const x = document.createElement('p'); x.textContent = t; return x.innerHTML.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/\[([^\]]+)\]\([^)]*\)/g, '<a>$1</a>'); };
    if (album) {
      const m = hd.querySelector('.meta')!, tail = [...m.childNodes].pop()!;
      tail.textContent = (tail.textContent || '').replace(/\d+/, String(P.length));
      if (lead) { lead.textContent = text; lead.hidden = !text; } else if (text) hd.append(Object.assign(d.createElement('p'), { className: 'lead intro', textContent: text }));
      const wall = d.querySelector('[data-album]')!, tile = (page!.tile ||= wall.querySelector<HTMLElement>('.tile') || undefined);
      if (!tile) throw new Error('no tile');
      const tiles = P.map((p, i) => {
        const l = labels[i], t = once(`t${p.key}|${urls[i]}`, () => {
          const t = tile.cloneNode(true) as HTMLElement, im = t.querySelector('img')!;
          for (const a of ['srcset', 'sizes', 'width', 'height', 'loading', 'style']) im.removeAttribute(a);
          im.src = urls[i]; return t;
        });
        t.dataset.i = String(i); t.dataset.full = urls[i]; t.dataset.title = l.title; t.dataset.meta = l.meta; t.dataset.cap = l.about; t.dataset.day = p.day || postDay(); // 排新舊用
        return t;
      });
      wall.replaceChildren(...tiles);
      wall.dispatchEvent(new (d.defaultView as any).Event('ame:photos')); // 相冊頁照現在選的看法重排
      return tiles;
    }
    if (lead) { const s = String(doc?.fm?.summary || ''); lead.textContent = s; lead.hidden = !s; }
    d.querySelectorAll('.pw > .media, .pw > .pv, .endband').forEach((x) => x.remove());
    const cv = d.querySelector<HTMLElement>('figure.cover'), src = ownCover && P[0]?.key === first0 ? rawUrl(cover0, opt.file) : urls[0];
    if (cv) { cv.hidden = !src; cv.classList.remove('ed-addimg'); if (src) cv.replaceChildren(once(`c${src}`, () => Object.assign(d.createElement('img'), { src }))); }
    const body = d.querySelector('.post-body')!;
    body.innerHTML = text.split(/\n\s*\n/).filter(Boolean).map((t) => `<p>${md(t)}</p>`).join('');
    P.forEach((_, i) => {
      const pp = d.createElement('p'), l = labels[i];
      pp.append(pic(i));
      body.append(pp);
      if (!(l.title || l.meta || l.about)) return;
      const c = d.createElement('div'); c.className = 'plabel';
      for (const [tag, cls, v] of [['cite', '', l.title], ['span', 'pl-m', l.meta], ['span', 'pl-a', l.about]]) if (v) c.append(Object.assign(d.createElement(tag), { className: cls, textContent: v }));
      body.append(c);
    });
    return P.map((_, i) => pic(i));
  }

  // ---- Share／Save：等照片傳完 → 裁切 → 一次存好 ----
  // how：done＝存好顯示「Shared」畫面；stay＝存好留在原地（右上 Save）；close＝存好就關（關閉時問的 Save）
  // 已公開的文章按 Save：draft＝st.draft（維持公開），不會變草稿
  async function persist(draft: boolean, how: 'done' | 'stay' | 'close'): Promise<boolean> {
    if (st.busy) return false;
    if (!st.title.trim() && !P.length && !st.text.trim()) { toast('Add a photo or write something first'); return false; }
    const set = (t: string) => { st.busy = t; sync(); };
    try {
      if (P.some((q) => q.state === 'up')) { set('Waiting for photos to finish uploading…'); await Promise.all(P.map((q) => q.job)); }
      if (P.some((q) => q.state === 'bad')) { st.busy = ''; sync(); toast('A photo failed to upload. Tap ! to retry'); return false; }
      if (P.some((q) => q.geoJob && !q.place)) { set('Finding places…'); await Promise.all(P.map((q) => q.geoJob)); } // 地點還在查：等查完，不然會存成空的
      const ops: { path: string; sha: string }[] = [];
      // 要裁的照片：同時處理 3 張
      const todo = P.filter((q) => cropped(q) && q.baked !== bakeKey(q)), total = todo.length;
      let ready = 0;
      if (total) set(`Preparing photos 1 / ${total}…`);
      await Promise.all([0, 1, 2].map(async () => {
        for (let q = todo.shift(); q; q = todo.shift()) {
          const bk = bakeKey(q);
          const sha = await uploadBlob(await toB64(await cropBlob(q)));
          Object.assign(q, { sha, baked: bk, name: `${stamp()}-${Math.random().toString(36).slice(2, 6)}.jpg`, md: undefined, raw: undefined }); // 傳成功才算裁好
          if (++ready < total) set(`Preparing photos ${ready + 1} / ${total}…`);
        }
      }));
      for (const q of P) {
        if (!q.md) { ops.push({ path: `src/assets/uploads/${q.name}`, sha: q.sha! }); q.md = `/uploads/${q.name}`; }
      }
      set(draft ? 'Saving…' : 'Sharing…');
      const clean = (t: string, bad: RegExp) => t.replace(bad, '').replace(/\s+/g, ' ').trim();
      const photosMd = P.map((q) => q.raw && q.raw.snap === labelSnap(q) ? q.raw.md : `![${clean(titleOf(q), /[[\]]/g)}](${q.md} "${clean(q.place, /["|]/g)}|${q.day}")${q.about.trim() ? `\n\n*${clean(q.about, /\*/g)}*` : ''}`).join('\n\n');
      const album = isAlbum(st.hall);
      const fill = (d: Doc) => {
        d.fm ||= {};
        d.fm.title = st.title.trim() || P[0]?.title || 'Untitled';
        d.fm.date = st.date || P.find((q) => q.day)?.day || today();
        d.fm.hall = CFG.hallInfo.find((x) => x.key === st.hall)?.file || st.hall;
        // 封面＝第一張照片；舊文章另外放的封面：沒有換第一張就留著
        const cover = ownCover && P[0]?.key === first0 ? cover0 : P[0]?.md;
        if (cover) d.fm.cover = cover; else delete d.fm.cover;
        if (album) { if (st.text.trim()) d.fm.summary = st.text.trim(); else delete d.fm.summary; }
        if (st.audio) d.fm.audio = st.audio;
        d.fm.featured = st.featured || undefined; if (!d.fm.featured) delete d.fm.featured;
        d.fm.draft = draft;
        d.body = `\n${[keepText, album ? '' : st.text.trim(), photosMd].filter(Boolean).join('\n\n')}\n`;
      };
      ops.forEach((o) => save({ kind: 'put', path: o.path, sha: o.sha }, '上傳照片'));
      const id = doc ? doc.path.split('/').slice(-2, -1)[0] : stamp();
      const path = doc?.path || `src/content/posts/${id}/index.md`;
      if (doc) save({ kind: 'edit', path, fn: fill }, '修改文章');
      else { const d: Doc = { path, fm: {}, body: '' }; fill(d); save({ kind: 'put', path, text: serialize(d) }, '發文'); }
      await flush();
      if (getStatus() === 'error' || getStatus() === 'auth') throw new Error('save');
      const href = `${CFG.base}/${album ? 'album' : 'posts'}/${id}/`;
      onDone?.({ id, file: path, title: st.title.trim() || P[0]?.title || 'Untitled', hall: st.hall, draft, href, isNew: !doc });
      if (!doc) doc = { path, fm: {}, body: '' }; // 存過一次：之後再存就是改這一篇
      st.draft = draft; st.busy = ''; savedSnap = snap();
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
      toast('Not saved. Check the connection and try again');
      return false;
    }
  }

  // Mac：照片直接拖進這個視窗
  root.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); root.classList.add('drop'); } });
  root.addEventListener('dragleave', (e) => { if (e.target === root || !root.contains(e.relatedTarget as Node)) root.classList.remove('drop'); });
  root.addEventListener('drop', (e) => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); root.classList.remove('drop'); if (st.step === 'edit') { setView('edit'); add([...e.dataTransfer.files]); } });
  addEventListener('resize', onResize);

  render();
  if (first) first.then((fs) => { if (fs.length) add(fs); });
  return true;
}
