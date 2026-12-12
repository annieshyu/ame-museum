// ===== 首頁封面：像水面一樣被撥動 =====
// 點一下＝一圈水波；手指按住 0.25 秒再拖（滑鼠直接移）＝劃過水面；滑鼠經過＝輕輕的波紋
// 照片本身不會被改：每一格畫面都是「原本的照片透過水面看過去」，水平靜後就是原圖
// 設定（封面 data-*）：water 開關、ripple 波紋大小 %、calm 平靜下來的速度 %

const VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const FS = `precision mediump float;varying vec2 v;uniform sampler2D img,ht;uniform vec2 px,fit;
void main(){
  vec2 uv=vec2(v.x,1.-v.y);
  float l=texture2D(ht,uv-vec2(px.x,0.)).r,r=texture2D(ht,uv+vec2(px.x,0.)).r;
  float u=texture2D(ht,uv-vec2(0.,px.y)).r,d=texture2D(ht,uv+vec2(0.,px.y)).r;
  vec2 g=vec2(r-l,d-u);
  vec3 c=texture2D(img,clamp((uv-.5)*fit+.5+g*.09,0.,1.)).rgb;   /* 透過水面折射 */
  vec3 n=normalize(vec3(-g*6.,1.));
  float spec=pow(max(dot(n,normalize(vec3(-.4,-.5,1.))),0.),60.)*.55; /* 水面反光 */
  float shade=dot(n,normalize(vec3(.3,.4,1.)))-.92;
  gl_FragColor=vec4(c+spec+shade*.25,1.);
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
  let running = false, calm = 0, ready = false, broken = false;

  // 水面用小格子算（每格記住現在和上一刻的高度）
  function grid() {
    const r = hero.getBoundingClientRect();
    const d = Math.min(devicePixelRatio || 1, 2);
    cv!.width = Math.round(r.width * d);
    cv!.height = Math.round(r.height * d);
    aspect = r.width / r.height;
    GW = 200; GH = Math.max(60, Math.round(GW / aspect));
    h0 = new Float32Array(GW * GH); h1 = new Float32Array(GW * GH); hb = new Uint8Array(GW * GH * 4);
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
    iasp = img!.naturalWidth / img!.naturalHeight;
    grid();
    ready = true;
    return true;
  }
  // 換了封面照片（後台）：下次碰到時重新準備
  new MutationObserver(() => { ready = false; gl = null; }).observe(img, { attributes: true, attributeFilter: ['src'] });

  // 在 (x,y)（0～1）丟一滴水
  function drop(x: number, y: number, r: number, s: number) {
    if (!setup()) return;
    const cx = x * GW, cy = y * GH, R = Math.max(2, r);
    for (let j = Math.max(1, Math.floor(cy - R)); j < Math.min(GH - 1, cy + R); j++)
      for (let i = Math.max(1, Math.floor(cx - R)); i < Math.min(GW - 1, cx + R); i++) {
        const d = Math.hypot(i - cx, j - cy) / R;
        if (d < 1) h0[j * GW + i] -= (s * (Math.cos(d * Math.PI) + 1)) / 2;
      }
    calm = 0;
    if (!running) {
      running = true;
      // 照片的慢慢放大動畫先停住，水面用同樣的大小蓋上去，切換時看不出來
      hero.classList.add('wet');
      cv!.style.transform = getComputedStyle(img!).transform;
      requestAnimationFrame(frame);
    }
  }
  // 水波往外傳、慢慢變小
  function step() {
    const damp = 0.985 - (pct('calm', 30) / 100) * 0.05;
    for (let j = 1; j < GH - 1; j++) for (let i = 1; i < GW - 1; i++) {
      const k = j * GW + i;
      h1[k] = ((h0[k - 1] + h0[k + 1] + h0[k - GW] + h0[k + GW]) / 2 - h1[k]) * damp;
    }
    [h0, h1] = [h1, h0];
  }
  function frame() {
    if (!gl || !prog) { running = false; hero.classList.remove('wet'); return; }
    step(); step();
    let mx = 0;
    for (let k = 0; k < GW * GH; k++) {
      const v = h0[k], a = v < 0 ? -v : v;
      if (a > mx) mx = a;
      const c = 128 + v * 40;
      hb[k * 4] = c < 0 ? 0 : c > 255 ? 255 : c;
    }
    calm = mx < 0.01 ? calm + 1 : 0;
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, GW, GH, 0, gl.RGBA, gl.UNSIGNED_BYTE, hb);
    gl.uniform2f(gl.getUniformLocation(prog, 'px'), 1 / GW, 1 / GH);
    const f = aspect > iasp ? [1, iasp / aspect] : [aspect / iasp, 1]; // 照片填滿封面（像 object-fit: cover）
    gl.uniform2f(gl.getUniformLocation(prog, 'fit'), f[0], f[1]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // 水完全平靜了：拿掉水面，回到原本的照片
    if (calm > 3) { running = false; hero.classList.remove('wet'); h0.fill(0); h1.fill(0); return; }
    requestAnimationFrame(frame);
  }
  let rw = 0;
  new ResizeObserver(() => { const w = hero.clientWidth; if (ready && w !== rw) { rw = w; grid(); } }).observe(hero);

  const brush = () => 4 + 6 * (pct('ripple', 100) / 100);
  const at = (e: PointerEvent) => { const r = hero.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  // 文字、按鈕、後台的 ⋮ 上面不撥水（才能長按改字）
  const skip = (e: Event) => !!(e.target as HTMLElement).closest('[data-ed], a, button, .ed-dots');
  let down: { x: number; y: number; t: number } | null = null, drag = false, moved = false, last = [0, 0], holdT = 0;

  hero.addEventListener('pointerdown', (e) => {
    if (!on() || skip(e)) return;
    down = { x: e.clientX, y: e.clientY, t: Date.now() };
    drag = false; moved = false; last = at(e);
    // 滑鼠直接劃；手指按住 0.25 秒再劃（不然往下捲頁面會被當成撥水）
    if (e.pointerType === 'mouse') drag = true;
    else holdT = window.setTimeout(() => { drag = true; hero.setPointerCapture(e.pointerId); drop(last[0], last[1], brush(), 1.2); }, 250);
  });
  hero.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });
  hero.addEventListener('pointermove', (e) => {
    if (!on()) return;
    const p = at(e);
    if (!down) {
      // 滑鼠只是經過：輕輕帶出一點波紋
      if (e.pointerType === 'mouse' && !skip(e)) drop(p[0], p[1], brush() * 0.6, 0.25);
      last = p;
      return;
    }
    if (!drag) { if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) { clearTimeout(holdT); down = null; } return; }
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) moved = true;
    // 沿著手指走過的路線一路撥開水面
    const n = Math.max(1, Math.ceil(Math.hypot((p[0] - last[0]) * GW, (p[1] - last[1]) * GH) / 2));
    for (let i = 1; i <= n; i++) drop(last[0] + ((p[0] - last[0]) * i) / n, last[1] + ((p[1] - last[1]) * i) / n, brush(), 0.35);
    last = p;
  });
  hero.addEventListener('pointerup', (e) => {
    clearTimeout(holdT);
    if (down && !moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10 && Date.now() - down.t < 400) {
      const p = at(e);
      drop(p[0], p[1], brush() * 1.2, 2.2);
    }
    // 拖過水面之後，不要被當成「點一下」（後台點封面＝換照片）
    if (moved) {
      const eat = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
      hero.addEventListener('click', eat, { capture: true, once: true });
      setTimeout(() => hero.removeEventListener('click', eat, { capture: true }), 400);
    }
    down = null; drag = false;
  });
  hero.addEventListener('pointercancel', () => { clearTimeout(holdT); down = null; drag = false; });
}
