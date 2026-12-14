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

// 聲音：第一次碰畫面才下載、準備好（之後每次按都不用等）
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
  if (!ac || !buf) return;
  ac.resume();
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

  document.addEventListener('pointerdown', (e) => {
    prepSound();
    if (e.button !== 0) return;
    const el = target(e); if (!el) return;
    cur = el; t0 = performance.now();
    down?.cancel();
    down = still ? null : el.animate([UP, DOWN], { duration: 40, easing: 'ease-out', fill: 'forwards', composite: 'add' });
    if (e.pointerType === 'mouse') sound(); // 滑鼠：按下去就響
  }, { passive: true, capture: true });

  document.addEventListener('pointerup', (e) => {
    if (cur && e.pointerType !== 'mouse') { sound(); buzz(); } // 手機：放開那一下瀏覽器才准發聲、震動
    release();
  }, { capture: true });
  for (const t of ['pointercancel', 'dragstart'] as const) document.addEventListener(t, release, { capture: true });

  // 鍵盤（Enter／空白鍵）按按鈕也響一聲
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && target(e)) { prepSound(); sound(); }
  });
}
