// ===== 內文：長按整段變成可以打字，鍵盤上方有格式列（標題、粗體、斜體、引言、清單、連結、照片）=====
// 存檔時把畫面上的內文轉回 Markdown（網站內文的檔案格式）
import TurndownService from 'turndown';
import { load, getField, saveField } from './store';
import { h, toast } from './ui';
import { uploadImage } from './files';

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

let active: HTMLElement | null = null;

export function editBody(el: HTMLElement, file: string) {
  if (active) return;
  active = el;
  const original = el.innerHTML;
  // 先進入編輯、叫出鍵盤（iPhone 要在手指動作當下）
  el.contentEditable = 'true';
  el.classList.add('ed-editing', 'ed-body');
  el.focus();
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
  const linkInput = h('input.ed-input', { placeholder: '貼網址', type: 'url', enterkeyhint: 'done' }) as HTMLInputElement;
  const addLink = () => {
    const u = linkInput.value.trim();
    linkBox.hidden = true;
    tools.hidden = false;
    if (u) cmd('createLink', /^https?:|^\//.test(u) ? u : 'https://' + u);
    linkInput.value = '';
  };
  linkInput.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addLink(); } });
  linkBox.append(linkInput, h('button.ed-fmt-ok', { onclick: addLink }, '加入'));

  const btn = (label: string, title: string, run: () => void) => {
    const b = h('button', { title, 'aria-label': title }, label);
    b.addEventListener('pointerdown', (e) => e.preventDefault()); // 按格式鍵時鍵盤不要收起來
    b.addEventListener('click', run);
    return b;
  };
  const tools = h('div.ed-fmt-tools', {},
    btn('標題', '大標題', () => block('h2')),
    btn('B', '粗體', () => cmd('bold')),
    btn('I', '斜體（照片下一行的斜體字＝圖說）', () => cmd('italic')),
    btn('❝', '引言', () => block('blockquote')),
    btn('• 清單', '清單', () => cmd('insertUnorderedList')),
    btn('🔗', '連結', () => { keep(); tools.hidden = true; linkBox.hidden = false; linkInput.focus(); }),
    btn('🖼', '插入照片', async () => {
      keep();
      const up = await uploadImage();
      if (!up) return;
      cmd('insertHTML', `<p><img src="${up.url}" data-md="${up.value}" alt=""></p><p><br></p>`);
    }),
    btn('完成', '完成並存檔', () => finish()),
  );
  tools.lastElementChild!.classList.add('ed-fmt-done');
  const bar = h('div.ed-fmt', {}, tools, linkBox);
  document.body.append(bar);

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
    if (!el.contains(t) && !bar.contains(t)) finish();
  };
  setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);

  async function finish() {
    document.removeEventListener('pointerdown', outside, true);
    vv?.removeEventListener('resize', stick);
    vv?.removeEventListener('scroll', stick);
    bar.remove();
    el.contentEditable = 'false';
    el.removeAttribute('contenteditable');
    el.classList.remove('ed-editing', 'ed-body');
    active = null;
    if (el.innerHTML === original) return;
    await ready;
    // 讀不到原本的照片檔名就不存，免得照片連結壞掉
    if (!mapped && el.querySelector('img:not([data-md])')) { toast('沒存成功：讀不到內文檔案，請確認網路後再改一次'); el.innerHTML = original; return; }
    const md = td.turndown(el.innerHTML).replace(/\n{3,}/g, '\n\n').trim();
    saveField(file, 'body', `\n${md}\n`, '改內文');
  }
}
