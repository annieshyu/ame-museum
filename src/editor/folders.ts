// ===== Folders 一張表：每個資料夾的名稱，和它在 Cover、Header、Home、Footer 出不出現（Ann 1/2）=====
// 名稱和開關都只有一份：這張表、Home 那幾列的 ⋯、Folders 那幾列的 ⋯ 改的是同一個東西，互相連動
import { CFG, type NavItem } from './config';
import { h, canEdit, toast } from './ui';
import { save, saveField } from './store';
import { topicBlock, createBlock, showBlock, blockBase, lookAt, seeHome } from './panels';
import { applySec, applyText, applyOnHome, applyCoverNav, secNow, secHalls, artHalls } from './live';
import { findNav, folderList, renameTo } from './nav';

const HOME = 'src/data/home.json';
const isLatest = (x: NavItem) => x.kind === 'latest';
const keyOf = (x: NavItem) => x.file.split('/').pop()!.replace(/\.json$/, '');
// 剛新增的資料夾還沒有資料：補一份（一般的文章資料夾）
function info(x: NavItem) {
  let i = CFG.hallInfo.find((k) => k.file === x.file);
  if (!i) CFG.hallInfo.push((i = { file: x.file, key: keyOf(x), bg: '', onCover: !x.off }));
  return i;
}
const blocksChanged = (id: string, show: boolean) => dispatchEvent(new CustomEvent('ame:blocks', { detail: { id, show } }));

// ---- What's new!（只在首頁）----
const latest = () => CFG.blocks.find((b) => b.id === 'latest');
export const latestName = () => findNav('@latest')?.label || "What's new!";
export const latestOn = () => latest()?.show !== false;
export function setLatest(on: boolean) { const b = latest(); if (b) b.show = on; showBlock('latest', blockBase('latest'), on); blocksChanged('latest', on); }
export function renameLatest(v: string) { saveField(HOME, 'latest.title', v, "What's new!"); applyText(`${HOME}#latest.title`, v); }

// ---- 資料夾在首頁的那一區 ----
export function homeOn(x: NavItem) { const i = info(x); return i.album || i.shelf ? i.onHome !== false : !!topicBlock(i.key)?.show; }
export function setHome(x: NavItem, on: boolean) {
  const i = info(x);
  if (i.album || i.shelf) { saveField(x.file, 'onHome', on, on ? '顯示首頁區塊' : '隱藏首頁區塊'); applyOnHome(x.file, on); return; }
  const b = topicBlock(i.key);
  if (b) { b.show = on; showBlock(b.id, blockBase(b.id), on); } else if (on) CFG.blocks.push({ id: createBlock(i.key), type: 'posts', name: '', show: true, hall: i.key }); // 第一次放進首頁
  applySec('all');
  dispatchEvent(new Event('ame:inside'));
}

// ---- 改名：全站一起變 ----
// 首頁標題另外寫過字的（例如 all article）：只換裡面的名稱，多寫的字留著；裡面沒有這個名稱，就改成跟新名稱一樣
export function followTitle(k: 'all' | 'photos', old: string, v: string) {
  const t = String(secNow(k).title || '');
  if (!t || !v || old === v) return;
  const word = old && new RegExp(`(?<![A-Za-z0-9])${old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9])`, 'gi');
  const next = word && word.test(t) ? t.replace(word, () => v) : v;
  const keep = next === v ? '' : next; // 跟名稱一樣＝不用另外存
  applySec(k, { title: keep }); saveField(HOME, `${k}.title`, keep, '改名'); applyText(`${HOME}#${k}.title`, next);
}
// 資料夾從 old 改名成現在的名稱：它在首頁的標題跟著換（nav.ts 的 renameTo、資料夾面板的 Name 都會叫）
export function followFolder(x: NavItem, old: string) {
  if (isLatest(x)) return;
  const i = info(x);
  if (i.album) followTitle('photos', old, x.label); else if (!i.book && artHalls().length === 1) followTitle('all', old, x.label);
}

// ---- 表 ----
type Place = { name: string; has: (x: NavItem) => boolean; on: (x: NavItem) => boolean; set: (x: NavItem, on: boolean) => void };
const isArt = (x: NavItem) => !isLatest(x) && !info(x).book && !info(x).album;
const PLACES: Place[] = [
  { name: 'Cover', has: (x) => !isLatest(x), on: (x) => info(x).onCover, set: (x, on) => {
    saveField(x.file, 'onCover', on, '資料夾'); info(x).onCover = on; applyCoverNav(); lookAt('top');
    // 封面上文章資料夾合成一項：別的還開著時，封面看起來不會變 → 直接說清楚
    const rest = isArt(x) ? folderList().filter((y) => y !== x && isArt(y) && info(y).onCover) : [];
    seeHome(rest.length && !on ? `Cover still shows “${CFG.groups.article}” because ${rest.map((y) => y.label).join(', ')} is on it.` : on ? 'On the Cover now.' : 'Off the Cover now.');
  } },
  { name: 'Header', has: (x) => !isLatest(x), on: (x) => !x.off, set: (x, on) => {
    // 封面沒設定過時是跟著頁首的：一起記下封面現在的樣子，才不會跟著不見
    save({ kind: 'set', path: x.file, fields: { nav: on, onCover: info(x).onCover } }, '資料夾');
    dispatchEvent(new CustomEvent('ame:hide', { detail: { file: x.file, off: !on } })); requestAnimationFrame(() => lookAt('menu'));
  } },
  { name: 'Home', has: (x) => isLatest(x) || isArt(x) || !!info(x).album || !!info(x).shelf, on: (x) => (isLatest(x) ? latestOn() : homeOn(x)), set: (x, on) => {
    if (isLatest(x)) setLatest(on); else setHome(x, on);
    const i = isLatest(x) ? null : info(x);
    lookAt(!on ? '' : !i ? '[data-sec="latest"]' : i.shelf ? '.section.allshelf' : i.album ? '.section.allphoto' : '.section.allart'); seeHome(on ? 'On Home now.' : 'Off Home now.');
  } },
  { name: 'Footer', has: (x) => !isLatest(x), on: (x) => x.foot !== false, set: (x, on) => {
    saveField(x.file, 'footer', on, '資料夾'); dispatchEvent(new CustomEvent('ame:foot', { detail: { file: x.file, on } })); requestAnimationFrame(() => lookAt('.footer'));
  } },
];
// 文章資料夾有兩個以上才有：要不要放進 What's new!（至少留一個）
const NEW: Place = { name: 'New', has: isArt, on: (x) => secHalls('latest').includes(keyOf(x)), set: (x, on) => {
  const all = artHalls(), now = secHalls('latest'), k = keyOf(x), next = all.filter((y) => (y === k ? on : now.includes(y)));
  if (!next.length) return toast(`${latestName()} needs at least one folder.`);
  const v = next.length === all.length ? '' : next.length > 1 ? next : next[0]; // 全部都放＝空白（以後新的資料夾也會放進來）
  applySec('latest', { hall: v }); saveField(HOME, 'latest.hall', v, "What's new!");
  lookAt('[data-sec="latest"]'); seeHome(on ? `In ${latestName()} now.` : `Out of ${latestName()} now.`);
} };

let paint = () => {}; // 現在開著的那張表
export function folderTable(): HTMLElement {
  const box = h('div.ed-ftab', {});
  let sig = '', rows: (() => void)[] = [];
  const draw = () => {
    const first = findNav('@latest'), list = [...(first ? [first] : []), ...folderList()];
    const cols = folderList().filter(isArt).length > 1 ? [PLACES[0], PLACES[1], PLACES[2], NEW, PLACES[3]] : PLACES;
    const now = cols.length + '|' + list.map((x) => x.file).join('|');
    if (now === sig) return rows.forEach((f) => f()); // 同樣幾列：只換字和開關
    sig = now; rows = [];
    box.style.setProperty('--n', String(cols.length));
    box.replaceChildren(h('div.ed-ftr.head', {}, h('span', {}, 'Name'), ...cols.map((c) => h('span', {}, c.name))), ...list.map((x) => {
      const name = h('input.ed-input', { value: x.label, 'aria-label': `Name of ${x.label}`, enterkeyhint: 'done' }) as HTMLInputElement;
      const commit = () => { const v = name.value.trim(); if (!v || v === x.label || !canEdit()) { name.value = x.label; return; } if (isLatest(x)) renameLatest(v); else renameTo(x, v); };
      name.addEventListener('keydown', (e) => { if (e.isComposing) return; if (e.key === 'Enter') name.blur(); if (e.key === 'Escape') { name.value = x.label; name.blur(); } });
      name.addEventListener('blur', commit);
      rows.push(() => { if (document.activeElement !== name) name.value = x.label; });
      return h('div.ed-ftr', { 'data-file': x.file }, name, ...cols.map((c) => {
        if (!c.has(x)) return h('span.none', { 'aria-hidden': 'true' }, '–');
        const b = h('button.ed-sw', { type: 'button', role: 'switch', 'data-place': c.name });
        const sync = () => { b.setAttribute('aria-checked', String(c.on(x))); b.setAttribute('aria-label', `${x.label} in ${c.name}`); };
        sync(); rows.push(sync);
        b.addEventListener('click', () => { if (!canEdit()) return; c.set(x, !c.on(x)); draw(); });
        return h('span', {}, b);
      }));
    }));
  };
  draw();
  paint = () => { if (box.isConnected) draw(); };
  return box;
}
// 別的地方改了名稱、開關、順序：表跟著變
['ame:inside', 'ame:blocks', 'ame:nav'].forEach((e) => addEventListener(e, () => paint()));
