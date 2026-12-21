// ===== 拖曳的共用數值、刪除後的「復原」 =====
//   刪除不跳確認，直接刪；下面出現「復原」，到下一個動作前都可以按
import { h } from './ui';

export const HOLD = 250; // 按住多久算「要拖了」（毫秒）
export const MOVE = 10; // 手指移動超過幾像素算「在動」

// ---- 刪除後的「復原」：到下一個動作前都可以按；下一個動作開始時才真的刪 ----
let pending: { toast: HTMLElement; commit: () => void } | null = null;
export function commitPending() {
  if (!pending) return;
  const p = pending;
  pending = null;
  p.toast.remove();
  p.commit();
}
export function undoToast(msg: string, undo: () => void, commit: () => void) {
  commitPending();
  const btn = h('button.ed-undo', {}, 'Undo');
  const toast = h('div.ed-toast.ed-toast-undo', { role: 'status' }, h('span', {}, msg), btn);
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!pending) return;
    pending = null;
    toast.remove();
    undo();
  });
  document.querySelectorAll('.ed-toast').forEach((t) => t.remove()); // 只留「復原」這一個
  document.body.append(toast);
  pending = { toast, commit };
}
// 下一個動作（點、按、打字）就把刪除存起來；離開頁面前也存
document.addEventListener('pointerdown', (e) => {
  if (pending && !pending.toast.contains(e.target as Node)) commitPending();
}, true);
document.addEventListener('keydown', () => commitPending(), true);
addEventListener('pagehide', () => commitPending());
// 切到別的 App、關掉分頁時也要存（iPhone 切走時不一定有 pagehide）
document.addEventListener('visibilitychange', () => { if (document.hidden) commitPending(); });
