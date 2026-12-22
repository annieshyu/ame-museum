// ===== 發文（像 IG）：Studio 資料夾旁的 ＋，或文章「⋯」→ Edit =====
// Ann 12/22：上傳照片只有這一個入口；網站頁面上不放上傳。文章和相冊用同一套。
//   1 選照片（iPhone 打開「照片」複選；Mac 也可以拖進來）
//   2 Edit：每張照片自己的比例（或維持原本）、可以一次全部同比例；框裡放大縮小、拖曳挪位置；
//           下面照片列：拖曳排順序、✕ 刪掉、看得到傳好沒（✓ 好了、轉圈 傳送中、! 失敗點一下重傳）；第一張＝Cover
//   3 Label：每張照片的作品標籤（像攝影展的說明牌）：Title、Place、Date、About；日期、地點從照片自動帶
//   4 New post：標題、文字、資料夾、日期、音樂、Featured；Share 發出去，Save draft 先存著不公開
// 照片一選好就先傳到 GitHub（看得到進度）；按 Share 才一起存進網站（一次存好，約 1 分鐘後網站更新）
import { CFG } from './config';
import { h, toast, canEdit } from './ui';
import { save, flush, load, getStatus, serialize, type Doc } from './store';
import { uploadBlob } from './gh';
import { pickMany, uploadAudio, stamp, IMAGE_TYPES } from './files';
import { readExif, stripExif, placeOf } from './exif';
import { HOLD } from './gesture';
import { swipeSheet } from './swipe';

type Level = 'city' | 'cc' | 'country' | 'hide';
type Ph = {
  key: string;
  src?: Blob; // 這台裝置上的照片（已整理好：轉正、縮到 3200、拿掉 GPS）
  url: string; // 畫面上顯示用
  w: number; h: number;
  ratio: string; z: number; cx: number; cy: number; // 比例、放大、中心點（0–1）
  title: string; about: string; day: string; place: string;
  geo?: { city: string; country: string }; level: Level; autoDay?: boolean; autoPlace?: boolean;
  state: 'up' | 'ok' | 'bad';
  name?: string; sha?: string; // 先傳好的檔案
  md?: string; // 已經在網站上的照片（/uploads/…）
  job?: Promise<void>;
  geoJob?: Promise<void>; // 正在查地點
  raw?: { md: string; snap: string }; // 舊照片原本的寫法：沒改就原樣存回去
  baked?: string; // 上次存的時候已經照這個比例、位置裁好了（再存不用重做）
};
const RATIOS: [string, string][] = [['orig', 'Original'], ['1:1', '1:1'], ['4:5', '4:5'], ['3:4', '3:4'], ['16:9', '16:9'], ['1.91:1', '1.91:1']];
const LONG = 3200;
const aspect = (p: Ph) => (p.ratio === 'orig' ? p.w / p.h : p.ratio === '1.91:1' ? 1.91 : (([a, b]) => a / b)(p.ratio.split(':').map(Number)));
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
const cropped = (p: Ph) => p.ratio !== 'orig' || p.z > 1.001;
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
    step: 'edit' as 'edit' | 'label' | 'post' | 'done',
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
  P.forEach((p) => { const i = new Image(); i.onload = () => { p.w = i.naturalWidth; p.h = i.naturalHeight; if (P[st.sel] === p) paint(); }; i.src = p.url; });

  // ---- 畫面 ----
  const root = h('div.ed-cmp', { role: 'dialog', 'aria-modal': 'true' });
  const box = h('div.ed-cmp-box');
  root.append(box);
  document.body.append(root);
  document.documentElement.classList.add('ed-cmp-open');
  // 有沒有還沒存的改動：跟上次存檔（或剛打開）時的樣子比
  const snap = () => JSON.stringify([st.title, st.text, st.hall, st.date, st.featured, st.audio, P.map((q) => [q.key, q.ratio, q.z, q.cx, q.cy, q.title, q.about, q.day, q.place])]);
  let savedSnap = snap();
  const dirty = () => st.step !== 'done' && snap() !== savedSnap;
  const shut = () => { root.remove(); document.documentElement.classList.remove('ed-cmp-open'); removeEventListener('keydown', onKey, true); removeEventListener('resize', onResize); open = false; };
  const onResize = () => paint();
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
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); if (asking) { asking.remove(); asking = null; } else close(); } };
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
    if (list.length) { if (st.step === 'edit' && !P[st.sel]) st.sel = 0; render(); }
  };
  async function upload(p: Ph, f: File) {
    p.state = 'up'; strip();
    try {
      const r = await prepare(f);
      p.src = r.blob; p.w = r.w; p.h = r.h; URL.revokeObjectURL(p.url); p.url = URL.createObjectURL(r.blob);
      if (r.exif.date && !p.day) { p.day = r.exif.date; p.autoDay = true; }
      if (r.exif.lat != null && r.exif.lon != null) p.geoJob = placeOf(r.exif.lat, r.exif.lon).then((g) => { if (g && !p.place) { p.geo = g; p.place = placeText(g, p.level); p.autoPlace = true; if (st.step === 'label' && P[st.sel] === p) render(); } });
      if (st.step !== 'label' && P[st.sel] === p) paint();
      p.name = `${stamp()}-${Math.random().toString(36).slice(2, 6)}.${r.ext}`;
      p.sha = await uploadBlob(await toB64(r.blob));
      p.state = 'ok';
    } catch {
      p.state = 'bad';
      (p as any).file = f; // 點一下重傳
    }
    strip();
  }

  // 頂端：左（關閉／上一步）、名稱、右（下一步）
  // 每一步右上都有 Save（存了不關，像 Word 的存檔）
  const head = (left: [string, () => void], title: string, right?: [string, () => void, boolean?]) =>
    h('div.ed-cmp-head', {},
      h('button.l', { type: 'button', onclick: left[1] }, left[0]),
      h('b', {}, title),
      h('span.rs', {},
        st.step !== 'done' && (P.length || st.title || st.text) ? h('button.sv', { type: 'button', disabled: !!st.busy || undefined, onclick: () => persist(doc ? st.draft : true, 'stay') }, st.busy ? 'Saving…' : 'Save') : null,
        right ? h('button.r', { type: 'button', onclick: right[1], disabled: right[2] || undefined }, right[0]) : null));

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
      const t = h(`div.ed-cmp-th${i === st.sel ? '.sel' : ''}`, { 'data-i': i },
        h('img', { src: p.url, alt: '', draggable: 'false' }),
        i === 0 ? h('span.cov', {}, 'Cover') : null,
        h('button.x', { type: 'button', 'aria-label': 'Remove photo', onclick: (e: Event) => { e.stopPropagation(); P.splice(i, 1); if (st.sel >= P.length) st.sel = Math.max(0, P.length - 1); render(); } }, '✕'),
        p.state === 'ok' ? h('span.ok', {}, '✓') : p.state === 'up' ? h('span.prog') : h('span.bad', {}, h('b', {}, '!'), 'Retry'),
        st.step === 'edit' ? h('span.rt', {}, RATIOS.find((r) => r[0] === p.ratio)![1]) : null);
      return t;
    }), st.step === 'edit' ? h('button.ed-cmp-th.add', { type: 'button', 'aria-label': 'Add photos', onclick: () => pickMany(IMAGE_TYPES).then(add) }, '＋') : '');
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
        st.sel = d.i; render(); return;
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

  // ---- Edit 的大圖：框裡放大縮小、拖曳挪位置 ----
  let frame: HTMLElement | null = null, img: HTMLImageElement | null = null;
  function paint() {
    const p = P[st.sel];
    if (!frame || !img || !p) return;
    const stage = frame.parentElement!;
    const W = stage.clientWidth, H = stage.clientHeight, A = aspect(p);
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
    stage.addEventListener('pointerdown', (e) => { stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); base = null; });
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

  // ---- 每一步的畫面 ----
  function render() {
    stripEl = null; frame = null; img = null;
    const p = P[st.sel];
    if (st.step === 'done') return;
    if (st.step === 'edit') {
      if (!P.length) {
        // 還沒有照片：選照片／拖進來（也可以只寫字）
        box.replaceChildren(
          head(['✕', close], doc ? 'Edit post' : 'New post'),
          h('div.ed-cmp-drop', {},
            h('b', {}, 'Add photos'),
            h('p', {}, 'Choose up to 20 at once. On a Mac you can also drag them here from Finder or Photos.'),
            h('button.ed-btn', { type: 'button', onclick: () => pickMany(IMAGE_TYPES).then(add) }, 'Choose photos'),
            h('button.ed-cmp-link', { type: 'button', onclick: () => { st.step = 'post'; render(); } }, 'Text only, no photos')));
        return;
      }
      const stage = h('div.ed-cmp-stage', {}, frame = h('div.ed-cmp-frame', {}, img = h('img', { alt: '', draggable: 'false' }) as HTMLImageElement, h('i.grid')));
      wireStage(stage);
      const chips = h('div.ed-cmp-chips', {}, ...RATIOS.map(([k, n]) => h(`button${p.ratio === k ? '.on' : ''}`, { type: 'button', onclick: () => {
        (st.same ? P : [p]).forEach((q) => { q.ratio = k; q.z = 1; q.cx = .5; q.cy = .5; });
        render();
      } }, n)));
      const same = h('label.ed-cmp-sw', {}, h('span', {}, 'Same ratio for all photos'), h('input', { type: 'checkbox', role: 'switch', checked: st.same || undefined, onchange: (e: Event) => {
        st.same = (e.target as HTMLInputElement).checked;
        if (st.same) P.forEach((q) => { if (q !== p) { q.ratio = p.ratio; q.z = 1; q.cx = .5; q.cy = .5; } });
        render();
      } }));
      const upBar = h('div.ed-cmp-up', { hidden: true }, h('span'), h('em', {}, h('i')));
      stripEl = h('div.ed-cmp-strip', { 'data-noswipe': '' });
      wireStrip(stripEl);
      box.replaceChildren(
        head(['✕', close], 'Edit', ['Next', () => { st.step = 'label'; st.sel = 0; render(); }]),
        h('div.ed-cmp-edit', {}, stage, h('div.ed-cmp-side', {},
          h('p.ed-cmp-hint', {}, 'This photo: pinch or scroll to zoom, drag to move'), chips, same)),
        upBar, stripEl,
        h('p.ed-cmp-hint.pad', {}, 'Hold and drag to reorder · ✕ removes · first photo is the Cover'));
      strip();
      requestAnimationFrame(paint);
      return;
    }
    if (st.step === 'label') {
      const card = h('div.ed-cmp-label');
      const fill = () => card.replaceChildren(...[
        p.title ? h('cite', {}, p.title) : h('cite.ph', {}, 'Untitled'),
        [p.place, labelDay(p.day)].filter(Boolean).length ? h('span', {}, [p.place, labelDay(p.day)].filter(Boolean).join(' · ')) : null,
        p.about ? h('p', {}, p.about) : null].filter((x): x is HTMLElement => !!x));
      fill();
      const field = (k: string, el: HTMLElement, auto?: boolean, clear?: () => void) => h('div.ed-cmp-f', {}, h('span.k', {}, k), el, auto ? h('span.auto', {}, 'From photo') : null, clear ? h('button.c', { type: 'button', 'aria-label': 'Clear', onclick: clear }, 'ⓧ') : null);
      const inp = (v: string, ph: string, set: (v: string) => void, type = 'text') => h('input.v', { type, value: v, placeholder: ph, oninput: (e: Event) => { set((e.target as HTMLInputElement).value); fill(); } });
      const levels = h('div.ed-cmp-seg', {}, ...([['city', 'City'], ['cc', 'City, Country'], ['country', 'Country'], ['hide', 'Hide']] as [Level, string][]).map(([k, n]) =>
        h(`button${p.level === k ? '.on' : ''}`, { type: 'button', onclick: () => { p.level = k; if (p.geo) p.place = placeText(p.geo, k); else if (k === 'hide') p.place = ''; render(); } }, n)));
      stripEl = h('div.ed-cmp-strip', { 'data-noswipe': '' });
      wireStrip(stripEl);
      box.replaceChildren(
        head(['‹', () => { st.step = 'edit'; render(); }], `Label · ${st.sel + 1} / ${P.length}`, ['Next', () => { if (st.sel < P.length - 1) { st.sel++; render(); } else { st.step = 'post'; render(); } }]),
        h('div.ed-cmp-lab', {},
          h('div.ed-cmp-labl', {}, h('img', { src: p.url, alt: '' }), card),
          h('div.ed-cmp-labr', {},
            field('Title', inp(p.title, 'Name of this photo', (v) => (p.title = v))),
            field('Place', inp(p.place, 'City', (v) => { p.place = v; p.autoPlace = false; }), p.autoPlace && !!p.place, p.place ? () => { p.place = ''; p.autoPlace = false; render(); } : undefined),
            p.geo ? h('div.ed-cmp-f.sub', {}, h('span.k'), levels) : null,
            field('Date', inp(p.day, '', (v) => { p.day = v; p.autoDay = false; }, 'date'), p.autoDay && !!p.day, p.day ? () => { p.day = ''; p.autoDay = false; render(); } : undefined),
            h('div.ed-cmp-f.top', {}, h('span.k', {}, 'About'), h('textarea.v', { rows: '4', placeholder: 'A few words about this photo', oninput: (e: Event) => { p.about = (e.target as HTMLTextAreaElement).value; fill(); } }, p.about)),
            h('p.ed-cmp-hint.pad', {}, p.geo || p.place ? 'Only the place name is saved. The GPS in the photo file is removed before upload.' : 'No location in this photo. On iPhone, tap Options in the photo picker and turn on Location, or type the city here.'))),
        stripEl);
      strip();
      return;
    }
    // ---- New post（最後一頁）----
    const folders = CFG.hallInfo.filter((x) => x.posts !== false).map((x) => CFG.allHalls.find((a) => a.key === x.key) || { key: x.key, name: x.key, file: x.file });
    const up = P.filter((q) => q.state === 'up').length, bad = P.filter((q) => q.state === 'bad').length;
    const row = (icon: string, k: string, right: Node) => h('div.ed-cmp-it', {}, h('span.ic', {}, icon), h('span.k', {}, k), right);
    const sel = h('select.v', { onchange: (e: Event) => { st.hall = (e.target as HTMLSelectElement).value; } }, ...folders.map((f) => h('option', { value: f.key, selected: f.key === st.hall || undefined }, f.name)));
    const audioName = h('span.v', {}, st.audio ? '🎵 ' + st.audio.split('/').pop() : '');
    box.replaceChildren(
      head(['‹', () => { st.step = P.length ? 'label' : 'edit'; st.sel = Math.max(0, P.length - 1); render(); }], doc ? 'Edit post' : 'New post'),
      h('div.ed-cmp-post', {},
        h('div.ed-cmp-cap', {}, P[0] ? h('img', { src: P[0].url, alt: '' }) : null, h('div', {},
          h('input.t', { value: st.title, placeholder: isAlbum(st.hall) ? 'Album title' : 'Title', oninput: (e: Event) => (st.title = (e.target as HTMLInputElement).value) }),
          h('textarea', { rows: '4', placeholder: 'Write a caption…', oninput: (e: Event) => (st.text = (e.target as HTMLTextAreaElement).value) }, st.text))),
        row('▣', 'Folder', sel),
        row('◷', 'Date', h('input.v', { type: 'date', value: st.date || P.find((q) => q.day)?.day || today(), onchange: (e: Event) => (st.date = (e.target as HTMLInputElement).value) })),
        row('♪', 'Music', h('span.v2', {}, audioName, h('button.ed-cmp-link', { type: 'button', onclick: async () => { const a = await uploadAudio(); if (a) { st.audio = a.value; audioName.textContent = '🎵 ' + a.name; } } }, st.audio ? 'Change' : 'Add music'))),
        row('★', 'Featured', h('input', { type: 'checkbox', role: 'switch', checked: st.featured || undefined, onchange: (e: Event) => (st.featured = (e.target as HTMLInputElement).checked) })),
        h('p.ed-cmp-status', {}, st.busy || (bad ? `${bad} photo${bad > 1 ? 's' : ''} failed. Go back and tap ! to retry` : up ? `Uploading ${P.length - up} of ${P.length} photos…` : P.length ? `✓ ${P.length} photo${P.length > 1 ? 's' : ''} uploaded` : '')),
        h('button.ed-cmp-share', { type: 'button', disabled: !!st.busy || undefined, onclick: () => persist(false, 'done') }, doc && !st.draft ? 'Save changes' : 'Share'),
        doc && !st.draft ? null : h('button.ed-cmp-draft', { type: 'button', disabled: !!st.busy || undefined, onclick: () => persist(true, 'done') }, 'Save draft'),
        h('p.ed-cmp-hint.pad.c', {}, 'Save draft keeps it hidden. Share puts it on the preview site; it goes live when you Publish.')));
  }

  // ---- Share／Save draft／Save：等照片傳完 → 裁切 → 一次存好 ----
  // how：done＝存好顯示「Shared」畫面；stay＝存好留在原地（右上 Save）；close＝存好就關（關閉時問的 Save）
  // 已公開的文章按 Save：draft＝st.draft（維持公開），不會變草稿
  async function persist(draft: boolean, how: 'done' | 'stay' | 'close'): Promise<boolean> {
    if (st.busy) return false;
    if (!st.title.trim() && !P.length && !st.text.trim()) { toast('Add a photo or write something first'); return false; }
    const set = (t: string) => { st.busy = t; render(); };
    try {
      if (P.some((q) => q.state === 'up')) { set('Waiting for photos to finish uploading…'); await Promise.all(P.map((q) => q.job)); }
      if (P.some((q) => q.state === 'bad')) { st.busy = ''; render(); toast('A photo failed to upload. Tap ! to retry'); return false; }
      if (P.some((q) => q.geoJob && !q.place)) { set('Finding places…'); await Promise.all(P.map((q) => q.geoJob)); } // 地點還在查：等查完，不然會存成空的
      const ops: { path: string; sha: string }[] = [];
      // 要裁的照片：同時處理 3 張
      const key = (q: Ph) => `${q.ratio}|${q.z}|${q.cx}|${q.cy}`;
      const todo = P.filter((q) => cropped(q) && q.baked !== key(q)), total = todo.length;
      let ready = 0;
      if (total) set(`Preparing photos 1 / ${total}…`);
      await Promise.all([0, 1, 2].map(async () => {
        for (let q = todo.shift(); q; q = todo.shift()) {
          const bk = key(q);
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
      const photosMd = P.map((q) => q.raw && q.raw.snap === labelSnap(q) ? q.raw.md : `![${clean(q.title, /[[\]]/g)}](${q.md} "${clean(q.place, /["|]/g)}|${q.day}")${q.about.trim() ? `\n\n*${clean(q.about, /\*/g)}*` : ''}`).join('\n\n');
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
      if (how !== 'done') { if (how === 'stay') { render(); toast(draft ? 'Saved as draft' : 'Saved. Updates in about a minute'); } return true; }
      st.step = 'done';
      box.replaceChildren(head(['✕', close], ''), h('div.ed-cmp-done', {},
        h('div.ok', {}, '✓'), h('b', {}, draft ? 'Saved as draft' : doc ? 'Saved' : 'Shared'),
        h('p', {}, 'The site updates in about a minute.'),
        h('a.ed-btn', { href }, 'View post'), h('button.ed-cmp-link', { type: 'button', onclick: close }, 'Close')));
      return true;
    } catch {
      st.busy = ''; render();
      toast('Not saved. Check the connection and try again');
      return false;
    }
  }

  // Mac：照片直接拖進這個視窗
  root.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); root.classList.add('drop'); } });
  root.addEventListener('dragleave', (e) => { if (e.target === root || !root.contains(e.relatedTarget as Node)) root.classList.remove('drop'); });
  root.addEventListener('drop', (e) => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); root.classList.remove('drop'); if (st.step === 'edit') add([...e.dataTransfer.files]); });
  addEventListener('resize', onResize);

  render();
  if (first) first.then((fs) => { if (fs.length) add(fs); });
  return true;
}
