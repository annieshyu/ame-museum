// ===== iPhone：下方面板往下滑就關（跟 iPhone 的 Settings、Maps 一樣）=====
// 整張都能滑，跟著手指走；滑得夠遠或夠快才關，不夠就彈回去
// 內容往下捲過：先捲回最上面，下一次滑才會關
// 拖滑桿、選色盤、≡ 排序、正在打字的欄位：不算
const FLING = 160; // 放手時的速度會再往前帶多少毫秒
const SKIP = 'input[type="range"], select, [contenteditable="true"], [data-noswipe]';

type Opts = {
  close: () => void;
  grab?: HTMLElement; // 上面的小橫條：往上拉＝放大、點一下＝放大／縮回
  tall?: boolean; // 可以放大到整頁
  follow?: (p: number) => void; // 滑到幾成（0–1），後面的暗色跟著變淡；放手後 -1＝還原
  keep?: () => boolean; // true＝滑夠了也先彈回來，交給 close 問（發文畫面有還沒存的內容）
};

export function swipeSheet(panel: HTMLElement, o: Opts) {
  let on: { x: number; y: number; t: number; h: number; grab: boolean; go: boolean; tall: boolean; pts: [number, number][] } | null = null;
  let busy = false;
  const phone = () => matchMedia('(max-width: 833px), (max-height: 500px)').matches;

  // 從這裡開始滑可不可以
  const allowed = (t: HTMLElement, grab: boolean) => {
    if (grab) return true;
    if (t.closest(SKIP) || (t === document.activeElement && t.matches('input, textarea'))) return false;
    for (let e: HTMLElement | null = t; e && e !== panel; e = e.parentElement) {
      if (e.scrollTop > 0) return false; // 還沒捲到最上面
      if (getComputedStyle(e).touchAction === 'none') return false; // 自己要拖的東西（選色盤等）
    }
    return true;
  };
  const start = (t: HTMLElement, x: number, y: number, now: number) => {
    const grab = !!o.grab?.contains(t);
    if (busy || !phone() || !allowed(t, grab)) return;
    on = { x, y, t: now, h: panel.offsetHeight, grab, go: false, tall: panel.classList.contains('tall'), pts: [] };
  };
  // 回傳 true＝這一下由面板接手（網頁不要跟著捲）
  const move = (x: number, y: number, now: number) => { // now＝手指真正動的時間（網頁忙的時候也準）
    if (!on) return false;
    if (!on.go) {
      const dx = Math.abs(x - on.x), dy = y - on.y;
      if (document.documentElement.classList.contains('ed-dragmode') || panel.querySelector('.ed-lift, .ed-dragging')) { on = null; return false; } // 正在拖 ≡
      if (!on.grab && (dy < 0 || dx > Math.max(4, dy))) { if (dx + Math.abs(dy) > 3) on = null; return false; } // 往上、往旁邊＝平常的捲動
      if (Math.abs(dy) < 8) return dy > 0;
      on.go = true;
      on.pts.push([on.t, on.y]); // 從手指碰到的那一刻算速度（撥很快時中間沒幾點）
      on.y += Math.sign(dy) * 8; // 扣掉剛開始判斷方向的 8px，不會跳一下
      panel.style.transition = 'none'; panel.style.animation = 'none';
    }
    const d = y - on.y;
    on.pts.push([now, y]); if (on.pts.length > 6) on.pts.shift();
    if (d < 0 && o.tall && on.grab && !on.tall) { panel.style.transform = ''; panel.style.height = `${Math.min(on.h - d, innerHeight - 44)}px`; }
    else { panel.style.height = ''; panel.style.transform = `translateY(${Math.max(0, d)}px)`; }
    o.follow?.(Math.min(1, Math.max(0, d / on.h)));
    return true;
  };
  const end = (y: number, now: number, cancel = false) => {
    if (!on) return;
    const s = on; on = null;
    if (!s.go) { if (s.grab && o.tall && !cancel) panel.classList.toggle('tall'); return; } // 點一下小橫條
    // 滑完手指放開也會算「點一下」：擋掉，不會按到開關
    const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
    addEventListener('click', stop, { capture: true }); setTimeout(() => removeEventListener('click', stop, { capture: true }), 80);
    const p = s.pts, a = p[0], z = p[p.length - 1], idle = now - z[0] > 90; // 停住再放開＝沒有速度
    const v = !idle && z[0] > a[0] ? (z[1] - a[1]) / (z[0] - a[0]) : 0;
    const d = y - s.y, far = d + v * FLING;
    panel.style.transition = '';
    void panel.offsetHeight; // 從手指放開的位置接著動
    if (!cancel && d > 0 && (far > s.h * (s.tall ? 0.5 : 0.4) || (!s.tall && d > 40 && v > 0.4))) { // 夠遠，或快速撥一下
      if (!o.keep?.()) return leave();
      panel.style.transform = ''; panel.style.height = ''; o.follow?.(-1);
      return o.close();
    }
    panel.style.transform = ''; panel.style.height = '';
    o.follow?.(-1);
    if (cancel || !o.tall) return;
    if (far < -40) panel.classList.add('tall');
    else if (s.tall && far > 60) panel.classList.remove('tall'); // 放大時滑一小段：先縮回一半
  };
  const leave = () => {
    busy = true;
    panel.style.transition = 'transform .22s ease-out';
    panel.style.transform = 'translateY(105%)';
    o.follow?.(1);
    setTimeout(() => { busy = false; o.close(); panel.style.transition = 'none'; panel.style.transform = ''; panel.style.height = ''; void panel.offsetHeight; panel.style.transition = ''; o.follow?.(-1); }, 220);
  };

  panel.addEventListener('touchstart', (e) => { if (e.touches.length > 1) { end(0, e.timeStamp, true); return; } start(e.target as HTMLElement, e.touches[0].clientX, e.touches[0].clientY, e.timeStamp); }, { passive: true });
  panel.addEventListener('touchmove', (e) => { if (move(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp) && e.cancelable) e.preventDefault(); }, { passive: false });
  panel.addEventListener('touchend', (e) => { const was = on?.grab || on?.go; end(e.changedTouches[0].clientY, e.timeStamp); if (was && e.cancelable) e.preventDefault(); });
  panel.addEventListener('touchcancel', (e) => end(0, e.timeStamp, true));
  // Mac 把視窗縮很窄時：小橫條也能用滑鼠拖
  o.grab?.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; o.grab!.setPointerCapture(e.pointerId); start(e.target as HTMLElement, e.clientX, e.clientY, e.timeStamp); });
  o.grab?.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') move(e.clientX, e.clientY, e.timeStamp); });
  o.grab?.addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') end(e.clientY, e.timeStamp); });
}
