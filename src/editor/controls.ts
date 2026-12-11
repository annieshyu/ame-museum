// ===== ⋮ 展開後裡面的各種控制項（同一種東西全站長得一樣、用法一樣）=====
import { CFG } from './config';
import { h } from './ui';
import { sortable } from './drag';

type Opt = [string, string]; // [存的值, 顯示的字]

export const head = (text: string, ...extra: (Node | null)[]) => h('h4', {}, text, ...extra);

// 一列：左邊名稱、右邊控制項；hint 是下方灰色小字
export function row(label: string, control: Node | null, hint = '', col = false) {
  return h(col ? 'div.ed-row.col' : 'div.ed-row', {},
    col ? h('div.ed-row-top', {}, h('label', {}, label)) : h('label', {}, label),
    control,
    hint ? h('p.ed-hint', {}, hint) : null,
  );
}

// 開關
export function toggle(label: string, on: boolean, change: (v: boolean) => void, hint = '') {
  const b = h('button.ed-sw', { role: 'switch', 'aria-checked': String(on), 'aria-label': label });
  b.addEventListener('click', () => {
    on = !on;
    b.setAttribute('aria-checked', String(on));
    change(on);
  });
  return row(label, b, hint);
}

// 幾個選項選一個（選項少：橫排按鈕）
export function seg(label: string, opts: Opt[], value: string, change: (v: string) => void, hint = '') {
  const box = h('div.ed-seg', { role: 'radiogroup', 'aria-label': label });
  for (const [v, t] of opts) {
    const b = h('button', { role: 'radio', 'aria-checked': String(v === value) }, t);
    b.addEventListener('click', () => {
      box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
      change(v);
    });
    box.append(b);
  }
  return row(label, box, hint, opts.length > 3);
}

// 幾個選項選一個（選項多：圓角標籤，會換行）
export function chips(label: string, opts: Opt[], value: string, change: (v: string) => void, hint = '') {
  const box = h('div.ed-chips', { role: 'radiogroup', 'aria-label': label });
  for (const [v, t] of opts) {
    const b = h('button', { role: 'radio', 'aria-checked': String(v === value) }, t);
    b.addEventListener('click', () => {
      box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
      change(v);
    });
    box.append(b);
  }
  return row(label, box, hint, true);
}

// 色塊：100 色左右滑；第一格（斜線）＝用預設
export function swatches(label: string, value: string, change: (v: string) => void, hint = '') {
  const name = h('span.ed-cname');
  const setName = (v: string) => (name.textContent = v ? CFG.colors.find((c) => c[0] === v)?.[1] ?? v : '預設');
  setName(value);
  const box = h('div.ed-swatches', { role: 'radiogroup', 'aria-label': label });
  const add = (v: string, title: string) => {
    const b = h('button', { role: 'radio', 'aria-checked': String(v === (value || '')), title, 'aria-label': title, style: v ? `background:${v}` : '' });
    if (!v) b.classList.add('none');
    b.addEventListener('click', () => {
      box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
      setName(v);
      change(v);
    });
    box.append(b);
  };
  add('', '預設');
  for (const [hex, n] of CFG.colors) add(hex, n);
  // 打開時，色塊列捲到選中的顏色（只捲這一列，不動整頁）
  requestAnimationFrame(() => {
    const on = box.querySelector<HTMLElement>('[aria-checked="true"]');
    if (on) box.scrollLeft = on.offsetLeft - box.clientWidth / 2 + on.offsetWidth / 2;
  });
  const r = row(label, box, hint, true);
  r.querySelector('.ed-row-top')!.append(name);
  return r;
}

// 照片：點縮圖換；有照片時可以「移除」回到預設
export function photo(label: string, src: string, pickNew: () => Promise<string | null>, clear: (() => void) | null, hint = '') {
  const thumb = h('button.ed-thumb', { 'aria-label': `換${label}` });
  const paint = (u: string) => { thumb.style.backgroundImage = u ? `url("${u}")` : ''; thumb.textContent = u ? '' : '＋'; rm && (rm.hidden = !u); };
  let rm: HTMLElement | null = null;
  if (clear) rm = h('button.ed-link', { onclick: () => { paint(''); clear(); } }, '移除');
  thumb.addEventListener('click', async () => { const u = await pickNew(); if (u) paint(u); });
  paint(src);
  return row(label, h('div.ed-photo', {}, rm, thumb), hint);
}

// 看不到的文字（例如網站簡介）：輸入框，按 done 或離開就存
export function textInput(label: string, value: string, placeholder: string, change: (v: string) => void, hint = '') {
  const i = h('input.ed-input', { value, placeholder, enterkeyhint: 'done' }) as HTMLInputElement;
  let last = value;
  const commit = () => { const v = i.value.trim(); if (v !== last) { last = v; change(v); } };
  i.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); i.blur(); } });
  i.addEventListener('blur', commit);
  return row(label, i, hint, true);
}

// 數字：－ 數字 ＋
export function stepper(label: string, value: number, min: number, max: number, unit: string, change: (v: number) => void, hint = '') {
  const n = h('span.ed-num', {}, `${value} ${unit}`);
  const set = (v: number) => { value = Math.max(min, Math.min(max, v)); n.textContent = `${value} ${unit}`; change(value); };
  return row(label, h('div.ed-seg.ed-step', {}, h('button', { 'aria-label': '減少', onclick: () => set(value - 1) }, '－'), n, h('button', { 'aria-label': '增加', onclick: () => set(value + 1) }, '＋')), hint);
}

// 日期
export function dateInput(label: string, value: string, change: (v: string) => void) {
  const i = h('input.ed-input.ed-date', { type: 'date', value }) as HTMLInputElement;
  i.addEventListener('change', () => i.value && change(i.value));
  return row(label, i);
}

// 清單：最上面輸入框新增；每列右邊 ≡ 按住拖曳排順序、✕ 刪除
export function list(label: string, items: string[], placeholder: string, change: (v: string[]) => void, show: (v: string) => string = (v) => v, hint = '') {
  const ul = h('div.ed-list');
  const read = () => [...ul.children].map((li) => (li as HTMLElement).dataset.v!);
  const addRow = (v: string, top = false) => {
    const li = h('div.ed-item', { 'data-v': v },
      h('span.ed-item-t', {}, show(v)),
      h('button.ed-x', { 'aria-label': '刪除', onclick: () => { li.remove(); change(read()); } }, '✕'),
      h('span.ed-grip', { 'aria-label': '按住拖曳' }, '≡'),
    );
    top ? ul.prepend(li) : ul.append(li);
  };
  items.forEach((v) => addRow(v));
  const i = h('input.ed-input', { placeholder, enterkeyhint: 'done' }) as HTMLInputElement;
  const add = () => { const v = i.value.trim(); if (!v) return; i.value = ''; addRow(v, true); change(read()); };
  i.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } });
  i.addEventListener('blur', add);
  sortable(ul, '.ed-item', '.ed-grip', () => change(read()));
  return row(label, h('div', {}, i, ul), hint, true);
}

// 刪除：按一次變「再按一次確認刪除」，不跳視窗
export function danger(label: string, go: () => void) {
  const b = h('button.ed-danger', {}, label);
  let armed = 0;
  b.addEventListener('click', () => {
    if (armed) { clearTimeout(armed); go(); return; }
    b.textContent = '再按一次確認刪除';
    armed = window.setTimeout(() => { armed = 0; b.textContent = label; }, 4000);
  });
  return b;
}
