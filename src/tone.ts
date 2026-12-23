// 有自己底色的區塊（class：psec toned，底色 --aa-bg）：往下捲進這一區時，整個畫面的底色慢慢混成它的顏色
//   --p 0→1＝這一區進來多少；停好時就是它的顏色，往回捲就慢慢變回去。上一區也有底色時，從上一區的顏色接著變
//   Studio 改底色後發出 ame:tone，這裡重新算一次
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;
const all = [...document.querySelectorAll<HTMLElement>('.psec')];
const shown = (e: Element) => (e as HTMLElement).offsetHeight > 0;
const ease = (p: number) => { p = Math.min(1, Math.max(0, p)); if (reduce) p = p > 0.5 ? 1 : 0; return p * p * (3 - 2 * p); }; // 頭尾放慢，中間順順過去
// 冷色（藍）→ 暖色（米、杏）：中間走淡紫、像天亮（Ann 定的 All articles）；其他顏色直接混
const rgb = (c: string) => { const x = parseInt(c.trim().replace('#', '').slice(0, 6), 16) || 0; return [x >> 16, x & 255]; };
const dawn = (from: string, to: string) => { const [r0, b0] = rgb(from), [r1, b1] = rgb(to); return b0 >= r0 && r1 > b1; };
type Tone = { el: HTMLElement; bg: string; from: string; free: boolean }; // free＝下一區沒有底色，離開時要慢慢變回來
let site = ''; // 全站底色：選了跟它一樣的顏色＝跟沒選一樣
let tones: Tone[] = [], last = '', lastTo: Tone | null = null;

function read() {
  const c = getComputedStyle(root), base = { bg: c.getPropertyValue('--bg'), text: c.getPropertyValue('--text'), muted: c.getPropertyValue('--muted') };
  tones = []; site = base.bg.trim().toLowerCase();
  let prev: { bg: string; text: string; muted: string } = base;
  const row = [...document.querySelectorAll<HTMLElement>('.sections > .section')].filter(shown);
  for (const [i, el] of row.entries()) {
    if (!el.classList.contains('toned') || !all.includes(el)) { prev = base; continue; }
    const s = getComputedStyle(el), own = { bg: s.getPropertyValue('--aa-bg').trim(), text: s.getPropertyValue('--aa-text').trim(), muted: s.getPropertyValue('--aa-muted').trim() };
    // 顏色從上一區的開始混
    el.style.setProperty('--t0', prev.text); el.style.setProperty('--m0', prev.muted); el.style.setProperty('--b0', prev.bg);
    const next = row[i + 1];
    tones.push({ el, bg: own.bg, from: prev.bg, free: !!next && !next.classList.contains('toned') });
    prev = own;
  }
  last = ''; lastTo = null;
  paint();
}

let raf = 0;
function paint() {
  let to: Tone | null = null, at = 0;
  const ps = tones.map((t) => {
    const r = t.el.getBoundingClientRect(), H = innerHeight;
    const p = r.top > 0 ? ease(1 - r.top / H) : t.free ? ease(r.bottom / H) : r.bottom > H * 0.2 ? 1 : 0;
    if (p > 0.001) { to = t; at = p; }
    return p.toFixed(3);
  });
  const key = ps.join();
  if (key === last) return; // 沒變就不寫（停好時捲動完全不重算樣式）
  last = key;
  tones.forEach((t, i) => t.el.style.setProperty('--p', ps[i]));
  const now = to as Tone | null;
  if (now && now !== lastTo) {
    root.classList.toggle('aa-lab', !dawn(now.from, now.bg)); root.style.setProperty('--aa-from', now.from); root.style.setProperty('--aa-to', now.bg); lastTo = now;
  }
  // 寫在 body 上（不是 html）：寫在 html 上每一格都要重算整頁每個元素的樣式，捲動會卡
  document.body.style.setProperty('--aa-p', at.toFixed(3));
  // 從有底色的一區接到下一區：一開始（at 接近 0）也要亮著，不然會閃一下深藍
  root.classList.toggle('aa-lit', !!now && ((at > 0.01 && now.bg.toLowerCase() !== site) || now.from.trim().toLowerCase() !== site)); // 頁首維持實心海軍藍
}
if (all.length) {
  read();
  addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); }, { passive: true });
  addEventListener('resize', () => { last = ''; paint(); });
  addEventListener('ame:theme', read); addEventListener('ame:tone', read);
}
