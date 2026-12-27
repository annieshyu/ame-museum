// ===== 拖曳的共用數值、刪除後的「復原」 =====
//   刪除不跳確認，直接刪；下面出現「復原」，到下一個動作前都可以按
import { h } from './ui';
import { undoable } from './store';

export const HOLD = 250; // 按住多久算「要拖了」（毫秒）
export const MOVE = 10; // 手指移動超過幾像素算「在動」

// ---- 刪除後的「Undo」：刪除馬上記下來（之前等下一個動作才刪，這時重新整理就沒刪到）；下一個動作前都可以按 Undo ----
let pending: { toast: HTMLElement; go: () => void } | null = null;
export function commitPending() {
  const p = pending;
  pending = null;
  p?.toast.remove();
  p?.go();
}
// commit＝真的刪；undo＝畫面還原
export function undoToast(msg: string, undo: () => void, commit: () => void) {
  commitPending();
  const { back, go } = undoable(commit);
  const btn = h('button.ed-undo', {}, 'Undo');
  const toast = h('div.ed-toast.ed-toast-undo', { role: 'status' }, h('span', {}, msg), btn);
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (pending?.toast !== toast) return;
    pending = null;
    toast.remove();
    back();
    undo();
  });
  document.querySelectorAll('.ed-toast').forEach((t) => t.remove()); // 只留「復原」這一個
  document.body.append(toast);
  pending = { toast, go };
}
// 下一個動作（點、按、打字）就送出
document.addEventListener('pointerdown', (e) => { if (pending && !pending.toast.contains(e.target as Node)) commitPending(); }, true);
document.addEventListener('keydown', () => commitPending(), true);
