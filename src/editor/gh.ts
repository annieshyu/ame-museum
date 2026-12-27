// ===== 和 GitHub 溝通：讀檔、存檔（一次存好幾個檔案＝一次 commit）=====
// 登入用的 token 存在這台裝置的瀏覽器裡（localStorage），只給 ame-museum 這個 repo 的權限
import { CFG } from './config';

const API = 'https://api.github.com';
const KEY = 'ame-token';

export const token = {
  get: () => localStorage.getItem(KEY) || '',
  set: (t: string) => localStorage.setItem(KEY, t.trim()),
  clear: () => localStorage.removeItem(KEY),
};

// 登入失效（token 被刪或過期）時通知畫面跳出登入卡
export class AuthError extends Error {}

async function api(path: string, init: RequestInit = {}, raw = false): Promise<any> {
  const r = await fetch(API + path, {
    ...init,
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${token.get()}`,
      Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  // 403 有兩種：太密集被 GitHub 請等一下（不是登入問題，稍後重試就好）；其他才是要重新登入
  if (r.status === 403 && (r.headers.get('retry-after') || r.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(await r.clone().text()))) throw new Error('GitHub busy');
  if (r.status === 401 || r.status === 403) throw new AuthError(String(r.status));
  if (!r.ok) {
    const e: any = new Error(`GitHub ${r.status}`);
    e.status = r.status;
    throw e;
  }
  if (r.status === 204) return null;
  return raw ? r.text() : r.json();
}

const repo = () => `/repos/${CFG.repo}`;

// 確認 token 能不能改這個 repo（登入時用）
export async function checkToken(): Promise<boolean> {
  try {
    const r = await api(repo());
    return !!r.permissions?.push;
  } catch {
    return false;
  }
}

// main 分支目前最新的版本號
export async function headSha(): Promise<string> {
  const r = await api(`${repo()}/git/ref/heads/${CFG.branch}`);
  return r.object.sha;
}

// 讀一個文字檔（不存在回傳 null）
export async function readText(path: string, ref: string): Promise<string | null> {
  try {
    return await api(`${repo()}/contents/${encodePath(path)}?ref=${ref}`, {}, true);
  } catch (e: any) {
    if (e.status === 404) return null;
    throw e;
  }
}

// 列出資料夾裡的檔案（刪除整篇文章時用）
export async function listDir(dir: string, ref: string): Promise<string[]> {
  try {
    const r = await api(`${repo()}/git/trees/${ref}:${encodePath(dir)}?recursive=1`);
    return r.tree.filter((t: any) => t.type === 'blob').map((t: any) => `${dir}/${t.path}`);
  } catch (e: any) {
    if (e.status === 404) return [];
    throw e;
  }
}

// 列出資料夾裡的檔案和它們的 sha（複製整篇文章時用：照片不用重新上傳）
export async function listBlobs(dir: string, ref: string): Promise<{ path: string; sha: string }[]> {
  try {
    const r = await api(`${repo()}/git/trees/${ref}:${encodePath(dir)}?recursive=1`);
    return r.tree.filter((t: any) => t.type === 'blob').map((t: any) => ({ path: `${dir}/${t.path}`, sha: t.sha }));
  } catch (e: any) {
    if (e.status === 404) return [];
    throw e;
  }
}

const encodePath = (p: string) => p.split('/').map(encodeURIComponent).join('/');

// 一次 commit 的內容：text＝文字檔、base64＝照片等檔案、null＝刪除
export type Change = { path: string; text?: string; base64?: string; remove?: boolean; sha?: string }; // sha＝直接用已經在 GitHub 上的檔案（複製）

// 存檔：把好幾個檔案的修改做成一次 commit，推到 main（預覽網站會自動重建）
// build(ref) 依照最新版本算出要改的檔案；有人同時存檔時，會拿新的版本重算一次再存
export async function commit(build: (ref: string) => Promise<Change[]>, message: string): Promise<string> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const parent = await headSha();
    // 不互相等的一起做（存檔快一點）：讀上一版、算修改、傳檔案
    const pcJob = api(`${repo()}/git/commits/${parent}`);
    pcJob.catch(() => {});
    const changes = await build(parent);
    if (!changes.length) return parent;
    const files = Promise.all(changes.map(async (c) => {
      const at = { path: c.path, mode: '100644', type: 'blob' };
      if (c.remove) return { ...at, sha: null };
      if (c.sha) return { ...at, sha: c.sha };
      const blob = await api(`${repo()}/git/blobs`, {
        method: 'POST',
        body: JSON.stringify(c.base64 != null ? { content: c.base64, encoding: 'base64' } : { content: c.text ?? '', encoding: 'utf-8' }),
      });
      c.sha = blob.sha;
      return { ...at, sha: blob.sha };
    }));
    const [tree, pc] = await Promise.all([files, pcJob]);
    const t = await api(`${repo()}/git/trees`, { method: 'POST', body: JSON.stringify({ base_tree: pc.tree.sha, tree }) });
    if (t.sha === pc.tree.sha) return parent; // 內容完全一樣：不用再存一次、網站也不用重建
    const c = await api(`${repo()}/git/commits`, { method: 'POST', body: JSON.stringify({ message, tree: t.sha, parents: [parent] }) });
    try {
      await api(`${repo()}/git/refs/heads/${CFG.branch}`, { method: 'PATCH', body: JSON.stringify({ sha: c.sha }) });
      return c.sha;
    } catch (e: any) {
      if (e.status !== 422 && e.status !== 409) throw e; // 422＝別人剛好也存了（或 GitHub 還沒給最新版本），等一下重來一次
      await new Promise((ok) => setTimeout(ok, 800 * (attempt + 1)));
    }
  }
  throw new Error('存檔衝突');
}

// 先把一個檔案傳到 GitHub（還沒放進網站）：回傳它的 sha，之後存檔時直接用（發文時每張照片一選好就先傳，看得到傳好了沒）
export async function uploadBlob(base64: string): Promise<string> {
  const r = await api(`${repo()}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: base64, encoding: 'base64' }) });
  return r.sha;
}

// 用 sha 把先傳好的檔案拿回來（iPhone 分享進來的照片和文字）
export async function readBlob(sha: string): Promise<Blob> {
  const r = await fetch(`${API}${repo()}/git/blobs/${sha}`, { headers: { Authorization: `Bearer ${token.get()}`, Accept: 'application/vnd.github.raw+json', 'X-GitHub-Api-Version': '2022-11-28' } });
  if (!r.ok) throw r.status === 401 || r.status === 403 ? new AuthError(String(r.status)) : new Error(`GitHub ${r.status}`);
  return r.blob();
}

// 發佈到正式網站：執行 publish.yml（把預覽版複製到正式版）
export async function publish() {
  await api(`${repo()}/actions/workflows/publish.yml/dispatches`, {
    method: 'POST',
    body: JSON.stringify({ ref: CFG.branch, inputs: { payload: 'editor' } }),
  });
}
