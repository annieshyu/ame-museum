// ===== iPhone 分享進來的文字和照片 → 一篇草稿（share.yml 執行）=====
// 收到：folder 資料夾名稱、html 文字的編號、photos「編號|日期,…」（檔案捷徑已先傳到 GitHub）
// 本機測試：FAKE=資料夾（裡面放和編號同名的檔案）GITHUB_EVENT_PATH=json node tools/share-in.mjs
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import Turndown from 'turndown';
import * as yaml from 'js-yaml';

const LONG = 3200; // 照片長邊上限（和 Studio 一樣）
const { inputs = {} } = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));

// 用編號把檔案拿回來
async function blob(sha) {
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error('檔案編號不對');
  if (process.env.FAKE) return fs.readFileSync(path.join(process.env.FAKE, sha));
  const r = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/git/blobs/${sha}`, {
    headers: { Authorization: `Bearer ${process.env.GH_TOKEN}`, Accept: 'application/vnd.github.raw+json' },
  });
  if (!r.ok) throw new Error(`讀不到檔案（${r.status}）`);
  return Buffer.from(await r.arrayBuffer());
}

// 台灣時間：檔名用 20261223-164205，日期用 2026-12-23
const now = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Taipei' });
const day = now.slice(0, 10);
const id = now.replace(/[-:]/g, '').replace(' ', '-');

// ---- 照片：轉正、太大縮到 3200、存成 JPG；sharp 預設不留拍攝資料（GPS）----
const UP = 'src/assets/uploads';
fs.mkdirSync(UP, { recursive: true });
let n = 0;
async function addPhoto(buf, taken = '') {
  const name = `${id}-${String(++n).padStart(2, '0')}.jpg`;
  await sharp(buf).rotate().resize(LONG, LONG, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#fff' }).jpeg({ quality: 90 }).toFile(`${UP}/${name}`);
  return { src: `/uploads/${name}`, day: /^\d{4}-\d\d-\d\d$/.test(taken) ? taken : '' };
}
const photos = [];
for (const one of String(inputs.photos || '').split(',').map((x) => x.trim()).filter(Boolean)) {
  const [sha, taken] = one.split('|');
  photos.push(await addPhoto(await blob(sha), taken));
}
// 和 Studio 發照片同一種寫法：title 屬性＝「地點|日期」
const photoMd = (p) => `![](${p.src}${p.day ? ` "|${p.day}"` : ''})`;

// ---- 文字：iPhone 給的 HTML → Markdown ----
let html = inputs.html ? (await blob(inputs.html)).toString('utf8') : '';
// 照片直接包在文字裡（data:）而且捷徑沒有另外傳照片：從文字裡拿出來
if (!photos.length) for (const m of html.matchAll(/<img\b[^>]*\bsrc="data:image\/[^;"]+;base64,([^"]+)"/gi)) photos.push(await addPhoto(Buffer.from(m[1], 'base64')));
// Notes 的標題在 HTML 裡只是「比較大的字」：從樣式找出每一種段落的字級
const size = {};
for (const m of html.matchAll(/(?:p|li|span)\.(\w+)\s*\{([^}]*)\}/g)) { const s = m[2].match(/font(?:-size)?:[^;]*?[\d.]+px/g)?.map((x) => parseFloat(x.match(/[\d.]+(?=px)/)[0])).filter((x) => x >= 9); if (s?.length) size[m[1]] = Math.max(...s); }
const body0 = html.replace(/<head[\s\S]*?<\/head>/i, '').replace(/<style[\s\S]*?<\/style>/gi, '');
const plain = (s) => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
// 內文字級＝字數最多的那一種
const sizeOf = (attrs, inner) => size[(attrs.match(/class="(\w+)"/) || [])[1]] || size[(inner.match(/<span class="(\w+)"/) || [])[1]] || 0;
const used = {};
for (const m of body0.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi)) { const s = sizeOf(m[1], m[2]); used[s] = (used[s] || 0) + plain(m[2]).length; }
const base = Number(Object.entries(used).sort((a, b) => b[1] - a[1])[0]?.[0] || 0);
const headed = body0.replace(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi, (all, a, inner) => (base && plain(inner) && sizeOf(a, inner) > base * 1.12 ? `<h2>${inner.replace(/<\/?b>/gi, '')}</h2>` : all));

const td = new Turndown({ headingStyle: 'atx', bulletListMarker: '-', emDelimiter: '*' });
// 照片的位置先放記號，最後再換成照片；自己一段
let mark = 0;
td.addRule('photo', { filter: 'img', replacement: () => `\n\n@@PHOTO${mark++}@@\n\n` });
let blocks = headed ? td.turndown(headed).split(/\n\s*\n/).map((x) => x.replace(/\u00a0/g, ' ').replace(/\ufffc/g, '').trim()).filter(Boolean) : [];
// 分享照片時有的 App 會多帶檔名：不當成文字
if (photos.length) blocks = blocks.filter((b) => !/^(IMG|DSC|PXL)\\?_\w+(\.\w+)?$/i.test(b));

// 標題＝第一段文字
const isMark = (b) => /^@@PHOTO\d+@@$/.test(b);
const strip = (b) => b.replace(/^#+\s*/, '').replace(/^[-*]\s+/, '').replace(/\*\*|__/g, '').replace(/\\([\\`*_{}[\]()#+\-.!>~|])/g, '$1').trim();
let title = '';
const first = blocks.findIndex((b) => !isMark(b));
if (first >= 0) {
  const [head, ...rest] = blocks[first].split('\n');
  title = strip(head);
  blocks.splice(first, 1, ...(rest.join('\n').trim() ? [rest.join('\n').trim()] : []));
}

// 記號和照片數量一樣：照原本的位置放；對不上：照片全部放最後，一張都不漏
const inline = mark > 0 && mark === photos.length;
blocks = blocks.flatMap((b) => (isMark(b) ? (inline ? [photoMd(photos[Number(b.match(/\d+/)[0])])] : []) : [b.replace(/@@PHOTO\d+@@/g, '').trim()])).filter(Boolean);

// ---- 存成草稿 ----
const list = fs.readdirSync('src/content/halls').filter((f) => f.endsWith('.json')).map((f) => ({ f, ...JSON.parse(fs.readFileSync(`src/content/halls/${f}`, 'utf8')) }));
const hall = list.find((h) => h.name === String(inputs.folder || '').trim());
if (!hall) throw new Error('找不到這個資料夾');
if (!title && !blocks.length && !photos.length) throw new Error('沒有收到文字或照片');

const fm = { title: title || 'Untitled', date: photos.find((p) => p.day && !title)?.day || day, hall: `src/content/halls/${hall.f}` };
if (photos[0]) fm.cover = photos[0].src;
let body;
if (hall.album) {
  // 相簿：文字放介紹（summary），內文只有照片
  const text = blocks.filter((b) => !b.startsWith('![')).map(strip).join(' ').trim();
  if (text) fm.summary = text;
  body = photos.map(photoMd).join('\n\n');
} else body = [...blocks, ...(inline ? [] : photos.map(photoMd))].join('\n\n');
fm.draft = true;
const dir = `src/content/posts/${id}`;
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(`${dir}/index.md`, `---\n${yaml.dump(fm, { schema: yaml.YAML11_SCHEMA, lineWidth: -1 })}---\n\n${body}\n`);
// 紀錄是公開的：只寫數量，不寫內容
console.log(`完成：照片 ${photos.length} 張、文字裡的照片位置 ${mark} 個、${inline ? '照原位置' : '放在最後'}、文字 ${blocks.length} 段`);
