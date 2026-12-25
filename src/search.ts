// ===== 搜尋（像 Apple 官網）：按放大鏡從上面展開，打字馬上出結果 =====
// 資料是建置時產生的 /search.json（src/pages/search.json.ts），第一次打開才下載
type Item = { t: string; h: string; d: string; s: string; g: string[]; x: string; u: string; i: string };
type Data = { posts: Item[]; links: { t: string; u: string }[] };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function initSearch() {
  const box = document.querySelector<HTMLElement>('[data-search-box]');
  if (!box) return;
  const input = box.querySelector('input')!;
  const out = box.querySelector<HTMLElement>('.sres')!;
  let data: Data | null = null;

  async function load() {
    if (data) return data;
    try { data = await (await fetch(`${box!.dataset.base!.replace(/\/$/, '')}/search.json`)).json(); }
    catch { data = { posts: [], links: [] }; }
    return data!;
  }
  // 找到的字標成藍色；長內文只顯示找到的那一段
  const mark = (s: string, k: string) => {
    if (!k) return esc(s);
    const i = s.toLowerCase().indexOf(k);
    return i < 0 ? esc(s) : esc(s.slice(0, i)) + '<mark>' + esc(s.slice(i, i + k.length)) + '</mark>' + esc(s.slice(i + k.length));
  };
  const around = (s: string, k: string) => {
    const i = s.toLowerCase().indexOf(k);
    if (i < 0) return '';
    const a = Math.max(0, i - 30);
    return (a ? '…' : '') + s.slice(a, i + k.length + 60) + '…';
  };
  const row = (p: Item, k: string) => {
    const sub = k && !p.s.toLowerCase().includes(k) && !p.t.toLowerCase().includes(k) ? around(p.x, k) : p.s;
    return `<a class="res" href="${p.u}">${p.i ? `<img src="${p.i}" alt="" loading="lazy">` : '<span class="res-ph"></span>'}<span><b>${mark(p.t, k)}</b><small class="lc">${esc([p.h, p.d].filter(Boolean).join(' · '))}</small>${sub ? `<small>${mark(sub, k)}</small>` : ''}</span></a>`;
  };
  async function show() {
    const d = await load();
    const k = input.value.trim().toLowerCase();
    if (!k) {
      // 還沒打字：快速連結＋最新幾篇
      out.innerHTML = (d.links.length ? `<h4>${esc(box!.dataset.quick || 'Quick links')}</h4>` + d.links.slice(0, 6).map((l) => `<a class="res link" href="${l.u}"><span>${esc(l.t)}</span></a>`).join('') : '')
        + d.posts.slice(0, 4).map((p) => row(p, '')).join('');
      return;
    }
    // #開頭＝只找有這個 tag 的（點文章、相冊上的 tag 就是這樣打開）
    if (k.startsWith('#')) {
      const hits = d.posts.filter((p) => p.g.some((x) => `#${x.toLowerCase()}` === k));
      out.innerHTML = hits.length ? hits.map((p) => row(p, '')).join('') : `<p class="snone">${esc(box!.dataset.empty || 'No results')}</p>`;
      return;
    }
    // 標題找到的排前面
    const score = (p: Item) => (p.g.some((x) => x.toLowerCase().includes(k)) ? 2 : 0) + (p.t.toLowerCase().includes(k) ? 3 : 0) + ((p.h + ' ' + p.s).toLowerCase().includes(k) ? 2 : 0) + (p.x.toLowerCase().includes(k) ? 1 : 0);
    const hits = d.posts.map((p) => [score(p), p] as const).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).map(([, p]) => p);
    const links = d.links.filter((l) => l.t.toLowerCase().includes(k));
    out.innerHTML = links.map((l) => `<a class="res link" href="${l.u}"><span>${mark(l.t, k)}</span></a>`).join('')
      + (hits.length ? hits.slice(0, 30).map((p) => row(p, k)).join('') : links.length ? '' : `<p class="snone">${esc(box!.dataset.empty || 'No results')}</p>`);
  }
  const open = (q?: string) => {
    // 選單開著就先收起來
    const mb = document.querySelector<HTMLButtonElement>('[data-menu-btn][aria-expanded="true"]');
    mb?.click();
    box.hidden = false;
    document.documentElement.classList.add('search-open');
    dispatchEvent(new Event('ame:lock'));
    if (q != null) input.value = q; // 點 tag 進來的：不叫出鍵盤，直接看結果
    else input.focus(); // iPhone 要在點擊當下 focus 才會出現鍵盤
    show();
  };
  const close = () => {
    box.hidden = true;
    document.documentElement.classList.remove('search-open');
    dispatchEvent(new Event('ame:unlock'));
  };
  // 後台改 Search 的設定：搜尋框打開給她看（游標留在 Studio）；q＝先打好的字
  addEventListener('ame:search-show', (e) => {
    const q = (e as CustomEvent).detail?.q ?? '';
    if (!box.hidden && input.value === q) return;
    input.value = q;
    box.hidden = false;
    document.documentElement.classList.add('search-open');
    show();
  });
  addEventListener('ame:search-draw', () => { if (!box.hidden) show(); });
  addEventListener('ame:search-hide', () => { if (!box.hidden) { input.value = ''; close(); } });
  document.querySelectorAll('[data-search-btn]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); open(); }));
  document.addEventListener('click', (e) => { const t = (e.target as Element).closest?.<HTMLElement>('[data-find]'); if (t) open(`#${t.dataset.find}`); });
  box.querySelector('.sclose')!.addEventListener('click', close);
  box.addEventListener('click', (e) => { if (e.target === box) close(); });
  out.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('a')) setTimeout(close, 50); });
  input.addEventListener('input', show);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !box.hidden) close();
    // 電腦：按 / 或 ⌘K 打開搜尋
    const t = e.target as HTMLElement;
    if (box.hidden && !t.closest('input, textarea, [contenteditable]') && (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key === 'k'))) {
      if (document.querySelector('.nav')?.getAttribute('data-search') === 'off') return;
      e.preventDefault();
      open();
    }
  });
}
