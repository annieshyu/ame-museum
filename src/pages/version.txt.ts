// 產生 /version.txt，內容是這次建置的編號（預覽網站自動更新用）
import { BUILD_ID } from '../site';

export function GET() {
  return new Response(BUILD_ID);
}
