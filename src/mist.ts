// ===== 封面霧光：用一張畫布畫，外觀跟原本一模一樣，但電腦輕很多 =====
// 原本是 4 塊很大的半透明光暈（每塊比螢幕還大）一直在動，上面再疊一層「疊加」模式的細顆粒；
// 每一格畫面都要把這 5 層大圖重新疊一次（Retina 上等於一格畫 4 千多萬個點），Mac 上會很卡。
// 現在：光暈的位置、大小、顏色、動法還是由 index.astro 的 CSS 決定（改那裡就好），
// 這裡每一格讀出 4 塊光暈現在的位置，用顯示卡一次畫完（光暈＋細顆粒），只畫一層。
// 顯示卡不能用時，就照原本的方式顯示（什麼都不用改）。

const VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const FS = `precision highp float;varying vec2 v;
uniform vec2 sz;uniform vec3 bg;uniform sampler2D nz;uniform float gs,go;
uniform vec4 box[4];uniform vec4 mt[4];uniform vec2 tr[4];uniform vec4 col[4];
vec3 ov(vec3 b,vec3 s){return mix(2.*b*s,1.-2.*(1.-b)*(1.-s),step(.5,b));}
void main(){
  vec2 p=vec2(v.x,1.-v.y)*sz; /* 這一點在封面上的位置（CSS 像素，左上角是 0） */
  vec3 c=bg;
  for(int k=0;k<4;k++){
    vec4 b=box[k];vec4 m=mt[k];
    vec2 q=p-(b.xy+b.zw*.5)-tr[k]; /* 以光暈中心為原點，扣掉移動 */
    float det=m.x*m.w-m.y*m.z;
    vec2 u=vec2(m.w*q.x-m.z*q.y,-m.y*q.x+m.x*q.y)/det; /* 扣掉縮放 */
    float r=length(u/(b.zw*.5)); /* radial-gradient(closest-side)：中心 0、邊緣 1 */
    c=mix(c,col[k].rgb,col[k].a*clamp(1.-r,0.,1.));
  }
  vec3 n=texture2D(nz,p/gs).rgb; /* 細顆粒（跟原本一樣用「疊加」混進去） */
  c=mix(c,ov(c,n),go);
  gl_FragColor=vec4(c,1.);
}`;

const rgba = (s: string) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return [0, 0, 0, 0]; const v = m[1].split(',').map(Number); return [v[0] / 255, v[1] / 255, v[2] / 255, v.length > 3 ? v[3] : 1]; };

export function initMist(hero: HTMLElement) {
  const box = hero.querySelector<HTMLElement>('.hero-mist');
  if (!box) return;
  const blobs = [...box.querySelectorAll<HTMLElement>(':scope > i')].slice(0, 4);
  const grain = box.querySelector<HTMLElement>('.grain');
  if (blobs.length !== 4) return;
  const cv = document.createElement('canvas');
  cv.className = 'mist-gl'; cv.setAttribute('aria-hidden', 'true');
  const gl = cv.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false });
  if (!gl) return; // 不能用就維持原本的 CSS 霧光
  const sh = (t: number, src: string) => { const x = gl.createShader(t)!; gl.shaderSource(x, src); gl.compileShader(x); return x; };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  // 細顆粒：隨機雜點小圖（跟原本一樣 256×256，鋪成 128 像素一格）
  const N = 256, d = new Uint8Array(N * N * 4);
  for (let i = 0; i < d.length; i += 4) { const x = (Math.random() * 256) | 0; d[i] = d[i + 1] = d[i + 2] = x; d[i + 3] = 255; }
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
  for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
  const U = (n: string) => gl.getUniformLocation(prog, n);
  const uSz = U('sz'), uBg = U('bg'), uGs = U('gs'), uGo = U('go'), uBox = U('box'), uMt = U('mt'), uTr = U('tr'), uCol = U('col');
  gl.uniform1i(U('nz'), 0);

  box.append(cv);
  box.classList.add('gl'); // CSS：原本的光暈和顆粒不畫（還是照樣在動，這裡讀它們的位置）

  let W = 0, H = 0;
  const size = () => {
    // 跟螢幕一樣細（細顆粒才跟原本一樣細）；只有一層、而且動不到半個像素就不重畫，所以還是很輕
    const r = box.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(H * dpr));
    gl.viewport(0, 0, cv.width, cv.height);
  };
  // 顏色、大小只在打開、改大小時讀一次；每一格只讀「現在動到哪裡」
  const fixed = () => {
    size();
    gl.uniform2f(uSz, W, H);
    const bg = rgba(getComputedStyle(box).backgroundColor); gl.uniform3f(uBg, bg[0], bg[1], bg[2]);
    const bx: number[] = [], co: number[] = [];
    for (const b of blobs) { bx.push(b.offsetLeft, b.offsetTop, b.offsetWidth, b.offsetHeight); co.push(...rgba(getComputedStyle(b).backgroundImage)); }
    gl.uniform4fv(uBox, bx); gl.uniform4fv(uCol, co);
    const g = grain ? getComputedStyle(grain) : null;
    gl.uniform1f(uGs, g ? parseFloat(g.backgroundSize) || 128 : 128);
    gl.uniform1f(uGo, g ? Number(g.opacity) || 0 : 0);
  };
  let last: number[] = [];
  const draw = (force = false) => {
    const mt: number[] = [], tr: number[] = [];
    let move = 0;
    blobs.forEach((b, k) => {
      const t = getComputedStyle(b).transform; // CSS 動畫現在的位置，例如 matrix(1.05, 0, 0, 1.05, 40, 25)
      const m = t && t !== 'none' ? new DOMMatrixReadOnly(t) : new DOMMatrixReadOnly();
      mt.push(m.a, m.b, m.c, m.d); tr.push(m.e, m.f);
      const o = last.slice(k * 6, k * 6 + 6);
      if (o.length < 6) { move = 1e9; return; }
      // 這塊光暈的邊緣移動了幾個像素（位置＋縮放）
      move = Math.max(move, Math.abs(m.e - o[4]) + Math.abs(m.f - o[5]) + (Math.abs(m.a - o[0]) + Math.abs(m.b - o[1])) * b.offsetWidth / 2 + (Math.abs(m.c - o[2]) + Math.abs(m.d - o[3])) * b.offsetHeight / 2);
    });
    // 霧光動得很慢（一秒十幾個像素），邊緣又很柔：移動不到 0.4 像素時，這一格看起來完全一樣，就不重畫
    if (!force && move < 0.4) return;
    last = blobs.flatMap((_, k) => [mt[k * 4], mt[k * 4 + 1], mt[k * 4 + 2], mt[k * 4 + 3], tr[k * 2], tr[k * 2 + 1]]);
    gl.uniform4fv(uMt, mt); gl.uniform2fv(uTr, tr);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  // 只有看得到封面、而且是霧光時才畫
  let seen = true, raf = 0;
  const on = () => hero.classList.contains('mist') && seen && !document.hidden;
  const loop = () => { raf = 0; if (!on()) return; draw(); raf = requestAnimationFrame(loop); };
  const kick = () => { if (!raf && on()) raf = requestAnimationFrame(loop); };
  new IntersectionObserver((e) => { seen = e[0].isIntersecting; kick(); }).observe(hero);
  document.addEventListener('visibilitychange', kick);
  new MutationObserver(() => { if (hero.classList.contains('mist')) { fixed(); draw(true); kick(); } }).observe(hero, { attributes: true, attributeFilter: ['class'] }); // 後台換底色樣式
  new ResizeObserver(() => { if (hero.classList.contains('mist')) { fixed(); draw(true); } }).observe(box); // 改大小後畫布會清空，馬上補畫
  if (hero.classList.contains('mist')) { fixed(); draw(true); }
  kick();
}
