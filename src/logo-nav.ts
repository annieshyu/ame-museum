// ===== 導覽列排法「只有 Logo」=====
// 平常只看到中間的網站名稱（Logo）；分類連結藏在它下面：
//   電腦：滑鼠移到上面、或往上捲時出現；往下捲收起
//   手機：點 Logo 出現（再點一次＝回首頁）、往上捲時出現
// 首頁有封面時（任何排法都一樣）：往下捲，封面的大標題一路縮小、疊到左上角的網站名稱上（導覽列本身不變）
export function initLogoNav() {
  const nav = document.querySelector<HTMLElement>('.nav');
  const brand = nav?.querySelector<HTMLElement>('.brand');
  if (!nav || !brand) return;
  const isLogo = () => nav.dataset.layout === 'logo';
  const show = (on: boolean) => nav.classList.toggle('show-links', on);
  let hideT = 0;
  const later = () => { clearTimeout(hideT); hideT = window.setTimeout(() => show(false), 350); };

  // 電腦：滑鼠靠近上方就出現，離開就收起
  addEventListener('pointermove', (e) => {
    if (!isLogo() || e.pointerType !== 'mouse') return; // 手指點的時候不算（手機點一下也會假裝滑鼠移過去）
    const links = nav.querySelector('.links')!.getBoundingClientRect();
    const bottom = nav.classList.contains('show-links') ? links.bottom : nav.getBoundingClientRect().bottom;
    if (e.clientY < bottom + 24) { clearTimeout(hideT); show(true); } else if (nav.classList.contains('show-links')) later();
  }, { passive: true });
  // 手機：點 Logo 先打開連結，已經打開時才回首頁；點別的地方收起
  let touch = false;
  brand.addEventListener('pointerdown', (e) => (touch = e.pointerType !== 'mouse'));
  brand.addEventListener('click', (e) => {
    if (!isLogo() || !touch || nav.classList.contains('show-links') || brand.isContentEditable) return;
    e.preventDefault();
    show(true);
  });
  document.addEventListener('click', (e) => { if (isLogo() && !nav.contains(e.target as Node)) show(false); });

  // ---- 封面大標題 → 左上角的網站名稱 ----
  // 導覽列保持原本的樣子；網站名稱在封面時先藏起來，等大標題縮到它身上才接手（不會同時出現兩個）。往下捲時，大標題跟著頁面往上走（瀏覽器自己捲，最順），
  // 同時往左移、縮小，剛好在碰到網站名稱的那一刻疊在它上面，然後淡掉 → 看起來就是「縮成網站名稱」
  // 支援「捲動動畫」的瀏覽器（新的 Safari、Chrome）整段交給瀏覽器跑，完全不卡；舊的用程式跟著捲
  let lastY = scrollY;
  const h1 = document.querySelector<HTMLElement>('.hero:not(.ed-off) h1');
  const hero = h1?.closest<HTMLElement>('.hero') ?? null;
  const coverNav = hero?.querySelector<HTMLElement>('.cover-nav') ?? null; // 封面上直排的分類（頁首同一份清單）
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // iPhone Safari 的捲動動畫跟「一區一畫面」一起用時，大標題和網站名稱會整個不見，所以一律用程式跟著捲（每台都一樣）
  const css = false;
  let range = 1, dx = 0, dy = 0, sc = 1;
  // 量一次：標題要走多遠、往左多少、縮多小（只在打開頁面、轉向、改設定時量）
  // 標準做法（Webflow／GSAP 的 logo-on-scroll）：只用「一個」名字 —— 左上角的網站名稱本身一開始放大、停在封面標題的位置，
  // 跟著封面一起往上走、同時縮小，剛好縮回左上角。全程只有一個名字，不用交接，不會同時看到兩個。
  // （封面標題跟網站名稱一樣時才這樣做；不一樣時用下面舊的做法）
  // 新的 Safari（iOS 26 起）、Chrome 都支援「捲動動畫」：由瀏覽器自己跟著捲，最順；舊的才用程式跟著捲
  // 捲動動畫由瀏覽器跑（iPhone 也是，用程式跟著捲會卡頓）。
  // iPhone Safari 偶爾會漏掉動畫一下：名字平常的樣子設成「封面上的大名字」（index.astro 的 brand-past），漏掉時看到的也是對的，不會閃出左上角的小名字
  const cssOne = typeof CSS !== 'undefined' && CSS.supports('animation-timeline: scroll()');
  let measuredAt = 0;
  let pairs: { a: HTMLElement; lx: number; ly: number; ls: number; ex: number; ey: number; nx: number; ny: number }[] = [];
  const search = nav.querySelector<HTMLElement>('.search-btn');
  let one = false, ox = 0, oy = 0, big = 1, bw = 0, bh = 0, bl = 0, bt = 0, heroColor = '', heroWeight = '', heroFont = '', bo = 1, bf = 'none';
  const measureOne = () => {
    const html = document.documentElement;
    html.classList.add('brand-measure'); // 量的時候用名字原本的位置和大小
    measuredAt = scrollY; // 不在最上面量的（例如按上一頁回來）：回到最上面時再量一次，頁首高度才準
    brand!.style.translate = ''; brand!.style.scale = ''; brand!.style.animation = '';
    for (const { a } of pairs) { a.style.translate = ''; a.style.scale = ''; a.style.animation = ''; }
    if (search) { search.style.animation = ''; search.style.opacity = ''; }
    // 標題正在淡入（.reveal 會先往下 16px 再升上來）：量的時候不算這段位移，不然升完後要重量，名稱就會跳
    const ht = h1!.style.transform, htr = h1!.style.transition; h1!.style.transition = 'none'; h1!.style.transform = 'none';
    const r = h1!.getBoundingClientRect(), b = brand!.getBoundingClientRect();
    const txt = document.createRange(); txt.selectNodeContents(h1!);
    const tr = txt.getBoundingClientRect();
    h1!.style.transform = ht; void h1!.offsetWidth; h1!.style.transition = htr; // 放回去（不觸發動畫）
    big = (parseFloat(getComputedStyle(h1!).fontSize) || 1) / (parseFloat(getComputedStyle(brand!).fontSize) || 1);
    // 量名字佔的框（扣掉內距）；行高跟左上角原本一樣（--blh），縮完才不會偏高
    const bs = getComputedStyle(brand!), pl = parseFloat(bs.paddingLeft) || 0, pr = parseFloat(bs.paddingRight) || 0, pt = parseFloat(bs.paddingTop) || 0, pb = parseFloat(bs.paddingBottom) || 0;
    bw = b.width - pl - pr; bh = b.height - pt - pb; bl = b.left + pl; bt = b.top + pt; // 名字固定在頁首（不跟著捲），不加 scrollY；加了的話捲到一半時量（例如按上一頁回來）名字會跑到畫面外
    // 名字用大字排、從左上角往右下長出去：大字的中心要對準封面標題字的中心
    ox = tr.left + tr.width / 2 - (bl + (bw * big) / 2);
    oy = tr.top + scrollY + tr.height / 2 - (bt + (bh * big) / 2); // 往下多少（對準封面標題字的中心）
    const bfs = parseFloat(getComputedStyle(h1!).fontSize) || 17;
    range = Math.max(40, r.top + scrollY + r.height / 2 - (b.top + b.height / 2)); // 捲到這麼多時剛好回到左上角
    heroColor = getComputedStyle(h1!).color;
    heroFont = getComputedStyle(h1!).fontFamily; // 封面標題的字型（樣式一、三用的粗幾何字），縮到左上角才換回網站名稱的字型
    heroWeight = getComputedStyle(h1!).fontWeight; // 封面標題的粗細（大的時候跟它一樣，縮到左上角才變回網站名稱的粗細）
    // 大的時候跟封面上的字一樣淡
    bf = 'none';
    bo = parseFloat(getComputedStyle(h1!).opacity) || 1;
    { const st = brand!.style; st.setProperty('--bfs', bfs + 'px'); st.setProperty('--bw', bw + 'px'); st.setProperty('--bh', bh + 'px'); st.setProperty('--sm', String(1 / big)); st.setProperty('--blh', String((parseFloat(bs.lineHeight) || parseFloat(bs.fontSize) * 1.2) / (parseFloat(bs.fontSize) || 17))); st.setProperty('--ox', ox + 'px'); st.setProperty('--oy', oy + 'px'); st.setProperty('--bc', bs.color); /* 縮回左上角時＝Site name 自己的顏色（Studio 可以改） */ }
    // 頁首的分類：跟名字同一招 —— 用封面上分類的大字排，從封面上的位置縮回頁首自己的位置（不會糊、不會跳）
    pairs = [];
    if (coverNav && !coverNav.classList.contains('ed-off')) {
      for (const a of nav!.querySelectorAll<HTMLElement>('.links > li > a')) {
        const c = coverNav.querySelector<HTMLElement>(`a[data-href="${a.getAttribute('href')}"]`);
        a.classList.toggle('solo', !c || !!c.hidden); // 封面上沒有這一個：離開封面才出現在頁首
        if (!c || c.hidden) continue;
        const as = getComputedStyle(a), cs = getComputedStyle(c);
        const nfs = parseFloat(as.fontSize) || 13, cfs = parseFloat(cs.fontSize) || nfs, r = cfs / nfs;
        const ar = a.getBoundingClientRect(), apl = parseFloat(as.paddingLeft) || 0, apt = parseFloat(as.paddingTop) || 0;
        const lw = ar.width - apl - (parseFloat(as.paddingRight) || 0), lh = ar.height - apt - (parseFloat(as.paddingBottom) || 0);
        const ct = document.createRange(); ct.selectNodeContents(c); const cr = ct.getBoundingClientRect();
        const st = a.style;
        st.setProperty('--lfs', cfs + 'px'); st.setProperty('--lw', lw + 'px'); st.setProperty('--lh', lh + 'px');
        st.setProperty('--llh', String(lh / nfs)); st.setProperty('--ls', String(1 / r)); // 行高照實際量到的高度，縮回去時字的高低才跟其他頁一樣
        st.setProperty('--lx', '0px'); st.setProperty('--ly', '0px'); st.setProperty('--hero-text-c', cs.color);
        // 先記下封面上分類字的中心（整頁座標），等大字排好再對準
        const nt = document.createRange(); nt.selectNodeContents(a); const nr = nt.getBoundingClientRect(); // 頁首字原本的位置（終點）
        pairs.push({ a, lx: cr.left + cr.width / 2, ly: cr.top + scrollY + cr.height / 2, ls: 1 / r, ex: 0, ey: 0, nx: nr.left + nr.width / 2, ny: nr.top + nr.height / 2 });
      }
    }
    html.classList.remove('brand-measure');
    // 大字排好後量它實際的位置，差多少就移多少：起點跟封面上的字完全重疊
    const past = html.classList.contains('brand-past');
    // 終點：縮好後的字跟其他頁頁首的字差多少，就補多少（不會在最後一下跳動）
    html.classList.add('brand-past');
    for (const q of pairs) {
      q.a.style.setProperty('--ex', '0px'); q.a.style.setProperty('--ey', '0px');
      const t = document.createRange(); t.selectNodeContents(q.a); const k = t.getBoundingClientRect();
      q.ex = q.nx - (k.left + k.width / 2); q.ey = q.ny - (k.top + k.height / 2);
      q.a.style.setProperty('--ex', q.ex + 'px'); q.a.style.setProperty('--ey', q.ey + 'px');
    }
    html.classList.remove('brand-past');
    for (const q of pairs) {
      const t = document.createRange(); t.selectNodeContents(q.a); const k = t.getBoundingClientRect();
      q.lx = q.lx - (k.left + k.width / 2); q.ly = q.ly - (k.top + k.height / 2);
      q.a.style.setProperty('--lx', q.lx + 'px'); q.a.style.setProperty('--ly', q.ly + 'px');
    }
    if (past) html.classList.add('brand-past');
    if (cssOne) {
      // 交給瀏覽器跑：把量到的數值放進變數，再把動畫接到整頁捲動上
      const st = brand!.style;
      st.setProperty('--ox', ox + 'px'); st.setProperty('--oy', oy + 'px'); st.setProperty('--big', String(big)); st.setProperty('--hc', heroColor); st.setProperty('--hw', heroWeight); st.setProperty('--bo', String(bo)); st.setProperty('--hff', heroFont); st.setProperty('--bf', bf);
      st.animation = 'brand-one linear both';
      st.setProperty('animation-timeline', 'scroll(root)');
      st.setProperty('animation-range', `0px ${range}px`);
      // 分類、搜尋接在同一段捲動上：跟名字同步
      for (const { a } of pairs) { a.style.animation = 'link-one linear both'; a.style.setProperty('animation-timeline', 'scroll(root)'); a.style.setProperty('animation-range', `0px ${range}px`); }
      if (search) { search.style.animation = 'search-in linear both'; search.style.setProperty('animation-timeline', 'scroll(root)'); search.style.setProperty('animation-range', `0px ${range}px`); }
    }
  };
  const measure = () => {
    if (!h1 || !hero) return;
    one = !reduce && h1.textContent!.trim() === brand!.textContent!.trim();
    document.documentElement.classList.toggle('brand-one', one);
    // 量好了：名稱和分類可以出現了（AME museum 字樣要等 Outfit 字型載好再量的才算，字型換過來寬度會變）
    // 封面大字的大小也要先算好（index.astro 的 fitName 算好會加 data-fit）
    const fitted = !h1.matches('.name-back h1') || !!h1.dataset.fit;
    if (fitted && (!document.documentElement.classList.contains('logo-art') || document.fonts?.check('800 1em Outfit') !== false)) document.documentElement.classList.remove('brand-wait');
    if (one) { measureOne(); return; }
    for (const { a } of pairs) { a.style.translate = ''; a.style.scale = ''; a.style.animation = ''; }
    pairs = [];
    if (search) { search.style.animation = ''; search.style.opacity = ''; }
    const t = h1.style.transform;
    h1.style.transform = 'none'; h1.style.animation = 'none'; h1.style.removeProperty('animation-timeline');
    brand!.style.animation = ''; brand!.style.removeProperty('animation-timeline'); brand!.style.opacity = '';
    const r = h1.getBoundingClientRect(), b = brand!.getBoundingClientRect();
    // 字本身的寬度和位置（標題這一行可能比字寬）
    const txt = document.createRange();
    txt.selectNodeContents(h1);
    const tr = txt.getBoundingClientRect();
    const tc = tr.left + tr.width / 2; // 字的中心
    const fs = parseFloat(getComputedStyle(h1).fontSize) || 1;
    const bfs = parseFloat(getComputedStyle(brand!).fontSize) || 20;
    h1.style.transform = t;
    // 大標題的中心捲到網站名稱中心的高度時，剛好縮完
    const meet = Math.max(40, r.top + scrollY + r.height / 2 - (b.top + b.height / 2)); // 什麼都不做時，標題跟著頁面捲到網站名稱的高度
    // 拉長到整個封面：手指滑完一整個封面才剛好縮到左上角（跟著手指走，不會一下子就播完）
    // 多出來的距離用往下推補回來，標題才會剛好停在網站名稱上；封面底部會裁掉超出的部分，所以停在封面底下一點點之前
    const hb = hero.getBoundingClientRect().bottom + scrollY;
    // 一區一畫面時封面比螢幕高：能跟著手指捲的只到「封面底部碰到螢幕底部」，之後就吸到下一區，所以在那裡縮完
    const heroEnd = document.documentElement.classList.contains('snap') && hb > innerHeight * 1.2 ? hb - innerHeight : hb - nav!.getBoundingClientRect().height - 4;
    range = Math.max(meet, heroEnd);
    dy = range - meet;
    sc = bfs / fs;
    // 縮小後左邊對齊網站名稱（文字置中時中心往左移）
    dx = b.left + (tr.width * sc) / 2 - tc;
    h1.style.transformOrigin = `${tc - r.left}px 50%`; // 以字的中心縮小
    h1.style.setProperty('--m-dx', dx + 'px');
    h1.style.setProperty('--m-dy', dy + 'px');
    h1.style.setProperty('--m-s', String(sc));
    h1.style.setProperty('--m-end', range + 'px');
    attach();
  };
  function morph() {
    // 名字不縮回頁首時（封面標題跟網站名稱不一樣）：封面上的分類一開始捲就淡掉，不然標題往下縮時會疊在它上面
    if (coverNav && !one) { const a = Math.max(0, 1 - scrollY / 80); coverNav.style.opacity = a < 1 ? String(a) : ''; coverNav.style.pointerEvents = a < 0.3 ? 'none' : ''; }
    if (!h1 || !hero || reduce) return;
    if (css) return; // 交給 CSS 捲動動畫
    if (one) {
      // 名字還大大的蓋在封面上時不擋點擊（不然點不到下面的 about）
      brand!.style.pointerEvents = scrollY < range * 0.9 ? 'none' : '';
      if (cssOne) { if (measuredAt > 0 && scrollY <= 0) measureOne(); document.documentElement.classList.toggle('brand-past', scrollY >= range - 1); return; } // 瀏覽器自己跑；捲過封面後，名字平常的樣子才換回左上角的小名字
      const y = Math.max(0, scrollY), p = Math.min(1, y / range);
      // 跟著封面一起往上（1:1，不會自己跑），同時縮小、往左移到網站名稱的位置
      brand!.style.translate = `${ox * (1 - p)}px ${oy * (1 - p)}px`;
      brand!.style.scale = String(1 + (1 / big - 1) * p); // 大字縮小（不會糊）
      // 在封面上時用封面字的顏色，最後一小段（快到頁首）才換成頁首字的顏色
      const c = Math.min(1, Math.max(0, (p - 0.85) / 0.15));
      brand!.style.color = c < 1 ? `color-mix(in srgb, ${heroColor} ${Math.round((1 - c) * 100)}%, var(--bc, var(--text)))` : '';
      brand!.style.fontWeight = c < 0.5 ? heroWeight : '';
      brand!.style.fontFamily = c < 0.5 ? heroFont : '';
      // 沉在水裡：捲到 60% 時完全浮現
      const q = Math.min(1, Math.max(0, (p - 0.25) / 0.35));
      brand!.style.opacity = bo < 1 ? String(bo + (1 - bo) * q) : '';
      brand!.style.filter = bf !== 'none' && q < 0.5 ? bf : '';
      // 分類跟名字一起縮回頁首；搜尋快到時才淡入
      for (const { a, lx, ly, ls, ex, ey } of pairs) { a.style.translate = `${lx * (1 - p) + ex * p}px ${ly * (1 - p) + ey * p}px`; a.style.scale = String(1 + (ls - 1) * p); }
      if (search) search.style.opacity = String(Math.max(0, (p - 0.6) / 0.4) * 0.8);
      document.documentElement.classList.toggle('brand-past', p >= 1);
      return;
    }
    const p = Math.min(1, Math.max(0, scrollY / range));
    if (p > 0) h1.style.transition = 'opacity .18s linear'; // 開始捲了才換（不影響一開始的淡入）；只有交接時的淡入淡出有過渡
    h1.style.transform = `translate(${dx * p}px, ${dy * p}px) scale(${1 + (sc - 1) * p})`;
    // 交接：大標題一碰到頁首就換成網站名稱（iPhone 的頁首有底色，標題鑽到頁首底下會看不到，所以不能等到最後才換）
    const nb = nav!.getBoundingClientRect().bottom, tr = h1.getBoundingClientRect();
    // 一碰到就整個換（0.18 秒），不會有兩個名字各一半同時看得到
    const k = nb > tr.top + 2 || p > 0.97 ? 1 : 0;
    h1.style.opacity = String(1 - k);
    brand!.style.transition = 'opacity .18s linear';
    brand!.style.opacity = String(k);
  }
  // 把 index.astro 的 hero-morph 動畫接到整頁捲動上（寫在這裡：CSS 壓縮時會把這幾行併壞）
  const attach = () => {
    if (!h1 || !hero || reduce || !css) return;
    h1.style.animation = 'hero-morph linear both';
    h1.style.setProperty('animation-timeline', 'scroll(root)');
    h1.style.setProperty('animation-range', `0px ${range}px`);
    // 網站名稱跟大標題交接：大標題縮到它身上時才出現
    brand!.style.animation = 'brand-in linear both';
    brand!.style.setProperty('animation-timeline', 'scroll(root)');
    brand!.style.setProperty('animation-range', `0px ${range}px`);
  };
  function frame() {
    morph();
    // 只有 Logo：往上捲出現、往下捲收起
    if (isLogo()) {
      const y = scrollY;
      if (y < lastY - 4 && y > 60) show(true);
      else if (y > lastY + 4) show(false);
      lastY = y;
    }
  }
  let raf = 0;
  addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }, { passive: true });
  addEventListener('load', () => { measure(); frame(); [400, 1500].forEach((ms) => setTimeout(() => { measure(); frame(); }, ms)); }); // 字型、圖片載入後位置會變，載完再補量兩次
  document.fonts?.ready.then(() => { measure(); frame(); }); // 網站名稱的字載好後再量一次，不然位置會偏
  document.fonts?.addEventListener?.('loadingdone', () => { measure(); frame(); });
  // 封面標題大小或位置變了（字型載好、後台側欄打開、改設定）就重量
  if (h1 && 'ResizeObserver' in window) { let t = 0; const ro = new ResizeObserver(() => { cancelAnimationFrame(t); t = requestAnimationFrame(() => { measure(); frame(); }); }); ro.observe(h1); const ht = h1.closest('.hero-text'); if (ht) ro.observe(ht); }
  // 頁首變高（iPhone 的狀態列高度晚一點才算進來）、封面變高：名稱會被推離封面標題的位置，馬上重新對準
  // 捲動中不重量（網址列伸縮會卡）；morph 回到最上面時會再量一次
  if (hero && 'ResizeObserver' in window) {
    let t = 0, last = '';
    const ro = new ResizeObserver(() => {
      const now = `${nav.offsetHeight}|${hero.offsetHeight}`; if (now === last) return; last = now;
      if (scrollY > 0) { measuredAt = scrollY; return; }
      cancelAnimationFrame(t); t = requestAnimationFrame(() => { measure(); frame(); });
    });
    ro.observe(nav, { box: 'border-box' }); ro.observe(hero, { box: 'border-box' });
  }
  // 只有寬度變了才重量（iPhone 捲動時網址列伸縮也會觸發 resize，每次重量會卡）
  let lastW = innerWidth;
  addEventListener('resize', () => { if (innerWidth === lastW) return; lastW = innerWidth; measure(); frame(); });
  addEventListener('ame:remeasure', () => { measure(); frame(); }); // Studio 改了封面（顏色、字型等）：重新量，左上角名稱跟著變
  // 後台換了排法：馬上套用
  new MutationObserver(() => { measure(); frame(); }).observe(nav, { attributes: true, attributeFilter: ['data-layout'] });
  // 按上一頁回來（iPhone 會直接拿出離開前的畫面）：重新量、重新接上捲動動畫，名稱才會在對的位置
  addEventListener('pageshow', (e) => { if (e.persisted) { measure(); frame(); } });
  measure();
  frame();
}
