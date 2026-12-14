// 全站按鈕的點擊效果（Ann 2026-12-14 選的「1 按鍵」）：
// 按下去一瞬間（0.04 秒）往下沉 2px、小一點、暗一點，像按真的按鍵；放開 0.22 秒平順回來，不彈
// 同時「啵」一聲（public/sounds/press.mp3，Mixkit 免費音效 Liquid bubble 剪 0.075 秒）＋ iPhone 輕震
// 不套用：文章卡片和照片（點了直接打開，有自己的動作）、文章內文裡的連結、後台的按鈕

const SEL = 'a[href], button, [role="button"], summary';
const SKIP = '.card, .ccard, .hc, .gpic, .hall, .wcard, .post-body, [contenteditable="true"]';

// 後台的東西 class 都是 ed- 開頭（ed-off＝先不公開、ed-empty＝空的，還是前台的東西）
// 只查到 body 為止：後台打開時 <html> 會有 ed-side-on，不能因為這樣就把整頁都當成後台
function inEditor(el: Element | null) {
  for (; el && el !== document.body; el = el.parentElement) for (const c of el.classList) if (c.startsWith('ed-') && c !== 'ed-off' && c !== 'ed-empty') return true;
  return false;
}
function target(e: Event) {
  const el = (e.target as Element).closest?.<HTMLElement>(SEL);
  if (!el || el.closest(SKIP) || inEditor(el) || (el as HTMLButtonElement).disabled) return null;
  return el;
}

// 聲音：頁面一打開就先下載、解碼好（1.6 KB），第一次按也有聲音
// 瀏覽器規定：要等使用者真的按了才准發聲（AudioContext 先是暫停的，按的時候 resume）
let ac: AudioContext | null = null, buf: AudioBuffer | null = null;
function prepSound() {
  if (ac) return;
  try {
    ac = new (window.AudioContext || (window as any).webkitAudioContext)();
    fetch(import.meta.env.BASE_URL.replace(/\/?$/, '/') + 'sounds/press.mp3')
      .then((r) => r.arrayBuffer()).then((a) => ac!.decodeAudioData(a)).then((b) => { buf = b; }).catch(() => {});
  } catch { ac = null; }
}
function sound() {
  prepSound();
  if (!ac || !buf) return;
  if (ac.state !== 'running') ac.resume().catch(() => {});
  const s = ac.createBufferSource(), g = ac.createGain();
  g.gain.value = 0.8; s.buffer = buf; s.connect(g).connect(ac.destination); s.start();
}

// iPhone 輕震：iOS 18 起點一下「開關」會輕震；藏一個開關幫它點（其他手機用 vibrate，Mac 沒反應也不會出錯）
let sw: HTMLLabelElement | null = null;
function buzz() {
  if (!sw) {
    sw = document.createElement('label');
    sw.setAttribute('aria-hidden', 'true');
    sw.style.cssText = 'position:fixed;left:-100px;top:0;opacity:0;pointer-events:none';
    const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); sw.append(i);
    document.body.append(sw);
  }
  sw.click();
  (navigator as any).vibrate?.(5);
}

// 用 scale／translate／filter 做動畫，而且是「加在原本的上面」（composite: add）：
// 封面三項飛回頁首本來就用 scale／translate，按的時候不能蓋掉，不然會跳到別的位置
const DOWN = { scale: '0.95', translate: '0 2px', filter: 'brightness(0.7)' };
const UP = { scale: '1', translate: '0 0', filter: 'brightness(1)' };

export function initPress() {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cur: HTMLElement | null = null, down: Animation | null = null, t0 = 0;

  const release = () => {
    const el = cur, a = down; if (!el) return; cur = null; down = null;
    const wait = Math.max(0, 120 - (performance.now() - t0)); // 很快點一下也至少看得到 0.12 秒
    setTimeout(() => {
      if (!a) return;
      a.cancel(); // 拿掉「按住」的狀態，換成平順回來的動畫
      el.animate([DOWN, UP], { duration: 220, easing: 'cubic-bezier(.3,.7,.4,1)', composite: 'add' });
    }, wait);
  };

  // 頁面閒下來就先把聲音準備好
  ('requestIdleCallback' in window ? requestIdleCallback : setTimeout)(() => prepSound());
  addEventListener('pageshow', () => { if (ac && ac.state === 'closed') { ac = null; buf = null; prepSound(); } }); // 按上一頁回來

  // 手機：手指放下先等 0.08 秒再按下去；這段時間手指一動（其實是要捲動）就不按
  //   以前手指一碰到就變暗變小，滑文章時手指剛好放在「下一篇」之類的連結上，整塊就閃一下（Ann 2026-12-14「滑文章會閃」）
  let wait = 0, x0 = 0, y0 = 0;
  const press = () => {
    wait = 0;
    if (!cur) return;
    t0 = performance.now();
    down?.cancel();
    down = still ? null : cur.animate([UP, DOWN], { duration: 40, easing: 'ease-out', fill: 'forwards', composite: 'add' });
  };
  const drop = () => { if (wait) { clearTimeout(wait); wait = 0; cur = null; } };
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const el = target(e); if (!el) return;
    drop();
    cur = el;
    if (e.pointerType === 'mouse') { press(); sound(); return; } // 滑鼠：按下去就沉、就響
    x0 = e.clientX; y0 = e.clientY;
    wait = window.setTimeout(press, 80);
  }, { passive: true, capture: true });
  document.addEventListener('pointermove', (e) => { if (wait && Math.hypot(e.clientX - x0, e.clientY - y0) > 6) drop(); }, { passive: true, capture: true });
  addEventListener('scroll', drop, { passive: true, capture: true });

  // 手機：iPhone 只在 touchend／click 這一刻才准發聲、震動（pointerup 有時不算），所以放開時先記著，touchend 再響
  let pending = false;
  const fire = () => { if (!pending) return; pending = false; sound(); buzz(); };
  document.addEventListener('pointerup', (e) => {
    if (cur && e.pointerType !== 'mouse') pending = true;
    if (wait) { clearTimeout(wait); press(); } // 很快點一下（還沒到 0.08 秒）：照樣按下去再回來
    release();
  }, { capture: true });
  document.addEventListener('touchend', fire, { capture: true });
  document.addEventListener('click', fire, { capture: true }); // 保險：沒有 touchend 的時候
  document.addEventListener('pointercancel', () => { pending = false; }, { capture: true }); // 手指其實是在捲動，不響

  // 點連結換頁：手機上聲音才剛開始就換頁，常常聽不到。等 0.1 秒再換頁，聲音和按下去的樣子都看得到、聽得到
  // （放在最後才處理：別的程式已經接手的點擊，例如首頁預覽，不動）
  let lastTouch = 0;
  document.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') lastTouch = performance.now(); }, { capture: true, passive: true });
  addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (performance.now() - lastTouch > 1500) return; // 只有手機
    const a = target(e); if (!(a instanceof HTMLAnchorElement)) return;
    if (a.target && a.target !== '_self' || a.hasAttribute('download')) return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || (u.pathname === location.pathname && u.hash)) return;
    e.preventDefault();
    setTimeout(() => { location.href = a.href; }, 100);
  });
  for (const t of ['pointercancel', 'dragstart'] as const) document.addEventListener(t, () => { drop(); release(); }, { capture: true });

  // 鍵盤（Enter／空白鍵）按按鈕也響一聲
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && target(e)) sound();
  });
}
