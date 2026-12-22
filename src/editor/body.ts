// ===== 內文：點一下（或長按）整段變成可以打字，像 Notes；下方有格式列（標題、粗體、斜體、引言、清單、照片、並排、連結）=====
// 點內文裡的照片：跳出照片選單（換照片、圖說、上移、下移、刪除）
// 存檔時把畫面上的內文轉回 Markdown（網站內文的檔案格式）
import TurndownService from 'turndown';
import { load, getField, saveField } from './store';
import { h, toast } from './ui';
import { uploadImage } from './files';
import { caretAt } from './text';

// 內文裡照片的寫法：![說明](網址)
const IMG = /!\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^"']*["'])?\s*\)/g;

const td = new TurndownService({ headingStyle: 'atx', emDelimiter: '*', strongDelimiter: '**', bulletListMarker: '-', hr: '---', codeBlockStyle: 'fenced' });
td.keep(['iframe', 'video', 'audio']);
// 照片寫回原本的檔名（網站上顯示的是壓縮過的版本）
td.addRule('img', {
  filter: 'img',
  replacement: (_c: string, node: any) => {
    const src = node.getAttribute('data-md') || node.getAttribute('src') || '';
    return src ? `![${(node.getAttribute('alt') || '').replace(/[[\]]/g, '')}](${src})` : '';
  },
});

// 照片的作品標籤（Studio 發文做的，見 astro.config.mjs）：存回原本的寫法 ![名稱](網址 "地點|日期") 和下一段斜體介紹
td.addRule('plabel', {
  filter: (node: any) => node.nodeName === 'DIV' && node.classList.contains('plabel'),
  replacement: (_c: string, node: any) => `\n\nPL⟦${node.getAttribute('data-label') || '|'}⟧⟦${(node.querySelector('.pl-a')?.textContent || '').replace(/⟧/g, '')}⟧\n\n`,
});
const unLabel = (md: string) => md.replace(/(!\[[^\]]*\]\([^)\s]+)\)\s*PL⟦([^⟧]*)⟧⟦([^⟧]*)⟧/g, (_m, img, lab, about) => `${img} "${lab}")${about.trim() ? `\n\n*${about.trim()}*` : ''}`).replace(/PL⟦[^⟧]*⟧⟦[^⟧]*⟧/g, '');

let active: HTMLElement | null = null;

export function editBody(el: HTMLElement, file: string, at?: { x: number; y: number; img?: HTMLImageElement | null }) {
  if (active) return;
  active = el;
  const original = el.innerHTML;
  // 先進入編輯、叫出鍵盤（iPhone 要在手指動作當下）
  el.contentEditable = 'true';
  el.classList.add('ed-editing', 'ed-body');
  el.focus();
  if (at) caretAt(at); // 游標放在點的位置
  // 背景讀內文檔案，對應每張照片原本的檔名（存檔時寫回原檔名）
  let mapped = false;
  const ready = load(file).then((d) => {
    const urls = [...String(getField(d, 'body') || '').matchAll(IMG)].map((m) => m[1]);
    el.querySelectorAll('img').forEach((img, i) => { if (urls[i] && !img.dataset.md) img.dataset.md = urls[i]; });
    mapped = true;
  }).catch(() => {});

  // ---- 格式列 ----
  let saved: Range | null = null; // 記住游標位置（點連結輸入框時會失去焦點）
  const keep = () => { const s = getSelection(); if (s && s.rangeCount && el.contains(s.anchorNode)) saved = s.getRangeAt(0).cloneRange(); };
  const restore = () => { if (saved) { const s = getSelection()!; s.removeAllRanges(); s.addRange(saved); } };
  const cmd = (name: string, value?: string) => { el.focus(); restore(); document.execCommand(name, false, value); keep(); };
  const block = (tag: string) => {
    const cur = document.queryCommandValue('formatBlock').toLowerCase();
    cmd('formatBlock', cur === tag ? '<p>' : `<${tag}>`);
  };
  const linkBox = h('div.ed-fmt-link', { hidden: true });
  const linkInput = h('input.ed-input', { placeholder: 'Paste a link', type: 'url', enterkeyhint: 'done' }) as HTMLInputElement;
  const addLink = () => {
    const u = linkInput.value.trim();
    linkBox.hidden = true;
    tools.hidden = false;
    if (u) cmd('createLink', /^https?:|^\//.test(u) ? u : 'https://' + u);
    linkInput.value = '';
  };
  linkInput.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addLink(); } });
  linkBox.append(linkInput, h('button.ed-fmt-ok', { onclick: addLink }, 'Add'));

  const btn = (label: string, title: string, run: () => void, name = '') => {
    const b = h('button', { title, 'aria-label': title }, h('span.ed-fi', {}, label), name ? h('small', {}, name) : null);
    b.addEventListener('pointerdown', (e) => e.preventDefault()); // 按格式鍵時鍵盤不要收起來
    b.addEventListener('click', run);
    return b;
  };
  // 新照片的 HTML
  const imgHtml = (up: { url: string; value: string }) => `<img src="${up.url}" data-md="${up.value}" alt="">`;
  // 游標所在的那一段（內文最外層的那一塊）
  const blockAt = (): HTMLElement | null => {
    restore();
    let n: Node | null = getSelection()?.anchorNode ?? null;
    while (n && n.parentNode !== el) n = n.parentNode;
    return n instanceof HTMLElement ? n : null;
  };
  const isPhotoP = (n: Element | null): n is HTMLElement => !!n && n.tagName === 'P' && !!n.querySelector(':scope > img');
  // Studio 發文做的文章（照片有作品標籤）：照片只在 Studio 的 Edit 裡加、刪、排（同一頁不放兩個一樣的功能）
  const viaStudio = !!el.querySelector('.plabel');
  el.querySelectorAll('.plabel').forEach((x) => x.setAttribute('contenteditable', 'false')); // 標籤在 Studio 的 Edit 裡改
  const tools = h('div.ed-fmt-tools', {},
    btn('Aa', 'Heading', () => block('h2'), 'Heading'),
    btn('B', 'Bold', () => cmd('bold'), 'Bold'),
    btn('I', 'Italic', () => cmd('italic'), 'Italic'),
    btn('❝', 'Quote', () => block('blockquote'), 'Quote'),
    btn('•≡', 'List', () => cmd('insertUnorderedList'), 'List'),
    viaStudio ? null : btn('▢', 'Insert photo', async () => {
      keep();
      const up = await uploadImage();
      if (!up) return;
      cmd('insertHTML', `<p>${imgHtml(up)}</p><p><br></p>`);
    }, 'Photo'),
    viaStudio ? null : btn('▢▢', 'Side by side (up to three)', async () => {
      keep();
      // 選中的照片、游標所在或上一段的照片 → 加在它旁邊；都沒有就新開一段
      const cur = selImg?.closest('p') ?? blockAt();
      const target = [cur, cur?.previousElementSibling ?? null].find((n) => isPhotoP(n) && n.querySelectorAll(':scope > img').length < 3) as HTMLElement | undefined;
      const up = await uploadImage();
      if (!up) return;
      if (target) target.insertAdjacentHTML('beforeend', imgHtml(up));
      else { cmd('insertHTML', `<p>${imgHtml(up)}</p><p><br></p>`); toast('Tap Side by side again to add the next photo'); }
      closeMenu();
    }, 'Side by side'),
    btn('🔗', 'Link', () => { keep(); tools.hidden = true; linkBox.hidden = false; linkInput.focus(); }, 'Link'),
    btn('Done', 'Done and save', () => finish()),
  );
  tools.lastElementChild!.classList.add('ed-fmt-done');
  const bar = h('div.ed-fmt', {}, tools, linkBox);
  document.body.append(bar);

  // ---- 照片選單：點內文裡的照片 ----
  let selImg: HTMLImageElement | null = null;
  const menu = h('div.ed-pmenu', { hidden: true });
  const unit = (p: HTMLElement) => { const c = p.nextElementSibling; return c && c.tagName === 'P' && c.children.length === 1 && c.firstElementChild!.tagName === 'EM' && c.textContent === c.firstElementChild!.textContent ? [p, c as HTMLElement] : [p]; };
  const mbtn = (label: string, run: () => void, cls = '') => { const b = h(`button${cls}`, { type: 'button' }, label); b.addEventListener('pointerdown', (e) => e.preventDefault()); b.addEventListener('click', (e) => { e.stopPropagation(); run(); }); return b; };
  menu.append(
    mbtn('Replace', async () => { const img = selImg; if (!img) return; const up = await uploadImage(); if (!up) return; img.src = up.url; img.removeAttribute('srcset'); img.dataset.md = up.value; place(); }),
    mbtn('Caption', () => {
      const p = selImg?.closest('p'); if (!p) return;
      const u = unit(p);
      let cap = u[1];
      if (!cap) { cap = h('p', {}, h('em', {}, 'Caption')) as HTMLElement; p.after(cap); }
      closeMenu();
      const r = document.createRange(); r.selectNodeContents(cap.querySelector('em')!); const sel = getSelection()!; sel.removeAllRanges(); sel.addRange(r); el.focus();
    }),
    mbtn('↑', () => { const p = selImg?.closest('p'); if (!p) return; const u = unit(p); let prev = u[0].previousElementSibling; if (!prev) return; const pu = prev.previousElementSibling; if (pu && unit(pu as HTMLElement)[1] === prev) prev = pu; prev.before(...u); place(); }),
    mbtn('↓', () => { const p = selImg?.closest('p'); if (!p) return; const u = unit(p); let next = u[u.length - 1].nextElementSibling as HTMLElement | null; if (!next) return; const nu = unit(next); next = nu[nu.length - 1]; next.after(...u); place(); }),
    mbtn('Delete', () => {
      const img = selImg; if (!img) return; const p = img.closest('p') as HTMLElement | null;
      img.remove();
      if (p && !p.querySelector('img') && !p.textContent!.trim()) unit(p).forEach((n) => n.remove());
      closeMenu();
    }, '.del'),
  );
  document.body.append(menu);
  const place = () => {
    if (!selImg || !selImg.isConnected) return closeMenu();
    const r = selImg.getBoundingClientRect();
    menu.hidden = false;
    menu.style.left = `${Math.max(8, r.left + scrollX + 12)}px`;
    menu.style.top = `${Math.max(scrollY + 60, r.top + scrollY + 12)}px`;
  };
  const closeMenu = () => { selImg?.classList.remove('ed-imgsel'); selImg = null; menu.hidden = true; };
  const pickImg = (img: HTMLImageElement) => { selImg?.classList.remove('ed-imgsel'); selImg = img; img.classList.add('ed-imgsel'); place(); };
  // 掛在 document 的捕捉階段（編輯中的點擊會被 text.ts 擋下，不會傳到內文本身）
  const onImg = (e: MouseEvent) => {
    const t = e.target as HTMLElement;
    if (menu.contains(t)) return;
    const img = t.closest('img');
    if (img && el.contains(img) && !viaStudio) { e.preventDefault(); pickImg(img as HTMLImageElement); } else if (selImg) closeMenu();
  };
  document.addEventListener('click', onImg, true);
  if (at?.img && el.contains(at.img) && !viaStudio) pickImg(at.img);

  // iPhone：格式列貼在鍵盤正上方
  const vv = window.visualViewport;
  const stick = () => {
    if (!vv) return;
    const kb = innerHeight - vv.height - vv.offsetTop;
    bar.style.bottom = kb > 80 ? `${kb}px` : '';
    bar.classList.toggle('kb', kb > 80);
  };
  vv?.addEventListener('resize', stick);
  vv?.addEventListener('scroll', stick);
  stick();
  el.addEventListener('keyup', keep);
  el.addEventListener('pointerup', keep);

  // 點內文和格式列以外的地方＝完成
  const outside = (e: PointerEvent) => {
    const t = e.target as HTMLElement;
    if (!el.contains(t) && !bar.contains(t) && !menu.contains(t)) finish();
  };
  setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);

  async function finish() {
    document.removeEventListener('pointerdown', outside, true);
    vv?.removeEventListener('resize', stick);
    vv?.removeEventListener('scroll', stick);
    bar.remove();
    closeMenu();
    menu.remove();
    document.removeEventListener('click', onImg, true);
    el.contentEditable = 'false';
    el.removeAttribute('contenteditable');
    el.classList.remove('ed-editing', 'ed-body');
    active = null;
    if (el.innerHTML === original) return;
    await ready;
    // 讀不到原本的照片檔名就不存，免得照片連結壞掉
    if (!mapped && el.querySelector('img:not([data-md])')) { toast('Not saved: could not read the post. Check the connection and try again'); el.innerHTML = original; return; }
    const md = unLabel(td.turndown(el.innerHTML)).replace(/\n{3,}/g, '\n\n').trim();
    saveField(file, 'body', `\n${md}\n`, '改內文');
  }
}
