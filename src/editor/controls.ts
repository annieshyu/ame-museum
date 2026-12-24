// ===== ⋮ 展開後裡面的各種控制項（同一種東西全站長得一樣、用法一樣）=====
import { CFG } from './config';
import { h, icon } from './ui';
import { sortable } from './drag';
import { undoToast } from './gesture';
import { LEVELS, pct, THEME_COLORS } from '../theme-css';

type Opt = [string, string]; // [存的值, 顯示的字]

// 一列：左邊名稱、右邊控制項（Ann 12/22：Studio 不放中文說明，hint 不顯示，留著參數給舊的呼叫）
export function row(label: string, control: Node | null, _hint = '', col = false) {
  return h(col ? 'div.ed-row.col' : 'div.ed-row', {},
    col ? h('div.ed-row-top', {}, h('label', {}, label)) : h('label', {}, label),
    control,
  );
}

// ===== 面板的結構（Ann 12/24：照 iPhone Settings）=====
// 一組＝灰色小標題＋一張卡片；卡片裡一列一個設定、列跟列之間細線，不再套框、不縮排。選項多的那一列有 ›，點了進下一頁
export const drawer = (title: string, ...kids: (Node | null | false)[]) =>
  h('section.ed-drawer2', {}, title ? h('h3.ed-dh', {}, title) : null, h('div.ed-card', {}, h('div.ed-cardin', {}, ...(kids.filter(Boolean) as Node[]))));
// 沒有放進卡片的列：連著的幾列合成一張卡片
export function cards(kids: (Node | null | false)[]): Node[] {
  const out: Node[] = [];
  let run: Node[] = [];
  const flush = () => { if (run.length) out.push(drawer('', ...run)); run = []; };
  for (const k of kids) if (k) (k as HTMLElement).matches?.('.ed-drawer2') ? (flush(), out.push(k)) : run.push(k);
  flush();
  return out;
}
// 條件選項：就是觸發它的那一列的下一列；on＝現在要不要出現
export function sub(on: boolean, ...kids: (Node | null | false)[]) {
  const s = h('div.ed-sub', {}, ...(kids.filter(Boolean) as Node[]));
  s.hidden = !on;
  return s;
}
// 打開／收起條件選項：在原位展開，不跳
export function reveal(s: HTMLElement, on: boolean) {
  if (!!s.hidden === !on) return;
  s.hidden = !on;
  if (on) { s.classList.remove('ed-grow'); void s.offsetWidth; s.classList.add('ed-grow'); }
}

// ---- 下一頁（›）----
// 最外層那頁和每個下一頁都是 .ed-pg，同一時間只顯示一頁；左上角的 ‹ 回上一頁
type NavRow = HTMLElement & { _page: HTMLElement; _upd: () => void };
type Page = { key: string; title: string; el: HTMLElement; y: number };
let body: HTMLElement | null = null;
let stack: Page[] = [];
let onPage: (title: string, back: string) => void = () => {}; // 換頁時改上面那一列的名稱
const top = () => stack[stack.length - 1];
const quit = () => { const a = document.activeElement as HTMLElement | null; if (a && body?.contains(a)) a.blur(); openPicker?.close(); }; // 打到一半的字先存
function arrive() {
  body!.dataset.path = JSON.stringify(stack.slice(1).map((x) => x.key));
  onPage(stack.length > 1 ? top().title : '', stack.length > 1 ? stack[stack.length - 2].title : '');
}
// 面板剛打開（或重畫）：從最外層開始；重畫時回到原本那一頁、原本的位置
export function startPages(b: HTMLElement, title: string, kids: Node[], change: typeof onPage, keep = false) {
  const was = keep ? stack.slice(1).map((x) => x.key) : [], ys = keep ? [...stack.slice(0, -1).map((x) => x.y), b.scrollTop] : [];
  body = b; onPage = change;
  const el = h('div.ed-pg', {}, ...kids);
  b.replaceChildren(el);
  stack = [{ key: '', title, el, y: 0 }];
  arrive();
  for (const k of was) if (!openPage(k, false)) break;
  stack.forEach((x, i) => (x.y = ys[i] ?? 0));
  if (keep) b.scrollTop = top().y;
}
export function openPage(key: string, move = true) {
  const r = [...(top()?.el.querySelectorAll<HTMLElement>('.ed-nav') ?? [])].find((x) => x.dataset.page === key) as NavRow | undefined;
  if (!r || !body) return false;
  quit();
  top().y = body.scrollTop;
  top().el.hidden = true;
  // 這一頁改的是網站上的哪裡（at）、要不要打開搜尋框示範（demo）：跟那一列一樣
  for (const k of ['at', 'demo']) { const v = r.closest<HTMLElement>(`[data-${k}]`)?.dataset[k]; if (v != null) r._page.dataset[k] = v; }
  r._page.className = 'ed-pg' + (move ? ' in' : '');
  body.append(r._page);
  stack.push({ key, title: r.dataset.title!, el: r._page, y: 0 });
  body.scrollTop = 0;
  arrive();
  return true;
}
// 回上一頁；已經在最外層＝false
export function backPage() {
  if (stack.length < 2 || !body) return false;
  quit();
  stack.pop()!.el.remove();
  const el = top().el;
  el.hidden = false;
  el.className = 'ed-pg back';
  el.querySelectorAll<NavRow>('.ed-nav').forEach((r) => r._upd()); // 右邊的灰字換成剛選的
  body.scrollTop = top().y;
  arrive();
  return true;
}
// 有 › 的一列：右邊灰字＝現在的值
export function page(key: string, title: string, value: (() => string) | null, ...kids: (Node | null | false)[]) {
  const v = h('span.ed-val');
  const r = h('button.ed-row.ed-nav', { type: 'button', 'data-page': key, 'data-title': title }, h('span.ed-lab', {}, title), v, h('i.ed-go', { 'aria-hidden': 'true' })) as unknown as NavRow;
  r._page = h('div.ed-pg', {}, ...cards(kids));
  r._upd = () => { v.textContent = value?.() ?? ''; };
  r._upd();
  r.addEventListener('click', () => openPage(key));
  return r;
}
// 一個開關＋好幾個它的設定：那一列寫 On／Off，點進去最上面是開關，關掉就只剩開關
export function switchPage(key: string, title: string, on: boolean, change: (v: boolean) => void, ...kids: (Node | null | false)[]) {
  const more = drawer('', ...kids);
  more.hidden = !on;
  return page(key, title, () => (on ? 'On' : 'Off'), drawer('', toggle(title, on, (v) => { on = v; change(v); reveal(more, v); })), more);
}
// 連結列（例如 View stats ↗）
export const linkRow = (label: string, href: string) => h('a.ed-row.ed-linkrow', { href, target: '_blank', rel: 'noopener' }, label);

// 一整頁的選項：每個選項一列，選到的右邊有 ✓
const optRow = (role: string, on: boolean, text: string, face?: [string, string]) =>
  h('button.ed-row.ed-opt', { type: 'button', role, 'aria-checked': String(on) }, face ? h('span.ed-aa', { style: face[0] ? `font-family:${face[0]}` : '' }, face[1]) : null, h('span.ed-lab', {}, text), h('i.ed-ck', { 'aria-hidden': 'true' }, '✓'));
// 複選（例如 Show in、Card shows）；sum＝那一列右邊寫什麼（沒給就寫選到的名稱）
export function multi(label: string, opts: Opt[], values: string[], change: (v: string[]) => void, each?: (v: string, on: boolean) => void, sum?: (n: number) => string) {
  const cur = new Set(values);
  const box = h('div.ed-opts', { role: 'group', 'aria-label': label });
  for (const [v, t] of opts) {
    const b = optRow('checkbox', cur.has(v), t);
    b.addEventListener('click', () => {
      const on = !cur.has(v);
      on ? cur.add(v) : cur.delete(v);
      b.setAttribute('aria-checked', String(on));
      each?.(v, on);
      change(opts.map((o) => o[0]).filter((x) => cur.has(x)));
    });
    box.append(b);
  }
  return page(label, label, () => (cur.size ? sum?.(cur.size) ?? opts.filter((o) => cur.has(o[0])).map((o) => o[1]).join(', ') : 'None'), box);
}
// 選一個（選項多）；face＝每個選項前面的字樣（字型：用那個字型寫）
export function choice(label: string, opts: Opt[], value: string, change: (v: string) => void, face?: (v: string) => [string, string]) {
  const box = h('div.ed-opts', { role: 'radiogroup', 'aria-label': label });
  for (const [v, t] of opts) {
    const b = optRow('radio', v === value, t, face?.(v));
    b.addEventListener('click', () => {
      value = v;
      box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
      change(v);
    });
    box.append(b);
  }
  return page(label, label, () => opts.find((o) => o[0] === value)?.[1] ?? '', box);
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
  return row(label, box, hint);
}

// 顏色：右邊一個色塊，點一下在下面展開選色（最近用過／常用色／自訂色譜＋色碼），按「完成」收起
// 同一時間只展開一個；def＝沒選時用的原本顏色（顯示在色塊上，選「原本」就回到它）
let openPicker: { close: () => void } | null = null;
const RECENT = 'ame-recent-colors';
const recent = (): string[] => JSON.parse(localStorage.getItem(RECENT) || '[]');
const remember = (v: string) => v && localStorage.setItem(RECENT, JSON.stringify([v, ...recent().filter((x) => x !== v)].slice(0, 12)));
const nameOf = (v: string) => THEME_COLORS.find((c) => c[0] === v.toLowerCase())?.[1] ?? v; // 主題色有名字，其他寫色碼（Studio 全英文）

// 顏色＋透明度存成一個色碼：#rrggbb（100%）或 #rrggbbaa
const splitA = (v: string): [string, number] => { const m = /^(#[0-9a-f]{6})([0-9a-f]{2})$/i.exec(v || ''); return m ? [m[1], Math.round((parseInt(m[2], 16) / 255) * 20) * 5] : [v || '', 100]; };
const full = (v: string) => (/^#[0-9a-f]{3}$/i.test(v) ? '#' + [...v.slice(1)].map((c) => c + c).join('') : v);
const joinA = (hex: string, a: number) => (!hex || a >= 100 ? hex : full(hex) + Math.round((a / 100) * 255).toString(16).padStart(2, '0'));

// text：文字的顏色 → 多一條 Opacity；給函式＝還沒選顏色時，網站上現在是什麼顏色
export function swatches(label: string, saved: string, commit: (v: string) => void, hint = '', def = '', onOpen?: () => void, text: boolean | (() => string) = false) {
  if (!def && typeof text === 'function') def = text(); // 沒選過：色塊顯示網站上現在的顏色
  let [value, op] = splitA(saved);
  let auto = !value; // 還沒自己選顏色
  const change = (v: string) => commit(op >= 100 && auto ? '' : joinA(v, op));
  const chip = h('button.ed-chip', { 'aria-label': label });
  const paint = () => {
    chip.style.background = joinA(value || def, op) || '';
    chip.classList.toggle('none', !value && !def);
    chip.title = value ? nameOf(value) : 'Default';
  };
  paint();
  const r = h('div.ed-row.ed-colorrow', {},
    h('div.ed-ctext', {}, h('label', {}, label)),
    chip,
  );
  let pk: HTMLElement | null = null;
  let moved = (_v: string) => {};
  const set = (v: string) => { value = v; auto = !v; if (!v) op = 100; paint(); change(v); mark(); moved(v || def); };
  // 透明度：拖的時候網站馬上變；沒選過顏色就用現在看到的顏色
  const opacity = () => {
    const go = (n: number) => { op = n; if (!value) value = def || (typeof text === 'function' ? text() : '') || '#f5f5f7'; paint(); change(value); if (n >= 100 && auto) value = ''; };
    return slider('Opacity', op, { min: 0, max: 100, def: 100 }, go, go);
  };
  const mark = () => pk?.querySelectorAll<HTMLElement>('.ed-sq').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v!.toLowerCase() === (value || def).toLowerCase())));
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
    const knobAt = (x: number, y: number, v: string) => { knob.style.left = `${x * 100}%`; knob.style.top = `${y * 100}%`; knob.style.background = v; };
    const knobTo = (v: string) => { if (/^#[0-9a-f]{3,8}$/i.test(v)) knobAt(...specAt(full(v)), v); }; // 圓點停在現在的顏色上
    knobTo(value || def);
    moved = knobTo;
    // 色譜：左右＝色相，上半加白、下半加黑
    const pickAt = (ev: PointerEvent) => {
      const rc = spec.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (ev.clientX - rc.left) / rc.width));
      const y = Math.min(1, Math.max(0, (ev.clientY - rc.top) / rc.height));
      const v = specColor(x, y);
      hex.value = v; box.style.background = v;
      set(v); knobAt(x, y, v); // 停在手指的位置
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
    const pins = h('div.ed-pins', {}, ...THEME_COLORS.map(([v, n]) => sq(v, n))); // 三個主題色一直在最前面，不跟著左右捲
    const strip = h('div.ed-sqs', {}, ...rc.filter((v) => !THEME_COLORS.some(([c]) => c === v.toLowerCase())).map((v) => sq(v)), rc.length ? h('span.ed-sqsep') : null, ...CFG.colors.map(([v]) => sq(v)));
    let opRow = text ? opacity() : null;
    pk = h('div.ed-picker', {},
      h('div.ed-sqrow', {}, pins, h('span.ed-sqsep'), strip),
      h('div.ed-custom', {}, spec, box),
      opRow,
      h('div.ed-pfoot', {},
        hex,
        h('button.ed-link', { onclick: () => { set(''); hex.value = def; box.style.background = def; if (opRow) { const n = opacity(); opRow.replaceWith(n); opRow = n; } } }, 'Reset'),
        h('button.ed-btn.ed-done', { onclick: () => { remember(value); close(); } }, 'Done'),
      ),
    );
    r.after(pk);
    r.classList.add('open');
    mark();
    // 色塊列捲到目前選的顏色
    requestAnimationFrame(() => { const on = strip.querySelector<HTMLElement>('[aria-checked="true"]'); if (on && !pins.querySelector('[aria-checked="true"]')) strip.scrollLeft = on.offsetLeft - strip.clientWidth / 2; });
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

// 色碼 → 色譜上的位置（上面的反過來）
function specAt(hex: string): [number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  const hue = !d ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [hue / 6, 1 - (mx + mn) / 2]; // 上白下黑＝亮度
}

// 照片：點縮圖換；有照片時可以「移除」回到預設
export function photo(label: string, src: string, pickNew: () => Promise<string | null>, clear: (() => void) | null, hint = '') {
  const thumb = h('button.ed-thumb', { 'aria-label': label });
  const paint = (u: string) => { thumb.style.backgroundImage = u ? `url("${u}")` : ''; thumb.textContent = u ? '' : '＋'; rm && (rm.hidden = !u); };
  let rm: HTMLElement | null = null;
  if (clear) rm = h('button.ed-link', { onclick: () => { paint(''); clear(); } }, 'Remove');
  thumb.addEventListener('click', async () => { const u = await pickNew(); if (u) paint(u); });
  paint(src);
  return row(label, h('div.ed-photo', {}, rm, thumb), hint);
}

// 看不到的文字（例如網站簡介）：輸入框，按 done 或離開就存
// live：打字的時候網站馬上跟著變；change：按 done 或離開才存
export function textInput(label: string, value: string, placeholder: string, change: (v: string) => void, hint = '', live?: (v: string) => void) {
  const i = h('input.ed-input', { value, placeholder: placeholder || 'None', 'aria-label': label, enterkeyhint: 'done' }) as HTMLInputElement;
  let last = value;
  const commit = () => { const v = i.value.trim(); if (v !== last) { last = v; change(v); } };
  i.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); i.blur(); } });
  i.addEventListener('blur', commit);
  if (live) i.addEventListener('input', () => live(i.value.trim()));
  const r = row(label, i, hint);
  r.classList.add('ed-textrow');
  r.addEventListener('click', (e) => { if (e.target !== i) i.focus(); }); // 按名稱也能開始打字
  return r;
}

// 數字：－ 數字 ＋
export function stepper(label: string, value: number, min: number, max: number, unit: string, change: (v: number) => void, hint = '') {
  // 到底了：＋ 或 － 變淡、按不下去（不會按了沒反應）；最多的那一格寫 All
  const txt = () => (value >= max ? 'All' : `${value}${unit ? ' ' + unit : ''}`);
  const n = h('span.ed-num', {}, txt());
  const set = (v: number) => { value = Math.max(min, Math.min(max, v)); paint(); change(value); };
  const less = h('button', { 'aria-label': 'Less', onclick: () => set(value - 1) }, '－') as HTMLButtonElement, more = h('button', { 'aria-label': 'More', onclick: () => set(value + 1) }, '＋') as HTMLButtonElement;
  const paint = () => { n.textContent = txt(); less.disabled = value <= min; more.disabled = value >= max; };
  paint();
  return row(label, h('div.ed-seg.ed-step', {}, less, n, more), hint);
}

// 日期
export function dateInput(label: string, value: string, change: (v: string) => void) {
  const i = h('input.ed-input.ed-date', { type: 'date', value }) as HTMLInputElement;
  i.addEventListener('change', () => i.value && change(i.value));
  return row(label, i);
}

// 只有一個大欄位的下一頁（清單、排順序、一段文字）：名稱已經在上面，不再寫一次
export const bigRow = (label: string, control: Node) => h('div.ed-row.col', { 'data-lab': label }, control);
// 清單（在下一頁）：最上面輸入框新增；按住一列再拖＝排順序；每列右邊的垃圾桶＝刪除（可以復原）
export function list(label: string, items: string[], placeholder: string, change: (v: string[]) => void, show: (v: string) => string = (v) => v, hint = '', live: (v: string[]) => void = () => {}, ...more: (Node | null)[]) {
  const ul = h('div.ed-list');
  const read = () => [...ul.children].filter((li) => (li as HTMLElement).dataset.v != null).map((li) => (li as HTMLElement).dataset.v!);
  const addRow = (v: string, top = false) => {
    const del = h('button.ed-item-del', { type: 'button', 'aria-label': 'Delete', title: 'Delete' }, icon('trash'));
    const li = h('div.ed-item', { 'data-v': v }, h('span.ed-item-t', {}, show(v)), del);
    del.addEventListener('pointerdown', (e) => e.stopPropagation()); // 按垃圾桶不算拖曳
    del.addEventListener('click', (e) => {
      e.preventDefault();
      const next = li.nextSibling;
      li.remove();
      live(read()); // 網站上馬上不見；可以復原的時間過了才存
      undoToast(`Deleted “${show(v)}”`, () => { ul.insertBefore(li, next); live(read()); }, () => change(read()));
    });
    top ? ul.prepend(li) : ul.append(li);
  };
  items.forEach((v) => addRow(v));
  const i = h('input.ed-input', { placeholder, enterkeyhint: 'done' }) as HTMLInputElement;
  const add = () => { const v = i.value.trim(); if (!v) return; i.value = ''; addRow(v, true); change(read()); };
  i.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } });
  i.addEventListener('blur', add);
  sortable(ul, '.ed-item', '.ed-item', () => change(read()));
  return page(label, label, () => String(read().length || 'None'), drawer('', bigRow(label, h('div', {}, i, ul))), ...more);
}

// iPhone 的滑桿：瀏覽器內建的一碰就跟著跑，上下捲面板時很容易誤改（Ann 12/24）→ 觸控改由這裡判斷（內建的用 CSS 關掉觸控）
// 要從圓鈕開始、明顯往左右拖才會動；碰到旁邊的線、上下滑＝平常的捲動。Mac 用滑鼠照舊
const KNOB = 28, NEAR = 26, SURE = 10; // 圓鈕大小、離圓心多近算按到、移動多少 px 才判斷方向
function fingerDrag(track: HTMLElement, r: HTMLInputElement, now: () => number, move: (raw: number) => void, end: () => void) {
  const min = Number(r.min), max = Number(r.max);
  let s: { x: number; y: number; v: number; w: number; go: boolean } | null = null;
  const stop = () => { const moved = !!s?.go && now() !== s.v; s = null; r.classList.remove('drag'); if (moved) end(); };
  track.addEventListener('touchstart', (e) => {
    if (s || e.touches.length > 1) return stop();
    const t = e.touches[0], b = track.getBoundingClientRect(), w = b.width - KNOB;
    const knob = b.left + KNOB / 2 + ((now() - min) / (max - min)) * w;
    if (Math.abs(t.clientX - knob) <= NEAR) s = { x: t.clientX, y: t.clientY, v: now(), w, go: false };
  }, { passive: true });
  track.addEventListener('touchmove', (e) => {
    if (!s) return;
    const t = e.touches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (!s.go) {
      if (Math.hypot(dx, dy) < SURE) return;
      if (Math.abs(dx) < Math.abs(dy) * 2) { s = null; return; } // 不夠橫：當成捲動，這一次都不動
      s.go = true;
      s.x = t.clientX; // 從現在的位置開始算，不會跳一下
      r.classList.add('drag');
    }
    if (e.cancelable) e.preventDefault();
    move(Math.max(min, Math.min(max, s.v + ((t.clientX - s.x) / s.w) * (max - min))));
  }, { passive: false });
  track.addEventListener('touchend', stop);
  track.addEventListener('touchcancel', stop);
}

// 大小、程度：滑桿，旁邊顯示數值；每 5% 一格（iPhone 會輕輕震一下）
// 原本的位置（def）有一個小點，拖到附近會卡一下（Ann 12/22：不放「原本」字）
// kind＝theme-css.ts 的 LEVELS 種類，或自己給 { min, max, def }；live＝拖的時候畫面跟著變，done＝放開才存
// unit／step：不是 % 的（例如秒）自己給單位和每格多少
export function slider(label: string, value: unknown, kind: string | { min: number; max: number; def: number; unit?: string; step?: number }, live: (v: number) => void, done: (v: number) => void, _hint = '') {
  const L = typeof kind === 'string' ? LEVELS[kind] : kind;
  let v = typeof kind === 'string' ? pct(kind, value) : value === '' || value == null || !Number.isFinite(Number(value)) ? L.def : Number(value);
  const step = (typeof kind === 'object' && kind.step) || 5;
  const unit = typeof kind === 'object' && kind.unit != null ? kind.unit : '%';
  // 拖的時候用細一點的格子，才拖得出「卡一下」：離原本的位置不到 0.75 格＝吸到原本的位置，其他照每格對齊
  const fine = step / 5;
  const r = h('input.ed-range', { type: 'range', min: L.min, max: L.max, step: fine, value: v, 'aria-label': label }) as HTMLInputElement;
  const out = h('span.ed-pct', {}, '');
  const dot = h('span.ed-detent', { 'aria-hidden': 'true' });
  const at = (n: number) => ((n - L.min) / (L.max - L.min)) * 100;
  dot.style.setProperty('--d', String(at(L.def) / 100));
  const snap = (raw: number) => {
    if (Math.abs(raw - L.def) < step * 0.75) return L.def;
    const n = Math.round((raw - L.min) / step) * step + L.min;
    return Math.max(L.min, Math.min(L.max, Number(n.toFixed(3))));
  };
  const paint = () => {
    r.style.setProperty('--p', `${at(v)}%`);
    out.textContent = unit === '%' ? `${v}%` : unit ? `${v} ${unit}` : `${v}`;
    dot.classList.toggle('at', v === L.def);
  };
  const move = (raw: number) => {
    const n = snap(raw);
    if (n === v) return;
    v = n;
    paint();
    tick();
    if (v === L.def) { dot.classList.remove('hit'); void dot.offsetWidth; dot.classList.add('hit'); }
    live(v);
  };
  r.addEventListener('input', () => move(Number(r.value)));
  r.addEventListener('change', () => { r.value = String(v); done(v); });
  paint();
  const track = h('div.ed-track', {}, r, dot);
  fingerDrag(track, r, () => v, move, () => { r.value = String(v); done(v); });
  return h('div.ed-row.ed-sliderrow', {},
    h('div.ed-row-top', {}, h('label', {}, label), out),
    track,
  );
}
// 每跳一格輕輕震一下：iPhone（iOS 18 起）用開關的觸感，其他手機用震動
let haptic: HTMLLabelElement | null = null;
function tick() {
  if (!haptic) {
    const cb = h('input', { type: 'checkbox', switch: '' });
    haptic = h('label.ed-haptic', { 'aria-hidden': 'true' }, cb) as HTMLLabelElement;
    document.body.append(haptic);
  }
  haptic.click();
  (navigator as any).vibrate?.(5);
}

// 刪除：按一次變「再按一次確認刪除」，不跳視窗
export function danger(label: string, go: () => void) {
  const b = h('button.ed-row.ed-danger', { type: 'button' }, label);
  let armed = 0;
  b.addEventListener('click', () => {
    if (armed) { clearTimeout(armed); go(); return; }
    b.textContent = 'Tap again to delete';
    armed = window.setTimeout(() => { armed = 0; b.textContent = label; }, 4000);
  });
  return b;
}

// 可以換行的文字（例如一段介紹）：在下一頁打，離開就存
export function textArea(label: string, value: string, placeholder: string, change: (v: string) => void, hint = '', live?: (v: string) => void) {
  const i = h('textarea.ed-input.ed-area', { placeholder, 'aria-label': label, rows: '3' }) as HTMLTextAreaElement;
  i.value = value;
  let last = value;
  if (live) i.addEventListener('input', () => live(i.value.trim()));
  i.addEventListener('blur', () => { const v = i.value.trim(); if (v !== last) { last = v; change(v); } });
  return page(`text:${label}`, label, () => i.value.trim().replace(/\s+/g, ' ') || 'None', bigRow(label, i));
}
