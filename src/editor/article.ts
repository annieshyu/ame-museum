// ===== 編輯頁裡的文章內文：文字和照片在同一個框裡寫（照片可以夾在文字中間）=====
// 讀：Markdown 一段一段變成畫面；存：沒改過的段落原樣寫回去，改過的才重新轉成 Markdown
// 照片只記「哪一張」（key），名稱、地點、裁切都在 compose.ts；這裡只管它放在哪裡
import TurndownService from 'turndown';
import { marked } from 'marked';
import { h, toast } from './ui';

export type Shot = { alt: string; md: string; place: string; day: string; about: string };
export type Block = { shots: Shot[]; raw: string } | { md: string };

// 照片段落：一段裡只有 1–3 張自己的照片（兩張以上＝並排）；外面網址的圖當一般文字處理
const IMG = /!\[([^\]]*)\]\(((?!https?:|\/(?!uploads\/))[^)\s]+)(?:\s+"([^"]*)")?\)/g;

// 內文切成一段一段（空行分開；``` 裡面的空行不切）
export function parseBody(body: string): Block[] {
  const paras: string[] = [];
  let cur: string[] = [], fence = false;
  const end = () => { if (cur.length) paras.push(cur.join('\n')); cur = []; };
  for (const ln of String(body || '').replace(/\r/g, '').split('\n')) {
    if (/^\s*```/.test(ln)) fence = !fence;
    if (!fence && !ln.trim()) end(); else cur.push(ln.trimEnd());
  }
  end();
  const out: Block[] = [];
  for (let i = 0; i < paras.length; i++) {
    const found = [...paras[i].matchAll(IMG)];
    if (!found.length || found.length > 3 || paras[i].replace(IMG, '').trim()) { out.push({ md: paras[i] }); continue; }
    const shots = found.map((m) => { const [place = '', day = '', ...about] = (m[3] ?? '').split('|'); return { alt: m[1], md: m[2], place: m[3]?.includes('|') ? place : '', day, about: about.join('|') }; });
    let raw = paras[i];
    // 單張的下一段是斜體＝這張照片的介紹
    if (shots.length === 1 && /^\*[^*][\s\S]*\*$/.test(paras[i + 1] ?? '')) { shots[0].about = paras[i + 1].slice(1, -1); raw += '\n\n' + paras[++i]; }
    out.push({ shots, raw });
  }
  return out;
}

const td = new TurndownService({ headingStyle: 'atx', emDelimiter: '*', strongDelimiter: '**', bulletListMarker: '-', hr: '---', codeBlockStyle: 'fenced' });
td.addRule('pic', { filter: (n: any) => n.nodeName === 'DIV' && n.classList.contains('ed-pic'), replacement: (_c: string, n: any) => `\n\nPIC⟦${n.getAttribute('data-ks')}⟧\n\n` });
td.addRule('img', { filter: 'img', replacement: (_c: string, n: any) => { const src = n.getAttribute('data-md') || n.getAttribute('src') || ''; return src ? `![${(n.getAttribute('alt') || '').replace(/[[\]]/g, '')}](${src})` : ''; } });
const tidyMd = (s: string) => s.replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

// 外面貼進來的內容：只留文字和格式（標題、粗體、清單、連結），其他樣子都拿掉
export const cleanHtml = (html: string) => {
  const d = new DOMParser().parseFromString(html, 'text/html');
  d.querySelectorAll('style, script, meta, title, img, iframe, object').forEach((x) => x.remove());
  return marked.parse(tidyMd(td.turndown(d.body.innerHTML)), { async: false }) as string;
};

type Host = {
  look: (key: string) => { src: string; ar: number; pos: string; state: 'up' | 'ok' | 'bad' } | null; // 這張照片現在的樣子
  md: (keys: string[]) => string; // 照片段落存檔的寫法
  open: (key: string) => void; // Edit：到 Photo 那一頁
  retry: (key: string) => void;
  replace: (key: string) => void;
  pick: (put: (keys: string[]) => void, max: number) => void; // 選照片；選好後用 put 放進來
  paste: (files: File[], put: (keys: string[]) => void) => void;
  changed: () => void;
  src: (md: string) => string; // 照片檔名 → 看得到的網址
};

export function articleEditor(host: Host) {
  const el = h('div.ed-art-body', { contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Article', 'data-ph': 'Start writing…' });
  const raws = new WeakMap<Node, { md: string; html: string }>(); // 原本的寫法：畫面沒變就原樣存回去
  const blank = () => { const p = document.createElement('p'); p.append(document.createElement('br')); return p; };
  const isPic = (n: Node | null | undefined): n is HTMLElement => n instanceof HTMLElement && n.classList.contains('ed-pic');
  const ks = (n: HTMLElement) => (n.dataset.ks || '').split(',').filter(Boolean);
  const pics = () => [...el.querySelectorAll<HTMLElement>('.ed-pic')];
  let sel: { key: string; pic: HTMLElement } | null = null; // 點選的照片

  // ---- 照片 ----
  const btn = (label: string, run: () => void, cls = '', name = '') => {
    const b = h(`button${cls}`, { type: 'button', 'aria-label': name || label }, label);
    b.addEventListener('pointerdown', (e) => e.preventDefault()); // 不要把游標搶走
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); run(); });
    return b;
  };
  function paint(n: HTMLElement) {
    const keys = ks(n).filter((k) => host.look(k));
    if (!keys.length) { n.remove(); return; }
    n.dataset.ks = keys.join(',');
    n.contentEditable = 'false';
    const old = new Map([...n.querySelectorAll<HTMLElement>('.ph')].map((x) => [x.dataset.k!, x]));
    const cells = keys.map((k) => {
      const v = host.look(k)!, on = sel?.key === k;
      const c = old.get(k) ?? h('span.ph', { 'data-k': k }, h('img', { alt: '', draggable: 'false' }));
      const im = c.querySelector('img')!;
      if (im.getAttribute('src') !== v.src) im.src = v.src;
      im.style.cssText = `aspect-ratio:${v.ar};object-position:${v.pos}`;
      c.className = `ph ${v.state}${on ? ' on' : ''}`;
      c.toggleAttribute('data-bad', v.state === 'bad');
      return c;
    });
    n.replaceChildren(h('span.row', {}, ...cells), ...(sel && keys.includes(sel.key) ? [menu(n)] : []));
  }
  const menu = (n: HTMLElement) => h('span.mn', {},
    btn('Edit', () => sel && host.open(sel.key)),
    btn('Replace', () => sel && host.replace(sel.key)),
    btn('↑', () => { const p = n.previousElementSibling; if (p) { p.before(n); done(); } }, '', 'Move up'),
    btn('↓', () => { const p = n.nextElementSibling; if (p) { p.after(n); done(); } }, '', 'Move down'),
    btn('Delete', () => { const k = sel?.key; sel = null; n.dataset.ks = ks(n).filter((x) => x !== k).join(','); paint(n); done(); }, '.red'));
  const pick = (next: typeof sel) => { const was = sel?.pic; sel = next; if (was?.isConnected) paint(was); if (next) paint(next.pic); };
  const newPic = (keys: string[]) => { const n = h('div.ed-pic', { 'data-ks': keys.join(',') }); paint(n); return n; };
  // 最後面、兩組照片中間：都要有地方可以點了打字
  function tidy() {
    if (!el.lastElementChild || isPic(el.lastElementChild)) el.append(blank());
    pics().forEach((n) => { if (n.parentNode !== el) { let t: Node = n; while (t.parentNode && t.parentNode !== el) t = t.parentNode; if (t.parentNode === el) (t as Element).after(n); } });
    el.classList.toggle('empty', !el.textContent!.trim() && !pics().length && !el.querySelector('li, hr, h2, blockquote'));
  }
  function done() { tidy(); host.changed(); }

  // ---- 游標 ----
  let saved: Range | null = null;
  const keep = () => { const s = getSelection(); if (s?.rangeCount && s.anchorNode && el.contains(s.anchorNode)) saved = s.getRangeAt(0).cloneRange(); };
  const restore = () => { el.focus({ preventScroll: true }); if (saved && el.contains(saved.startContainer)) { const s = getSelection()!; s.removeAllRanges(); s.addRange(saved); } };
  const blockAt = (): HTMLElement | null => { let n: Node | null = saved && el.contains(saved.startContainer) ? saved.startContainer : null; while (n && n.parentNode !== el) n = n.parentNode; return n instanceof HTMLElement ? n : null; };
  // 照片放在游標那一段後面（那一段是空的就取代它）；沒點過內文＝放最後面
  function put(keys: string[][]) {
    let at: Element | null = (sel?.pic.isConnected ? sel.pic : null) ?? blockAt();
    if (!at) { at = el.lastElementChild; }
    const news = keys.filter((k) => k.length).map(newPic);
    if (!news.length) return;
    if (at && !isPic(at) && !at.textContent!.trim() && !at.querySelector('img, hr')) at.replaceWith(...news); else if (at) at.after(...news); else el.append(...news);
    const last = news[news.length - 1];
    if (!last.nextElementSibling) last.after(blank());
    saved = document.createRange(); saved.setStart(last.nextElementSibling!, 0); saved.collapse(true); // 接著在照片下面打字
    done();
  }

  // ---- 格式列 ----
  const cmd = (name: string, value?: string) => { restore(); document.execCommand(name, false, value); keep(); done(); };
  const block = (tag: string) => { restore(); const cur = document.queryCommandValue('formatBlock').toLowerCase(); cmd('formatBlock', cur === tag ? '<p>' : `<${tag}>`); };
  const linkIn = h('input.ed-input', { type: 'url', placeholder: 'Paste a link', enterkeyhint: 'done' }) as HTMLInputElement;
  const linkBox = h('div.lk', { hidden: true });
  const addLink = () => { const u = linkIn.value.trim(); linkBox.hidden = true; tools.hidden = false; linkIn.value = ''; if (u) cmd('createLink', /^(https?:|mailto:|\/)/.test(u) ? u : 'https://' + u); else restore(); };
  linkIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addLink(); } if (e.key === 'Escape') { linkIn.value = ''; addLink(); } });
  linkBox.append(linkIn, btn('Add', addLink, '.ok'));
  const ic = (d: string) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const tool = (name: string, face: string, run: () => void) => { const b = h('button', { type: 'button', title: name, 'aria-label': name }); b.innerHTML = face; b.addEventListener('pointerdown', (e) => e.preventDefault()); b.addEventListener('click', run); return b; };
  const tools = h('div.tl', {},
    tool('Heading', '<b>Aa</b>', () => block('h2')),
    tool('Bold', '<b>B</b>', () => cmd('bold')),
    tool('Italic', '<i>I</i>', () => cmd('italic')),
    tool('Quote', '<b>❝</b>', () => block('blockquote')),
    tool('List', ic('<path d="M9 7h11M9 12h11M9 17h11M4 7h.01M4 12h.01M4 17h.01"/>'), () => cmd('insertUnorderedList')),
    tool('Photo', ic('<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="m4 17 5-5 4 4 3-3 4 4"/><circle cx="15.5" cy="9" r="1.3"/>'), () => host.pick((k) => put(k.map((x) => [x])), 20)),
    tool('Side by side (up to three)', ic('<rect x="2.5" y="5" width="8.5" height="14" rx="1.5"/><rect x="13" y="5" width="8.5" height="14" rx="1.5"/>'), () => {
      // 點選的照片、游標旁邊的照片 → 加在它旁邊；都沒有就用選的這幾張排成一排
      const cur = sel?.pic ?? blockAt(), t = [cur, cur?.previousElementSibling].find((n) => isPic(n as Node) && ks(n as HTMLElement).length < 3) as HTMLElement | undefined;
      const room = t ? 3 - ks(t).length : 3;
      host.pick((k) => { if (t?.isConnected) { t.dataset.ks = [...ks(t), ...k].join(','); paint(t); done(); } else put([k]); }, room);
    }),
    tool('Link', ic('<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1.6 1.6M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1.6-1.6"/>'), () => { keep(); if (!saved || saved.collapsed) { toast('Select some words first'); return; } tools.hidden = true; linkBox.hidden = false; linkIn.focus(); }));
  const bar = h('div.ed-art-bar', { 'data-noswipe': '' }, tools, linkBox);

  // iPhone：打字時格式列貼在鍵盤正上方
  const vv = window.visualViewport;
  const stick = () => {
    if (!vv) return;
    const kb = innerHeight - vv.height - vv.offsetTop, on = kb > 80 && (el.contains(document.activeElement) || bar.contains(document.activeElement));
    bar.classList.toggle('kb', on); bar.style.bottom = on ? `${kb}px` : '';
  };
  vv?.addEventListener('resize', stick); vv?.addEventListener('scroll', stick);
  el.addEventListener('focus', stick); el.addEventListener('blur', () => setTimeout(stick, 50));

  el.addEventListener('focus', () => { try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch {} });
  for (const ev of ['keyup', 'pointerup', 'input']) el.addEventListener(ev, keep);
  el.addEventListener('input', () => { if (!el.firstElementChild) el.append(blank()); done(); });
  el.addEventListener('click', (e) => {
    const t = e.target as HTMLElement, c = t.closest<HTMLElement>('.ph');
    if (t.closest('a')) e.preventDefault();
    if (!c) { if (sel && !t.closest('.mn')) pick(null); return; }
    const n = c.closest<HTMLElement>('.ed-pic')!;
    if (c.hasAttribute('data-bad')) return host.retry(c.dataset.k!);
    pick(sel?.key === c.dataset.k ? null : { key: c.dataset.k!, pic: n });
  });
  // 貼上：照片放進來；文字只留格式
  el.addEventListener('paste', (e) => {
    const d = e.clipboardData; if (!d) return;
    e.preventDefault(); keep();
    const html = d.getData('text/html'), text = d.getData('text/plain'), files = [...d.files].filter((f) => f.type.startsWith('image/'));
    const inline = /^\s*[^\n]*\s*$/.test(text);
    if (html && !inline) document.execCommand('insertHTML', false, cleanHtml(html));
    else if (text && inline) document.execCommand('insertText', false, text.trim());
    else if (text) { const x = document.createElement('div'); x.append(...text.split(/\n+/).filter((t) => t.trim()).map((t) => h('p', {}, t.trim()))); document.execCommand('insertHTML', false, x.innerHTML); }
    keep();
    if (files.length) host.paste(files, (k) => put(k.map((x) => [x])));
    done();
  });

  // ---- 一段 Markdown → 畫面 ----
  function toNodes(md: string): Node[] {
    const lock = /^\s*(```|<|\|)/.test(md) || /<\/?[a-z][^>]*>/i.test(md); // 程式碼、嵌入的網頁、表格：整塊留著，不在這裡改
    if (lock) { const p = h('pre.raw', { contenteditable: 'false' }, md); raws.set(p, { md, html: p.innerHTML }); return [p]; }
    const t = document.createElement('template');
    t.innerHTML = marked.parse(md, { async: false }) as string;
    t.content.querySelectorAll('img').forEach((i) => { const s = i.getAttribute('src') || ''; if (!/^https?:/.test(s)) { i.dataset.md = s; i.src = host.src(s); } });
    const kids = [...t.content.children];
    if (kids.length === 1) raws.set(kids[0], { md, html: kids[0].innerHTML });
    return kids;
  }

  const textNodes = () => [...el.childNodes].filter((n) => !isPic(n));
  const nodeMd = (n: Node, pic: (keys: string[]) => string): string => {
    if (isPic(n)) return pic(ks(n));
    if (!(n instanceof HTMLElement)) return n.textContent!.trim() ? tidyMd(td.turndown(h('p', {}, n.textContent!) as any)) : '';
    const r = raws.get(n);
    if (r && r.html === n.innerHTML) return r.md;
    return tidyMd(td.turndown(n.outerHTML)).replace(/PIC⟦([^⟧]*)⟧/g, (_m, k) => pic(k.split(',').filter(Boolean)));
  };

  return {
    el, bar,
    // 整篇放進來；照片段落給 key
    load(blocks: ({ keys: string[] } | { md: string })[]) { sel = null; saved = null; el.replaceChildren(...blocks.flatMap((b) => ('keys' in b ? [newPic(b.keys)] : toNodes(b.md)))); tidy(); },
    keys: () => pics().flatMap(ks),
    sync: () => pics().forEach(paint), // 照片傳好、裁好：換成新的樣子
    // 照這個順序放（相冊改了順序、加減照片後換成文章）：原本的位置照用，多的放最後
    order(keys: string[]) {
      const left = [...keys];
      for (const n of pics()) { n.dataset.ks = left.splice(0, ks(n).length).join(','); paint(n); }
      left.forEach((k) => { const n = newPic([k]), end = el.lastElementChild; if (end && !isPic(end) && !end.textContent!.trim()) end.before(n); else el.append(n); });
      tidy();
    },
    append(keys: string[]) { put(keys.map((k) => [k])); },
    md: (pic: (keys: string[]) => string = host.md) => [...el.childNodes].map((n) => nodeMd(n, pic)).filter(Boolean).join('\n\n'),
    textMd: () => textNodes().map((n) => nodeMd(n, () => '')).filter(Boolean).join('\n\n'),
    text: () => textNodes().map((n) => n.textContent!.trim()).filter(Boolean).join(' '),
    // Preview 用：每一段的樣子（照片段落回傳 key）
    parts: () => [...el.childNodes].flatMap((n): ({ keys: string[] } | { html: string })[] => {
      if (isPic(n)) return [{ keys: ks(n) }];
      if (!(n instanceof HTMLElement)) return n.textContent!.trim() ? [{ html: h('p', {}, n.textContent!).outerHTML }] : [];
      if (!n.textContent!.trim() && !n.matches('hr') && !n.querySelector('img')) return [];
      if (n.matches('pre.raw')) return [{ html: marked.parse(raws.get(n)?.md || n.textContent!, { async: false }) as string }];
      return [{ html: n.outerHTML }];
    }),
    off() { vv?.removeEventListener('resize', stick); vv?.removeEventListener('scroll', stick); },
  };
}
