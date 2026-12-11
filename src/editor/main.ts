// ===== 後台編輯程式的起點（只在預覽網站載入，正式網站沒有這支程式）=====
import { CFG } from './config';
import { initBar, toast } from './ui';
import { initText } from './text';
import { initPhotos } from './photos';
import { initPanels, panelOpen } from './panels';
import { initAdd } from './add';
import { initNav } from './nav';
import { hasPending, myShas } from './store';
import css from './editor.css?inline';

// 編輯介面的樣式由程式自己加進頁面（正式網站完全不會載入）
document.head.append(Object.assign(document.createElement('style'), { textContent: css }));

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
