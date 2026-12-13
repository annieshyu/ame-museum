// ===== 首頁封面：像水面一樣被撥動 =====
// 像 jQuery Ripples：平常水面上偶爾落下一滴水（idle＝多常、多大），滑鼠滑過留下水波；點一下＝一圈水波；按住拖（手指先按 0.25 秒）＝劃過水面
// 水面大小＝封面照片那一塊（一區一畫面時封面比照片長，下面那段是底色）
// 照片本身不會被改：每一格畫面都是「原本的照片透過水面看過去」
// 設定（封面 data-*）：water 開關、idle 平常的微波 %（0＝完全靜止）、ripple 波紋大小 %、calm 平靜下來的速度 %
// 名稱沉在水裡（封面 .name-water）：把封面大標題的字畫進水面，跟照片一起被水波折射，平常也跟著水流輕輕晃

const VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const FS = `precision mediump float;varying vec2 v;uniform sampler2D img,ht,nm;uniform vec2 px,fit;uniform float t,amb,na;
void main(){
  vec2 uv=vec2(v.x,1.-v.y);
  /* 水面的斜度：隔兩格取樣、再乘回原本的大小（比較平滑，字的邊不會一格一格的） */
  float l=texture2D(ht,uv-vec2(px.x*2.,0.)).r,r=texture2D(ht,uv+vec2(px.x*2.,0.)).r;
  float u=texture2D(ht,uv-vec2(0.,px.y*2.)).r,d=texture2D(ht,uv+vec2(0.,px.y*2.)).r;
  vec2 g=vec2(r-l,d-u)*.2;
  /* 平常的微波：幾道很慢、很淺的波疊在一起 */
  /* 沒碰的時候水也一直靜靜地起伏：幾道很長、很慢的波（很平滑，不會出現線條） */
  vec2 sw=vec2(sin(uv.y*4.+t*.45)+sin(uv.x*2.3-t*.31),sin(uv.x*3.6+t*.38)+sin(uv.y*2.1-t*.27))*.0035*(.4+amb);
  vec3 c=texture2D(img,clamp((uv-.5)*fit+.5+g*.3+sw,0.,1.)).rgb;  /* 透過水面輕輕折射 */
  /* 水底的名稱：跟照片一樣被水波折射，再加一點很慢的水流晃動 */
  if(na>0.){
    vec2 flow=vec2(sin(uv.y*16.+t*.9)*.002+sin(uv.y*7.-t*.5)*.0015,sin(uv.x*9.+t*.7)*.003);
    float a=texture2D(nm,uv+g*.3+flow+sw*1.6).a;
    /* 水底的顏色：帶著周圍的水色、偏暖，上面有慢慢游動的水光 */
    vec3 nc=mix(c,vec3(.96,.74,.62),.7); // 照樣式三：暖杏色、斜體
    float caus=.9+.1*sin(uv.x*14.+sin(uv.y*11.+t*.8)*1.5+t*.6);
    c=mix(c,nc*caus,a*na);
  }
  vec3 n=normalize(vec3(-g*3.,1.));
  float spec=min(.07,pow(max(0.,dot(g*24.,normalize(vec2(-.6,1.)))),2.)*.15); /* 水波斜面上的反光（跟 jQuery Ripples 同一種算法；平的地方完全不加，只加亮） */
  float shade=(dot(n,normalize(vec3(.3,.4,1.)))-.985)*.08; /* 波的暗面：只淡淡一點，不會出現深色的線 */
  gl_FragColor=vec4(c+spec+shade,1.);
}`;

export function initWater(hero: HTMLElement) {
  const cv = hero.querySelector<HTMLCanvasElement>('.hero-water');
  const img = hero.querySelector<HTMLImageElement>('.hero-img');
  if (!cv || !img) return;
  const on = () => hero.hasAttribute('data-water') && !hero.classList.contains('solid');
  const pct = (k: string, d: number) => { const n = Number(hero.dataset[k]); return Number.isFinite(n) && hero.dataset[k] !== '' ? n : d; };

  let gl: WebGLRenderingContext | null = null;
  let prog: WebGLProgram | null = null;
  let GW = 0, GH = 0, aspect = 1, iasp = 1;
  let h0 = new Float32Array(0), h1 = new Float32Array(0), hb = new Uint8Array(0);
  let running = false, calm = 0, ready = false, broken = false, active = false, seen = true, flat = false;
  // 水底的名稱：另外一張畫布畫字，當成第三張貼圖
  const title = hero.querySelector<HTMLElement>('h1');
  const nc = document.createElement('canvas');
  const named = () => hero.classList.contains('name-water') && !!title;
  let nameReady = false;
  function drawName() {
    nameReady = false;
    if (!gl || !named()) return;
    nc.width = cv!.width; nc.height = cv!.height;
    const x = nc.getContext('2d')!, d = nc.width / Math.max(1, cv!.clientWidth);
    x.clearRect(0, 0, nc.width, nc.height);
    const cs = getComputedStyle(title!), C = cv!.getBoundingClientRect();
    const rg = document.createRange(); rg.selectNodeContents(title!);
    const r = rg.getBoundingClientRect();
    if (!r.width) return;
    x.font = `italic 800 ${parseFloat(cs.fontSize) * d}px Montserrat, ${cs.fontFamily}`; // 水底的名稱用粗的幾何字（照樣式三）
    x.textBaseline = 'alphabetic';
    const m = x.measureText(title!.textContent!.trim());
    // 越往下越深（像沉在水裡，下半部被水蓋得比較多）
    const top = (r.top - C.top) * d, gr = x.createLinearGradient(0, top, 0, top + r.height * d);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,.55)');
    x.fillStyle = gr;
    x.fillText(title!.textContent!.trim(), (r.left - C.left) * d + (r.width * d - m.width) / 2, (r.top - C.top) * d + m.fontBoundingBoxAscent);
    gl.activeTexture(gl.TEXTURE2);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, nc);
    nameReady = true;
  }
  // 名稱多淡（後台「名稱濃淡」）× 往下捲時慢慢消失（左上角的名稱同時浮現）
  const nameAlpha = () => {
    if (!nameReady || !named()) return 0;
    const o = parseFloat(getComputedStyle(hero).getPropertyValue('--name-o')) || 0.6;
    return o * Math.max(0, 1 - scrollY / 100); // 跟 about 一樣，一開始捲就淡掉
  };
  // 名稱在水裡畫好了：告訴頁面（藏起原本的字、左上角的名稱從看不到開始）
  function syncName() {
    const on2 = ready && named() && on();
    if (on2) drawName(); else nameReady = false;
    if (hero.classList.contains('gl-name') !== (on2 && nameReady)) { hero.classList.toggle('gl-name', on2 && nameReady); dispatchEvent(new Event('resize')); }
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const idle = () => (still.matches ? 0 : pct('idle', 30) / 100);

  // 水面用小格子算（每格記住現在和上一刻的高度）
  function grid() {
    const r = cv!.getBoundingClientRect();
    const d = Math.min(devicePixelRatio || 1, 2);
    cv!.width = Math.round(r.width * d);
    cv!.height = Math.round(r.height * d);
    aspect = r.width / r.height;
    GW = 200; GH = Math.max(60, Math.round(GW / aspect));
    h0 = new Float32Array(GW * GH); h1 = new Float32Array(GW * GH); hb = new Uint8Array(GW * GH * 4); flat = false;
    gl?.viewport(0, 0, cv!.width, cv!.height);
    if (ready) syncName();
  }
  // 第一次碰到封面時才準備（不碰就完全不花資源）
  function setup() {
    if (ready || broken) return ready;
    if (!img!.complete || !img!.naturalWidth) return false;
    gl = cv!.getContext('webgl', { antialias: false, premultipliedAlpha: false });
    if (!gl) { broken = true; return false; }
    const sh = (t: number, src: string) => { const x = gl!.createShader(t)!; gl!.shaderSource(x, src); gl!.compileShader(x); return x; };
    prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const tex = (unit: number) => {
      const t = gl!.createTexture();
      gl!.activeTexture(gl!.TEXTURE0 + unit);
      gl!.bindTexture(gl!.TEXTURE_2D, t);
      for (const [k, v] of [[gl!.TEXTURE_MIN_FILTER, gl!.LINEAR], [gl!.TEXTURE_MAG_FILTER, gl!.LINEAR], [gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE], [gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE]]) gl!.texParameteri(gl!.TEXTURE_2D, k, v);
    };
    tex(0);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img!); } catch { broken = true; return false; }
    tex(2);
    tex(1);
    gl.uniform1i(gl.getUniformLocation(prog, 'img'), 0);
    gl.uniform1i(gl.getUniformLocation(prog, 'ht'), 1);
    gl.uniform1i(gl.getUniformLocation(prog, 'nm'), 2);
    iasp = img!.naturalWidth / img!.naturalHeight;
    grid();
    ready = true;
    syncName();
    return true;
  }
  // 換了封面照片（後台）：下次碰到時重新準備
  new MutationObserver(() => { ready = false; gl = null; stop(); kick(); }).observe(img, { attributes: true, attributeFilter: ['src'] });
  // 後台改了設定（開關、微波大小）：馬上照新的設定動
  let wasNamed = named();
  new MutationObserver(() => { if (named() !== wasNamed || named()) { wasNamed = named(); if (ready) syncName(); } kick(); }).observe(hero, { attributes: true, attributeFilter: ['data-water', 'data-idle', 'class', 'style'] });
  // 字型載完、標題淡入動畫跑完：位置可能變了，重畫一次名稱
  document.fonts?.ready.then(() => ready && syncName());
  // 水底名稱的字型（Google Fonts 的 Montserrat 粗體）：載好後重畫
  if ((named() || hero.classList.contains('name-back')) && !document.getElementById('ame-name-font')) {
    const l = document.createElement('link'); l.id = 'ame-name-font'; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,600;0,700;0,800;1,800&display=swap';
    document.head.append(l);
    l.onload = () => Promise.all([document.fonts.load("800 100px Montserrat"), document.fonts.load("italic 800 100px Montserrat")]).then(() => { if (ready) syncName(); dispatchEvent(new Event('resize')); });
  }
  addEventListener('load', () => setTimeout(() => ready && syncName(), 1200));
  // 捲到看不到封面、或切到別的分頁：先停
  new IntersectionObserver((e) => { seen = e[0].isIntersecting; kick(); }).observe(hero);
  document.addEventListener('visibilitychange', kick);
  still.addEventListener('change', kick);

  // 在 (x,y)（0～1）丟一滴水
  function drop(x: number, y: number, r: number, s: number) {
    if (!setup()) return;
    const cx = x * GW, cy = y * GH, R = Math.max(2, r);
    for (let j = Math.max(1, Math.floor(cy - R)); j < Math.min(GH - 1, cy + R); j++)
      for (let i = Math.max(1, Math.floor(cx - R)); i < Math.min(GW - 1, cx + R); i++) {
        const d = Math.hypot(i - cx, j - cy) / R;
        if (d < 1) h0[j * GW + i] -= (s * (Math.cos(d * Math.PI) + 1)) / 2;
      }
    calm = 0; active = true; flat = false;
    kick();
  }
  // 開始畫水面（看得到封面、而且有微波或水波時才畫）
  function kick() {
    if (running || !on() || !seen || document.hidden || !(active || idle() > 0 || named())) return;
    if (!setup()) { if (!img!.complete) img!.addEventListener('load', kick, { once: true }); return; }
    running = true;
    hero.classList.add('wet');
    requestAnimationFrame(frame);
  }
  // about AME 的字片浮在水面上：水波經過時被推開、傾斜，之後像被磁鐵吸住一樣慢慢回到原位
  const letters = [...hero.querySelectorAll<HTMLElement>('.drop-btn .float img')].map((el) => ({ el, x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0 }));
  function bobLetters() {
    if (!letters.length || hero.classList.contains('name-back')) return; // 退到後方：字不漂動
    const C = cv!.getBoundingClientRect();
    for (const L of letters) {
      const r = L.el.getBoundingClientRect();
      const i = Math.round(((r.left + r.width / 2 - L.x - C.left) / C.width) * GW), j = Math.round(((r.top + r.height * 0.7 - L.y - C.top) / C.height) * GH);
      if (active && i > 2 && j > 2 && i < GW - 3 && j < GH - 3) {
        const k = j * GW + i, gx = h0[k + 2] - h0[k - 2], gy = h0[k + 2 * GW] - h0[k - 2 * GW];
        // 水面的斜度推它一下
        L.vx += -gx * 2.2; L.vy += (h0[k] * 1.2 + gy * 1.4); L.vr += gx * 3;
      }
      // 磁鐵：一直被拉回原位，慢慢停下來
      L.vx = (L.vx - L.x * 0.012) * 0.93; L.vy = (L.vy - L.y * 0.012) * 0.93; L.vr = (L.vr - L.r * 0.012) * 0.93;
      L.x += L.vx; L.y += L.vy; L.r += L.vr;
      const still = Math.abs(L.x) + Math.abs(L.y) + Math.abs(L.r) + Math.abs(L.vx) + Math.abs(L.vy) < 0.02;
      if (still) { L.x = L.y = L.r = L.vx = L.vy = L.vr = 0; }
      L.el.style.transform = still ? '' : `translate(${L.x.toFixed(2)}px, ${L.y.toFixed(2)}px) rotate(${Math.max(-12, Math.min(12, L.r)).toFixed(2)}deg)`;
    }
  }
  function stop() { running = false; hero.classList.remove('wet'); }
  // 水波往外傳、慢慢變小
  function step() {
    const damp = 0.975 - (pct('calm', 30) / 100) * 0.035; // 很快就平靜
    for (let j = 1; j < GH - 1; j++) for (let i = 1; i < GW - 1; i++) {
      const k = j * GW + i;
      h1[k] = ((h0[k - 1] + h0[k + 1] + h0[k - GW] + h0[k + GW]) / 2 - h1[k]) * damp;
    }
    [h0, h1] = [h1, h0];
  }
  function frame(now: number) {
    if (!gl || !prog || !on() || !seen || document.hidden) { stop(); return; }
    // 正在捲動頁面：平常的微波先停一下（只剩捲動本身，iPhone 才順）
    if (!active && !nameReady && now - scrolledAt < 200) { requestAnimationFrame(frame); return; }
    // 有水波時才計算水面；平靜了就只剩微波（不花力氣）
    if (active) {
      step(); // 一格畫面只走一步：水波慢慢地散開
      let mx = 0;
      for (let k = 0; k < GW * GH; k++) {
        const v = h0[k], a = v < 0 ? -v : v;
        if (a > mx) mx = a;
        const c = 128 + v * 100; // 存得細一點（之前太粗，字的邊會有毛邊）
        hb[k * 4] = c < 0 ? 0 : c > 255 ? 255 : c;
      }
      calm = mx < 0.01 ? calm + 1 : 0;
      if (calm > 3) { active = false; h0.fill(0); h1.fill(0); }
    }
    if (!active && !flat) { for (let k = 0; k < GW * GH; k++) hb[k * 4] = 128; }
    bobLetters(); // 每一格都算：字片被推開後慢慢吸回來
    gl.activeTexture(gl.TEXTURE1);
    if (active || !flat) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, GW, GH, 0, gl.RGBA, gl.UNSIGNED_BYTE, hb); if (!active) flat = true; }
    gl.uniform1f(gl.getUniformLocation(prog, 't'), now / 1000);
    gl.uniform1f(gl.getUniformLocation(prog, 'amb'), idle());
    gl.uniform1f(gl.getUniformLocation(prog, 'na'), nameAlpha());
    gl.uniform2f(gl.getUniformLocation(prog, 'px'), 1 / GW, 1 / GH);
    const f = aspect > iasp ? [1, iasp / aspect] : [aspect / iasp, 1]; // 照片填滿封面（像 object-fit: cover）
    gl.uniform2f(gl.getUniformLocation(prog, 'fit'), f[0], f[1]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // 水完全平靜、也沒有微波：拿掉水面，回到原本的照片
    if (!active && idle() === 0 && !nameReady) { stop(); return; }
    // 平常：隔幾秒在看得到的地方落下一滴水（微波越大，越常、越大滴）
    if (idle() > 0 && !hero.classList.contains('name-back') && now > nextRain) { // 退到後方照樣式一：水面平靜，只有手碰才起波
      const vis = Math.min(1, innerHeight / Math.max(1, cv!.getBoundingClientRect().height));
      const ab = named() ? hero.querySelector('.drop-btn')?.getBoundingClientRect() : null, H = cv!.getBoundingClientRect();
      if (ab && ab.width) {
        // 沉在水裡（照樣式三）：水波從 about AME 一圈一圈往外散開
        drop((ab.left + ab.width * (0.3 + Math.random() * 0.4) - H.left) / H.width, (ab.top + ab.height * 0.8 - H.top) / H.height, brush() * 1.1, 0.35 + idle() * 0.25);
      } else drop(Math.random(), Math.random() * vis, brush() * (0.8 + idle() * 0.5), 0.12 + idle() * 0.2);
      nextRain = now + (6000 - idle() * 2500) * (0.7 + Math.random() * 0.6); // 少少幾滴，安靜一點
    }
    requestAnimationFrame(frame);
  }
  let scrolledAt = -1e9, nextRain = 0;
  addEventListener('scroll', () => (scrolledAt = performance.now()), { passive: true });
  let rw = 0;
  new ResizeObserver(() => { const w = cv!.clientWidth; if (ready && w !== rw) { rw = w; grid(); } }).observe(hero);

  const brush = () => 3 + 4 * (pct('ripple', 100) / 100);
  const at = (e: PointerEvent) => { const r = cv!.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  // 文字、按鈕上面不撥水（才能長按改字）
  const skip = (e: Event) => !!(e.target as HTMLElement).closest('[data-ed], a, button');
  let trail = [-1, -1];
  let down: { x: number; y: number; t: number } | null = null, drag = false, moved = false, last = [0, 0], holdT = 0;

  hero.addEventListener('pointerdown', (e) => {
    if (!on() || skip(e)) return;
    down = { x: e.clientX, y: e.clientY, t: Date.now() };
    drag = false; moved = false; last = at(e);
    // 滑鼠直接劃；手指按住 0.25 秒再劃（不然往下捲頁面會被當成撥水）
    if (e.pointerType === 'mouse') drag = true;
    else holdT = window.setTimeout(() => { drag = true; hero.setPointerCapture(e.pointerId); drop(last[0], last[1], brush(), 0.5); }, 250);
  });
  hero.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });
  hero.addEventListener('pointermove', (e) => {
    if (!on()) return;
    const p = at(e);
    // 滑鼠滑過：隔一段距離才留一圈淡淡的水波（不要一路都是點，太亂）
    if (!down) { if (e.pointerType === 'mouse' && !skip(e) && Math.hypot((p[0] - trail[0]) * cv!.clientWidth, (p[1] - trail[1]) * cv!.clientHeight) > 90) { trail = p; drop(p[0], p[1], brush() * 0.7, 0.1); } return; }
    if (!drag) { if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) { clearTimeout(holdT); down = null; } return; }
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) moved = true;
    // 沿著手指走過的路線一路撥開水面
    const n = Math.max(1, Math.ceil(Math.hypot((p[0] - last[0]) * GW, (p[1] - last[1]) * GH) / 2));
    for (let i = 1; i <= n; i++) drop(last[0] + ((p[0] - last[0]) * i) / n, last[1] + ((p[1] - last[1]) * i) / n, brush() * 0.8, 0.08);
    last = p;
  });
  hero.addEventListener('pointerup', (e) => {
    clearTimeout(holdT);
    if (!down) return; // 不是從水面開始按的就不管
    if (down && !moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10 && Date.now() - down.t < 400) {
      const p = at(e);
      drop(p[0], p[1], brush(), 1.0);
    }
    // 拖過水面之後，不要被當成「點一下」
    if (moved) {
      const eat = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
      hero.addEventListener('click', eat, { capture: true, once: true });
      setTimeout(() => hero.removeEventListener('click', eat, { capture: true }), 400);
    }
    down = null; drag = false; moved = false;
  });
  hero.addEventListener('pointercancel', () => { clearTimeout(holdT); down = null; drag = false; });
  // about 按鈕（漂在水面的水滴）：點下去像按在水面上——水滴壓扁、水波從那裡散開，然後才進去
  hero.querySelectorAll<HTMLAnchorElement>('[data-drop]').forEach((a) => a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || a.querySelector('.ed-editing')) return; // 正在改字時不跳頁
    e.preventDefault();
    a.classList.add('press');
    setTimeout(() => a.classList.remove('press'), 160);
    if (on()) { const r = a.getBoundingClientRect(), H = cv!.getBoundingClientRect(); drop((r.left + r.width / 2 - H.left) / H.width, (r.top + r.height / 2 - H.top) / H.height, brush() * 1.4, 1.2); }
    setTimeout(() => { location.href = a.href; }, on() ? 600 : 220);
  }));
  (hero as any)._water = { busy: () => active }; // 測試用：現在有沒有水波
  kick(); // 一打開頁面就有平常的微波
}
