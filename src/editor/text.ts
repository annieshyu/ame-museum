// ===== 長按文字 → 就地修改；按鍵盤 done（Mac 按 return）就存 =====
// 有 data-ed="檔案#欄位" 的文字都可以長按。多行的（data-multi）按 return 換行，點旁邊就存
import { saveField } from './store';
import { canEdit } from './ui';
import { editBody } from './body';
import { applyText } from './live';

const HOLD = 500; // 按住多久算長按（毫秒）
let swallowClick = false; // 長按放開後，不要把它當成點連結

export function initText() {
  let timer = 0;
  let start: { x: number; y: number; el: HTMLElement } | null = null;
  let ready: HTMLElement | null = null;

  document.addEventListener('pointerdown', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-ed]');
    const t = e.target as HTMLElement;
    // 只有網站上的字能長按改；後台側欄、設定抽屜裡的不算
    if (!el || el.isContentEditable || t.closest('.ed-panel, .ed-side')) return;
    if (!el.hasAttribute('data-tap')) return; // 規則：網站上的字不能長按改（到 Sidebar 那一項的設定改）；文章頁的標題、簡介、內文先保留
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    start = { x: e.clientX, y: e.clientY, el };
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      ready = el;
      el.classList.add('ed-ready'); // 外框亮起來＝可以放開了
    }, HOLD);
  });
  document.addEventListener('pointermove', (e) => {
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) cancel();
  });
  const cancel = () => {
    clearTimeout(timer);
    ready?.classList.remove('ed-ready');
    ready = null;
    start = null;
  };
  document.addEventListener('pointercancel', cancel);
  // 放開手指才開始編輯：iPhone 只有在手指動作當下才肯叫出鍵盤
  document.addEventListener('pointerup', () => {
    clearTimeout(timer);
    if (document.documentElement.classList.contains('ed-dragmode')) return cancel(); // 剛剛是在拖，不是改名
    const el = ready;
    start = null;
    if (!el) return;
    ready = null;
    el.classList.remove('ed-ready');
    swallowClick = true;
    setTimeout(() => (swallowClick = false), 400);
    begin(el);
  });
  // 文章頁（有 data-tap 的標題、簡介、內文）：像 Notes 一樣點一下就打字，點哪裡游標就在哪裡（長按照樣可以）
  document.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const el = t.closest<HTMLElement>('[data-tap][data-ed]');
    if (!el || swallowClick || el.isContentEditable || t.closest('.ed-panel, .ed-side')) return;
    if (document.documentElement.classList.contains('ed-dragmode') || document.querySelector('[contenteditable="true"],[contenteditable="plaintext-only"]')) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || getSelection()?.toString()) return; // 選取文字時不算點
    e.preventDefault();
    e.stopPropagation();
    begin(el, { x: e.clientX, y: e.clientY, img: t.closest('img') });
  }, true);
  // 長按後放開的那一下，或正在編輯的文字裡的點擊：不要跳到連結
  document.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (swallowClick || t.closest('[contenteditable="true"],[contenteditable="plaintext-only"]')) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
  // 可編輯文字不要跳出系統的長按選單
  document.addEventListener('contextmenu', (e) => {
    if ((e.target as HTMLElement).closest('[data-tap][data-ed]')) e.preventDefault();
  });
}

type At = { x: number; y: number; img?: HTMLImageElement | null };

// 游標放到手指點的位置
export function caretAt(at?: At) {
  if (!at) return false;
  const d = document as any;
  const r: Range | null = d.caretRangeFromPoint?.(at.x, at.y) ?? (() => { const p = d.caretPositionFromPoint?.(at.x, at.y); if (!p) return null; const x = document.createRange(); x.setStart(p.offsetNode, p.offset); return x; })();
  if (!r) return false;
  const sel = getSelection()!;
  sel.removeAllRanges();
  sel.addRange(r);
  return true;
}

function begin(el: HTMLElement, at?: At) {
  // 先確認登入；沒登入就跳登入卡（登入後再點一次）
  if (!canEdit()) return;
  const [file, field] = el.dataset.ed!.split('#');
  if (field === 'body') return editBody(el, file, at);
  const before = el.classList.contains('ed-empty') ? '' : el.innerText;
  const multi = el.hasAttribute('data-multi');
  try { el.contentEditable = 'plaintext-only'; } catch { el.contentEditable = 'true'; }
  if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true';
  el.enterKeyHint = multi ? 'enter' : 'done';
  el.classList.add('ed-editing');
  el.focus();
  // 游標放到點的位置（長按的話放到最後面）
  if (!(at && el.textContent && caretAt(at) && el.contains(getSelection()!.anchorNode))) {
    const r = document.createRange();
    r.selectNodeContents(el);
    r.collapse(false);
    const sel = getSelection()!;
    sel.removeAllRanges();
    sel.addRange(r);
  }

  let done = false;
  const finish = (keep: boolean) => {
    if (done) return;
    done = true;
    el.removeEventListener('keydown', onKey);
    el.removeEventListener('blur', onBlur);
    el.contentEditable = 'false';
    el.removeAttribute('contenteditable');
    el.classList.remove('ed-editing');
    const value = keep ? el.innerText.replace(/ /g, ' ').replace(/\n{3,}/g, '\n\n').trim() : before;
    applyText(el.dataset.ed!, value); // 畫面上同一個東西（例如導覽列和卡片的分類名稱）一起變
    if (keep && value !== before.trim()) saveField(file, field, value, '改文字');
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); finish(false); el.blur(); }
    else if (e.key === 'Enter' && !e.isComposing && (!multi || e.metaKey || e.ctrlKey)) { e.preventDefault(); finish(true); el.blur(); }
  };
  const onBlur = () => finish(true); // 點旁邊、按鍵盤上方的完成，也會存
  el.addEventListener('keydown', onKey);
  el.addEventListener('blur', onBlur);
}
