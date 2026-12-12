// ===== 全站同一套手勢（照 AME1290 的手感）=====
//   點一下＝打開｜長按不動＝改名（text.ts）｜按住再拖＝搬移｜左滑（Mac 按右鍵）＝圖示按鈕
//   刪除不跳確認，直接刪；下面出現「復原」，到下一個動作前都可以按
import { h } from './ui';

export const HOLD = 250; // 按住多久算「要拖了」（毫秒）
export const MOVE = 10; // 手指移動超過幾像素算「在動」

// ---- 圖示按鈕列（左滑出現；一次只開一列）----
export type TrayBtn = { icon: string; label: string; cls?: string; act: () => void };
let openTray: { row: HTMLElement; tray: HTMLElement } | null = null;

export function closeTray() {
  if (!openTray) return;
  openTray.row.classList.remove('ed-trayed');
  openTray.tray.remove();
  openTray = null;
}
export function showTray(row: HTMLElement, btns: TrayBtn[]) {
  closeTray();
  const tray = h('div.ed-tray', { role: 'toolbar' });
  for (const b of btns) {
    const el = h(`button.${b.cls || 'ed-t'}`, { 'aria-label': b.label, title: b.label }, b.icon);
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); closeTray(); b.act(); });
    tray.append(el);
  }
  row.append(tray);
  row.classList.add('ed-trayed');
  openTray = { row, tray };
}
// 點別的地方就收起來
document.addEventListener('pointerdown', (e) => {
  if (openTray && !openTray.tray.contains(e.target as Node)) closeTray();
}, true);

// 讓一列可以左滑（手指）或按右鍵（Mac）叫出按鈕；回傳 true 表示這次是在滑
export function swipeable(container: HTMLElement, rowSel: string, btns: (row: HTMLElement) => TrayBtn[] | null) {
  container.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return; // 滑鼠用右鍵
    const row = (e.target as HTMLElement).closest<HTMLElement>(rowSel);
    if (!row || !container.contains(row) || (e.target as HTMLElement).closest('.ed-tray,input,[contenteditable="true"],[contenteditable="plaintext-only"]')) return;
    const sx = e.clientX, sy = e.clientY;
    const t0 = Date.now();
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (Date.now() - t0 > HOLD && Math.hypot(dx, dy) < MOVE) return end(); // 按住不動＝要拖或改名，不是滑
      if (Math.abs(dx) < 30 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      end();
      if (dx < 0) { const b = btns(row); if (b) showTray(row, b); }
      else closeTray();
    };
    const end = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  });
  container.addEventListener('contextmenu', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>(rowSel);
    if (!row || !container.contains(row)) return;
    const b = btns(row);
    if (!b) return;
    e.preventDefault();
    showTray(row, b);
  });
}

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
  const btn = h('button.ed-undo', {}, '復原');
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
