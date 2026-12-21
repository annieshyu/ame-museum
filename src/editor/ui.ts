// ===== 畫面共用的小東西：發佈列（放在後台側欄最上面）、第一次登入卡、提示訊息 =====
import { CFG } from './config';
import { token, checkToken, publish } from './gh';
import { onStatus, flush, getStatus, type Status } from './store';

// 建立元素的小幫手：h('div.class', { 屬性 }, 子元素…)
export function h(tag: string, attrs: Record<string, any> = {}, ...kids: (Node | string | null | false | undefined)[]): HTMLElement {
  const [name, ...cls] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const k of kids) if (k != null && k !== false) el.append(k);
  return el;
}

// ---- 提示訊息（幾秒後自動消失）----
let toastEl: HTMLElement | null = null;
export function toast(msg: string, ms = 3200) {
  toastEl?.remove();
  toastEl = h('div.ed-toast', {}, msg);
  document.body.append(toastEl);
  const me = toastEl;
  setTimeout(() => me.remove(), ms);
}

// ---- 第一次登入：連結 GitHub ----
// 預先填好的 GitHub 申請單：名稱、永不過期、只給「改檔案」和「執行發佈」兩種權限
const TOKEN_URL =
  'https://github.com/settings/personal-access-tokens/new?' +
  new URLSearchParams({
    // GitHub 的鑰匙名稱不能重複：每台裝置各做一把，名稱後面加上裝置和日期
    name: `AME museum 後台 ${/iPhone|iPad/.test(navigator.userAgent) ? 'iPhone' : /Mac/.test(navigator.userAgent) ? 'Mac' : '裝置'} ${new Date().toISOString().slice(0, 10)}`,
    description: '在 AME museum 預覽網站上直接編輯用',
    target_name: CFG.repo.split('/')[0],
    expires_in: 'none',
    contents: 'write',
    actions: 'write',
  }).toString();

let loginOpen: Promise<boolean> | null = null;
export const loggedIn = () => !!token.get();

// 要叫出鍵盤或選照片的動作用這個：已登入回傳 true 並馬上繼續（iPhone 只在手指動作的當下肯叫出鍵盤）；
// 沒登入就跳登入卡、回傳 false（登入好再按一次）
export function canEdit(): boolean {
  if (loggedIn()) return true;
  requireLogin();
  return false;
}

// 需要登入才能做的事，先呼叫這個；已登入直接回傳 true
export function requireLogin(): Promise<boolean> {
  if (loggedIn()) return Promise.resolve(true);
  if (loginOpen) return loginOpen;
  loginOpen = new Promise((done) => {
    const input = h('input.ed-input', { type: 'password', placeholder: '貼上剛剛複製的那串字', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' }) as HTMLInputElement;
    const msg = h('p.ed-hint');
    const close = (ok: boolean) => { dim.remove(); sheet.remove(); loginOpen = null; done(ok); };
    const submit = async () => {
      const t = input.value.trim();
      if (!t) return;
      msg.textContent = '確認中…';
      token.set(t);
      if (await checkToken()) { close(true); toast('連結好了，之後這台裝置不用再登入'); }
      else { token.clear(); msg.textContent = '這串字不能用：請確認第 2 步選了 ame-museum，再複製一次'; }
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    const dim = h('div.ed-dim', { onclick: () => close(false) });
    const sheet = h('div.ed-sheet', {},
      h('div.ed-grab'),
      h('h3', {}, '連結 GitHub（只要一次）'),
      h('p.ed-hint', {}, '讓這台裝置可以直接修改網站，之後不用再登入。'),
      h('p.ed-tip', {}, '已經有那串字（例如別台裝置用過的）？直接貼到最下面的框，按「完成」就好。'),
      h('p.ed-hint', {}, '還沒有的話：'),
      h('ol', {},
        h('li', {}, '按下面藍色按鈕，GitHub 會打開一張已經填好的單子'),
        h('li', {}, '「Repository access」選 ', h('b', {}, 'Only select repositories'), ' → ', h('b', {}, 'ame-museum')),
        h('li', {}, '按最下面綠色 ', h('b', {}, 'Generate token'), '，再按旁邊的複製圖示'),
        h('li', {}, '回到這裡，貼到下面的框，按 ', h('b', {}, '完成'), '（這串字不要貼給任何人）'),
      ),
      h('a.ed-btn', { href: TOKEN_URL, target: '_blank', rel: 'noopener' }, '打開 GitHub'),
      input,
      msg,
      h('button.ed-btn.sec', { onclick: submit }, '完成'),
    );
    document.body.append(dim, sheet);
  });
  return loginOpen;
}

// ---- 發佈列：存檔狀態＋全站唯一的「發佈到正式網站」（放在後台側欄裡）----
const TEXT: Record<Status, string> = {
  idle: '已是最新',
  saving: '存檔中…',
  saved: '已存・網站更新中',
  error: '沒存成功，點這裡重試',
  auth: '請重新連結 GitHub',
};
let stEl: HTMLElement, dotEl: HTMLElement, pubBtn: HTMLButtonElement;
let pubState: '' | 'confirm' | 'running' = '';

export function setBarText(text: string, color: 'ok' | 'busy' | 'bad' = 'ok') {
  stEl.textContent = text;
  dotEl.className = 'ed-dot ' + color;
}

function paint(s: Status) {
  if (pubState === 'running') return;
  setBarText(TEXT[s], s === 'idle' ? 'ok' : s === 'error' || s === 'auth' ? 'bad' : 'busy');
}

export const statusDot = () => dotEl; // iPhone 底部「後台」鈕旁邊也顯示同一個狀態
export function initBar(): HTMLElement {
  dotEl = h('i.ed-dot.ok');
  stEl = h('span', {}, TEXT.idle);
  const st = h('button.ed-st', {
    onclick: async () => {
      const s = getStatus();
      if (s === 'auth') { token.clear(); if (await requireLogin()) flush(); }
      else if (s === 'error') flush();
    },
  }, dotEl, stEl);
  pubBtn = h('button.ed-pub', { onclick: onPublish }, 'Publish') as HTMLButtonElement;
  const bar = h('div.ed-bar', {}, st, h('div.ed-barbtns', {}, pubBtn, h('a.ed-live', { href: CFG.live, target: '_blank', rel: 'noopener' }, 'View site ↗')));
  onStatus(paint);
  resumePublish();
  return bar;
}

// 發佈：第一次按變「確定發佈？」，再按一次才真的發佈（不跳視窗）
let confirmTimer = 0;
async function onPublish() {
  if (pubState === 'running') return;
  if (!(await requireLogin())) return;
  if (pubState !== 'confirm') {
    pubState = 'confirm';
    pubBtn.textContent = '確定發佈？再按一次';
    pubBtn.classList.add('confirm');
    clearTimeout(confirmTimer);
    confirmTimer = window.setTimeout(() => { pubState = ''; pubBtn.textContent = 'Publish'; pubBtn.classList.remove('confirm'); }, 4000);
    return;
  }
  clearTimeout(confirmTimer);
  pubState = 'running';
  pubBtn.classList.remove('confirm');
  pubBtn.textContent = '發佈中…';
  pubBtn.disabled = true;
  setBarText('發佈中，約 1～2 分鐘', 'busy');
  try {
    await flush(); // 還沒存的先存好（發佈會把 GitHub 上最新的內容複製到正式網站）
    if (getStatus() === 'error' || getStatus() === 'auth') throw new Error('存檔失敗');
    const before = await liveVersion();
    await publish();
    sessionStorage.setItem('ame-pub', JSON.stringify({ before, at: Date.now() }));
    watchLive(before, Date.now());
  } catch {
    pubDone('發佈沒成功，請再按一次', 'bad');
  }
}

const liveVersion = async () => {
  try { return (await (await fetch(CFG.live + 'version.txt?t=' + Date.now(), { cache: 'no-store' })).text()).trim(); } catch { return ''; }
};

function watchLive(before: string, at: number) {
  pubState = 'running';
  pubBtn.textContent = '發佈中…';
  pubBtn.disabled = true;
  setBarText('發佈中，約 1～2 分鐘', 'busy');
  const tick = async () => {
    const v = await liveVersion();
    if (v && v !== before) return pubDone('正式網站已更新 ✓', 'ok');
    if (Date.now() - at > 6 * 60_000) return pubDone('正式網站還沒更新，晚點再看看', 'bad');
    setTimeout(tick, 8000);
  };
  setTimeout(tick, 8000);
}

function pubDone(text: string, color: 'ok' | 'bad') {
  sessionStorage.removeItem('ame-pub');
  pubState = '';
  pubBtn.disabled = false;
  pubBtn.textContent = 'Publish';
  setBarText(text, color);
  setTimeout(() => paint(getStatus()), 6000);
}

// 發佈到一半重新整理頁面：繼續等
function resumePublish() {
  const p = sessionStorage.getItem('ame-pub');
  if (p) { const { before, at } = JSON.parse(p); watchLive(before, at); }
}

// 後台用的小圖示：全部同一種線條風格（不用表情符號，每台裝置長得不一樣）
const ICONS: Record<string, string> = {
  home: '<path d="M4 11l8-7 8 7v9H4z"/>',
  folder: '<path d="M3 7h7l2 2h9v10H3z"/>',
  doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
  block: '<rect x="4" y="5" width="16" height="14" rx="2"/>',
  eye: '<path d="M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.5"/>',
  eyeoff: '<path d="M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12z"/><path d="M4 4l16 16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  more: '<circle cx="6" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18" cy="12" r="1"/>',
};
export function icon(name: string): HTMLElement {
  const s = h('span.ed-ic', { 'aria-hidden': 'true' });
  s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
  return s;
}
