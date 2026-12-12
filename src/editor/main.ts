// ===== 後台編輯程式的起點（只在預覽網站載入，正式網站沒有這支程式）=====
import { CFG } from './config';
import { initBar, toast } from './ui';
import { initText } from './text';
import { initPhotos } from './photos';
import { initPanels, panelOpen } from './panels';
import { initAdd } from './add';
import { initNav } from './nav';
import { hasPending, myShas, recentDocsList, getField } from './store';
import { applyTheme, applyText } from './live';
import css from './editor.css?inline';

// 編輯介面的樣式由程式自己加進頁面（正式網站完全不會載入）
document.head.append(Object.assign(document.createElement('style'), { textContent: css }));

// 剛存過、網站還沒重建好的修改：先套到畫面上，重新整理也不會跳回舊的樣子
for (const d of recentDocsList()) {
  if (d.path === 'src/data/theme.json') applyTheme(d.json || {});
  // 頁尾、首頁封面的顏色和高度
  const j = d.json || {};
  const footer = document.querySelector<HTMLElement>('footer.footer');
  if (d.path === 'src/data/footer.json' && footer) {
    for (const [k, v] of [['--footer-bg', j.color], ['--footer-text', j.textColor]]) v ? footer.style.setProperty(k, v) : footer.style.removeProperty(k);
  }
  const hero = document.querySelector<HTMLElement>('.hero');
  if (d.path === 'src/data/home.json' && hero && j.hero) {
    if (j.hero.color) hero.style.setProperty('--hero-bg', j.hero.color);
    if (j.hero.textColor) hero.style.setProperty('--hero-text', j.hero.textColor);
    const hh = ({ full: '100svh', tall: '75svh', medium: '55svh' } as Record<string, string>)[j.hero.height];
    if (hh) hero.style.setProperty('--hero-h', hh);
  }
  document.querySelectorAll<HTMLElement>('[data-ed]').forEach((el) => {
    const [p, f] = el.dataset.ed!.split('#');
    if (p !== d.path || f === 'body') return;
    const v = getField(d, f);
    if (typeof v === 'string') applyText(el.dataset.ed!, v);
  });
}

initBar();
initPanels();
initAdd();
initNav();
initText();
initPhotos();

// 重新整理後，告訴自己剛剛的修改已經出現在網站上了
if (sessionStorage.getItem('ame-updated')) {
  sessionStorage.removeItem('ame-updated');
  toast('網站已更新 ✓');
}

// ---- 網站重建好了就自動重新整理（每 10 秒看一次）----
// 正在打字、⋮ 開著、還有修改沒存完時先不動，免得打斷
const busy = () => !!document.querySelector('[contenteditable="true"],[contenteditable="plaintext-only"]') || panelOpen() || hasPending() || document.activeElement?.tagName === 'INPUT';
async function check() {
  if (document.hidden) return;
  try {
    const r = await fetch(`${CFG.base}/version.txt?t=${Date.now()}`, { cache: 'no-store' });
    const [build, sha] = (await r.text()).trim().split('\n');
    if (!r.ok || !build || build === CFG.build || sessionStorage.getItem('ame-v') === build || busy()) return;
    // 剛存過：等到「最後一次存的版本」建好才重新整理；超過 5 分鐘就不等了
    const last = myShas[myShas.length - 1];
    const savedAt = Number(sessionStorage.getItem('ame-saved-at') || 0);
    if (last && sha !== last && Date.now() - savedAt < 5 * 60_000) return;
    sessionStorage.setItem('ame-v', build);
    if (last) { sessionStorage.setItem('ame-updated', '1'); sessionStorage.removeItem('ame-shas'); }
    location.replace(location.pathname + '?v=' + build + location.hash);
  } catch {}
}
check();
setInterval(check, 10000);
document.addEventListener('visibilitychange', check);
