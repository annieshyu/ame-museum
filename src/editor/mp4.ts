// ===== 影片、音檔上傳前拿掉位置（MP4、MOV、M4V、M4A）=====
// 網站和 repo 是公開的：iPhone 影片裡會寫拍攝地點的座標，要先拿掉
// 做法：只把「說明資料」那幾格清成 0，檔案大小和影音資料的位置都不變，所以不用重新壓縮，畫質和聲音完全一樣
// 清掉的：說明資料（udta、meta：位置、機型、日期）、XMP（uuid）、跟著影片走的資料軌（mebx，也可能有位置）

type Box = { type: string; at: number; body: number; end: number }; // at＝這一格開頭、body＝內容開頭、end＝結尾
// 音檔（keepSong）：歌名、演出者、專輯、封面這些留著，其他說明資料清掉
const SONG = ['\u00a9nam', '\u00a9ART', 'aART', '\u00a9alb', '\u00a9wrt', '\u00a9gen', '\u00a9day', 'trkn', 'disk', 'covr'];
const HOLDERS = ['moov', 'trak', 'mdia', 'minf', 'stbl'];

// 讀不懂的檔案回傳 null（呼叫的地方不要上傳）
export function stripPlace(b: Uint8Array, keepSong = false): Uint8Array | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const list = (from: number, to: number): Box[] => {
    const out: Box[] = [];
    for (let p = from; p + 8 <= to;) {
      let size = v.getUint32(p), head = 8;
      if (size === 1) { size = Number(v.getBigUint64(p + 8)); head = 16; } else if (size === 0) size = to - p; // 0＝到檔案結尾
      if (size < head || p + size > to) throw new Error('box');
      out.push({ type: String.fromCharCode(...b.subarray(p + 4, p + 8)), at: p, body: p + head, end: p + size });
      p += size;
    }
    return out;
  };
  const blank = (x: Box) => { b.set([0x66, 0x72, 0x65, 0x65], x.at + 4); b.fill(0, x.body, x.end); }; // 改成 free（播放器會略過）
  const find = (x: Box | undefined, t: string) => x && list(x.body, x.end).find((y) => y.type === t);
  // 資料軌：內容散在檔案各處，照它的索引一段一段清掉
  const wipeTrack = (stbl: Box) => {
    const sz = find(stbl, 'stsz'), sc = find(stbl, 'stsc'), co = find(stbl, 'stco') ?? find(stbl, 'co64');
    if (!sz || !sc || !co) throw new Error('stbl');
    const same = v.getUint32(sz.body + 4), total = v.getUint32(sz.body + 8), runs = v.getUint32(sc.body + 4), chunks = v.getUint32(co.body + 4);
    let n = 0, run = 0;
    for (let c = 0; c < chunks; c++) {
      while (run + 1 < runs && v.getUint32(sc.body + 8 + (run + 1) * 12) <= c + 1) run++;
      let p = co.type === 'co64' ? Number(v.getBigUint64(co.body + 8 + c * 8)) : v.getUint32(co.body + 8 + c * 4);
      for (let k = v.getUint32(sc.body + 8 + run * 12 + 4); k > 0 && n < total; k--, n++) {
        const len = same || v.getUint32(sz.body + 12 + n * 4);
        b.fill(0, p, p + len);
        p += len;
      }
    }
  };
  // udta → meta → ilst：只留歌曲資料
  const songOnly = (x: Box) => {
    for (const y of list(x.body, x.end)) {
      const items = y.type === 'meta' ? list(y.body + 4, y.end) : [];
      if (!items.some((z) => z.type === 'ilst')) { blank(y); continue; }
      for (const z of items) if (z.type === 'ilst') list(z.body, z.end).forEach((i) => { if (!SONG.includes(i.type)) blank(i); }); else if (z.type !== 'hdlr') blank(z);
    }
  };
  const walk = (boxes: Box[]) => {
    for (const x of boxes) {
      if (keepSong && x.type === 'udta') songOnly(x);
      else if (['udta', 'meta', 'uuid'].includes(x.type)) blank(x);
      else if (x.type === 'trak') {
        const mdia = find(x, 'mdia'), hdlr = find(mdia, 'hdlr');
        const kind = hdlr ? String.fromCharCode(...b.subarray(hdlr.body + 8, hdlr.body + 12)) : '';
        const stbl = find(find(mdia, 'minf'), 'stbl');
        if (kind === 'meta' && stbl) { wipeTrack(stbl); blank(x); } else walk(list(x.body, x.end));
      } else if (HOLDERS.includes(x.type)) walk(list(x.body, x.end));
    }
  };
  try {
    const top = list(0, b.length);
    if (!top.some((x) => x.type === 'moov')) return null;
    walk(top);
    return b;
  } catch {
    return null;
  }
}
