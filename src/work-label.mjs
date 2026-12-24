// 照片的作品標籤（Ann 12/24「作品名稱要用專業的標注格式」）：網站、Studio 的 Preview 都用這一份
//   White Stairs 白色階梯 ＋ 2026-12-06 → 斜體 White Stairs 〈白色階梯〉, 2026
//   英文名稱斜體，後面接「, 年份」（逗號、年份不斜：ICP Editorial Style Guide p.8）；中文名稱加〈〉（教育部標點手冊：單件作品）
//   存的內容不變，只在顯示時加。名稱裡已經自己打了〈〉或《》就照打的，不再加
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ZH = '\\u3040-\\u30ff\\u3400-\\u9fff\\uf900-\\ufaff'; // 中文、日文
const hasZh = (t) => new RegExp(`[${ZH}]`).test(t);
const hasEn = (t) => /[A-Za-z\u00c0-\u024f]/.test(t);
const year = (day) => String(day || '').match(/^\d{4}/)?.[0] || '';

// 中英文都有、中間用空格或 / 隔開 → 分成兩段；中文名稱裡夾英文（例：在 Santorini 的早晨）→ 整個算中文
function parts(t) {
  for (const m of t.matchAll(/\s*[/／|｜]\s*|\s+/g)) {
    const a = t.slice(0, m.index), b = t.slice(m.index + m[0].length);
    if ((hasEn(a) && !hasZh(a) && hasZh(b) && !hasEn(b)) || (hasZh(a) && !hasEn(a) && hasEn(b) && !hasZh(b))) return [a, b];
  }
  return [t];
}
const one = (t) => (!hasZh(t) ? `<i>${esc(t)}</i>` : /[〈《]/.test(t) ? esc(t) : `〈${esc(t)}〉`);

// 第一行（HTML）：名稱, 年份；沒有名稱＝空的
export function workTitle(title, day) {
  const t = String(title || '').trim();
  if (!t) return '';
  const s = parts(t).map(one).join(' ').replace(/^[〈《]/, '<span class="wt-q">$&</span>'); // 開頭的〈 往左靠，跟下一行對齊
  return s + (year(day) ? `, ${year(day)}` : '');
}
// 第二行（文字）：地點；沒有名稱時年份接在這裡
export const workMeta = (title, place, day) => [String(place || '').trim(), String(title || '').trim() ? '' : year(day)].filter(Boolean).join(', ');
