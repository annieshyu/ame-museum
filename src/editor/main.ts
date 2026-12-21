// ===== 後台編輯程式的起點（只在預覽網站載入，正式網站沒有這支程式）=====
import { CFG } from './config';
import { toast } from './ui';
import { initText } from './text';
import { initAlbum } from './album';
import { panelOpen } from './panels';
import { initNav } from './nav';
import { initSide } from './side';
import { hasPending, myShas, recentDocsList, getField } from './store';
import { applyTheme, applyText, applyHero, applyFooter } from './live';
import css from './editor.css?inline';

// 文章預覽（iframe）裡面不載入編輯功能：要改文章請按 ↗ 打開完整頁面
if (window.self === window.top) start();
function start() {
  // 編輯介面的樣式由程式自己加進頁面（正式網站完全不會載入）
  document.head.append(Object.assign(document.createElement('style'), { textContent: css }));

  // 剛存過、網站還沒重建好的修改：先套到畫面上，重新整理也不會跳回舊的樣子
  for (const d of recentDocsList()) {
    if (d.path === 'src/data/theme.json') applyTheme(d.json || {});
    // 頁尾、首頁封面的版面和顏色
    const j = d.json || {};
    const footer = document.querySelector<HTMLElement>('footer.footer');
    if (d.path === 'src/data/footer.json' && footer) applyFooter(footer, j);
    const hero = document.querySelector<HTMLElement>('.hero');
    if (d.path === 'src/data/home.json' && hero && j.hero) applyHero(hero, j.hero);
    document.querySelectorAll<HTMLElement>('[data-ed]').forEach((el) => {
      const [p, f] = el.dataset.ed!.split('#');
      if (p !== d.path || f === 'body') return;
      const v = getField(d, f);
      if (typeof v === 'string') applyText(el.dataset.ed!, v);
    });
  }

  initNav();
  initSide(); // 後台側欄（發佈、設計、首頁、頁面、頁尾都在這裡；網站本身不放後台按鈕）
  initText();
  initAlbum(); // 相冊頁：＋ Add photos、拖照片進來、✕ 拿掉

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
  // 正在打字、⋮ 開著、還有修改沒存完時先不動，免得打斷
  const busy = () => !!document.querySelector('[contenteditable="true"],[contenteditable="plaintext-only"]') || panelOpen() || hasPending() || document.activeElement?.tagName === 'INPUT';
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
