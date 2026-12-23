// 產生 /share.txt：可以放文章的資料夾名稱，一行一個（iPhone 捷徑「AME」問「放哪個資料夾」時讀這份，改名、新增都會跟著變）
import { getCollection } from 'astro:content';

export async function GET() {
  const halls = (await getCollection('halls')).map((h) => h.data).filter((d) => d.posts && !d.book && d.name);
  return new Response(halls.sort((a, b) => a.order - b.order).map((d) => d.name).join('\n'));
}
