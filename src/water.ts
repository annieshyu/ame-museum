// ===== 首頁封面：像水面一樣被撥動 =====
// 像 jQuery Ripples：平常水面上偶爾落下一滴水（idle＝多常、多大），滑鼠滑過留下水波；點一下＝一圈水波；按住拖（手指先按 0.25 秒）＝劃過水面
// 水面大小＝封面照片那一塊（一區一畫面時封面比照片長，下面那段是底色）
// 照片本身不會被改：每一格畫面都是「原本的照片透過水面看過去」
// 設定（封面 data-*）：water 開關、idle 平常的微波 %（0＝完全靜止）、ripple 波紋大小 %、calm 平靜下來的速度 %

const VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const FS = `precision mediump float;varying vec2 v;uniform sampler2D img,ht;uniform vec2 px,fit;uniform float t,amb;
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
  vec3 n=normalize(vec3(-g*3.,1.));
  float spec=min(.07,pow(max(0.,dot(g*24.,normalize(vec2(-.6,1.)))),2.)*.15); /* 水波斜面上的反光（跟 jQuery Ripples 同一種算法；平的地方完全不加，只加亮） */
  float shade=(dot(n,normalize(vec3(.3,.4,1.)))-.985)*.08; /* 波的暗面：只淡淡一點，不會出現深色的線 */
  gl_FragColor=vec4(c+spec+shade,1.);
}`;

export function initWater(hero: HTMLElement) {
  const cv = hero.querySelector<HTMLCanvasElement>('.hero-water');
  const img = hero.querySelector<HTMLImageElement>('.hero-img');
  if (!cv || !img) return;
  let splashing = false; // 水面效果關著時，點封面分類也會暫時打開水面，滴一滴水（平靜後自己關掉）
  const on = () => (hero.hasAttribute('data-water') || splashing) && !hero.classList.contains('solid');
  const pct = (k: string, d: number) => { const n = Number(hero.dataset[k]); return Number.isFinite(n) && hero.dataset[k] !== '' ? n : d; };

  let gl: WebGLRenderingContext | null = null;
  let prog: WebGLProgram | null = null;
  let U: Record<string, WebGLUniformLocation | null> = {};
  let GW = 0, GH = 0, aspect = 1, iasp = 1;
  let h0 = new Float32Array(0), h1 = new Float32Array(0), hb = new Uint8Array(0);
  let running = false, calm = 0, ready = false, broken = false, active = false, seen = true, flat = false;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const idle = () => (still.matches || !hero.hasAttribute('data-water') ? 0 : pct('idle', 30) / 100);

  // 水面用小格子算（每格記住現在和上一刻的高度）
  function grid() {
    const r = cv!.getBoundingClientRect();
    aspect = r.width / r.height;
    // 畫面解析度：照片本身只有這麼多像素，畫得比照片細也不會更清楚，只會讓電腦多算好幾倍（Retina 上是 4 倍）
    // 所以只畫到照片實際的細緻度為止（至少 1 倍、最多 2 倍螢幕解析度），看起來一樣，水面順很多
    const f = aspect > iasp ? 1 : aspect / iasp; // 照片寬度有多少露在封面上
    const need = (img!.naturalWidth * f) / Math.max(1, r.width);
    const d = Math.min(devicePixelRatio || 1, 2, Math.max(1, need));
    cv!.width = Math.round(r.width * d);
    cv!.height = Math.round(r.height * d);
    GW = 200; GH = Math.max(60, Math.round(GW / aspect));
    h0 = new Float32Array(GW * GH); h1 = new Float32Array(GW * GH); hb = new Uint8Array(GW * GH * 4); flat = false;
    gl?.viewport(0, 0, cv!.width, cv!.height);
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
    tex(1);
    gl.uniform1i(gl.getUniformLocation(prog, 'img'), 0);
    gl.uniform1i(gl.getUniformLocation(prog, 'ht'), 1);
    U = { t: gl.getUniformLocation(prog, 't'), amb: gl.getUniformLocation(prog, 'amb'), px: gl.getUniformLocation(prog, 'px'), fit: gl.getUniformLocation(prog, 'fit') }; // 先記住位置，每一格不用再找
    iasp = img!.naturalWidth / img!.naturalHeight;
    grid();
    ready = true;
    return true;
  }
  // 換了封面照片（後台）：下次碰到時重新準備
  new MutationObserver(() => { ready = false; gl = null; stop(); kick(); }).observe(img, { attributes: true, attributeFilter: ['src'] });
  // 後台改了設定（開關、微波大小）：馬上照新的設定動
  new MutationObserver(kick).observe(hero, { attributes: true, attributeFilter: ['data-water', 'data-idle'] });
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
    if (running || !on() || !seen || document.hidden || !(active || idle() > 0)) return;
    if (!setup()) { if (!img!.complete) img!.addEventListener('load', kick, { once: true }); return; }
    running = true;
    hero.classList.add('wet');
    requestAnimationFrame(frame);
  }
  function stop() { running = false; splashing = false; hero.classList.remove('wet'); }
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
    if (!active && now - scrolledAt < 200) { requestAnimationFrame(frame); return; }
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
    gl.activeTexture(gl.TEXTURE1);
    if (active || !flat) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, GW, GH, 0, gl.RGBA, gl.UNSIGNED_BYTE, hb); if (!active) flat = true; }
    gl.uniform1f(U.t, now / 1000);
    gl.uniform1f(U.amb, idle());
    gl.uniform2f(U.px, 1 / GW, 1 / GH);
    const f = aspect > iasp ? [1, iasp / aspect] : [aspect / iasp, 1]; // 照片填滿封面（像 object-fit: cover）
    gl.uniform2f(U.fit, f[0], f[1]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // 水完全平靜、也沒有微波：拿掉水面，回到原本的照片
    if (!active && idle() === 0) { stop(); return; }
    requestAnimationFrame(frame);
  }
  let scrolledAt = -1e9;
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
  // 點封面上的分類：在點的地方滴一滴水（跟原本 about AME 一樣的水面）
  const splash = (x: number, y: number) => { splashing = true; if (!setup()) { splashing = false; return false; } const H = cv!.getBoundingClientRect(); drop((x - H.left) / H.width, (y - H.top) / H.height, brush() * 1.4, 0.6); return true; };
  (hero as any)._water = { busy: () => active, splash, prep: () => setup() }; // 測試用：現在有沒有水波
  kick(); // 一打開頁面就有平常的微波
}
