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

// 把 JPEG 裡的 EXIF（含 GPS）整段拿掉，照片畫質不變（不重新壓縮）
export async function stripExif(file: Blob): Promise<Blob> {
  const b = new Uint8Array(await file.arrayBuffer());
  if (b[0] !== 0xff || b[1] !== 0xd8) return file;
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  let p = 2;
  while (p + 4 < b.length) {
    if (b[p] !== 0xff) break;
    const m = b[p + 1];
    if (m === 0xda) { parts.push(b.subarray(p)); p = b.length; break; } // 影像資料開始：後面全部照留
    const len = (b[p + 2] << 8) | b[p + 3];
    const isExif = m === 0xe1 && b[p + 4] === 0x45 && b[p + 5] === 0x78; // APP1 "Ex…"（EXIF；XMP 也可能有地點，一起拿掉）
    const isXmp = m === 0xe1 && b[p + 4] === 0x68; // "http://ns.adobe.com/xap…"
    if (!isExif && !isXmp) parts.push(b.subarray(p, p + 2 + len));
    p += 2 + len;
  }
  if (p < b.length) parts.push(b.subarray(p));
  return new Blob(parts as BlobPart[], { type: 'image/jpeg' });
}

// 地點：座標 → 城市、國家（OpenStreetMap 免費服務；只存名稱，不存座標）
export async function placeOf(lat: number, lon: number): Promise<{ city: string; country: string } | null> {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=en&lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`);
    if (!r.ok) return null;
    const a = (await r.json()).address || {};
    return { city: a.city || a.town || a.village || a.municipality || a.county || a.state || '', country: a.country || '' };
  } catch {
    return null;
  }
}
