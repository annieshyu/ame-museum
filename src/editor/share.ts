// ===== iPhone／Mac 分享進來的（捷徑「AME」）=====
// 捷徑先把照片、文字傳到 GitHub（還沒放進網站），再打開 後台網址#share=x文字編號.照片編號_日期.照片編號_日期.end
// 這裡把它們拿回來，直接打開編輯頁：看過、改過，按 Share 或 Save 才放進網站
import TurndownService from 'turndown';
import { CFG } from './config';
import { requireLogin, toast } from './ui';
import { readBlob, token } from './gh';
import { keepGet, keepLast, hold, type Kept } from './keep';
import { openCompose, type Done } from './compose';

export type Shared = { title: string; blocks: (string | { photo: number })[]; photos: { file: File; day: string; sha: string }[]; key: string };
const KEY = 'ame-share'; // 登入、重新整理後還在；編輯頁關掉才清掉

const td = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-', emDelimiter: '*' });
// 文字（iPhone 給的 HTML）→ 標題＋一段一段；照片的位置先放記號
export function readHtml(html: string): { title: string; blocks: string[]; marks: number; inline: string[] } {
  const inline = [...html.matchAll(/<img\b[^>]*\bsrc="data:(image\/[^;"]+);base64,([^"]+)"/gi)].map((m) => `data:${m[1]};base64,${m[2]}`);
  // Notes 的標題在 HTML 裡只是「比較大的字」：從樣式找出每一種段落的字級，比內文大的當小標
  const size: Record<string, number> = {};
  for (const m of html.matchAll(/(?:p|li|span)\.(\w+)\s*\{([^}]*)\}/g)) { const s = m[2].match(/font(?:-size)?:[^;]*?[\d.]+px/g)?.map((x: string) => parseFloat(x.match(/[\d.]+(?=px)/)![0])).filter((x: number) => x >= 9); if (s?.length) size[m[1]] = Math.max(...s); }
  const body = html.replace(/<head[\s\S]*?<\/head>/i, '').replace(/<style[\s\S]*?<\/style>/gi, '');
  const plain = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
  const sizeOf = (a: string, inner: string) => size[(a.match(/class="(\w+)"/) || [])[1]] || size[(inner.match(/<span class="(\w+)"/) || [])[1]] || 0;
  const used: Record<string, number> = {};
  for (const m of body.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi)) { const s = sizeOf(m[1], m[2]); used[s] = (used[s] || 0) + plain(m[2]).length; }
  const base = Number(Object.entries(used).sort((a, b) => b[1] - a[1])[0]?.[0] || 0);
  const headed = body.replace(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi, (all, a, inner) => (base && plain(inner) && sizeOf(a, inner) > base * 1.12 ? `<h2>${inner.replace(/<\/?b>/gi, '')}</h2>` : all));
  let marks = 0;
  const dom = new DOMParser().parseFromString(headed.replace(/<img\b[^>]*>/gi, () => `<p>PHOTO⟦${marks++}⟧</p>`), 'text/html');
  dom.querySelectorAll('script, iframe, object').forEach((x) => x.remove());
  const blocks: string[] = td.turndown(dom.body.innerHTML).split(/\n\s*\n/).map((x: string) => x.replace(/\u00a0/g, ' ').replace(/\ufffc/g, '').trim()).filter(Boolean);
  const isMark = (b: string) => /^PHOTO⟦\d+⟧$/.test(b);
  const strip = (b: string) => b.replace(/^#+\s*/, '').replace(/^[-*]\s+/, '').replace(/\*\*|__/g, '').replace(/\\([\\`*_{}[\]()#+\-.!>~|])/g, '$1').trim();
  let title = '';
  const at = blocks.findIndex((b: string) => !isMark(b)); // 標題＝第一段文字
  if (at >= 0) { const [head, ...rest] = blocks[at].split('\n'); title = strip(head); blocks.splice(at, 1, ...(rest.join('\n').trim() ? [rest.join('\n').trim()] : [])); }
  return { title, blocks, marks, inline };
}

async function get(raw: string): Promise<Shared> {
  const [head = '', ...list] = decodeURIComponent(raw).split('.'), htmlSha = head.replace(/^x/, '');
  const ids = list.map((x) => x.trim().split('_')).filter(([s]) => /^[0-9a-f]{40}$/.test(s));
  const [text, ...blobs] = await Promise.all([/^[0-9a-f]{40}$/.test(htmlSha) ? readBlob(htmlSha).then((b) => b.text()) : '', ...ids.map(([s]) => readBlob(s))] as [Promise<string> | string, ...Promise<Blob>[]]);
  const photos = blobs.map((b, i) => ({ file: new File([b], `${i}.jpg`, { type: 'image/jpeg' }), day: /^\d{4}-\d\d-\d\d$/.test(ids[i][1] || '') ? ids[i][1] : '', sha: ids[i][0] }));
  const r = readHtml(text);
  // 照片直接包在文字裡、捷徑沒有另外傳：從文字裡拿出來
  if (!photos.length) for (const u of r.inline) { const b = await (await fetch(u)).blob(); photos.push({ file: new File([b], 'photo', { type: b.type }), day: '', sha: '' }); }
  // 分享照片時有的 App 會多帶檔名：不當成文字
  const name = (t: string) => photos.length > 0 && /^(IMG|DSC|PXL)\\?_\w+(\.\w+)?$/i.test(t);
  // 記號和照片一樣多：照原本的位置放；對不上：照片全部放最後，一張都不漏
  const inline = r.marks > 0 && r.marks === photos.length;
  const blocks = r.blocks.filter((b) => !name(b)).flatMap((b): Shared['blocks'] => { const m = b.match(/^PHOTO⟦(\d+)⟧$/); return m ? (inline ? [{ photo: Number(m[1]) }] : []) : [b.replace(/PHOTO⟦\d+⟧/g, '').trim()].filter(Boolean); });
  return { title: name(r.title) ? '' : r.title, blocks, photos, key: `share:${raw}` };
}

// 網址帶著分享的內容：打開編輯頁
export async function initShare(onDone: (d: Done) => void) {
  const back = async (k?: Kept) => { if (k && token.get()) { const f = await hold(k.key); if (f) { f(); await openCompose({ kept: k }, onDone); return true; } } return false; }; // 開在別的分頁就不搶
  const m = location.hash.match(/^#share=(.+)$/);
  if (m) { sessionStorage.setItem(KEY, m[1]); history.replaceState(null, '', location.pathname + location.search); }
  const raw = sessionStorage.getItem(KEY);
  if (!raw) { await back(await keepLast()); return; } // 上次改到一半的：接著改
  if (!(await requireLogin())) return;
  if (await back(await keepGet(`share:${raw}`))) return; // 這次分享的已經改過：接著改
  toast('Opening what you shared…', 20000);
  try {
    const shared = await get(raw);
    document.querySelector('.ed-toast')?.remove();
    if (!shared.photos.length && !shared.title && !shared.blocks.length) { sessionStorage.removeItem(KEY); return toast('Nothing was shared'); }
    // 只有照片 → 相冊的資料夾；有文字 → 文章的資料夾（打開後可以換）
    const halls = CFG.hallInfo.filter((x) => !x.book), text = !!shared.title || shared.blocks.some((b) => typeof b === 'string');
    openCompose({ hall: (halls.find((x) => x.album !== text) ?? halls[0])?.key, shared }, onDone);
  } catch { toast('Could not load what you shared. Reload this page to try again', 8000); }
}
