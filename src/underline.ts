// 頁首、頁尾的伸縮底線：滑鼠移到哪個字（iPhone 點到哪個字），底線就伸縮滑過去；平常停在目前這一頁的字下面
// 往右移時右端先走、左端後跟（往左相反），看起來像一條會伸縮的線
export function initUnderline() {
  const path = location.pathname.replace(/\/?$/, '/');
  const boxes = [...document.querySelectorAll<HTMLElement>('.nav .links, .footer-links')];
  for (const box of boxes) {
    const links = [...box.querySelectorAll<HTMLAnchorElement>(':scope > li > a, :scope .fsub a')];
    if (!links.length) continue;
    const line = document.createElement('span');
    line.className = 'uline'; line.setAttribute('aria-hidden', 'true');
    box.append(line);
    // 目前這一頁：網址一樣，或在這個資料夾裡面（首頁不算）
    const home = new URL(document.querySelector<HTMLAnchorElement>('.nav .brand')?.href || '/', location.href).pathname;
    const pth = (a: HTMLAnchorElement) => new URL(a.href, location.href).pathname.replace(/\/?$/, '/');
    const cur = links.filter((a) => pth(a) !== home && path.startsWith(pth(a))).sort((a, b) => pth(b).length - pth(a).length)[0] || null; // 最接近的那一項（頁尾小項優先）
    let at: HTMLElement | null = null, last = { l: 0, r: 0, t: 0 };
    const place = (a: HTMLElement | null, animate = true) => {
      if (!a) { line.style.opacity = '0'; at = null; return; }
      const c = ((line.offsetParent as HTMLElement) || box).getBoundingClientRect(), t = document.createRange(); t.selectNodeContents(a);
      const r = t.getBoundingClientRect();
      const l = r.left - c.left, rr = r.right - c.left, top = r.bottom - c.top + 4;
      const right = rr > last.r, slow = '.42s cubic-bezier(.2,.8,.2,1)', fast = '.22s cubic-bezier(.3,.7,.3,1)';
      line.style.transition = !animate || !at ? 'opacity .2s' : `left ${right ? slow : fast}, right ${right ? fast : slow}, top ${slow}, opacity .2s`;
      line.style.left = l + 'px'; line.style.right = (c.width - rr) + 'px'; line.style.top = top + 'px';
      line.style.opacity = '0.8'; at = a; last = { l, r: rr, t: top };
    };
    const rest = () => place(cur);
    for (const a of links) {
      a.addEventListener('mouseenter', () => place(a));
      a.addEventListener('focus', () => place(a));
      a.addEventListener('touchstart', () => place(a), { passive: true });
    }
    box.addEventListener('mouseleave', rest);
    box.addEventListener('focusout', (e) => { if (!box.contains(e.relatedTarget as Node)) rest(); });
    // 字型載入、視窗大小改變、首頁名稱縮回頁首後：重新對準（不動畫）
    const again = () => { if (at) { const a = at; at = null; place(a, false); } else rest(); };
    addEventListener('resize', again);
    document.fonts?.ready.then(again);
    new MutationObserver(again).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    rest();
  }
}
