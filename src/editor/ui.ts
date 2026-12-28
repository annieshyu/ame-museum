// ===== 畫面共用的小東西：發佈列（放在後台側欄最上面）、第一次登入卡、提示訊息 =====
import { CFG } from './config';
import { token, checkToken, publish, headSha } from './gh';
import { onStatus, flush, getStatus, type Status, hasPending, isSending, saveNow } from './store';
import { swipeSheet } from './swipe';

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
    const input = h('input.ed-input', { type: 'password', placeholder: 'Paste the token here', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' }) as HTMLInputElement;
    const msg = h('p.ed-hint');
    const close = (ok: boolean) => { dim.remove(); sheet.remove(); loginOpen = null; done(ok); };
    const submit = async () => {
      const t = input.value.trim();
      if (!t) return;
      msg.textContent = 'Checking…';
      token.set(t);
      if (await checkToken()) { close(true); toast('Connected. This device stays logged in'); }
      else { token.clear(); msg.textContent = 'This token does not work. Check that step 2 picked ame-museum, then copy it again'; }
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    const dim = h('div.ed-dim', { onclick: () => close(false) });
    const grab = h('div.ed-grab');
    const sheet = h('div.ed-sheet', {},
      grab,
      h('button.ed-close', { type: 'button', 'aria-label': 'Close', onclick: () => close(false) }, '✕'),
      h('h3', {}, 'Connect GitHub (once)'),
      h('p.ed-hint', {}, 'Lets this device edit the site. You stay logged in.'),
      h('p.ed-tip', {}, 'Already have a token? Paste it in the box below and tap Done.'),
      h('p.ed-hint', {}, 'If not:'),
      h('ol', {},
        h('li', {}, 'Tap the blue button. GitHub opens a form that is already filled in'),
        h('li', {}, 'Repository access: ', h('b', {}, 'Only select repositories'), ' → ', h('b', {}, 'ame-museum')),
        h('li', {}, 'Tap the green ', h('b', {}, 'Generate token'), ', then the copy icon next to it'),
        h('li', {}, 'Come back, paste it below, tap ', h('b', {}, 'Done'), ' (never share this token)'),
      ),
      h('a.ed-btn', { href: TOKEN_URL, target: '_blank', rel: 'noopener' }, 'Open GitHub'),
      input,
      msg,
      h('button.ed-btn.sec', { onclick: submit }, 'Done'),
    );
    document.body.append(dim, sheet);
    swipeSheet(sheet, { grab, close: () => close(false) });
  });
  return loginOpen;
}

// ---- 發佈列：存檔狀態＋全站唯一的「發佈到正式網站」（放在後台側欄裡）----
const TEXT: Record<Status, string> = {
  idle: 'Up to date',
  saving: 'Saving…',
  saved: 'Saved · updating',
  error: 'Not saved. Tap to retry',
  auth: 'Connect GitHub again',
};
let stEl: HTMLElement, dotEl: HTMLElement, pubBtn: HTMLButtonElement;
let pubState: '' | 'confirm' | 'running' = '';

export function setBarText(text: string, color: 'ok' | 'busy' | 'bad' | 'new' = 'ok') {
  stEl.textContent = text;
  dotEl.className = 'ed-dot ' + color;
}

// 有沒有「已經在預覽、還沒發佈到正式網站」的修改：兩個網站是用哪一版內容建的（version.txt 第二行），不一樣就是有
let unpublished = false;
const versionOf = async (base: string) => {
  try {
    const r = await fetch(base + 'version.txt?t=' + Date.now(), { cache: 'no-store' });
    return r.ok ? (await r.text()).trim() : '';
  } catch { return ''; }
};
const shaOf = (v: string) => v.split('\n')[1] || '';
async function checkUnpublished() {
  if (document.hidden) return;
  const [live, here] = (await Promise.all([liveVersion(), versionOf(CFG.base + '/')])).map(shaOf);
  if (!live || !here) return; // 讀不到就維持原樣，不亂提示
  unpublished = live !== here;
  if (!pubState && getStatus() === 'idle') paint('idle');
}

function paint(s: Status) {
  const st = stEl.parentElement as HTMLButtonElement | null;
  if (st) st.disabled = !(s === 'error' || s === 'auth'); // 平常只是文字；存檔失敗、要重新登入時才按得下去
  if (pubState === 'running') return;
  if (s === 'idle' && unpublished) return setBarText('Changes not published', 'new');
  if (s === 'saving' && !isSending()) return setBarText('Changes not saved', 'new'); // 還沒開始存：跟 Save 鍵說一樣的
  setBarText(TEXT[s], s === 'idle' ? 'ok' : s === 'error' || s === 'auth' ? 'bad' : 'busy');
}

// ---- Save 鍵：設定面板和側欄最下面各一顆（自動存照樣有；按了就馬上存，也看得到存好了沒）----
let typed: EventTarget | null = null; // 正在打字的那一格（還沒算進修改）
function paintSave() {
  const s = getStatus(), bad = s === 'error' || s === 'auth';
  const [text, look] = bad ? [TEXT[s], 'bad'] : isSending() ? ['Saving…', 'busy'] : hasPending() || typed ? ['Save', 'new'] : ['Saved', 'ok'];
  document.querySelectorAll<HTMLElement>('.ed-save button').forEach((b) => { b.textContent = text; b.className = look; });
}
async function onSave() {
  (document.activeElement as HTMLElement | null)?.blur(); // 打到一半的字先算進去
  typed = null;
  if (getStatus() === 'auth') { token.clear(); if (!(await requireLogin())) return; }
  await saveNow();
  paintSave();
}
export function saveBar(): HTMLElement {
  requestAnimationFrame(paintSave);
  return h('div.ed-save', {}, h('button', { type: 'button', onclick: onSave }, 'Saved'));
}
document.addEventListener('input', (e) => { const t = e.target as HTMLElement; if (t.matches('.ed-side input:not([type="range"]), .ed-drawer input:not([type="range"]), .ed-drawer textarea')) { typed = t; paintSave(); } });
document.addEventListener('focusout', (e) => { if (e.target === typed) setTimeout(() => { typed = null; paintSave(); }); }); // 離開那一格時已經算進修改了
onStatus(() => queueMicrotask(paintSave)); // 等存檔真的收尾了再看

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
  onStatus(paint); paint(getStatus());
  checkUnpublished();
  document.addEventListener('visibilitychange', checkUnpublished);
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
    pubBtn.textContent = 'Tap again to publish';
    pubBtn.classList.add('confirm');
    clearTimeout(confirmTimer);
    confirmTimer = window.setTimeout(() => { pubState = ''; pubBtn.textContent = 'Publish'; pubBtn.classList.remove('confirm'); }, 4000);
    return;
  }
  clearTimeout(confirmTimer);
  pubState = 'running';
  pubBtn.classList.remove('confirm');
  pubBtn.textContent = 'Publishing…';
  pubBtn.disabled = true;
  setBarText('Publishing, about 1–2 minutes', 'busy');
  try {
    await flush(); // 還沒存的先存好（發佈會把 GitHub 上最新的內容複製到正式網站）
    if (getStatus() === 'error' || getStatus() === 'auth') throw new Error('存檔失敗');
    const before = await liveVersion();
    // 正式網站已經是最新的：不用再發佈（不然會一直等不到新版本）
    if (before && shaOf(before) === (await headSha())) { unpublished = false; return pubDone('Already up to date', 'ok'); }
    await publish();
    sessionStorage.setItem('ame-pub', JSON.stringify({ before, at: Date.now() }));
    watchLive(before, Date.now());
  } catch {
    pubDone('Publish failed. Tap again', 'bad');
  }
}

const liveVersion = () => versionOf(CFG.live);

function watchLive(before: string, at: number) {
  pubState = 'running';
  pubBtn.textContent = 'Publishing…';
  pubBtn.disabled = true;
  setBarText('Publishing, about 1–2 minutes', 'busy');
  const tick = async () => {
    const v = await liveVersion();
    if (v && v !== before) return pubDone('Live site updated ✓', 'ok');
    if (Date.now() - at > 6 * 60_000) return pubDone('Live site not updated yet. Check back later', 'bad');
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
  setTimeout(() => { paint(getStatus()); checkUnpublished(); }, 6000);
}

// 發佈到一半重新整理頁面：繼續等
function resumePublish() {
  const p = sessionStorage.getItem('ame-pub');
  if (p) { const { before, at } = JSON.parse(p); watchLive(before, at); }
}

// 後台用的小圖示：全部同一種線條風格（不用表情符號，每台裝置長得不一樣）
const ICONS: Record<string, string> = {
  pen: '<path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8 18.5z"/>',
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
