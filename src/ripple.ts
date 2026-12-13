import { go } from './dreamy';
// 點封面、頁首、頁尾的分類：點的地方像水面滴一滴水，再換到下一頁（夢幻換頁在 global.css 的「換頁動畫」）
// 封面上：用封面原本的水面（照片透過水面折射，src/water.ts）
// 其他地方：把畫面本身當水面，用同樣的水波算法讓底下的內容跟著水波折射（SVG 位移濾鏡）

// 畫面當水面（沒有封面照片的地方）：整個畫面上蓋一層透明的水，從點的地方一圈一圈泛開
// 跟封面同一種水波算法；只畫水面上的反光和陰影（不重畫底下的網頁），所以很輕，每一次點都跑得動
const VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v;uniform sampler2D ht;uniform vec2 px;uniform float k;
void main(){
  vec2 uv=vec2(v.x,1.-v.y);
  float l=texture2D(ht,uv-vec2(px.x*2.,0.)).r,r=texture2D(ht,uv+vec2(px.x*2.,0.)).r;
  float u=texture2D(ht,uv-vec2(0.,px.y*2.)).r,d=texture2D(ht,uv+vec2(0.,px.y*2.)).r;
  vec2 g=vec2(r-l,d-u);
  float lit=dot(g,normalize(vec2(-.6,1.)));
  float spec=pow(max(0.,lit*6.),2.)*.5;   /* 迎光那面：淡淡的亮 */
  float shade=max(0.,-lit*6.)*.35;        /* 背光那面：淡淡的暗 */
  float a=min(.25,(spec+shade)*k);
  gl_FragColor=vec4(vec3(spec>shade?1.:0.)*a,a); /* 顏色先乘上透明度（iPhone Safari 只認這種寫法，不然會變成白色色塊） */
}`;
let water: { cv: HTMLCanvasElement; gl: WebGLRenderingContext; prog: WebGLProgram } | null = null;
function prepWater() {
  if (water) return water;
  const cv = document.createElement('canvas');
  cv.className = 'page-water'; cv.setAttribute('aria-hidden', 'true');
  const gl = cv.getContext('webgl', { premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const sh = (t: number, src: string) => { const x = gl.createShader(t)!; gl.shaderSource(x, src); gl.compileShader(x); return x; };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
  addEventListener('pagehide', () => cv.remove()); // 換頁或按上一頁回來時不留下水面
  return (water = { cv, gl, prog });
}
function pageWater(x: number, y: number) {
  const w = prepWater(); if (!w) return;
  const { cv, gl, prog } = w, W = innerWidth, H = innerHeight, d = Math.min(devicePixelRatio || 1, 2);
  cv.width = Math.round(W * d); cv.height = Math.round(H * d); gl.viewport(0, 0, cv.width, cv.height);
  if (!cv.isConnected) document.body.append(cv);
  const GW = 160, GH = Math.max(60, Math.round((GW * H) / W));
  let h0 = new Float32Array(GW * GH), h1 = new Float32Array(GW * GH);
  const hb = new Uint8Array(GW * GH * 4), cx = (x / W) * GW, cy = (y / H) * GH, R = 4;
  for (let j = 1; j < GH - 1; j++) for (let i = 1; i < GW - 1; i++) { const q = Math.hypot(i - cx, j - cy) / R; if (q < 1) h0[j * GW + i] -= (0.6 * (Math.cos(q * Math.PI) + 1)) / 2; }
  gl.uniform2f(gl.getUniformLocation(prog, 'px'), 1 / GW, 1 / GH);
  const t0 = performance.now(), T = 1800;
  const frame = (now: number) => {
    const p = (now - t0) / T;
    if (p >= 1) { cv.remove(); return; }
    for (let j = 1; j < GH - 1; j++) for (let i = 1; i < GW - 1; i++) { const k = j * GW + i; h1[k] = ((h0[k - 1] + h0[k + 1] + h0[k - GW] + h0[k + GW]) / 2 - h1[k]) * 0.975; }
    [h0, h1] = [h1, h0];
    for (let k = 0; k < GW * GH; k++) { const c = 128 + h0[k] * 100; hb[k * 4] = c < 0 ? 0 : c > 255 ? 255 : c; }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, GW, GH, 0, gl.RGBA, gl.UNSIGNED_BYTE, hb);
    gl.uniform1f(gl.getUniformLocation(prog, 'k'), 1 - p * p); // 越散越淡
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

export function initRipple() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sel = '.cover-nav a, .nav .links > li > a, .footer-links > li > a';
  // 手指一碰到分類就先把水面準備好，放開時水波馬上出現（第一次點也不會卡）
  document.addEventListener('pointerdown', (e) => {
    const a = (e.target as Element).closest?.(sel); if (!a) return;
    const w = (a.closest('.hero') as any)?._water;
    if (w?.prep) w.prep(); else prepWater();
  }, { passive: true });
  document.addEventListener('click', (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>(sel);
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 || a.closest('.ed-editing')) return;
    if (reduce) return;
    e.preventDefault();
    const b = a.getBoundingClientRect();
    const x = e.clientX || b.left + b.width / 2, y = e.clientY || b.top + b.height / 2;
    const hero = a.closest<HTMLElement>('.hero') ?? null;
    const w = (hero as any)?._water;
    if (!(w && w.splash(x, y))) pageWater(x, y); // 不在封面上：整個畫面當水面
    setTimeout(() => go(a.href), 350); // 水波散開一下，再夢幻換頁
  });
}
