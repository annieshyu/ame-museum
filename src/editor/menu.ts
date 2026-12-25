// ⋯、＋ 按下去跳出來的小選單（null＝一條分隔線）
import { h } from './ui';

let ctx: HTMLElement | null = null;
const closeCtx = () => { ctx?.remove(); ctx = null; };
addEventListener('pointerdown', (e) => { if (ctx && !ctx.contains(e.target as Node)) closeCtx(); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCtx(); });
export function popMenu(items: ([string, () => void, string?] | null)[], at: { x: number; y: number }) {
  closeCtx();
  ctx = h('div.ed-ctx', { role: 'menu' });
  for (const it of items) {
    if (!it) { ctx.append(h('hr')); continue; }
    const [label, act, cls] = it;
    const b = h(`button${cls || ''}`, { type: 'button' }, h('span', {}, label));
    b.addEventListener('click', () => { closeCtx(); act(); });
    ctx.append(b);
  }
  document.body.append(ctx);
  const r = ctx.getBoundingClientRect();
  ctx.style.left = Math.max(8, Math.min(at.x, innerWidth - r.width - 8)) + 'px';
  ctx.style.top = Math.max(8, Math.min(at.y, innerHeight - r.height - 8)) + 'px';
}
