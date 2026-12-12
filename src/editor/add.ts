// ===== 新增東西時的名字輸入框（頁面、文章共用）=====
// 新的檔案用建立時間命名（和舊後台一樣），不用想英文名字
import { h } from './ui';

// 輸入框：按 done（或點旁邊）就建立，空白就取消
export function nameInput(placeholder: string, create: (name: string) => void, cancel: () => void) {
  const i = h('input.ed-input.ed-newname', { placeholder, enterkeyhint: 'done' }) as HTMLInputElement;
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    const v = i.value.trim();
    v ? create(v) : cancel();
  };
  i.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); }
    if (e.key === 'Escape') { i.value = ''; go(); }
  });
  i.addEventListener('blur', go);
  return i; // 放進畫面後呼叫 i.focus()（要在點擊當下，iPhone 才會叫出鍵盤）
}

