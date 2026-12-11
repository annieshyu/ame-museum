// ===== 存檔排隊：每個修改先放進佇列，停手一下就一起存成一次 commit =====
import * as yaml from 'js-yaml';
import { commit, readText, listDir, headSha, AuthError, type Change } from './gh';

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
export function getField(d: Doc, field: string): any {
  if (d.json) return field.split('.').reduce((o, k) => (o == null ? undefined : o[k]), d.json);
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
  for (const k of keys.slice(0, -1)) o = o[k] && typeof o[k] === 'object' ? o[k] : (o[k] = {});
  o[keys[keys.length - 1]] = value;
}

type Op =
  | { kind: 'edit'; path: string; fn: (d: Doc) => void }
  | { kind: 'put'; path: string; base64?: string; text?: string }
  | { kind: 'remove'; path: string }
  | { kind: 'removeDir'; dir: string };

let queue: { op: Op; label: string }[] = [];
let timer = 0;
let running: Promise<void> | null = null;

// 狀態給底部發佈列顯示：idle 都存好了、saving 存檔中、saved 已存（網站更新中）、error 失敗、auth 要登入
export type Status = 'idle' | 'saving' | 'saved' | 'error' | 'auth';
const listeners: ((s: Status) => void)[] = [];
export const onStatus = (f: (s: Status) => void) => listeners.push(f);
let status: Status = 'idle';
const setStatus = (s: Status) => { status = s; listeners.forEach((f) => f(s)); };
export const getStatus = () => status;
export const hasPending = () => queue.length > 0 || !!running;

// 這次在這台裝置存過的版本號（判斷網站重建好了沒）
export const myShas: string[] = JSON.parse(sessionStorage.getItem('ame-shas') || '[]');

// 加一個修改到佇列
export function save(op: Op, label: string) {
  queue.push({ op, label });
  setStatus('saving');
  clearTimeout(timer);
  timer = window.setTimeout(flush, 700);
}
// 常用：改一個欄位
export const saveField = (path: string, field: string, value: any, label: string) =>
  save({ kind: 'edit', path, fn: (d) => setField(d, field, value) }, label);

// 把佇列裡的修改一次存到 GitHub
export async function flush(): Promise<void> {
  clearTimeout(timer);
  if (running) { await running; if (queue.length) return flush(); return; }
  if (!queue.length) return;
  const batch = queue;
  queue = [];
  const message = '後台：' + [...new Set(batch.map((b) => b.label))].join('、');
  running = (async () => {
    try {
      const sha = await commit(async (ref) => {
        const docs = new Map<string, Doc>();
        const changes = new Map<string, Change>();
        for (const { op } of batch) {
          if (op.kind === 'edit') {
            if (!docs.has(op.path)) docs.set(op.path, parse(op.path, await readText(op.path, ref)));
            op.fn(docs.get(op.path)!);
            changes.set(op.path, { path: op.path, text: serialize(docs.get(op.path)!) });
          } else if (op.kind === 'put') {
            changes.set(op.path, { path: op.path, base64: op.base64, text: op.text });
          } else if (op.kind === 'remove') {
            docs.delete(op.path);
            changes.set(op.path, { path: op.path, remove: true });
          } else {
            for (const p of await listDir(op.dir, ref)) { docs.delete(p); changes.set(p, { path: p, remove: true }); }
          }
        }
        return [...changes.values()];
      }, message);
      myShas.push(sha);
      sessionStorage.setItem('ame-shas', JSON.stringify(myShas.slice(-20)));
      sessionStorage.setItem('ame-saved-at', String(Date.now()));
      setStatus(queue.length ? 'saving' : 'saved');
    } catch (e) {
      queue = [...batch, ...queue]; // 沒存成功的放回去，可以重試
      setStatus(e instanceof AuthError ? 'auth' : 'error');
    } finally {
      running = null;
    }
  })();
  await running;
  if (queue.length && status !== 'error' && status !== 'auth') return flush();
}

// 讀檔案目前最新的內容（展開 ⋮ 時用），會套上還在排隊、還沒存的修改
export async function load(path: string): Promise<Doc> {
  const d = parse(path, await readText(path, await headSha()));
  for (const { op } of queue) if (op.kind === 'edit' && op.path === path) op.fn(d);
  return d;
}
