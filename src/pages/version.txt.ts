// 產生 /version.txt：第一行是這次建置的編號，第二行是建置用的那一版內容（Git 版本號）
// 後台用它判斷「剛剛的修改已經更新到網站了沒」
import { execSync } from 'node:child_process';
import { BUILD_ID } from '../site';

let sha = '';
try { sha = execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim(); } catch {}

export function GET() {
  return new Response(`${BUILD_ID}\n${sha}`);
}
