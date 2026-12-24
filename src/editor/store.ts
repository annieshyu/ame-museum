// ===== 存檔排隊：每個修改先放進佇列，停手一下就一起存成一次 commit =====
import * as yaml from 'js-yaml';
import { commit, readText, listDir, listBlobs, headSha, AuthError, type Change } from './gh';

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

type Op =
  | { kind: 'edit'; path: string; fn: (d: Doc) => void }
  | { kind: 'put'; path: string; base64?: string; text?: string; sha?: string } // sha＝已經先傳到 GitHub 的檔案
  | { kind: 'remove'; path: string }
  | { kind: 'removeDir'; dir: string }
  | { kind: 'copyDir'; from: string; to: string; fn: (d: Doc) => void }; // 複製整篇文章：index.md 改一下，其他檔案直接沿用

let queue: { op: Op; label: string }[] = [];
let sending: { op: Op; label: string }[] = []; // 正在存到 GitHub 的那一批（還沒存好）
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

// 這台裝置剛存過的檔案內容（15 分鐘內）：GitHub 有時要幾秒才讀得到新版本、網站也要約 1 分鐘才重建好，
// 這段時間讀檔、重新整理頁面都先用這裡的內容，畫面才不會跳回舊的樣子
const RECENT = 'ame-recent-docs';
const recentDocs: Record<string, { text: string | null; at: number }> = JSON.parse(sessionStorage.getItem(RECENT) || '{}');
function keepRecent() {
  const now = Date.now();
  for (const k of Object.keys(recentDocs)) if (now - recentDocs[k].at > 15 * 60_000) delete recentDocs[k];
  sessionStorage.setItem(RECENT, JSON.stringify(recentDocs));
}
keepRecent();
// 剛存過、還沒出現在網站上的設定檔（重新整理後先套到畫面上）
export const recentDocsList = (): Doc[] =>
  Object.entries(recentDocs).filter(([, v]) => v.text != null).map(([p, v]) => parse(p, v.text));

// 加一個修改到佇列
export function save(op: Op, label: string) {
  queue.push({ op, label });
  setStatus('saving');
  clearTimeout(timer);
  timer = window.setTimeout(flush, 700);
}
// 切到別的 App、關分頁前：不等了，馬上存（之前沒等到就切走，刪除沒存到）
document.addEventListener('visibilitychange', () => { if (document.hidden && queue.length) flush(); });
addEventListener('pagehide', () => { if (queue.length) flush(); });
// 還有沒存完的就關分頁：瀏覽器跳出「確定要離開嗎？」（一般網站都這樣）
addEventListener('beforeunload', (e) => { if (queue.length || running) e.preventDefault(); });
// 常用：改一個欄位
export const saveField = (path: string, field: string, value: any, label: string) =>
  save({ kind: 'edit', path, fn: (d) => setField(d, field, value) }, label);

// 把佇列裡的修改一次存到 GitHub
export async function flush(): Promise<void> {
  clearTimeout(timer);
  if (running) { await running; if (queue.length) return flush(); return; }
  if (!queue.length) return;
  const batch = queue;
  sending = batch;
  queue = [];
  const message = '後台：' + [...new Set(batch.map((b) => b.label))].join('、');
  let last: Change[] = [];
  running = (async () => {
    try {
      const sha = await commit(async (ref) => {
        const docs = new Map<string, Doc>();
        const changes = new Map<string, Change>();
        for (const { op } of batch) {
          if (op.kind === 'edit') {
            if (!docs.has(op.path)) docs.set(op.path, parse(op.path, await readLatest(op.path, ref)));
            op.fn(docs.get(op.path)!);
            changes.set(op.path, { path: op.path, text: serialize(docs.get(op.path)!) });
          } else if (op.kind === 'put') {
            changes.set(op.path, { path: op.path, base64: op.base64, text: op.text, sha: op.sha });
          } else if (op.kind === 'remove') {
            docs.delete(op.path);
            changes.set(op.path, { path: op.path, remove: true });
          } else if (op.kind === 'copyDir') {
            for (const b of await listBlobs(op.from, ref)) {
              const to = op.to + b.path.slice(op.from.length);
              if (b.path.endsWith('/index.md')) { const d = parse(to, await readLatest(b.path, ref)); op.fn(d); docs.set(to, d); changes.set(to, { path: to, text: serialize(d) }); }
              else changes.set(to, { path: to, sha: b.sha });
            }
          } else {
            for (const p of await listDir(op.dir, ref)) { docs.delete(p); changes.set(p, { path: p, remove: true }); }
          }
        }
        last = [...changes.values()];
        return last;
      }, message);
      // 記住剛存的內容（照片等檔案不用記）
      for (const c of last) if (!c.base64 && !c.sha) recentDocs[c.path] = { text: c.remove ? null : c.text ?? null, at: Date.now() };
      sending = []; // 已經算進剛存好的內容了
      keepRecent();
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
  })();
  await running;
  if (queue.length && status !== 'error' && status !== 'auth') return flush();
}

// 換到別頁：剛改的還沒存完就先存好再換（不然修改會不見，瀏覽器也會跳出「要離開嗎」）
export async function leaveTo(href: string) {
  if (hasPending()) await flush(); // 畫面上本來就會顯示 Saving…
  location.href = href;
}

// 讀檔案目前最新的內容（展開 ⋮ 時用），會套上還在排隊、還沒存的修改
// 讀一個檔案來顯示設定：剛改、還在存的也要算進去，開關才不會彈回去
// （讀 GitHub 要一點時間，讀的時候剛好開始存的話，改動已經不在 queue 裡，要從 sending 補上；讀完時剛好存好了，就用剛存好的內容）
export async function load(path: string): Promise<Doc> {
  let text = await readLatest(path);
  if (recentDocs[path]) text = recentDocs[path].text;
  const d = parse(path, text);
  for (const { op } of [...sending, ...queue]) if (op.kind === 'edit' && op.path === path) op.fn(d);
  return d;
}

// 讀檔：這台裝置剛存過的就用剛存的內容，不然去 GitHub 讀
async function readLatest(path: string, ref?: string): Promise<string | null> {
  const r = recentDocs[path];
  if (r) return r.text;
  return readText(path, ref || (await headSha()));
}
