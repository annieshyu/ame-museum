// ===== 存檔排隊：每個修改先記在這台裝置、放進佇列，停手一下就一起存成一次 commit =====
import * as yaml from 'js-yaml';
import { commit, readText, listDir, listBlobs, headSha, uploadBlob, AuthError, type Change } from './gh';
import { CFG } from './config';

// 一個檔案讀進來的樣子：設定檔是 JSON；文章、分頁是 Markdown（上面是欄位，下面是內文）
export type Doc = { path: string; json?: any; fm?: any; body?: string };

export function parse(path: string, text: string | null): Doc {
  if (path.endsWith('.json')) return { path, json: text ? JSON.parse(text) : {} };
  const m = (text ?? '').match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n?([\s\S]*)$/);
  const fm = m ? (yaml.load(m[1], { schema: yaml.CORE_SCHEMA }) as any) || {} : {};
  return { path, fm, body: m ? m[2] : text ?? '' };
}

export function serialize(d: Doc): string {
  if (d.json) return JSON.stringify(d.json, null, 2) + '\n';
  // 字串會加引號（例如日期、數字樣子的標題），網站讀的時候才不會誤判
  const fm = yaml.dump(d.fm, { schema: yaml.YAML11_SCHEMA, lineWidth: -1 });
  return `---\n${fm}---\n${(d.body ?? '').replace(/^\n*/, '\n')}`;
}

// 讀寫欄位：hero.title 這種有點的路徑；Markdown 的 body 是內文，其他是上面的欄位
// 「@名字」＝清單裡 id 是這個名字的那一項（例如 blocks.@b123.title：首頁區塊 b123 的標題，換順序也找得到）
const step = (o: any, k: string) => (o == null ? undefined : k.startsWith('@') && Array.isArray(o) ? o.find((x) => x?.id === k.slice(1)) : o[k]);
export function getField(d: Doc, field: string): any {
  if (d.json) return field.split('.').reduce(step, d.json);
  return field === 'body' ? d.body : d.fm?.[field];
}
export function setField(d: Doc, field: string, value: any) {
  if (!d.json) {
    if (field === 'body') d.body = value;
    else if (value === '' || value == null) delete d.fm[field]; // 空的就拿掉，網站會用預設
    else d.fm[field] = value;
    return;
  }
  const keys = field.split('.');
  let o = d.json;
  for (const k of keys.slice(0, -1)) {
    if (k.startsWith('@')) { o = step(o, k); if (!o) return; continue; } // 那一區已經刪掉了
    o = o[k] && typeof o[k] === 'object' ? o[k] : (o[k] = {});
  }
  o[keys[keys.length - 1]] = value;
}

// 修改都寫成「資料」（不是函式），才能先記在這台裝置：重新整理、關掉分頁、斷線都不會不見
// 只有 edit（編輯頁存整篇文章）是函式：它有自己的備份（keep.ts），而且按了就馬上存
type Op =
  | { kind: 'edit'; path: string; fn: (d: Doc) => void }
  | { kind: 'set'; path: string; fields: Record<string, any> } // 改幾個欄位
  | { kind: 'blocks'; path: string; act: 'order' | 'remove' | 'add'; ids: string[]; hall?: string; base: any[] } // 首頁區塊；base＝home.json 還沒有清單時用的
  | { kind: 'put'; path: string; base64?: string; text?: string; sha?: string } // sha＝已經先傳到 GitHub 的檔案
  | { kind: 'remove'; path: string }
  | { kind: 'removeDir'; dir: string }
  | { kind: 'copyFile'; from: string; to: string; fields: Record<string, any> } // 複製一個設定檔（資料夾）
  | { kind: 'copyDir'; from: string; to: string; fields: Record<string, any> }; // 複製整篇文章：index.md 改幾個欄位，其他檔案直接沿用
type Item = { id: string; op: Op; label: string; wait?: boolean }; // wait＝剛刪除、還可以按 Undo：先記在裝置上，不送出

const read = <T>(k: string, def: T): T => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? def; } catch { return def; } };
const write = (k: string, v: any) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }; // 空間不夠：記不住也不能擋住編輯

// ---- 還沒存好的修改：記在這台裝置（localStorage，所有分頁共用），存進 GitHub 才拿掉 ----
const UNSAVED = 'ame-unsaved';
const kept = new Set<string>(); // 已經記在裝置上的
const fileOf = (v: any) => (typeof v === 'string' && v.startsWith('/uploads/') ? 'src/assets' + v : '');
// 照片還在傳：它和「用到它的那個欄位」先不記，不然網站會找不到照片
const canKeep = (x: Item) => x.op.kind !== 'edit' && !(x.op.kind === 'put' && x.op.base64 != null)
  && !(x.op.kind === 'set' && Object.values(x.op.fields).some((v) => fileOf(v) && queue.some((q) => q.op.kind === 'put' && q.op.path === fileOf(v) && q.op.base64 != null)));
function keep() {
  const add = queue.filter((x) => !kept.has(x.id) && canKeep(x));
  if (!add.length) return;
  if (write(UNSAVED, [...read<Item[]>(UNSAVED, []), ...add.map(({ id, op, label }) => ({ id, op, label }))])) add.forEach((x) => kept.add(x.id));
}
function unkeep(items: Item[]) {
  const ids = new Set(items.map((x) => x.id));
  const left = read<Item[]>(UNSAVED, []).filter((x) => !ids.has(x.id));
  left.length ? write(UNSAVED, left) : localStorage.removeItem(UNSAVED);
}

let queue: Item[] = read<Item[]>(UNSAVED, []); // 上次沒存完的接著存
queue.forEach((x) => kept.add(x.id));
let sending: Item[] = []; // 正在存到 GitHub 的那一批（還沒存好）
let timer = 0;
let running: Promise<void> | null = null;

// 狀態給底部發佈列顯示：idle 都存好了、saving 存檔中、saved 已存（網站更新中）、error 失敗、auth 要登入
export type Status = 'idle' | 'saving' | 'saved' | 'error' | 'auth';
const listeners: ((s: Status) => void)[] = [];
export const onStatus = (f: (s: Status) => void) => listeners.push(f);
let status: Status = queue.length ? 'saving' : 'idle';
const setStatus = (s: Status) => { status = s; listeners.forEach((f) => f(s)); };
export const getStatus = () => status;
export const hasPending = () => queue.length > 0 || !!running;
export const isSending = () => !!running;
// 按 Save：不等了（可以 Undo 的也算），馬上存
export const saveNow = () => { queue.forEach((x) => delete x.wait); return flush(); };

// 這次在這台裝置存過的版本號（判斷網站重建好了沒）
export const myShas: string[] = JSON.parse(sessionStorage.getItem('ame-shas') || '[]');

// ---- 這台裝置剛存過的檔案內容 ----
// 網站要 1～3 分鐘才重建好，瀏覽器還可能再用 10 分鐘的舊網頁：這段時間重新整理、換頁、開新分頁，都先套上這裡的內容，
// 畫面才不會跳回舊的樣子。這一頁已經是存檔之後才建的，就不用套了
const RECENT = 'ame-recent';
type Recent = { text: string | null; at: number; sha?: string }; // text null＝刪掉了；sha＝照片
const recentDocs = (): Record<string, Recent> => read(RECENT, {});
function addRecent(more: Record<string, Recent>) {
  const all = { ...recentDocs(), ...more }, old = Date.now() - 30 * 60_000;
  for (const k of Object.keys(all)) if (all[k].at < old) delete all[k];
  write(RECENT, all);
}
const newer = (r?: Recent) => !!r && r.at > Date.now() - 30 * 60_000 && r.at + 60_000 > Number(CFG.build); // 建置要先抓檔案再編網站，抓一分鐘的寬限

// 讀過的檔案（打開面板時會讀）：重新整理後馬上套用還沒存好的修改時，拿來當底
const BASE = 'ame-base';
const bases: Record<string, string | null> = read(BASE, {});

function applyOp(d: Doc, op: Op) {
  if (op.kind === 'edit') op.fn(d);
  else if (op.kind === 'set') for (const [k, v] of Object.entries(op.fields)) setField(d, k, v);
  else if (op.kind === 'blocks') {
    if (!Array.isArray(d.json.blocks)) { d.json.blocks = op.base; delete d.json.order; } // 舊版沒有 blocks
    const bl: any[] = d.json.blocks;
    if (op.act === 'order') d.json.blocks = [...op.ids.map((id) => bl.find((b) => b.id === id)).filter(Boolean), ...bl.filter((b) => !op.ids.includes(b.id))];
    else {
      d.json.blocks = bl.filter((b) => !op.ids.includes(b.id));
      if (op.act === 'add') d.json.blocks.push({ id: op.ids[0], type: 'posts', hall: op.hall, show: true, layout: 'strip' });
    }
  }
}
const touches = (op: Op, path: string) => (op.kind === 'edit' || op.kind === 'set' || op.kind === 'blocks') && op.path === path;

// 網站上還看不到的修改（剛存好的＋還沒存好的），每個檔案現在應該的樣子；null＝刪掉了
// missing＝手邊沒有底、要先去 GitHub 讀的檔案（讀完再呼叫一次）
export function overlay(): { docs: Map<string, Doc | null>; missing: string[] } {
  const docs = new Map<string, Doc | null>(), missing = new Set<string>(), rec = recentDocs();
  for (const [p, r] of Object.entries(rec)) if (!r.sha && newer(r)) docs.set(p, r.text == null ? null : parse(p, r.text));
  const base = (p: string): Doc | null => {
    if (docs.has(p)) return docs.get(p)!;
    const t = rec[p]?.text ?? bases[p];
    if (t == null) { missing.add(p); return null; }
    const d = parse(p, t); docs.set(p, d); return d;
  };
  for (const { op } of [...sending, ...queue]) {
    if (op.kind === 'set' || op.kind === 'blocks') { const d = base(op.path); if (d) applyOp(d, op); }
    else if (op.kind === 'put' && op.text != null) docs.set(op.path, parse(op.path, op.text));
    else if (op.kind === 'remove') docs.set(op.path, null);
    else if (op.kind === 'removeDir') docs.set(`${op.dir}/index.md`, null);
    else if (op.kind === 'copyDir' || op.kind === 'copyFile') {
      const md = op.kind === 'copyDir' ? '/index.md' : '', d = base(op.from + md);
      if (d) { const c = parse(op.to + md, serialize(d)); applyOp(c, { kind: 'set', path: c.path, fields: op.fields }); docs.set(c.path, c); }
    }
  }
  return { docs, missing: [...missing] };
}
export async function readBases(paths: string[]) {
  await Promise.all(paths.map(async (p) => { bases[p] = await readText(p, await headSha()); }));
  write(BASE, bases);
}
// 剛換上、網站還沒有的照片：在 GitHub 上的 sha（/uploads/x.jpg → sha）
export const freshFile = (v: any): string => {
  const f = fileOf(v), r = recentDocs()[f];
  if (!f) return '';
  const q = [...sending, ...queue].find((x) => x.op.kind === 'put' && x.op.path === f && x.op.sha);
  return (q?.op as any)?.sha || (newer(r) && r.sha) || '';
};

// 加一個修改到佇列
export function save(op: Op, label: string) {
  const item: Item = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), op, label };
  queue.push(item);
  if (op.kind !== 'edit') write(BASE, bases);
  keep();
  // 照片先傳上去（還沒放進網站）：傳好就能記在裝置上，存檔也比較快
  if (op.kind === 'put' && op.base64 != null) uploadBlob(op.base64).then((sha) => { if (!queue.includes(item)) return; op.sha = sha; delete op.base64; keep(); }).catch(() => {}); // 沒傳好：存檔時會再傳
  setStatus('saving');
  clearTimeout(timer);
  timer = window.setTimeout(flush, 700);
}
// 刪除（可以 Undo）：act 裡加進來的修改先記在裝置上、不送出。back＝收回；go＝不能 Undo 了，送出
export function undoable(act: () => void): { back: () => void; go: () => void } {
  const had = new Set(queue);
  act();
  const mine = queue.filter((x) => !had.has(x));
  mine.forEach((x) => (x.wait = true));
  return {
    back: () => {
      queue = queue.filter((x) => !mine.includes(x));
      unkeep(mine);
      if (!queue.length && !running) { clearTimeout(timer); setStatus('idle'); }
    },
    go: () => { mine.forEach((x) => delete x.wait); if (mine.some((x) => queue.includes(x))) { clearTimeout(timer); timer = window.setTimeout(flush, 700); } },
  };
}
// 切到別的 App、關分頁前：不等了，馬上存（來不及存完的，記在裝置上，下次打開接著存）
const sendAll = () => { if (queue.length) saveNow(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) sendAll(); });
addEventListener('pagehide', sendAll);
// 裝置上記不住的（照片還在傳、整篇文章正在存）才問「確定要離開嗎？」
addEventListener('beforeunload', (e) => { if ([...queue, ...sending].some((x) => !kept.has(x.id))) e.preventDefault(); });
// 沒網路：連上了就接著存
addEventListener('online', () => { if (queue.length) flush(); });
// 上次沒存完的：打開後台就接著存
if (queue.length) timer = window.setTimeout(flush, 700);
// 常用：改一個欄位
export const saveField = (path: string, field: string, value: any, label: string) => save({ kind: 'set', path, fields: { [field]: value } }, label);

// 把佇列裡的修改一次存到 GitHub
export async function flush(): Promise<void> {
  clearTimeout(timer);
  const ready = () => queue.some((x) => !x.wait);
  if (running) { await running; if (ready()) return flush(); return; }
  if (!ready()) return;
  let batch = queue.filter((x) => !x.wait);
  sending = batch;
  queue = queue.filter((x) => x.wait);
  const message = '後台：' + [...new Set(batch.map((b) => b.label))].join('、');
  let last: Change[] = [];
  running = oneAtATime(async () => {
    // 別的分頁剛存好的就不用再存一次
    const still = new Set(read<Item[]>(UNSAVED, []).map((x) => x.id));
    batch = sending = batch.filter((x) => !kept.has(x.id) || still.has(x.id));
    try {
      if (!batch.length) { setStatus(queue.length ? 'saving' : 'saved'); return; }
      const sha = await commit(async (ref) => {
        const docs = new Map<string, Doc>();
        const changes = new Map<string, Change>();
        for (const { op } of batch) {
          if (op.kind === 'edit' || op.kind === 'set' || op.kind === 'blocks') {
            if (!docs.has(op.path)) {
              const text = await readText(op.path, ref);
              if (text == null && op.kind !== 'edit') continue; // 已經刪掉的檔案：不要再生出一個壞掉的
              docs.set(op.path, parse(op.path, text));
            }
            applyOp(docs.get(op.path)!, op);
            changes.set(op.path, { path: op.path, text: serialize(docs.get(op.path)!) });
          } else if (op.kind === 'put') {
            changes.set(op.path, { path: op.path, base64: op.base64, text: op.text, sha: op.sha });
            if (op.text != null) docs.set(op.path, parse(op.path, op.text));
          } else if (op.kind === 'remove') {
            docs.delete(op.path);
            changes.set(op.path, { path: op.path, remove: true });
          } else if (op.kind === 'copyFile') {
            const d = parse(op.to, docs.has(op.from) ? serialize(docs.get(op.from)!) : await readText(op.from, ref));
            applyOp(d, { kind: 'set', path: op.to, fields: op.fields });
            docs.set(op.to, d); changes.set(op.to, { path: op.to, text: serialize(d) });
          } else if (op.kind === 'copyDir') {
            for (const b of await listBlobs(op.from, ref)) {
              const to = op.to + b.path.slice(op.from.length);
              if (b.path.endsWith('/index.md')) { const d = parse(to, await readText(b.path, ref)); applyOp(d, { kind: 'set', path: to, fields: op.fields }); docs.set(to, d); changes.set(to, { path: to, text: serialize(d) }); }
              else changes.set(to, { path: to, sha: b.sha });
            }
          } else {
            for (const p of await listDir(op.dir, ref)) { docs.delete(p); changes.set(p, { path: p, remove: true }); }
          }
        }
        last = [...changes.values()];
        return last;
      }, message);
      // 記住剛存的內容（照片只記 sha）
      const now = Date.now();
      addRecent(Object.fromEntries(last.filter((c) => c.path.startsWith('src/')).map((c) => [c.path, { text: c.remove ? null : c.text ?? null, at: now, ...(c.text == null && c.sha ? { sha: c.sha } : {}) }])));
      unkeep(batch);
      sending = []; // 已經算進剛存好的內容了
      myShas.push(sha);
      sessionStorage.setItem('ame-shas', JSON.stringify(myShas.slice(-20)));
      sessionStorage.setItem('ame-saved-at', String(Date.now()));
      setStatus(queue.length ? 'saving' : 'saved');
    } catch (e) {
      queue = [...batch, ...queue]; // 沒存成功的放回去，可以重試
      setStatus(e instanceof AuthError ? 'auth' : 'error');
    } finally {
      sending = [];
      running = null;
    }
  });
  if (isSending()) setStatus('saving'); // Save 鍵變成 Saving…
  await running;
  if (ready() && status !== 'error' && status !== 'auth') return flush();
}

// 好幾個分頁同時開著：一次只有一個在存
const oneAtATime = (f: () => Promise<void>): Promise<void> => (navigator.locks ? (navigator.locks.request('ame-save', f) as unknown as Promise<void>) : f());

// 換到別頁：剛改的還沒存完就先存好再換（不然修改會不見，瀏覽器也會跳出「要離開嗎」）
export async function leaveTo(href: string) {
  if (hasPending()) await flush(); // 畫面上本來就會顯示 Saving…
  location.href = href;
}

// 讀一個檔案來顯示設定：剛存好的、還在排隊的修改也要算進去，開關才不會彈回去
// （讀 GitHub 要一點時間，讀的時候剛好開始存的話，改動已經不在 queue 裡，要從 sending 補上；讀完時剛好存好了，就用剛存好的內容）
const JUST = 60_000; // GitHub 有時要幾秒才讀得到新版本：一分鐘內存的用手邊的；再久就讀 GitHub（別的裝置可能也改了）
export async function load(path: string): Promise<Doc> {
  const just = () => { const r = recentDocs()[path]; return r && Date.now() - r.at < JUST ? r : null; };
  let text = just() ? just()!.text : await readText(path, await headSha());
  if (just()) text = just()!.text;
  bases[path] = text;
  const d = parse(path, text);
  for (const { op } of [...sending, ...queue]) if (op.kind === 'put' && op.path === path && op.text != null) Object.assign(d, parse(path, op.text)); else if (touches(op, path)) applyOp(d, op);
  return d;
}
