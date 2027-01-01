// ===== 後台編輯程式的起點（只在預覽網站載入，正式網站沒有這支程式）=====
import { CFG } from './config';
import { toast } from './ui';
import { initText } from './text';
import { panelOpen, blockBase, secEl, markOff } from './panels';
import { initNav, savedPost, applyNavDocs } from './nav';
import { initShare } from './share';
import { initSide } from './side';
import { hasPending, myShas, overlay, readBases, freshFile, getField } from './store';
import { readBlob } from './gh';
import { applyTheme, applyText, applyHero, applyFooter, applySec, applyDates, applySearch, applyName, applyCoverNav, applyHall, applyPageBg, showImage } from './live';
import css from './editor.css?inline';

// 文章預覽（iframe）裡面不載入編輯功能：要改文章請按 ↗ 打開完整頁面
if (window.self === window.top) start();
function start() {
  // 編輯介面的樣式由程式自己加進頁面（正式網站完全不會載入）
  document.head.append(Object.assign(document.createElement('style'), { textContent: css }));

  // 剛存過（網站還沒重建好）、還沒存完的修改：先套到畫面上，重新整理、換頁、開新分頁都不會跳回舊的樣子
  function applyDocs() {
    const { docs, missing } = overlay();
    applyNavDocs(docs); // 文章、資料夾清單先換好，首頁各區才照新的排
    for (const d of docs.values()) {
      if (!d) continue;
      if (d.path === 'src/data/theme.json') { applyTheme(d.json || {}); CFG.logo = d.json?.logo !== false; applyName(CFG.siteTitle, CFG.logo); }
      // 頁尾、首頁封面的版面和顏色
      const j = d.json || {};
      const footer = document.querySelector<HTMLElement>('footer.footer');
      if (d.path === 'src/data/footer.json' && footer) { applyFooter(footer, j); fresh(j.image, (u) => { footer.style.backgroundImage = `url("${u}")`; footer.classList.add('has-img'); }); }
      const hero = document.querySelector<HTMLElement>('.hero');
      if (d.path === 'src/data/home.json' && hero && j.hero) { applyHero(hero, j.hero); const img = hero.querySelector<HTMLImageElement>('.hero-img'); if (img) fresh(j.hero.image, (u) => showImage(img, u)); }
      if (d.path === 'src/data/labels.json') {
        if (j.dateFormat) applyDates(j.dateFormat);
        for (const k of ['search', 'quickLinks', 'noResults']) if (typeof j[k] === 'string') applySearch(k, j[k]);
      }
      if (d.path === 'src/data/site.json' && typeof j.title === 'string') applyName(j.title, CFG.logo);
      // 資料夾的 Show in（Cover、All articles）和 Header 分組名稱
      const hall = CFG.hallInfo.find((x) => x.file === d.path);
      if (hall) { applyPageBg(hall.file, j.bg || ''); hall.onCover = (j.onCover ?? j.nav) !== false; applyCoverNav(); if (hall.shelf) document.querySelector('.section.allshelf')?.toggleAttribute('hidden', j.onHome === false); }
      if (hall && (location.pathname.includes(`/hall/${hall.key}/`) || (hall.album && location.pathname.includes('/album/')))) applyHall(j);
      if (d.path === 'src/data/home.json') for (const b of CFG.blocks) {
        const gone = Array.isArray(j.blocks) && !j.blocks.some((x: any) => x?.id === b.id); // 刪掉的區塊
        const on = !gone && getField(d, `${blockBase(b.id)}.show`) !== false, el = secEl(b.id);
        b.show = on;
        if (el) markOff(el, !on, 'Hidden');
      }
      // What's new!、All articles（資料夾開關先更新好才重排）；剛加進 All articles 的資料夾也算
      if (d.path === 'src/data/home.json') {
        for (const b of (Array.isArray(j.blocks) ? j.blocks : [])) if (b?.type === 'posts' && b.hall && !CFG.blocks.some((x) => x.id === b.id)) CFG.blocks.push({ id: b.id, type: 'posts', name: '', show: b.show !== false, hall: b.hall });
        applySec('latest', j.latest || {}); applySec('all', j.all || {}); applySec('photos', j.photos || {});
      }
      if (d.path === 'src/data/labels.json') for (const [k, g] of [['navArticle', 'article'], ['navPhoto', 'photo']] as const) if (k in j) {
        CFG.groups[g] = j[k] || g;
        document.querySelectorAll<HTMLElement>(`[data-group="${g}"]`).forEach((x) => (x.textContent = j[k] || g));
      }
      document.querySelectorAll<HTMLElement>('[data-ed]').forEach((el) => {
        const [p, f] = el.dataset.ed!.split('#');
        if (p !== d.path || f === 'body') return;
        const v = getField(d, f);
        if (typeof v === 'string') applyText(el.dataset.ed!, v);
      });
    }
    applyNavDocs(docs); // 首頁區塊的開關套好後，清單的 Hidden 再畫一次
    return missing;
  }
  // 剛換上的照片：網站上還沒有，從 GitHub 拿
  async function fresh(v: any, show: (url: string) => void) { const sha = freshFile(v); if (sha) try { show(URL.createObjectURL(await readBlob(sha))); } catch {} }

  const missing = applyDocs();
  if (missing.length) readBases(missing).then(applyDocs).catch(() => {}); // 手邊沒有原本內容的檔案：讀回來再套一次
  initNav();
  initSide(); // 後台側欄（發佈、設計、首頁、頁面、頁尾都在這裡；網站本身不放後台按鈕）
  initText();
  initShare(savedPost); // iPhone 分享進來的：直接打開編輯頁

  // 重新整理後，告訴自己剛剛的修改已經出現在網站上了
  if (sessionStorage.getItem('ame-updated')) {
    sessionStorage.removeItem('ame-updated');
    toast('Site updated ✓');
  }

  // 重新整理前停在哪裡，整理完回到同一個位置（不會跳回封面）
  const kept = sessionStorage.getItem('ame-y');
  if (kept) {
    sessionStorage.removeItem('ame-y');
    const [path, y] = kept.split('|');
    if (path === location.pathname) { const go = () => scrollTo({ top: Number(y) || 0, behavior: 'instant' as ScrollBehavior }); go(); addEventListener('load', go, { once: true }); }
  }

  // ---- 網站重建好了就自動重新整理 ----
  // 自己剛存的修改：建好就馬上整理（每 10 秒看一次）。別的更新：等切回這個分頁時才整理，不會在瀏覽到一半時突然跳掉
  // 正在打字、發文畫面或 ⋮ 開著、還有修改沒存完時先不動，免得打斷
  const busy = () => document.documentElement.classList.contains('ed-cmp-open') || !!document.querySelector('[contenteditable="true"],[contenteditable="plaintext-only"]') || panelOpen() || hasPending() || document.activeElement?.tagName === 'INPUT';
  async function check(e?: Event) {
    if (document.hidden) return;
    try {
      const r = await fetch(`${CFG.base}/version.txt?t=${Date.now()}`, { cache: 'no-store' });
      const [build, sha] = (await r.text()).trim().split('\n');
      if (!r.ok || !build || build === CFG.build || sessionStorage.getItem('ame-v') === build || busy()) return;
      // 剛存過：等到「最後一次存的版本」建好才重新整理；超過 5 分鐘就不等了
      const last = myShas[myShas.length - 1];
      if (!last && !e) return; // 不是自己存的：只在切回分頁時整理
      const savedAt = Number(sessionStorage.getItem('ame-saved-at') || 0);
      if (last && sha !== last && Date.now() - savedAt < 5 * 60_000) return;
      sessionStorage.setItem('ame-v', build);
      if (last) { sessionStorage.setItem('ame-updated', '1'); sessionStorage.removeItem('ame-shas'); }
      sessionStorage.setItem('ame-y', location.pathname + '|' + Math.round(scrollY));
      location.replace(location.pathname + '?v=' + build + location.hash);
    } catch {}
  }
  check(new Event('load'));
  setInterval(() => check(), 10000);
  document.addEventListener('visibilitychange', check);
}
