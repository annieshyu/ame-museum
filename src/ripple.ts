// 點封面、頁首、頁尾的分類：點的地方像水面滴一滴水，再夢幻地換到下一頁
// 封面上：用封面原本的水面（照片透過水面折射，src/water.ts）
// 其他地方：把畫面本身當水面，用同樣的水波算法讓底下的內容跟著水波折射（SVG 位移濾鏡）
// 換頁效果在 global.css 的 dreamy（舊頁慢慢糊開淡出、新頁從霧裡清楚起來）
const KEY = 'ame-dreamy';

// 畫面當水面：在 (x,y) 滴一滴水，讓 targets 裡的元素跟著水波折射、扭動
// 水波的樣子（幾圈越外越淡的波）只算一次，之後只把它一路放大、慢慢變淡：瀏覽器不用一直重新載入圖，馬上就看得到
let ringMap = '';
function ring() {
  if (ringMap) return ringMap;
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d')!, img = ctx.createImageData(S, S), d = img.data;
  // 水面的高低：從中心往外三圈波，越外面越淡、最外圈收到 0
  const h = (r: number) => (r >= 1 ? 0 : Math.sin(r * Math.PI * 7) * Math.pow(r, 0.6) * Math.pow(1 - r, 1.6));
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = (i + 0.5) / S * 2 - 1, y = (j + 0.5) / S * 2 - 1, r = Math.hypot(x, y), e = 1.5 / S;
    const gx = (h(Math.hypot(x + e, y)) - h(Math.hypot(x - e, y))) / (2 * e), gy = (h(Math.hypot(x, y + e)) - h(Math.hypot(x, y - e))) / (2 * e);
    const k = (j * S + i) * 4, m = r >= 1 ? 0 : 1;
    d[k] = 128 + Math.max(-127, Math.min(127, gx * 9 * m)); d[k + 1] = 128 + Math.max(-127, Math.min(127, gy * 9 * m)); d[k + 2] = 128; d[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return (ringMap = cv.toDataURL());
}
function pageWater(x: number, y: number, targets: HTMLElement[]) {
  if (!targets.length) return;
  const NS = 'http://www.w3.org/2000/svg', url = ring();
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.style.position = 'absolute';
  const parts = targets.map((el, n) => {
    const f = document.createElementNS(NS, 'filter');
    f.id = 'ame-water-' + n;
    for (const [k, v] of [['filterUnits', 'userSpaceOnUse'], ['primitiveUnits', 'userSpaceOnUse'], ['color-interpolation-filters', 'sRGB']]) f.setAttribute(k, v);
    // 水波圖以外的地方是「不動」（128 灰），所以先鋪一層灰再疊水波
    const fl = document.createElementNS(NS, 'feFlood'); fl.setAttribute('flood-color', 'rgb(128,128,128)'); fl.setAttribute('result', 'g');
    const im = document.createElementNS(NS, 'feImage'); im.setAttribute('preserveAspectRatio', 'none'); im.setAttribute('href', url); im.setAttribute('result', 'w');
    const mg = document.createElementNS(NS, 'feMerge'); mg.setAttribute('result', 'm');
    for (const i of ['g', 'w']) { const n2 = document.createElementNS(NS, 'feMergeNode'); n2.setAttribute('in', i); mg.append(n2); }
    const dm = document.createElementNS(NS, 'feDisplacementMap');
    dm.setAttribute('in', 'SourceGraphic'); dm.setAttribute('in2', 'm'); dm.setAttribute('xChannelSelector', 'R'); dm.setAttribute('yChannelSelector', 'G');
    f.append(fl, im, mg, dm); svg.append(f);
    const r = el.getBoundingClientRect();
    for (const [k, v] of [['x', -r.left], ['y', -r.top], ['width', innerWidth], ['height', innerHeight]] as const) f.setAttribute(k, String(v));
    el.style.filter = `url(#${f.id})`;
    return { el, im, dm, ox: x - r.left, oy: y - r.top };
  });
  document.body.append(svg);
  const T = 1500, t0 = performance.now(), far = Math.hypot(innerWidth, innerHeight) * 0.55;
  const frame = (now: number) => {
    const p = Math.min(1, (now - t0) / T), e = 1 - Math.pow(1 - p, 2.2); // 一開始散得快，越外面越慢
    const R = 30 + far * e, k = 110 * Math.pow(1 - p, 1.5);                 // 越散越淡
    for (const { im, dm, ox, oy } of parts) {
      im.setAttribute('x', String(ox - R)); im.setAttribute('y', String(oy - R));
      im.setAttribute('width', String(R * 2)); im.setAttribute('height', String(R * 2));
      dm.setAttribute('scale', String(k));
    }
    if (p < 1) requestAnimationFrame(frame);
    else { for (const { el } of parts) el.style.filter = ''; svg.remove(); }
  };
  requestAnimationFrame(frame);
}

export function initRipple() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // 水波圖先準備好（點的時候馬上就有）
  const warm = () => { const im = new Image(); im.src = ring(); };
  ('requestIdleCallback' in window ? requestIdleCallback : setTimeout)(warm as any);
  const sel = '.cover-nav a, .nav .links > li > a, .footer-links > li > a';
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>(sel);
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 || a.closest('.ed-editing')) return;
    if (reduce) return;
    e.preventDefault();
    const b = a.getBoundingClientRect();
    const x = e.clientX || b.left + b.width / 2, y = e.clientY || b.top + b.height / 2;
    const hero = a.closest<HTMLElement>('.hero') ?? null;
    const w = (hero as any)?._water;
    if (!(w && w.splash(x, y))) {
      // 不在封面上：頁面內容（不含頁首）當水面
      const t = [...document.querySelectorAll<HTMLElement>('main, .footer')].filter((el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
      pageWater(x, y, t);
    }
    sessionStorage.setItem(KEY, '1');
    setTimeout(() => { location.href = a.href; }, 900); // 先讓水波散開一下再換頁
  });
  // 舊的那頁：換頁時加上 dreamy
  addEventListener('pageswap', (e: any) => { if (sessionStorage.getItem(KEY) && e.viewTransition) e.viewTransition.types.add('dreamy'); });
  // 新的那頁：從霧裡清楚起來
  addEventListener('pagereveal', (e: any) => { if (sessionStorage.getItem(KEY)) { sessionStorage.removeItem(KEY); e.viewTransition?.types.add('dreamy'); } });
}
