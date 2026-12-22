// ===== 讀照片裡的拍攝資料（EXIF）：拍攝日期、地點（GPS）、方向；上傳前把這些資料從檔案裡拿掉 =====
// 網站和 repo 是公開的：照片檔裡的 GPS 不能留著，地點只存城市名稱（Ann 12/22）
// iPhone 從網頁選照片：日期會留著；地點要在選照片畫面的 Options 打開才會帶過來（iOS 17 起）

export type Exif = { date?: string; lat?: number; lon?: number; orientation: number };

// 只看 JPEG（iPhone 選照片時會把 HEIC 轉成 JPEG）
export async function readExif(file: Blob): Promise<Exif> {
  const out: Exif = { orientation: 1 };
  try {
    const buf = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (buf.getUint16(0) !== 0xffd8) return out;
    let p = 2;
    while (p + 4 < buf.byteLength) {
      const marker = buf.getUint16(p);
      const len = buf.getUint16(p + 2);
      if (marker === 0xffe1 && buf.getUint32(p + 4) === 0x45786966) { parseTiff(buf, p + 10, out); break; } // "Exif"
      if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) break;
      p += 2 + len;
    }
  } catch {}
  return out;
}

function parseTiff(v: DataView, t: number, out: Exif) {
  const le = v.getUint16(t) === 0x4949;
  const u16 = (o: number) => v.getUint16(t + o, le);
  const u32 = (o: number) => v.getUint32(t + o, le);
  const ifd = (o: number, fn: (tag: number, type: number, n: number, at: number) => void) => {
    const n = u16(o);
    for (let i = 0; i < n; i++) {
      const e = o + 2 + i * 12;
      fn(u16(e), u16(e + 2), u32(e + 4), e + 8);
    }
  };
  const str = (n: number, at: number) => { const o = n > 4 ? u32(at) : at; let s = ''; for (let i = 0; i < n - 1; i++) s += String.fromCharCode(v.getUint8(t + o + i)); return s; };
  const rat = (o: number) => u32(o) / (u32(o + 4) || 1);
  let exifAt = 0, gpsAt = 0;
  ifd(u32(4), (tag, _ty, n, at) => {
    if (tag === 0x0112) out.orientation = u16(at);
    if (tag === 0x8769) exifAt = u32(at);
    if (tag === 0x8825) gpsAt = u32(at);
    if (tag === 0x0132 && !out.date) out.date = toDate(str(n, at));
  });
  if (exifAt) ifd(exifAt, (tag, _ty, n, at) => { if (tag === 0x9003) out.date = toDate(str(n, at)) || out.date; });
  if (gpsAt) {
    let lat = 0, lon = 0, ns = 'N', ew = 'E';
    ifd(gpsAt, (tag, _ty, n, at) => {
      if (tag === 1) ns = str(n, at) || 'N';
      if (tag === 3) ew = str(n, at) || 'E';
      if (tag === 2 || tag === 4) { const o = u32(at); const d = rat(o) + rat(o + 8) / 60 + rat(o + 16) / 3600; if (tag === 2) lat = d; else lon = d; }
    });
    if (lat || lon) { out.lat = ns === 'S' ? -lat : lat; out.lon = ew === 'W' ? -lon : lon; }
  }
}
// "2026:12:06 10:22:01" → "2026-12-06"
const toDate = (s: string) => (/^\d{4}:\d\d:\d\d/.test(s) ? s.slice(0, 10).replace(/:/g, '-') : undefined);

// 把 JPEG 裡的拍攝資料（EXIF、GPS、XMP、IPTC）拿掉，照片畫質不變（不重新壓縮）
// orientation：照片有轉向時只留「方向」這一項，不然會躺著
export async function stripExif(file: Blob, orientation = 1): Promise<Blob> {
  const b = new Uint8Array(await file.arrayBuffer());
  if (b[0] !== 0xff || b[1] !== 0xd8) return file;
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  if (orientation > 1) parts.push(new Uint8Array([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0]));
  const tag = (o: number, t: string) => [...t].every((c, i) => b[o + i] === c.charCodeAt(0));
  let p = 2;
  while (p + 4 <= b.length && b[p] === 0xff) {
    const m = b[p + 1];
    if (m === 0xff) { p++; continue; } // 補位
    if (m === 0xd9) { parts.push(b.subarray(p, p + 2)); p = b.length; break; } // 照片結束：後面附帶的小圖（可能也有拍攝資料）不要
    let end = p + 2 + ((b[p + 2] << 8) | b[p + 3]);
    // 影像資料（SOS 後面）：一直到下一個標記
    if (m === 0xda) while (end < b.length && !(b[end] === 0xff && b[end + 1] !== 0 && b[end + 1] !== 0xff && !(b[end + 1] >= 0xd0 && b[end + 1] <= 0xd7))) end++;
    const drop = m === 0xe1 || m === 0xed || (m === 0xe2 && tag(p + 4, 'MPF')); // EXIF 和 XMP、IPTC、附帶小圖的目錄
    if (!drop) parts.push(b.subarray(p, end));
    p = end;
  }
  if (p < b.length) parts.push(b.subarray(p));
  return new Blob(parts as BlobPart[], { type: 'image/jpeg' });
}

// PNG 裡的拍攝資料和文字說明拿掉，畫質不變
export async function stripPng(file: Blob): Promise<Blob> {
  const b = new Uint8Array(await file.arrayBuffer());
  if (b[0] !== 0x89 || b[1] !== 0x50) return file;
  const v = new DataView(b.buffer);
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  for (let p = 8; p + 12 <= b.length;) {
    const end = p + 12 + v.getUint32(p);
    if (!['eXIf', 'tEXt', 'zTXt', 'iTXt'].includes(String.fromCharCode(...b.subarray(p + 4, p + 8)))) parts.push(b.subarray(p, end));
    p = end;
  }
  return new Blob(parts as BlobPart[], { type: 'image/png' });
}

// 地點：座標 → 城市、國家（OpenStreetMap 免費服務；只存名稱，不存座標）
// 它規定每秒最多查 1 次：排隊一個一個查；約 1 公里內算同一個地方，只查一次
type Place = { city: string; country: string } | null;
const places = new Map<string, Promise<Place>>();
let queue: Promise<unknown> = Promise.resolve();
export function placeOf(lat: number, lon: number): Promise<Place> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const had = places.get(key);
  if (had) return had;
  const job = queue.then(() => askPlace(lat, lon));
  queue = job.then(() => new Promise((ok) => setTimeout(ok, 1100)));
  places.set(key, job);
  job.then((g) => { if (!g) places.delete(key); }); // 沒查到：下次再試
  return job;
}
async function askPlace(lat: number, lon: number): Promise<Place> {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=en&lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const a = (await r.json()).address || {};
    return { city: a.city || a.town || a.village || a.municipality || a.county || a.state || '', country: a.country || '' };
  } catch {
    return null;
  }
}
