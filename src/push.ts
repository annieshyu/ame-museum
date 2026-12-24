// ===== 輪播「慢推」（Ann 12/24 選）：只給 All photograph 的大封面用；All articles 的動畫是定案的，不用這個 =====
// 慢慢起步、慢慢停；不縮放、不淡入。三種動畫（Studio：Animation，外層的 data-motion；Ann 12/25 選 1、2，預設 1）：
//   over 覆蓋：新照片滑進來蓋住舊的，舊的在下面慢慢跟著走　reveal 揭開：舊照片滑走，新的本來就在下面不動　push：一張推一張
// 方向（Studio：Direction）寫在外層的 data-dir：up／down／left／right
// 內容放兩次：走到底就悄悄跳回同樣的位置（看不出來），所以永遠走不完
const MOVE = 2400, EASE = 'cubic-bezier(0.37, 0, 0.63, 1)'; // 推一張多久、快慢（正弦：頭尾一樣慢）
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Opt {
  cards: () => HTMLElement[]; // 兩組現在看得到的卡片
  half: () => HTMLElement[];  // 兩組的外框：[第一組, 第二組]
  auto: () => boolean;        // Autoplay 開著、而且現在可以換
  rest: () => number;         // 每張停多久（毫秒）
  on?: (card: HTMLElement) => void; // 現在是哪一張
}

export function push(win: HTMLElement, rail: HTMLElement, o: Opt) {
  const dir = () => win.closest<HTMLElement>('[data-dir]')?.dataset.dir || 'up';
  const flat = () => dir() === 'left' || dir() === 'right';     // 左右走
  const back = () => dir() === 'down' || dir() === 'right';     // 往下、往右：下一張從前面進來，每組倒過來排
  const at = (e: HTMLElement) => (flat() ? e.offsetLeft : e.offsetTop);
  const pos = () => (flat() ? win.scrollLeft : win.scrollTop);
  const go = (v: number) => { flat() ? (win.scrollLeft = v) : (win.scrollTop = v); paint(); };
  const max = () => (flat() ? win.scrollWidth - win.clientWidth : win.scrollHeight - win.clientHeight);
  const loop = () => { const [a, b] = o.half(); return a && b ? at(b) - at(a) : 0; };

  // 覆蓋、揭開：卡片還是照順序排好，只是再挪一點，看起來就疊在一起。look＝捲到 p 的時候，這張要多挪多少、看不看得到
  const kind = () => win.closest<HTMLElement>('[data-motion]')?.dataset.motion || 'push';
  const layered = () => kind() !== 'push' && o.half().length > 1;
  const look = () => {
    const all = o.cards(), size = flat() ? win.clientWidth : win.clientHeight, pitch = loop() / (all.length / 2) || 1, s = back() ? -1 : 1, over = kind() === 'over';
    return (c: HTMLElement, p: number) => {
      const n = (s * (at(c) - p)) / pitch; // 0＝現在這張、1＝下一張、-1＝剛走的
      const want = over ? (n > 0 ? n * size : n * size * 0.3) : n > 0 ? 0 : n * size;
      return { x: s * want - (at(c) - p), show: n > -0.999 && n < 1.001, dark: over ? `0 0 36px rgb(11 19 32 / ${(0.4 * Math.min(1, Math.max(0, 1 - n))).toFixed(3)})` : 'none' }; // dark：蓋上來的那張的影子，越蓋越明顯（一開始沒有，才不會突然冒出來）
    };
  };
  const shift = (v: number) => (flat() ? `translate3d(${v}px, 0, 0)` : `translate3d(0, ${v}px, 0)`);
  const paint = () => {
    if (!layered()) return;
    const f = look();
    for (const c of o.cards()) { const { x, show, dark } = f(c, pos()); c.style.boxShadow = show ? dark : ''; c.style.transform = show ? shift(x) : ''; c.style.visibility = show ? '' : 'hidden'; }
  };
  // 誰疊在上面：覆蓋＝新的在上，揭開＝舊的在上
  const stack = () => {
    const on = layered(), all = o.cards().sort((a, b) => (at(a) - at(b)) * (back() ? -1 : 1));
    win.classList.toggle('layered', on);
    all.forEach((c, i) => { c.style.zIndex = on ? String(kind() === 'over' ? i + 1 : all.length - i) : ''; if (!on) { c.style.boxShadow = ''; c.style.transform = ''; c.style.visibility = ''; } });
  };

  let also: Animation[] = []; // 覆蓋、揭開：每張卡片自己的動畫
  let anim: Animation | null = null, by = 0, mid = 0; // 正在推的動畫、要推多遠、推到一半時換名字的計時
  let base = 0;       // 上次停好的位置：看手滑了多遠、往哪邊
  let down = false;   // 手指或滑鼠按著
  let idle = performance.now();

  const near = () => { const p = pos(), all = o.cards(); return all.length ? all.reduce((a, c) => (Math.abs(at(c) - p) < Math.abs(at(a) - p) ? c : a)) : null; };
  const tell = () => { const c = near(); if (c) o.on?.(c); };
  // 推到一半被打斷：停在現在看到的地方，接著手動滑
  const freeze = () => {
    if (!anim) return;
    const a = anim, gone = a.effect?.getComputedTiming().progress ?? 0; // 走了幾成（已經算進快慢）
    anim = null; clearTimeout(mid);
    go(pos() + by * gone); clear(a);
  };
  const clear = (a: Animation) => { a.cancel(); also.forEach((x) => x.cancel()); also = []; };
  // 挪回中間那一段（同樣的畫面，看不出來），前後才都有下一張
  const center = () => {
    const h = loop(), p = pos(), s = p >= h * 1.5 ? -h : p < h * 0.5 ? h : 0;
    if (s && p + s >= 0 && p + s <= max()) { go(p + s); base += s; }
  };
  const glide = (to: HTMLElement, ms: number) => {
    by = at(to) - pos(); base = pos();
    if (Math.abs(by) < 1) { go(at(to)); base = pos(); return; }
    if (reduce) { go(at(to)); base = pos(); return tell(); }
    // 用 transform 推，推完才把捲動位置補上：捲動位置只能一格一格跳，慢慢推會抖
    const time: KeyframeAnimationOptions = { duration: ms, easing: EASE, fill: 'forwards' }, stay = layered();
    const a = (anim = rail.animate([{ transform: shift(0) }, { transform: shift(stay ? 0 : -by) }], time));
    if (stay) { // 整排不動，每張各走各的：不用動的那張就真的完全不動
      const f = look(), p = pos();
      for (const c of o.cards()) {
        const x = f(c, p), y = f(c, p + by); if (!x.show && !y.show) continue;
        c.style.visibility = '';
        also.push(c.animate([{ transform: shift(x.x) }, { transform: shift(y.x - by) }], time));
        if (x.dark !== y.dark) also.push(c.animate([{ boxShadow: x.dark }, { boxShadow: y.dark }], time));
      }
    }
    mid = window.setTimeout(() => o.on?.(to), ms / 2);
    a.onfinish = () => { if (anim !== a) return; anim = null; go(pos() + by); clear(a); base = pos(); center(); idle = performance.now(); };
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
    const all = o.cards(); if (loop() < 10 || !all.length) return;
    center();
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
  win.addEventListener('wheel', (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY) !== flat()) return; freeze(); idle = performance.now(); later();
    if (layered()) { e.preventDefault(); center(); go(pos() + (flat() ? e.deltaX : e.deltaY)); } // 疊著的照片要跟捲動同一格一起動，自己捲才不會抖
  }, { passive: false });
  win.addEventListener('touchstart', () => { down = true; freeze(); }, { passive: true });
  ['touchend', 'touchcancel'].forEach((ev) => win.addEventListener(ev, () => { down = false; idle = performance.now(); later(); }, { passive: true }));

  // 滑鼠按住拖（覆蓋、揭開連手指也是）：照片跟著走；拖過之後放開不算點
  let from: { x: number; y: number; p: number } | null = null, dragged = false;
  win.addEventListener('dragstart', (e) => e.preventDefault());
  win.addEventListener('pointerdown', (e) => { dragged = false; if (!e.isPrimary || (e.pointerType !== 'mouse' && !layered()) || e.button) return; freeze(); center(); down = true; from = { x: e.clientX, y: e.clientY, p: pos() }; });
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
    if (now - idle < o.rest()) return;
    step();
  }, 100);

  return {
    step, freeze, at, pos,
    set: (v: number) => { freeze(); go(v); base = pos(); idle = performance.now(); },     // 直接停到這裡
    aim: () => { freeze(); win.classList.toggle('x', flat()); win.classList.toggle('rev', back()); stack(); }, // 方向改了：重新排
    flat, back,
  };
}
