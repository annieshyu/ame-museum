// ===== 編輯頁改到一半的內容，先留在這台裝置（IndexedDB，照片也能放）=====
// 滑掉、關掉分頁、存到一半斷線：下次打開後台會接著同一個地方（compose.ts 存和讀，main.ts 打開）
const DB = 'ame-compose', STORE = 'kept', DAYS = 30;
export type Kept = { key: string; at: number; state: any }; // key＝哪一篇（檔案）、哪一次分享

const open = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'key' });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function run<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
  try { // 無痕視窗、空間不夠：留不住也不能擋住編輯
    const db = await open();
    return await new Promise<T>((ok, no) => { const t = db.transaction(STORE, mode), r = act(t.objectStore(STORE)); t.oncomplete = () => { db.close(); ok(r.result); }; t.onerror = t.onabort = () => { db.close(); no(t.error); }; });
  } catch { return undefined; }
}
export const keepPut = (k: Kept) => run('readwrite', (s) => s.put(k));
export const keepDrop = (key: string) => run('readwrite', (s) => s.delete(key));
export const keepGet = (key: string) => run<Kept>('readonly', (s) => s.get(key));
// 最近改到一半的那一篇；太久以前的順便清掉
export async function keepLast(): Promise<Kept | undefined> {
  const all = ((await run<Kept[]>('readonly', (s) => s.getAll())) || []).sort((a, b) => b.at - a.at);
  const old = Date.now() - DAYS * 86400_000;
  for (const k of all) if (k.at < old) keepDrop(k.key);
  return all.find((k) => k.at >= old);
}
// 同一篇正開在別的分頁：不要兩邊一起改。回傳放開的函式；開在別處＝null
export async function hold(key: string): Promise<(() => void) | null> {
  if (!navigator.locks) return () => {};
  return new Promise((ok) => { navigator.locks.request(`ame-compose:${key}`, { ifAvailable: true }, (l) => (l ? new Promise<void>((free) => ok(free)) : ok(null))).catch(() => ok(() => {})); });
}
