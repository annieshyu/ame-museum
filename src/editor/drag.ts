// ===== 拖曳排順序：按住把手（⋮ 或 ≡）一下，再拖到想要的位置放開 =====
// 點一下把手＝原本的功能（例如打開 ⋮）；按住不放超過 0.25 秒才算拖曳
const HOLD = 250;

type Opts = {
  // 自訂「放到某個位置」的做法（首頁區塊是用 CSS 排序，不是真的搬動）
  place?: (dragged: HTMLElement, target: HTMLElement, after: boolean) => void;
  // 拖曳前先確認（例如要登入）
  before?: () => boolean;
};

export let dragging = false; // 剛拖完時，⋮ 不要被當成點一下

export function sortable(container: HTMLElement, itemSel: string, handleSel: string, onDrop: (items: HTMLElement[]) => void, opts: Opts = {}) {
  const items = () =>
    [...container.querySelectorAll<HTMLElement>(itemSel)]
      .filter((el) => el.parentElement === container || opts.place)
      .sort((a, b) => {
        const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        return Math.abs(ra.top - rb.top) > 4 ? ra.top - rb.top : ra.left - rb.left;
      });

  container.addEventListener('pointerdown', (e) => {
    const handle = (e.target as HTMLElement).closest<HTMLElement>(handleSel);
    if (!handle || !container.contains(handle)) return;
    const item = handle.closest<HTMLElement>(itemSel);
    if (!item) return;
    // 把手要屬於這一格本身（分類卡的 ⋮ 在展廳區裡面，不能拖到整個展廳區）
    if (item.hasAttribute('data-blk') && handle.closest('[data-blk]') !== item) return;
    if (opts.before && !opts.before()) return;
    const sx = e.clientX, sy = e.clientY;
    let started = false;
    let order0 = '';
    let ox = 0, oy = 0; // 手指按在這一格的哪個位置
    const timer = window.setTimeout(() => {
      started = true;
      dragging = true;
      order0 = items().map((x) => x.dataset.file || x.dataset.v || x.dataset.sec).join('|');
      const r0 = item.getBoundingClientRect();
      ox = sx - r0.left;
      oy = sy - r0.top;
      item.classList.add('ed-dragging');
      document.documentElement.classList.add('ed-dragmode');
      handle.setPointerCapture?.(e.pointerId);
    }, HOLD);

    const move = (ev: PointerEvent) => {
      if (!started) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 8) end(); // 手指移動了＝在捲動，不拖曳
        return;
      }
      ev.preventDefault();
      item.style.transform = '';
      // 找手指下面的那一個
      const list = items();
      const target = list.find((x) => {
        if (x === item) return false;
        const b = x.getBoundingClientRect();
        return ev.clientX >= b.left && ev.clientX <= b.right && ev.clientY >= b.top && ev.clientY <= b.bottom;
      });
      if (target) {
        const after = list.indexOf(target) > list.indexOf(item);
        if (opts.place) opts.place(item, target, after);
        else after ? target.after(item) : target.before(item);
      }
      // 讓拖的東西跟著手指
      const rn = item.getBoundingClientRect();
      item.style.transform = `translate(${ev.clientX - ox - rn.left}px, ${ev.clientY - oy - rn.top}px)`;
      autoScroll(container, ev);
    };
    const end = () => {
      clearTimeout(timer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (!started) return;
      item.classList.remove('ed-dragging');
      item.style.transform = '';
      document.documentElement.classList.remove('ed-dragmode');
      setTimeout(() => (dragging = false), 50);
      const now = items();
      if (now.map((x) => x.dataset.file || x.dataset.v || x.dataset.sec).join('|') !== order0) onDrop(now);
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  });
}

// 拖到邊邊時自動捲動（手機上左右滑的分類卡、很長的頁面）
function autoScroll(container: HTMLElement, ev: PointerEvent) {
  const scroller = container.scrollWidth > container.clientWidth ? container : null;
  if (scroller) {
    const b = scroller.getBoundingClientRect();
    if (ev.clientX < b.left + 40) scroller.scrollLeft -= 12;
    else if (ev.clientX > b.right - 40) scroller.scrollLeft += 12;
  }
  if (ev.clientY < 70) window.scrollBy(0, -12);
  else if (ev.clientY > innerHeight - 90) window.scrollBy(0, 12);
}
