// ===== 選照片、音檔，上傳前先整理好 =====
// 照片：太大的自動縮到長邊 3200 像素、轉成 JPG（iPhone 選照片時會自動把 HEIC 轉成 JPG），網站讀得到
// 檔案放在 src/assets/uploads/，欄位裡寫 /uploads/檔名（和舊後台一樣）
import { save } from './store';
import { toast } from './ui';
import { stripPlace } from './mp4';
import { readExif, stripExif, stripPng } from './exif';

const MAX = 20 * 1024 * 1024; // 20MB
const LONG = 3200;

// 打開選檔視窗（一定要在點擊的當下呼叫，iPhone 才會打開）
export function pick(accept: string): Promise<File | null> {
  return new Promise((done) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    input.addEventListener('change', () => { done(input.files?.[0] ?? null); input.remove(); });
    input.addEventListener('cancel', () => { done(null); input.remove(); });
    document.body.append(input);
    input.click();
  });
}

// 一次選很多張（iPhone 會打開「照片」可以複選；Mac 可以按住 ⌘ 或 Shift 選很多張）
export function pickMany(accept: string): Promise<File[]> {
  return new Promise((done) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = true;
    input.style.display = 'none';
    input.addEventListener('change', () => { done([...(input.files ?? [])]); input.remove(); });
    input.addEventListener('cancel', () => { done([]); input.remove(); });
    document.body.append(input);
    input.click();
  });
}
export const IMAGE_TYPES = 'image/jpeg,image/png,image/webp,image/gif,image/avif';

const stamp = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};
export { stamp };

const toBase64 = (blob: Blob) =>
  new Promise<string>((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(String(r.result).split(',')[1]);
    r.onerror = fail;
    r.readAsDataURL(blob);
  });

// 整理照片：回傳要上傳的檔案和副檔名
async function prepareImage(file: File): Promise<{ blob: Blob; ext: string }> {
  const type = file.type.toLowerCase();
  if (type === 'image/gif') return { blob: file, ext: 'gif' }; // 動圖保持原樣
  const keepPng = type === 'image/png' && file.size < 6 * 1024 * 1024;
  let bmp: ImageBitmap | null = null;
  try { bmp = await createImageBitmap(file); } catch {}
  // 原檔直接上傳時，也要先拿掉 GPS 等拍攝資料（repo 是公開的）；畫質不變
  const clean = async () => (/jpe?g/.test(type) ? stripExif(file, (await readExif(file)).orientation) : type === 'image/png' ? stripPng(file) : file);
  if (!bmp) {
    if (/image\/(jpe?g|png)/.test(type)) return { blob: await clean(), ext: type.split('/')[1].replace('jpeg', 'jpg') };
    throw new Error('讀不了這張照片');
  }
  const scale = Math.min(1, LONG / Math.max(bmp.width, bmp.height));
  if (scale === 1 && (keepPng || (/jpe?g/.test(type) && file.size < 8 * 1024 * 1024))) {
    return { blob: await clean(), ext: keepPng ? 'png' : 'jpg' };
  }
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  const out = keepPng ? 'image/png' : 'image/jpeg';
  const blob = await new Promise<Blob>((done) => c.toBlob((b) => done(b!), out, 0.88));
  return { blob, ext: keepPng ? 'png' : 'jpg' };
}

// 選一張照片並排進上傳佇列；回傳 { url: 畫面先顯示用, value: 存進欄位的 /uploads/… }
export async function uploadImage(): Promise<{ url: string; value: string } | null> {
  const file = await pick(IMAGE_TYPES);
  if (!file) return null;
  return uploadImageFile(file);
}
// 一張已經選好（或拖進來）的照片：縮小、排進上傳佇列
export async function uploadImageFile(file: File): Promise<{ url: string; value: string } | null> {
  try {
    const { blob, ext } = await prepareImage(file);
    if (blob.size > MAX) { toast('Photo is over 20 MB. Choose a smaller one'); return null; }
    const name = `${stamp()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
    save({ kind: 'put', path: `src/assets/uploads/${name}`, base64: await toBase64(blob) }, '上傳照片');
    return { url: URL.createObjectURL(blob), value: `/uploads/${name}` };
  } catch {
    toast('Cannot read this photo. Use JPG or PNG');
    return null;
  }
}

// 選一個音檔並排進上傳佇列
export async function uploadAudio(): Promise<{ name: string; value: string } | null> {
  const file = await pick('audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/aac,.mp3,.m4a,.wav,.aac');
  if (!file) return null;
  const ext = (file.name.split('.').pop() || 'mp3').toLowerCase();
  if (!['mp3', 'm4a', 'wav', 'aac'].includes(ext)) { toast('Use MP3, M4A, WAV or AAC'); return null; }
  if (file.size > MAX) { toast('Audio is over 20 MB. Choose a smaller one'); return null; }
  // m4a（例如 iPhone 錄音）：先拿掉位置等私人資料；歌名、演出者、封面留著，聲音不變
  let clean: Blob = file;
  if (ext === 'm4a') {
    const b = stripPlace(new Uint8Array(await file.arrayBuffer()), true);
    if (!b) { toast('Cannot read this audio. Use MP3 or M4A'); return null; }
    clean = new Blob([b as BlobPart], { type: file.type });
  }
  const name = `${stamp()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
  save({ kind: 'put', path: `src/assets/uploads/${name}`, base64: await toBase64(clean) }, '上傳音檔');
  return { name: file.name, value: `/uploads/${name}` };
}

// 選一段影片並排進上傳佇列（文章卡片、首頁影片區會自動靜音循環播放）
const VMAX = 25 * 1024 * 1024; // 25MB：大約 15 秒的手機影片；更長的請放 YouTube
export async function uploadVideo(): Promise<{ name: string; value: string; url: string } | null> {
  const file = await pick('video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm');
  if (!file) return null;
  const ext = (file.name.split('.').pop() || 'mp4').toLowerCase();
  if (!['mp4', 'mov', 'm4v', 'webm'].includes(ext)) { toast('Use MP4 or MOV'); return null; }
  if (file.size > VMAX) { toast('Video is over 25 MB. Trim it, or use a YouTube link'); return null; }
  // 先拿掉拍攝位置（畫質、聲音不變）；讀不懂的檔案不上傳，免得位置外流
  let clean: Blob = file;
  if (ext !== 'webm') {
    const b = stripPlace(new Uint8Array(await file.arrayBuffer()));
    if (!b) { toast('Cannot read this video. Use MP4 or MOV'); return null; }
    clean = new Blob([b as BlobPart], { type: file.type });
  }
  const name = `${stamp()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
  save({ kind: 'put', path: `src/assets/uploads/${name}`, base64: await toBase64(clean) }, '上傳影片');
  return { name: file.name, value: `/uploads/${name}`, url: URL.createObjectURL(clean) };
}
