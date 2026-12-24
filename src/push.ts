// ===== 輪播「慢推」（Ann 12/24 選）：All articles 的直欄、All photograph 的大封面共用這一份，動畫永遠一樣 =====
// 一張推一張，慢慢起步、慢慢停；不縮放、不淡入。方向（Studio：Direction）寫在外層的 data-dir：up／down／left／right
// 內容放兩次：走到底就悄悄跳回同樣的位置（看不出來），所以永遠走不完
const MOVE = 2400, EASE = 'cubic-bezier(0.37, 0, 0.63, 1)'; // 推一張多久、快慢（正弦：頭尾一樣慢）
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Opt {
  cards: () => HTMLElement[]; // 兩組現在看得到的卡片
  half: () => HTMLElement[];  // 兩組的外框：[第一組, 第二組]
  auto: () => boolean;        // Autoplay 開著、而且現在可以換
  rest: () => number;         // 每張停多久（毫秒）
  wait?: number;              // 第一次多等幾分之幾個來回（兩欄錯開）
  on?: (card: HTMLElement) => void; // 現在是哪一張
}

export function push(win: HTMLElement, rail: HTMLElement, o: Opt) {
  const dir = () => win.closest<HTMLElement>('[data-dir]')?.dataset.dir || 'up';
  const flat = () => dir() === 'left' || dir() === 'right';     // 左右走
  const back = () => dir() === 'down' || dir() === 'right';     // 往下、往右：下一張從前面進來，每組倒過來排
  const at = (e: HTMLElement) => (flat() ? e.offsetLeft : e.offsetTop);
  const pos = () => (flat() ? win.scrollLeft : win.scrollTop);
  const go = (v: number) => { flat() ? (win.scrollLeft = v) : (win.scrollTop = v); };
  const max = () => (flat() ? win.scrollWidth - win.clientWidth : win.scrollHeight - win.clientHeight);
  const loop = () => { const [a, b] = o.half(); return a && b ? at(b) - at(a) : 0; };
  let anim: Animation | null = null, by = 0, mid = 0; // 正在推的動畫、要推多遠、推到一半時換名字的計時
  let base = 0;       // 上次停好的位置：看手滑了多遠、往哪邊
  let down = false;   // 手指或滑鼠按著
  let idle = performance.now(), first = true;

  const near = () => { const p = pos(), all = o.cards(); return all.length ? all.reduce((a, c) => (Math.abs(at(c) - p) < Math.abs(at(a) - p) ? c : a)) : null; };
  const tell = () => { const c = near(); if (c) o.on?.(c); };
  // 推到一半被打斷：停在現在看到的地方，接著手動滑
  const freeze = () => {
    if (!anim) return;
    const m = new DOMMatrix(getComputedStyle(rail).transform), a = anim;
    anim = null; clearTimeout(mid);
    go(pos() - (flat() ? m.m41 : m.m42)); a.cancel();
  };
  const glide = (to: HTMLElement, ms: number) => {
    by = at(to) - pos(); base = pos();
    if (Math.abs(by) < 1) { go(at(to)); base = pos(); return; }
    if (reduce) { go(at(to)); base = pos(); return tell(); }
    // 用 transform 推，推完才把捲動位置補上：捲動位置只能一格一格跳，慢慢推會抖
    const a = (anim = rail.animate([{ transform: 'translate3d(0, 0, 0)' }, { transform: flat() ? `translate3d(${-by}px, 0, 0)` : `translate3d(0, ${-by}px, 0)` }], { duration: ms, easing: EASE, fill: 'forwards' }));
    mid = window.setTimeout(() => o.on?.(to), ms / 2);
    a.onfinish = () => { if (anim !== a) return; anim = null; go(pos() + by); a.cancel(); base = pos(); idle = performance.now(); };
  };
  // 換下一張（1）或上一張（-1）；前面沒有了就先跳到另一組一樣的位置
  const step = (n = 1, ms = MOVE) => {
    freeze(); idle = performance.now();
    const fwd = back() ? n < 0 : n > 0, h = loop();
    const find = () => { const p = pos(), all = o.cards().filter((c) => (fwd ? at(c) > p + 4 && at(c) <= max() + 1 : at(c) < p - 4)); return all.sort((a, b) => (fwd ? at(a) - at(b) : at(b) - at(a)))[0]; };
    let to = find();
    if (!to && h) { const p = pos() + (fwd ? -h : h); if (p < -1 || p > max() + 1) return; go(p); to = find(); }
    if (to) glide(to, ms);
  };
  // 手停下來：先挪回中間那一段，再慢慢對齊；滑超過一成半就算要換，不用滑到一半
  const settle = () => {
    if (down || anim || !win.clientWidth) return;
    const h = loop(), p = pos(), all = o.cards(); if (h < 10 || !all.length) return;
    const s = p >= h * 1.5 ? -h : p < h * 0.5 ? h : 0;
    if (s && p + s >= 0 && p + s <= max()) { go(p + s); base += s; }
    if (Math.abs(pos() - base) < 2) return; // 已經停好了，不用再動
    const q = pos(), moved = q - base, size = flat() ? all[0].offsetWidth : all[0].offsetHeight;
    const ahead = Math.abs(moved) > size * 0.15 ? all.filter((c) => (moved > 0 ? at(c) >= q - 1 && at(c) <= max() + 1 : at(c) <= q + 1)) : [];
    const to = ahead.sort((a, b) => Math.abs(at(a) - q) - Math.abs(at(b) - q))[0] || near();
    idle = performance.now();
    if (to) glide(to, 900);
  };
  let st = 0;
  const later = () => { clearTimeout(st); st = window.setTimeout(settle, 160); };
  win.addEventListener('scroll', () => { if (anim) return; later(); tell(); }, { passive: true });
  win.addEventListener('wheel', (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY) !== flat()) return; freeze(); idle = performance.now(); later(); }, { passive: true });
  win.addEventListener('touchstart', () => { down = true; freeze(); }, { passive: true });
  ['touchend', 'touchcancel'].forEach((ev) => win.addEventListener(ev, () => { down = false; idle = performance.now(); later(); }, { passive: true }));

  // 滑鼠按住拖：照片跟著走；拖過之後放開不算點
  let from: { x: number; y: number; p: number } | null = null, dragged = false;
  win.addEventListener('dragstart', (e) => e.preventDefault());
  win.addEventListener('pointerdown', (e) => { dragged = false; if (e.pointerType !== 'mouse' || e.button) return; freeze(); down = true; from = { x: e.clientX, y: e.clientY, p: pos() }; });
  addEventListener('pointermove', (e) => {
    if (!from) return;
    const d = flat() ? e.clientX - from.x : e.clientY - from.y;
    if (Math.abs(d) > 5) dragged = true;
    if (dragged) go(from.p - d);
  });
  ['pointerup', 'pointercancel'].forEach((ev) => addEventListener(ev, () => { if (!from) return; from = null; down = false; idle = performance.now(); later(); }));
  win.addEventListener('click', (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; } }, true);

  setInterval(() => {
    const now = performance.now(), r = win.getBoundingClientRect();
    if (reduce || down || anim || document.hidden || !o.auto() || !win.clientWidth || r.bottom < 0 || r.top > innerHeight) { if (!anim) idle = now; return; }
    if (now - idle < o.rest() + (first ? (o.wait || 0) * (o.rest() + MOVE) : 0)) return;
    first = false; step();
  }, 100);

  return {
    step, freeze, at, pos,
    set: (v: number) => { freeze(); go(v); base = pos(); idle = performance.now(); },     // 直接停到這裡
    aim: () => { freeze(); win.classList.toggle('x', flat()); win.classList.toggle('rev', back()); }, // 方向改了：重新排
    flat, back,
  };
}
