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

// 顏色：右邊一個色塊，點一下在下面展開選色（最近用過／常用色／自訂色譜＋色碼），按「完成」收起
// 同一時間只展開一個；def＝沒選時用的原本顏色（顯示在色塊上，選「原本」就回到它）
let openPicker: { close: () => void } | null = null;
const RECENT = 'ame-recent-colors';
const recent = (): string[] => JSON.parse(localStorage.getItem(RECENT) || '[]');
const remember = (v: string) => v && localStorage.setItem(RECENT, JSON.stringify([v, ...recent().filter((x) => x !== v)].slice(0, 12)));
const nameOf = (v: string) => CFG.colors.find((c) => c[0] === v)?.[1] ?? v;

export function swatches(label: string, value: string, change: (v: string) => void, hint = '', def = '', onOpen?: () => void) {
  const chip = h('button.ed-chip', { 'aria-label': `選${label}` });
  const paint = () => {
    chip.style.background = value || def || '';
    chip.classList.toggle('none', !value && !def);
    chip.title = value ? nameOf(value) : '原本的顏色';
  };
  paint();
  const r = h('div.ed-row.ed-colorrow', {},
    h('div.ed-ctext', {}, h('label', {}, label), hint ? h('p.ed-hint', {}, hint) : null),
    chip,
  );
  let pk: HTMLElement | null = null;
  const set = (v: string) => { value = v; paint(); change(v); mark(); };
  const mark = () => pk?.querySelectorAll<HTMLElement>('.ed-sq').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === value)));
  const close = () => { pk?.remove(); pk = null; r.classList.remove('open'); if (openPicker?.close === close) openPicker = null; };
  // 點整列（名稱或色塊都可以）＝打開；再點一次＝收起；同一時間只開一個
  r.addEventListener('click', () => {
    if (pk) return close();
    openPicker?.close();
    onOpen?.();
    const sq = (v: string, t = nameOf(v)) => {
      const b = h('button.ed-sq', { 'data-v': v, title: t, 'aria-label': t, style: `background:${v}` });
      b.addEventListener('click', () => { set(v); hex.value = v; box.style.background = v; });
      return b;
    };
    const hex = h('input.ed-input.ed-hex', { value: value || def, placeholder: '#000000', enterkeyhint: 'done', autocapitalize: 'off', spellcheck: 'false' }) as HTMLInputElement;
    const box = h('div.ed-cbox', { style: `background:${value || def}` });
    const spec = h('div.ed-spectrum');
    const knob = h('span.ed-knob');
    spec.append(knob);
    // 色譜：左右＝色相，上半加白、下半加黑
    const pickAt = (ev: PointerEvent) => {
      const rc = spec.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (ev.clientX - rc.left) / rc.width));
      const y = Math.min(1, Math.max(0, (ev.clientY - rc.top) / rc.height));
      knob.style.left = `${x * 100}%`; knob.style.top = `${y * 100}%`;
      const v = specColor(x, y);
      hex.value = v; box.style.background = v; knob.style.background = v;
      set(v);
    };
    spec.addEventListener('pointerdown', (ev) => { ev.preventDefault(); spec.setPointerCapture(ev.pointerId); pickAt(ev); spec.onpointermove = pickAt; });
    spec.addEventListener('pointerup', () => { spec.onpointermove = null; });
    const fromHex = () => {
      let v = hex.value.trim();
      if (!v.startsWith('#')) v = '#' + v;
      if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) { v = v.toLowerCase(); box.style.background = v; set(v); }
    };
    hex.addEventListener('change', fromHex);
    hex.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); fromHex(); hex.blur(); } });
    const rc = recent();
    // 精簡：最近用過＋常用色排成一條，左右滑；下面是小色譜
    const strip = h('div.ed-sqs', {}, ...rc.map((v) => sq(v)), rc.length ? h('span.ed-sqsep') : null, ...CFG.colors.map(([v, n]) => sq(v, n)));
    pk = h('div.ed-picker', {},
      strip,
      h('div.ed-custom', {}, spec, box),
      h('div.ed-pfoot', {},
        hex,
        h('button.ed-link', { onclick: () => { set(''); hex.value = def; box.style.background = def; } }, '原本'),
        h('button.ed-btn.ed-done', { onclick: () => { remember(value); close(); } }, '完成'),
      ),
    );
    r.after(pk);
    r.classList.add('open');
    mark();
    // 色塊列捲到目前選的顏色
    requestAnimationFrame(() => { const on = strip.querySelector<HTMLElement>('[aria-checked="true"]'); if (on) strip.scrollLeft = on.offsetLeft - strip.clientWidth / 2; });
    openPicker = { close };
    requestAnimationFrame(() => pk?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  });
  return r;
}

// 色譜上的一點 → 色碼
function specColor(x: number, y: number) {
  const hh = x * 360;
  const f = (n: number) => { const k = (n + hh / 60) % 6; return 1 - Math.max(0, Math.min(k, 4 - k, 1)); };
  let [r, g, b] = [f(5), f(3), f(1)];
  if (y < 0.5) { const w = 1 - y * 2; [r, g, b] = [r, g, b].map((c) => c + (1 - c) * w); }
  else { const k = 1 - (y - 0.5) * 2; [r, g, b] = [r, g, b].map((c) => c * k); }
  return '#' + [r, g, b].map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('');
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
