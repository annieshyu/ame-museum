// 書櫃：排書、篩選、抽書、轉四面（版面和樣子在 components/Bookshelf.astro）
type Book = { id: number; title: string; sub: string; author: string; translator: string; publisher: string; status: string; color: string; ink: string; ratio: number; height: number; width: number; ltr?: boolean; cover?: boolean; coverFrom?: string; back?: boolean; cut?: number[]; ribbon?: boolean; review: string; featured?: boolean;
  H: number; T: number }; // ratio＝書背寬÷高；height、width＝封面的公分；cut＝去背的書（圖比書背寬）；H、T＝畫面上的高和書背寬
type Path = { mid: number; ey: number; H: number; T: number; W: number; cx: number; by: number; pose: (x: number) => string; eye: string[]; frames: (a: number) => Keyframe[] };
const PARTS = ['crown', ...['first', 'panel', 'board'].flatMap((t) => ['L', 'M', 'R'].map((c) => t + c))];
const VIEW = ['Front', 'Spine', 'Back', 'Pages'];
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const phone = () => innerWidth < 834 && innerHeight > 500; // 跟全站同一條線（iPhone 直拿）
const px = (v: number) => v.toFixed(2) + 'px';

// 立體的木球：每一點算出對到木紋的哪裡，加上光；轉幾度就畫幾度
function ballOf(ctx: CanvasRenderingContext2D, src: string) {
  const N = 256, W = 1024, H = 512, cv = ctx.canvas, im = new Image(), out = ctx.createImageData(N, N), lon = new Float32Array(N * N), row = new Int32Array(N * N), lit = new Float32Array(N * N), spec = new Float32Array(N * N);
  cv.width = cv.height = N; let tex: Uint8ClampedArray | null = null, last = 0;
  const tilt = 0.42, R = N / 2 - 1, ct = Math.cos(tilt), st = Math.sin(tilt), l = [-0.46, 0.66, 0.6], h = [-0.26, 0.38, 0.89];
  for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) {
    const x = (k + 0.5 - N / 2) / R, y = (N / 2 - j - 0.5) / R, r = Math.hypot(x, y); out.data[i * 4 + 3] = 255 * Math.max(0, Math.min(1, (1 - r) * R + 0.5));
    const z = Math.sqrt(Math.max(0, 1 - r * r)), Y = y * ct + z * st, Z = z * ct - y * st; // 往前傾一點，看得到球頂
    lon[i] = (Math.atan2(x, Z) / (2 * Math.PI)) * W + W * 4; row[i] = Math.min(H - 1, Math.floor((Math.acos(Math.max(-1, Math.min(1, Y))) / Math.PI) * H)) * W;
    const d = Math.max(0, x * l[0] + y * l[1] + z * l[2]), s = Math.max(0, x * h[0] + y * h[1] + z * h[2]);
    lit[i] = 0.2 + 1.12 * d + 0.16 * Math.max(0, x * 0.7 - y * 0.6) * (1 - z); spec[i] = 150 * s ** 90 + 34 * s ** 12 + 46 * (1 - z) ** 4 * Math.max(0, y * 0.5 - x * 0.3 + 0.35);
  }
  function draw(deg: number) {
    last = deg; if (!tex) return; const o = out.data, off = (deg / 360) * W;
    for (let i = 0, n = N * N; i < n; i++) { if (!o[i * 4 + 3]) continue; const u = (((lon[i] - off) % W) + W) % W, a = u | 0, f = u - a, p = (row[i] + a) * 4, t = (row[i] + ((a + 1) % W)) * 4; for (let c = 0; c < 3; c++) o[i * 4 + c] = (tex[p + c] * (1 - f) + tex[t + c] * f) * lit[i] + spec[i] * (c === 2 ? 0.86 : 1); }
    ctx.putImageData(out, 0, 0);
  }
  im.onload = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!; g.drawImage(im, 0, 0, W, H); tex = g.getImageData(0, 0, W, H).data; draw(last); };
  if (innerWidth > 833) im.src = src;
  return { draw };
}

export function initBookshelf() {
  const root = document.querySelector<HTMLElement>('[data-bks]'), view = document.querySelector<HTMLElement>('[data-bkv]');
  if (!root || !view) return;
  const B: Book[] = JSON.parse(root.querySelector('[data-books]')!.textContent!), base = root.dataset.base!, home = root.classList.contains('home');
  document.body.append(view); // 放到最外層，才蓋得住頁首
  const wall = root.querySelector<HTMLElement>('.bks-wall')!, bar = root.querySelector<HTMLElement>('.bks-filter');
  const q = (c: string) => view.querySelector<HTMLElement>(c)!, stage = q('.stage'), info = q('.info'), shut = q('.x'), veil = q('.veil');
  const nav = document.querySelector<HTMLElement>('.nav'), still = matchMedia('(prefers-reduced-motion: reduce)');
  const img = (dir: string, b: Book, more = '') => `${base}${dir}/${b.id}${more}.webp`;

  // ---- 書架 ----
  const spine = (b: Book, full = false) => `<div class="bk-sp face${b.cut ? ' cut' : ''}"><img src="${img('spines', b)}" alt="" draggable="false"${b.cut ? ` style="margin-left:${-b.cut[0] * 100}%;width:${b.cut[1] * 100}%"` : ''}>${b.cut && full ? `<img class="full" src="${img('spines', b, 'b')}" alt="" draggable="false" style="left:${-b.cut[2] * 100}%;width:${b.cut[3] * 100}%">` : ''}${full ? '<i class="sh"></i>' : ''}</div>`;
  const FIT: Record<string, (b: Book) => boolean> = { all: () => true, featured: (b) => !!b.featured, read: (b) => b.status === 'read', unread: (b) => b.status !== 'read' };
  let filter = 'all';
  const dim = () => wall.querySelectorAll<HTMLElement>('.spine, .cast').forEach((e) => e.classList.toggle('off', !FIT[filter](B[+e.dataset.i!])));
  // 從左木柱排到右木柱，一排滿了接下一排
  function shelves(k = 1): void {
    const unit = (innerWidth < 834 ? 11.4 : 17.5) * k, s = unit * 50, W = root!.clientWidth, kind = W < 1000 ? 'ip' : 'mac', pw = kind === 'ip' ? 22 : Math.round(0.08 * s), pad = phone() ? 8 : 14, room = W - pw * 2 - (phone() ? 18 : 30);
    let rows: Book[][] = [[]], w = 0;
    for (const b of B) {
      b.H = Math.round(b.height * unit); b.T = Math.round(b.ratio * b.H);
      if (w + b.T + 2 > room) { rows.push([]); w = 0; }
      rows.at(-1)!.push(b); w += b.T + 2;
    }
    const bd = Math.round(0.03 * s), ch = Math.round(0.3 * s * 0.66), crown = Math.round(0.178 * s * 0.66), head = phone() ? 40 : 58;
    const high = (r: Book[]) => Math.max(...r.map((b) => b.H)) + head + bd;
    const fill = home ? root!.clientHeight : innerHeight - (nav?.offsetHeight ?? 49) - (bar?.offsetHeight ?? 0); // 首頁：剛好這一區的高；自己一頁：至少到畫面底
    let extra = 0;
    if (home && k > 0.3 && crown + high(rows[0]) > fill) return shelves(k * 0.96); // 很矮的畫面（iPhone 橫拿）：縮小到一層放得下
    if (home) { // 放得下幾層就放幾層，多的高度平均分給每一層
      let y = crown, n = 0; while (n < rows.length && (n === 0 || y + high(rows[n]) <= fill)) y += high(rows[n++]);
      if (k >= 1 && k < 1.25 && n === 1 && fill - y > 70) return shelves(k * 1.03); // 只放得下一層又還很空：書放大一點，把高度用滿
      rows = rows.slice(0, n); extra = Math.max(0, (fill - y) / n);
    }
    let y = crown, cast = '', out = '', bg = `<div class="crown" style="height:${crown}px"></div>`;
    rows.forEach((r, i) => {
      const h = high(r) + extra, floor = y + h - bd; let x = pw + pad;
      bg += `<div class="row${i ? '' : ' first'}" style="top:${px(y)};height:${px(h)}"></div>`; y += h;
      for (const b of r) {
        const at = B.indexOf(b), pos = `left:${px(x)};top:${px(floor - b.H)};width:${b.T}px;height:${b.H}px`; x += b.T + 1.5;
        if (!b.cut) cast += `<i class="cast" data-i="${at}" style="${pos}"></i>`;
        out += `<button class="spine" data-i="${at}" aria-label="${esc(`${b.title} ${b.sub}`.trim())}" style="${pos};--h:${b.H}px;--c:${b.color};--k:${b.ink}">${spine(b)}${b.ribbon ? `<img class="rib" src="${img('ribs', b)}" alt="" draggable="false">` : ''}</button>`;
      }
    });
    const tall = Math.max(...B.map((b) => b.H)) + head + bd;
    if (!home) for (; y < fill; y += tall) bg += `<div class="row" style="top:${px(y)};height:${tall}px"></div>`; // 書還沒排滿畫面時，往下補空的層架
    wall.style.cssText = `height:${px(y)};--s:${s};--bd:${bd}px;--ch:${ch}px;--pw:${pw}px;` + PARTS.map((t) => `--${t}:url(${base}wall/${kind}-${t}.webp)`).join(';');
    wall.innerHTML = bg + cast + out; dim();
    near?.disconnect(); near = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { preload(B[+(e.target as HTMLElement).dataset.i!]); near!.unobserve(e.target); } }), { rootMargin: '30% 0px' });
    wall.querySelectorAll('.spine').forEach((e) => near!.observe(e));
  }
  // 封面、封底：捲到附近的書先載好，抽出來背面才會對、也不會閃
  let near: IntersectionObserver | null = null; const got = new Set<string>();
  const load = (u: string) => { if (got.has(u)) return; got.add(u); const i = new Image(); i.decoding = 'async'; i.fetchPriority = 'low'; i.src = u; };
  function preload(b: Book) { if (b.cover) load(img('covers', b)); if (b.back) load(img('backs', b)); if (b.cut) load(img('spines', b, 'b')); }

  bar?.addEventListener('click', (e) => {
    const f = (e.target as HTMLElement).closest('button')?.dataset.f; if (!f) return; filter = f;
    bar.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.f === f))); dim();
  });
  const stick = () => { if (!bar) return; const h = nav?.offsetHeight ?? 49; root.style.setProperty('--bks-top', h + 'px'); };
  stick();
  // 首頁：捲到書櫃那一區，頁首換成書櫃的配色
  if (home) new IntersectionObserver((es) => document.documentElement.classList.toggle('shelf-lit', es.at(-1)!.isIntersecting), { rootMargin: '-49% 0px -50% 0px' }).observe(root.closest('.section')!);

  // ---- 抽出來 ----
  let open: { b: Book; el: HTMLElement; p: Path; th: number } | null = null, busy = false, anims: Animation[] = [], wait = false, closing = false; // wait＝還在抽出來時就按了關，抽完馬上放回去
  let raf = 0, drag: { x: number; th: number; id: number; v: number; lx: number; t: number } | null = null;
  const box = () => stage.querySelector<HTMLElement>('.box')!;
  const shades = () => [...box().querySelectorAll<HTMLElement>('.sh')];
  function text(b: Book) {
    const row = (k: string, v: string) => (v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : '');
    return `<div>${b.back ? `<div class="turn" role="group" aria-label="Turn the book">${VIEW.map((v, n) => `<button data-v="${n}" aria-pressed="${!n}">${v}</button>`).join('')}</div>` : ''}${b.status ? `<p class="lab">${esc(b.status)}</p>` : ''}<h2>${esc(b.title)}</h2>${b.sub ? `<p class="by">${esc(b.sub)}</p>` : ''}<dl class="meta">${row('Author', b.author)}${row('Translator', b.translator)}${row('Publisher', b.publisher)}</dl>${b.review ? `<div class="rev">${esc(b.review)}</div>` : ''}${b.coverFrom ? `<p class="src">Cover: ${esc(b.coverFrom)}</p>` : ''}</div>`;
  }
  const tf = (x: number, y: number, z: number, s: number, rx: number, ry: number) => `translate3d(${x}px,${y}px,${z}px) scale(${s}) rotateX(${rx}deg) rotateY(${ry}deg)`;
  const front = (b: Book) => (b.ltr ? -68 : 68); // 看封面的角度；書背 0，封底是反方向
  const views = (b: Book) => [front(b), 0, -front(b), 180];
  const near360 = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180; // 差幾度：走近的那一邊
  // 立體球（只有電腦版）：左右拖＝書跟著轉；點左半邊、右半邊＝轉到隔壁那一面
  const orb = q('.orb'), ink = orb.querySelector('canvas')!.getContext('2d')!;
  const orbSize = (b: Book, vh: number) => (b.back && innerWidth > 833 && vh > 560 ? Math.round(Math.min(104, vh * 0.115)) : 0);
  const sphere = ballOf(ink, `${base}wall/ball.webp`);
  // 抽出來的過程：書頂先往外倒 → 往前抽離書架 → 邊移動邊轉成封面
  function path(b: Book, el: HTMLElement): Path {
    const o = view!.getBoundingClientRect(), r = el.getBoundingClientRect(), vw = o.width, vh = o.height, ball = orbSize(b, vh), H = (phone() ? vh * 0.36 : Math.min(vh * 0.62, 520, ball ? vh - 49 - 88 - ball : 1e4)) * Math.min(1, (0.8 * b.height) / b.width), s = b.H / H, T = b.T / s, W = (H * b.width) / b.height, a0 = front(b), rad = Math.PI / 180;
    const cx = r.left - o.left + r.width / 2, by = r.top - o.top + r.height;
    const mid = phone() ? vw / 2 : Math.max(vw * 0.3, vw / 2 - 540 + W * 0.62), at = (x: number) => mid + (W * Math.sin(x * rad)) / 2, ey = phone() ? 49 + vh * 0.43 : ball ? 49 + (vh - 49 - H - ball - 40) / 2 + H : vh / 2 + 24 + H / 2;
    orb.style.cssText = ball ? `left:${px(mid - ball / 2)};top:${px(ey + 40)};width:${ball}px;height:${ball}px` : 'display:none';
    const pose = (x: number) => tf(at(x) - cx, ey - by, (W / 2) * (Math.cos(x * rad) - Math.cos(a0 * rad)), 1, 0, x); // 轉軸在書的正中間，跟拿著真的書轉一樣
    return { H, T, W, cx, by, mid, ey, pose, eye: [`${cx}px ${by - r.height / 2}px`, '50% 50%'], frames: (a) => [
      { transform: tf(0, 0, 0, s, 0, 0), offset: 0 },
      { transform: tf(0, 0, 18, s, -11, 0), offset: 0.2, easing: 'cubic-bezier(.4,0,.5,1)' },
      { transform: tf((at(a) - cx) * 0.06, -14, 210, s, -5, Math.sign(a || a0) * 8), offset: 0.46, easing: 'cubic-bezier(.45,0,.2,1)' },
      { transform: pose(a), offset: 1 },
    ] };
  }
  function build(b: Book, el: HTMLElement) {
    const p = path(b, el);
    stage.innerHTML = `<div class="box${b.ltr ? ' L' : ''}${b.back ? ' trio' : ''}${b.cut ? ' bag' : ''}" style="left:${p.cx - p.T / 2}px;top:${p.by - p.H}px;width:${p.T}px;height:${p.H}px;--h:${p.H}px;--c:${b.color};--k:${b.ink}">${spine(b, true)}<div class="face cover" style="width:${p.W}px">${b.cover ? `<img src="${img('covers', b)}" alt="" draggable="false">` : `<p class="ct">${esc(b.title)}<small>${esc(b.sub)}</small></p><p class="ca">${esc(b.author)}</p>`}<i class="sh"></i></div><div class="face back" style="width:${p.W}px">${b.back ? `<img src="${img('backs', b)}" alt="" draggable="false">` : ''}<i class="sh"></i></div><div class="face pages" style="transform:translateZ(${-p.W}px) rotateY(180deg);${b.cut ? 'background:#dcd6c8' : `background-image:url(${base}wall/pages.webp)`}"><i class="sh"></i></div><div class="face top" style="height:${p.W}px"></div></div>`;
    stage.insertAdjacentHTML('beforeend', b.back ? `<div class="grab" style="left:${p.mid - p.W * 0.62}px;top:${p.ey - p.H}px;width:${p.W * 1.24}px;height:${p.H}px"></div>` : ''); // 書轉到很窄的那一面時，旁邊也拖得到
    return p;
  }
  // 三個面的明暗：正對著是 0，越側面越暗（順序：書背、封面、封底、書口）
  const shade = (b: Book, x: number) => { const d = (v: number) => 0.5 * (1 - Math.max(0, v)) ** 1.3, k = b.ltr ? -1 : 1, r = (x * Math.PI) / 180; return [d(Math.cos(r)), d(k * Math.sin(r)), d(-k * Math.sin(r)), d(-Math.cos(r))]; };
  const light = (b: Book, x: number, out: boolean, o: KeyframeAnimationOptions) => shades().map((e, i) => { const s = shade(b, x)[i], z = shade(b, 0)[i]; return e.animate([{ opacity: out ? z : s }, { opacity: out ? s : z }], { fill: 'both', easing: 'ease-in-out', ...o }); });
  // 先把這本的三面都準備好再抽，途中才不會閃出別的顏色（最多等 0.6 秒）
  const ready = () => Promise.race([Promise.all([...box().querySelectorAll('img')].map((i) => i.decode().catch(() => 0))), new Promise((f) => setTimeout(f, 600))]);
  const fade = (e: HTMLElement, from: number, to: number, o: KeyframeAnimationOptions) => e.animate([{ opacity: from }, { opacity: to }], { fill: 'both', easing: 'ease', ...o });
  // 去背的書：抽出來時換成接縫補滿的側面，放回去再換回來
  const seam = (on: number, o: KeyframeAnimationOptions) => { const f = stage.querySelector<HTMLElement>('.full'); return f ? [f, f.previousElementSibling!].map((e, i) => e.animate([{ opacity: +(on == +!!i) }, { opacity: +(on != +!!i) }], { fill: 'both', easing: i ? 'steps(1,end)' : 'ease', ...o })) : []; };
  // 看書的角度：一開始正對書背（旁邊的書才不會被封面蓋到），再慢慢移到畫面中間
  const eye = (a: string, b: string, o: KeyframeAnimationOptions) => stage.animate([{ perspectiveOrigin: a }, { perspectiveOrigin: b }], { fill: 'both', easing: 'ease-in-out', ...o });
  const clear = () => { anims.forEach((a) => a.cancel()); anims = []; };
  const cast = (b: Book, on: boolean) => { const c = wall.querySelector<HTMLElement>(`.cast[data-i="${B.indexOf(b)}"]`); if (c) c.style.opacity = on ? '' : '0'; }; // 書抽走，影子也跟著走
  const rest = () => [...document.querySelectorAll<HTMLElement>('body > .nav, body > main, body > .footer')]; // 書打開時，後面的頁面不能點
  function lock(on: boolean) { document.documentElement.style.overflow = on ? 'hidden' : ''; rest().forEach((e) => (e.inert = on)); dispatchEvent(new Event(on ? 'ame:lock' : 'ame:unlock')); }
  async function pull(el: HTMLElement) {
    if (busy || open) return; busy = true;
    const b = B[+el.dataset.i!]; preload(b); el.style.transition = 'none'; el.style.transform = 'none';
    const p = build(b, el), mine = (open = { b, el, p, th: front(b) }); info.innerHTML = text(b); info.scrollTop = 0;
    await ready(); if (open !== mine) return;
    view!.classList.add('open'); el.classList.add('out'); cast(b, false); lock(true);
    const D = still.matches ? 1 : 1250;
    anims = [box().animate(p.frames(front(b)), { duration: D, fill: 'both' }), eye(p.eye[0], p.eye[1], { duration: D * 0.6, delay: D * 0.4 }), fade(veil, 0, 1, { duration: D * 0.5, delay: D * 0.34 }), fade(info, 0, 1, { duration: D * 0.4, delay: D * 0.76 }), fade(shut, 0, 1, { duration: D * 0.4, delay: D * 0.76 }), fade(orb, 0, 1, { duration: D * 0.4, delay: D * 0.76 }), ...seam(1, { duration: D * 0.25, delay: D * 0.3 }), ...light(b, front(b), true, { duration: D * 0.5, delay: D * 0.46 })];
    try { await Promise.all(anims.map((a) => a.finished)); } catch { return; } // 途中換了畫面大小＝取消
    busy = false; if (wait) return putBack();
    if (b.back) { turn(mine.th); anims.shift()!.cancel(); anims = anims.filter((a) => { const sh = ((a.effect as KeyframeEffect).target as Element).matches('.sh'); if (sh) a.cancel(); return !sh; }); }
    shut.focus({ preventScroll: true });
  }
  // 三面都有照片的書：左右拖，或按 Front／Spine／Back／Pages，轉著看
  function turn(x: number) {
    open!.th = x; box().style.transform = open!.p.pose(x); sphere.draw(x); orb.setAttribute('aria-valuenow', String(Math.round(near360(x))));
    const s = shade(open!.b, x); shades().forEach((e, i) => (e.style.opacity = String(s[i])));
    const v = views(open!.b), n = v.indexOf(v.reduce((a, c) => (Math.abs(near360(c - x)) < Math.abs(near360(a - x)) ? c : a)));
    info.querySelectorAll('.turn button').forEach((e, i) => e.setAttribute('aria-pressed', String(i === n)));
  }
  function turnTo(n: number) {
    if (busy || !open) return; cancelAnimationFrame(raf);
    const from = open.th, to = from + near360(views(open.b)[n] - from), D = still.matches ? 1 : 420 + Math.abs(to - from) * 6, t0 = performance.now();
    const f = (t: number) => { const k = Math.min(1, Math.max(0, (t - t0) / D)); turn(from + ((to - from) * (1 - Math.cos(Math.PI * k))) / 2); if (k < 1) raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f);
  }
  // 放手後順著力道再滑一段，停在哪就在哪
  function glide(v: number) {
    cancelAnimationFrame(raf); if (still.matches) return; let t0 = performance.now();
    const f = (t: number) => { const dt = Math.min(40, Math.max(0, t - t0)); t0 = t; v *= Math.exp(-dt / 260); turn(open!.th + v * dt); if (Math.abs(v) > 0.004) raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f);
  }
  stage.onpointerdown = (e) => { if (busy || !open?.b.back) return; cancelAnimationFrame(raf); drag = { x: e.clientX, th: open.th, id: e.pointerId, v: 0, lx: e.clientX, t: performance.now() }; stage.setPointerCapture(e.pointerId); };
  stage.onpointermove = (e) => { if (!drag || e.pointerId !== drag.id) return; const n = performance.now(), dt = Math.max(4, n - drag.t); drag.v = 0.6 * drag.v + (0.4 * (e.clientX - drag.lx)) / dt; drag.t = n; drag.lx = e.clientX; turn(drag.th + (e.clientX - drag.x) * (phone() ? 0.42 : 0.3)); }; // 可以一直轉，繞一圈 360 度
  stage.onpointerup = stage.onpointercancel = (e) => { if (!drag || e.pointerId !== drag.id) return; const v = performance.now() - drag.t > 90 ? 0 : Math.max(-0.5, Math.min(0.5, drag.v * (phone() ? 0.42 : 0.3))); drag = null; glide(v); };
  let roll: { x: number; x0: number; th: number; v: number; t: number; moved: boolean } | null = null;
  const step = (d: number) => { const at = views(open!.b), to = at.map((a) => ({ a, g: near360(a - open!.th) * d })).filter((o) => o.g > 8).sort((a, b) => a.g - b.g)[0]; turnTo(at.indexOf(to ? to.a : at[0])); };
  orb.onpointerdown = (e) => { if (busy || !open) return; cancelAnimationFrame(raf); orb.setPointerCapture(e.pointerId); roll = { x: e.clientX, x0: e.clientX, th: open.th, v: 0, t: performance.now(), moved: false }; };
  orb.onpointermove = (e) => { if (!roll) return; const n = performance.now(), k = 360 / (Math.PI * orb.clientWidth); if (Math.abs(e.clientX - roll.x0) > 4) roll.moved = true; if (!roll.moved) return; roll.v = 0.6 * roll.v + (0.4 * (e.clientX - roll.x) * k) / Math.max(4, n - roll.t); roll.x = e.clientX; roll.t = n; turn(roll.th + (e.clientX - roll.x0) * k); };
  orb.onpointerup = (e) => { if (!roll) return; const r = roll, o = orb.getBoundingClientRect(); roll = null; if (r.moved) glide(performance.now() - r.t > 90 ? 0 : Math.max(-0.7, Math.min(0.7, r.v))); else step(e.clientX < o.left + o.width / 2 ? -1 : 1); };
  orb.onpointercancel = () => (roll = null);
  orb.onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d && open && !busy) { e.preventDefault(); step(d); } };
  info.onclick = (e) => { const n = (e.target as HTMLElement).dataset.v; if (n) turnTo(+n); };
  function reset(b: Book) { view!.classList.remove('open'); clear(); stage.innerHTML = ''; lock(false); cast(b, true); open = null; busy = closing = wait = false; }
  async function putBack() {
    if (busy || !open) { wait = !!open && !closing; return; }
    busy = closing = true; wait = false; const { b, el, p } = open, th = near360(open.th); cancelAnimationFrame(raf); drag = null; clear();
    const D = still.matches ? 1 : 1000, n = p.frames(th).map((f) => ({ transform: f.transform, offset: 1 - (f.offset as number), easing: 'cubic-bezier(.4,0,.3,1)' })).reverse();
    anims = [box().animate(n, { duration: D, fill: 'both' }), eye(p.eye[1], p.eye[0], { duration: D * 0.6 }), fade(info, 1, 0, { duration: D * 0.2 }), fade(shut, 1, 0, { duration: D * 0.2 }), fade(orb, 1, 0, { duration: D * 0.2 }), fade(veil, 1, 0, { duration: D * 0.5, delay: D * 0.15 }), ...seam(0, { duration: D * 0.25, delay: D * 0.5 }), ...light(b, th, false, { duration: D * 0.5 })];
    try { await Promise.all(anims.map((a) => a.finished)); } catch { return; }
    el.classList.remove('out'); reset(b); el.focus({ preventScroll: true });
    requestAnimationFrame(() => { el.style.transition = ''; el.style.transform = ''; });
  }
  wall.onclick = (e) => { const el = (e.target as HTMLElement).closest<HTMLElement>('.spine'); if (el && !el.classList.contains('off')) pull(el); };
  shut.onclick = veil.onclick = putBack;
  addEventListener('keydown', (e) => { if (e.key === 'Escape') putBack(); });

  // 寬度變了（轉向、拉視窗、打開 Studio 側欄）才重排；書打開時捲軸消失的那幾 px 不算
  let lastW = 0, lastH = 0;
  const fit = () => {
    const w = root.clientWidth, h = home ? root.clientHeight : 0; if (!w || (w === lastW && h === lastH) || (open && Math.abs(w - lastW) < 24 && h === lastH)) return;
    lastW = w; lastH = h; if (open) reset(open.b); stick(); shelves();
  };
  new ResizeObserver(fit).observe(root); fit();
}
