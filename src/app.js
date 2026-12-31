// Sealed 2026 — application shell, router, landing, read view, mission, studio, payments.
import copyRaw from './copy.generated.js';
import fallbackRaw from './copy.fallback.json';
import { CONFIG, TIER_ORDER } from './config.js';
import { THEMES, SEALS, renderLetter, fitLetter, sealSVG, escapeHTML, formatDate, deriveQuote, defaultDateIso } from './letter.js';
import { createOpenPayment, checkOpenPayment, verifyAnyTx, verifyBaseTx, verifyTronTx, getWalletBalances, makeQr, tierForAmount } from './payments.js';
import { card2027Element, envelopeElement, patronElement, shareCardElement, extraCopy } from './extras.js';
import './exports.js';
import LZString from 'lz-string';
import JSZip from 'jszip';

/* --------------------------------------------------------------------------
   Utilities
   -------------------------------------------------------------------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
function attr(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function deepMerge(base, over) {
  if (Array.isArray(over)) return over;
  if (over && typeof over === 'object') {
    const out = { ...(base && typeof base === 'object' && !Array.isArray(base) ? base : {}) };
    for (const k of Object.keys(over)) out[k] = deepMerge(base && base[k], over[k]);
    return out;
  }
  return over === undefined ? base : over;
}
const COPY = {};
for (const lang of ['en', 'zh-Hans', 'zh-Hant']) {
  COPY[lang] = deepMerge((fallbackRaw && fallbackRaw[lang]) || (fallbackRaw && fallbackRaw.en) || {}, (copyRaw && copyRaw[lang]) || {});
}
const LANGS = ['en', 'zh-Hans', 'zh-Hant'];
const LANG_SHORT = { en: 'EN', 'zh-Hans': '简', 'zh-Hant': '繁' };

const LOCAL = {
  en: {
    studioKicker: 'The studio', studioTitle: 'Your letter, in progress.',
    featuresEyebrow: 'Why Sealed', faqEyebrow: 'Questions', themesCta: 'Open the studio',
    heroNote: 'for the year that was', heroStamp: 'SEALED', heroStampYear: '2026',
    envFor: 'For you', envTitleA: 'A letter from', envYear: '2026.', envStampWord: 'SEALED',
    privacyNote: 'Sealed in your browser.', privacyStamp: 'PRIVATE BY DESIGN',
    chooseTier: n => 'Choose ' + n, mostComplete: 'The full ritual',
    pageCount: n => n + (n === 1 ? ' page' : ' pages'),
    timeRemaining: 'Time remaining', until: 'until 8 a.m. HKT, New Year’s Eve',
    save: 'Save', shareNative: 'Share…', launchThread: 'Launch thread',
    openBooks: 'Open books', promptSee: 'Copy the prompt', backToChoose: 'Choose a different edition',
    paymentMethod: 'Payment method', preparingCheckout: 'Preparing your checkout…', preparingPreview: 'Preparing your preview…',
    txChecking: 'Checking the chain…', paidNow: 'Payment received. Unlocking…',
    copied: 'Copied', linkCopied: 'Link copied', addressCopied: 'Address copied',
    writeTabHint: 'A blank page, if you would rather start there.',
    editorHint: 'Paste the year-end letter your AI wrote, or any draft you’ve been carrying around. We’ll set it in the paper.',
    shareMini: 'A sealed letter is waiting at the other end of this link.',
    previewMeta: n => 'A4 · ' + n + (n === 1 ? ' page' : ' pages'),
    updated: 'Updated', walletReadError: 'Wallet read failed — figure may be stale.', 
    page: 'Page', madeWith: 'Sealed 2026',
    safePay: 'No wallet connection. No keys. Payments are checked on-chain.',
    pickMethod: 'Send a stablecoin', baseRec: 'Recommended', tronRec: 'Manual',
    copyLink: 'Copy link', openCheckout: 'Open in wallet', renew: 'Start over',
    restoreInput: 'Payment ID or transaction ID', restoring: 'Checking…',
    unlocked: 'Unlocked', viewDownloads: 'Download the letter', choose: 'Choose',
    dropPhoto: 'JPG or PNG · stays on this device', photoAdded: 'Photo added',
    scrollForPreview: 'Preview', copyPrompt: 'Copy the prompt', close: 'Close',
    freePreviewSub: 'Watermarked · first page', downloadsReady: 'Your files are ready.', 
    hnPoints: 'points', hnComments: 'comments', hnOn: 'on Hacker News',
    opens: 'opens', top: 'Top', wait: 'Waiting for payment', free: 'Free',
    readEyebrow: 'SEALED 2026', sampleTag: 'A sample letter from the studio',
    studioFromRead: 'Write yours', example: 'for example',
    paymentRequired: 'Choose an edition', viewOnline: 'Read it online'
  },
  'zh-Hans': {
    studioKicker: '工作室', studioTitle: '你的信，正在成形。',
    featuresEyebrow: '为什么是 Sealed', faqEyebrow: '常见问题', themesCta: '进入工作室',
    heroNote: '写给这一年', heroStamp: '封存', heroStampYear: '2026',
    envFor: '致你', envTitleA: '一封来自', envYear: '2026 的信。', envStampWord: '封存',
    privacyNote: '在你的浏览器里封存。', privacyStamp: '隐私设计',
    chooseTier: n => '选择 ' + n, mostComplete: '完整仪式',
    pageCount: n => n + ' 页',
    timeRemaining: '剩余时间', until: '至香港时间 12 月 31 日早上 8 点',
    save: '保存', shareNative: '分享…', launchThread: '发布讨论帖',
    openBooks: '公开账本', promptSee: '复制提示词', backToChoose: '换一个版本',
    paymentMethod: '付款方式', preparingCheckout: '正在准备付款…', preparingPreview: '正在生成预览…',
    txChecking: '正在链上核对…', paidNow: '已收到付款，正在解锁…',
    copied: '已复制', linkCopied: '链接已复制', addressCopied: '地址已复制',
    writeTabHint: '如果你更想从一张白纸开始。',
    editorHint: '粘贴 AI 为你写的年终信，或任何你写了一半的草稿。我们会把它排进纸里。',
    shareMini: '这封封好的信，正在链接的另一端等着。',
    previewMeta: n => 'A4 · ' + n + ' 页',
    updated: '更新于', walletReadError: '钱包读取失败，数字可能不是最新。',
    page: '第', madeWith: 'Sealed 2026',
    safePay: '不连接钱包、不接触私钥；付款在链上核对。',
    pickMethod: '选择稳定币', baseRec: '推荐', tronRec: '手动核对',
    copyLink: '复制链接', openCheckout: '在钱包中打开', renew: '重新开始',
    restoreInput: '付款 ID 或交易 ID', restoring: '核对中…',
    unlocked: '已解锁', viewDownloads: '下载这封信', choose: '选择',
    dropPhoto: 'JPG / PNG · 只留在本机', photoAdded: '已添加照片',
    scrollForPreview: '预览', copyPrompt: '复制提示词', close: '关闭',
    freePreviewSub: '带水印 · 第一页', downloadsReady: '文件已准备好。',
    hnPoints: '分', hnComments: '条评论', hnOn: '在 Hacker News',
    opens: '打开', top: '返回顶部', wait: '等待付款', free: '免费',
    readEyebrow: 'SEALED 2026', sampleTag: '工作室的一封样信',
    studioFromRead: '写你的那一封', example: '例如',
    paymentRequired: '选择一个版本', viewOnline: '在线阅读'
  },
  'zh-Hant': {
    studioKicker: '工作室', studioTitle: '你的信，正在成形。',
    featuresEyebrow: '為什麼是 Sealed', faqEyebrow: '常見問題', themesCta: '進入工作室',
    heroNote: '寫給這一年', heroStamp: '封存', heroStampYear: '2026',
    envFor: '致你', envTitleA: '一封來自', envYear: '2026 的信。', envStampWord: '封存',
    privacyNote: '在你的瀏覽器裡封存。', privacyStamp: '隱私設計',
    chooseTier: n => '選擇 ' + n, mostComplete: '完整儀式',
    pageCount: n => n + ' 頁',
    timeRemaining: '剩餘時間', until: '至香港時間 12 月 31 日早上 8 點',
    save: '儲存', shareNative: '分享…', launchThread: '發布討論帖',
    openBooks: '公開帳本', promptSee: '複製提示詞', backToChoose: '換一個版本',
    paymentMethod: '付款方式', preparingCheckout: '正在準備付款…', preparingPreview: '正在產生預覽…',
    txChecking: '正在鏈上核對…', paidNow: '已收到付款，正在解鎖…',
    copied: '已複製', linkCopied: '連結已複製', addressCopied: '地址已複製',
    writeTabHint: '如果你更想從一張白紙開始。',
    editorHint: '貼上 AI 為你寫的年終信，或任何你寫了一半的草稿。我們會把它排進紙裡。',
    shareMini: '這封封好的信，正在連結的另一端等著。',
    previewMeta: n => 'A4 · ' + n + ' 頁',
    updated: '更新於', walletReadError: '錢包讀取失敗，數字可能不是最新。',
    page: '第', madeWith: 'Sealed 2026',
    safePay: '不連接錢包、不接觸私鑰；付款在鏈上核對。',
    pickMethod: '選擇穩定幣', baseRec: '推薦', tronRec: '手動核對',
    copyLink: '複製連結', openCheckout: '在錢包中開啟', renew: '重新開始',
    restoreInput: '付款 ID 或交易 ID', restoring: '核對中…',
    unlocked: '已解鎖', viewDownloads: '下載這封信', choose: '選擇',
    dropPhoto: 'JPG / PNG · 只留在本機', photoAdded: '已加入照片',
    scrollForPreview: '預覽', copyPrompt: '複製提示詞', close: '關閉',
    freePreviewSub: '含水印 · 第一頁', downloadsReady: '檔案已準備好。',
    hnPoints: '分', hnComments: '則留言', hnOn: '在 Hacker News',
    opens: '開啟', top: '返回頂部', wait: '等待付款', free: '免費',
    readEyebrow: 'SEALED 2026', sampleTag: '工作室的一封樣信',
    studioFromRead: '寫你的那一封', example: '例如',
    paymentRequired: '選擇一個版本', viewOnline: '線上閱讀'
  }
};
function L() { return LOCAL[state.lang] || LOCAL.en; }
function T() { return COPY[state.lang] || COPY.en; }

const ICONS = {
  feather: '<path d="M20.2 3.8c-2.7-.7-8 .7-11.6 4.3C5 11.7 3.6 16.9 4 20c3.1.4 8.3-1 12-4.6 3.6-3.6 5-8.9 4.2-11.6Z"/><path d="M4 20 15.5 8.5"/><path d="M9 15h5"/>',
  shield: '<path d="M12 3 5 6v5c0 4.5 2.9 8 7 10 4.1-2 7-5.5 7-10V6l-7-3Z"/><path d="m9 12 2 2 4-4"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 16 9 5 9-5"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  sparkle: '<path d="M12 3c.8 5.2 3.3 7.7 8.5 8.5-5.2.8-7.7 3.3-8.5 8.5-.8-5.2-3.3-7.7-8.5-8.5C8.7 10.7 11.2 8.2 12 3Z"/><path d="M19 16.5c.3 1.9 1.1 2.7 3 3-1.9.3-2.7 1.1-3 3-.3-1.9-1.1-2.7-3-3 1.9-.3 2.7-1.1 3-3Z"/>',
  check: '<path d="m5 12 4.5 4.5L19 7"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 20h16"/>',
  arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.5M8.2 13.2l7.6 4.5"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-8 9"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/><path d="M7 15h4"/>',
  envelope: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z"/><path d="M4 19a2 2 0 0 0 2 2h13"/><path d="M8 7h7M8 11h5"/>',
  wallet: '<path d="M20 7H5a2 2 0 0 1 0-4h13v4"/><path d="M3 5v14a2 2 0 0 0 2 2h15V7"/><path d="M16 13h2"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v2M14 20h2M19 19h2v2"/>',
  external: '<path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M20 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h5"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
  scroll: '<path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 0 2 2H7a2 2 0 0 1-2-2V5"/><path d="M6 3a2 2 0 0 0-2 2v2h4"/><path d="M9 8h6M9 12h6M9 16h4"/>'
};
function icon(name, size = 18, cls = '') {
  return '<svg class="ic ' + cls + '" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
}

let toastTimer = null;
function toast(msg) {
  const root = $('#toast-root'); if (!root) return;
  root.innerHTML = '<div class="toast">' + escapeHTML(msg) + '</div>';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    const el = root.querySelector('.toast');
    if (el) { el.classList.add('leaving'); setTimeout(() => { root.innerHTML = ''; }, 260); }
  }, 3000);
}
async function copyText(text, msg) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0';
      document.body.appendChild(ta); ta.focus(); ta.select();
      ok = document.execCommand('copy'); ta.remove();
    } catch (err) { ok = false; }
  }
  if (msg) toast(msg);
  return ok;
}
function svgArrowDown() { return '<svg width="42" height="28" viewBox="0 0 42 28" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" aria-hidden="true"><path d="M3 4c8 13 20 19 34 18"/><path d="m31 16 6 6-8 3"/></svg>'; }

/* --------------------------------------------------------------------------
   State, draft, entitlement, pending payment
   -------------------------------------------------------------------------- */
const LANG_KEY = 'sealed2026.lang';
const DRAFT_KEY = 'sealed2026.draft.v2';
const ENT_KEY = 'sealed2026.entitlement.v1';
const PENDING_KEY = 'sealed2026.pending.v1';
const TIER_RANK = { keepsake: 1, heirloom: 2, patron: 3 };

function sampleFor(lang) { return (COPY[lang] && COPY[lang].samples && COPY[lang].samples.letter) || ''; }
function detectLang() {
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (q && COPY[q]) return q;
    const saved = localStorage.getItem(LANG_KEY);
    if (saved && COPY[saved]) return saved;
  } catch (e) {}
  const n = (navigator.language || 'en').toLowerCase();
  if (n.startsWith('zh')) return /(tw|hk|mo|hant)/.test(n) ? 'zh-Hant' : 'zh-Hans';
  return 'en';
}
function defaultState() {
  const lang = detectLang();
  return {
    lang, text: sampleFor(lang), sampleLang: lang, theme: 'linen', seal: 'burgundy', monogram: '',
    date: defaultDateIso(), fontSize: 'medium', photo: null, tab: 'paste',
    guided: { name: '', answers: Array(7).fill('') }, preferredTier: null, mobileStep: 'write'
  };
}
function loadDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return defaultState();
    const d = JSON.parse(raw);
    const base = defaultState();
    const lang = COPY[d.lang] ? d.lang : base.lang;
    const out = { ...base, ...d, lang, guided: { name: '', answers: Array(7).fill(''), ...(d.guided || {}) } };
    if (!Array.isArray(out.guided.answers) || out.guided.answers.length !== 7) out.guided.answers = Array(7).fill('');
    out.theme = THEMES[out.theme] ? out.theme : 'linen';
    out.seal = SEALS[out.seal] ? out.seal : THEMES[out.theme].seal;
    out.fontSize = ['small', 'medium', 'large'].includes(out.fontSize) ? out.fontSize : 'medium';
    out.date = /^\d{4}-\d{2}-\d{2}$/.test(out.date || '') ? out.date : defaultDateIso();
    out.tab = ['paste', 'guided', 'write'].includes(out.tab) ? out.tab : 'paste';
    out.mobileStep = ['write', 'design', 'preview'].includes(out.mobileStep) ? out.mobileStep : 'write';
    if (typeof out.text !== 'string') out.text = sampleFor(lang);
    if (out.sampleLang && !COPY[out.sampleLang]) out.sampleLang = null;
    if (out.photo && typeof out.photo !== 'string') out.photo = null;
    if (out.preferredTier && !TIER_RANK[out.preferredTier]) out.preferredTier = null;
    return out;
  } catch (e) { return defaultState(); }
}
let state = loadDraft();
let entitlement = loadEntitlement();
let route = parseRoute();
let currentView = null;
let pending = loadPending();
let saveTimer = null;
let savedFlashTimer = null;

function loadEntitlement() {
  try { const e = JSON.parse(localStorage.getItem(ENT_KEY) || 'null'); if (e && TIER_RANK[e.tier]) return e; } catch (e) {}
  return null;
}
function loadPending() {
  try {
    const p = JSON.parse(localStorage.getItem(PENDING_KEY) || 'null');
    if (p && p.paymentId && p.method === 'base' && (Date.now() - Number(p.createdAt || 0)) < 30 * 60 * 1000) return p;
  } catch (e) {}
  return null;
}
function savePending(p) {
  pending = p || null;
  try { if (p) localStorage.setItem(PENDING_KEY, JSON.stringify(p)); else localStorage.removeItem(PENDING_KEY); } catch (e) {}
}
function saveDraft(immediate = false) {
  const doSave = () => {
    try {
      const copy = { ...state };
      if (copy.photo && copy.photo.length > 1600000) copy.photo = null;
      localStorage.setItem(DRAFT_KEY, JSON.stringify(copy));
      localStorage.setItem(LANG_KEY, state.lang);
    } catch (e) {
      try { const copy = { ...state, photo: null }; localStorage.setItem(DRAFT_KEY, JSON.stringify(copy)); } catch (e2) {}
    }
    const status = $('#save-status');
    if (status) { status.textContent = T().studio.saved; }
  };
  if (immediate) { clearTimeout(saveTimer); doSave(); return; }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(doSave, 350);
}
function setLang(lang) {
  if (!COPY[lang] || lang === state.lang) return;
  const old = state.lang;
  if (state.sampleLang && (state.text === sampleFor(old) || state.text === '')) {
    // Only swap untouched sample text; never translate the user's own words.
    if (state.text === sampleFor(old)) { state.text = sampleFor(lang); state.sampleLang = lang; }
  }
  state.lang = lang;
  try { localStorage.setItem(LANG_KEY, lang); } catch (e) {}
  saveDraft(true);
  // Clean ?lang= from URL so a refresh respects the new choice.
  try {
    const u = new URL(location.href);
    if (u.searchParams.has('lang')) { u.searchParams.delete('lang'); history.replaceState(null, '', u.pathname + (u.search || '') + u.hash); }
  } catch (e) {}
  if (route.name === 'read' && route.q && route.q.get('sample') === '1') {
    location.hash = '#/read?sample=1&lang=' + encodeURIComponent(lang);
    return;
  }
  renderRoute();
}
function setDocumentMeta(Tc) {
  document.documentElement.lang = state.lang;
  const setMeta = (sel, content) => { const el = document.querySelector(sel); if (el) el.setAttribute('content', content); };
  document.title = Tc.meta.title;
  setMeta('meta[name="description"]', Tc.meta.description);
  setMeta('meta[property="og:title"]', Tc.meta.ogTitle);
  setMeta('meta[property="og:description"]', Tc.meta.ogDescription);
  setMeta('meta[name="twitter:title"]', Tc.meta.ogTitle);
  setMeta('meta[name="twitter:description"]', Tc.meta.ogDescription);
}

/* --------------------------------------------------------------------------
   Routing + chrome
   -------------------------------------------------------------------------- */
function parseRoute() {
  const raw = location.hash || '#/';
  if (raw.startsWith('#/read')) {
    const qs = raw.split('?')[1] || '';
    return { name: 'read', q: new URLSearchParams(qs) };
  }
  if (raw.startsWith('#/studio')) return { name: 'studio', q: new URLSearchParams(raw.split('?')[1] || '') };
  if (raw.startsWith('#/mission')) return { name: 'mission' };
  if (raw.startsWith('#/') || raw === '#' || raw === '') return { name: 'home' };
  return { name: 'home', anchor: raw.slice(1) };
}
function scrollToId(id) {
  const el = document.getElementById(id);
  if (el) {
    const y = el.getBoundingClientRect().top + window.scrollY - 84;
    window.scrollTo({ top: y, behavior: 'smooth' });
  }
}
function langSwitchHTML() {
  const Tc = T();
  return '<div class="lang-switch" role="group" aria-label="' + attr(Tc.nav.langLabel) + '">' + LANGS.map(l => '<button class="lang-btn' + (state.lang === l ? ' active' : '') + '" data-action="set-lang" data-lang="' + l + '" aria-pressed="' + (state.lang === l) + '">' + LANG_SHORT[l] + '</button>').join('') + '</div>';
}
function brandHTML() {
  return '<a class="brand" href="#/" aria-label="Sealed 2026 home"><span class="brand-seal" aria-hidden="true">S</span><span class="brand-word">Sealed</span><span class="brand-year">2026</span></a>';
}
function navHTML(page) {
  const Tc = T();
  const isStudio = page === 'studio';
  const isRead = page === 'read';
  let links = '';
  if (!isStudio && !isRead) {
    links = '<nav class="nav-links" aria-label="Primary">' +
      '<a class="nav-link" href="#how">' + escapeHTML(Tc.nav.how) + '</a>' +
      '<a class="nav-link" href="#pricing">' + escapeHTML(Tc.nav.pricing) + '</a>' +
      '<a class="nav-link" href="#/mission">' + escapeHTML(Tc.nav.mission) + '</a>' +
      '</nav>';
  }
  let actions = langSwitchHTML();
  if (isStudio) {
    actions += '<a class="nav-link" href="#/" style="margin-left:4px">' + escapeHTML(Tc.studio.back) + '</a>';
  } else if (isRead) {
    actions += '<a class="btn btn-primary btn-sm nav-cta" href="#/studio">' + escapeHTML(Tc.nav.create) + '</a>';
  } else {
    actions += '<a class="btn btn-primary btn-sm nav-cta" href="#/studio">' + escapeHTML(Tc.nav.create) + '</a>';
  }
  if (!isStudio && !isRead) actions += '<button class="nav-burger" data-action="toggle-menu" aria-label="Menu" aria-expanded="false">' + icon('menu', 18) + '</button>';
  const menuLinks = isStudio || isRead ? '' :
    '<a href="#how" data-action="close-menu">' + escapeHTML(Tc.nav.how) + '</a><a href="#pricing" data-action="close-menu">' + escapeHTML(Tc.nav.pricing) + '</a><a href="#/mission" data-action="close-menu">' + escapeHTML(state.lang === 'en' ? 'The challenge' : state.lang === 'zh-Hans' ? '这一夜' : '這一夜') + '</a>' +
    '<a class="btn btn-primary menu-cta" href="#/studio" data-action="close-menu">' + escapeHTML(Tc.nav.create) + '</a>';
  return '<header class="nav" id="site-nav"><div class="nav-inner">' + brandHTML() + links + '<div class="nav-actions">' + actions + '</div></div></header>' +
    '<div class="mobile-menu" id="mobile-menu">' + menuLinks + '</div>';
}
function footerHTML() {
  const Tc = T();
  const mLabel = state.lang === 'en' ? 'The night we made it' : state.lang === 'zh-Hans' ? '这一夜' : '這一夜';
  const hn = CONFIG.hnUrl ? '<a href="' + attr(CONFIG.hnUrl) + '" target="_blank" rel="noopener">' + escapeHTML(L().launchThread) + '</a>' : '';
  return '<footer class="site-footer"><div class="container footer-inner">' +
    '<div class="footer-brand">' + brandHTML() +
    '<p class="footer-tag">' + escapeHTML(Tc.home.footerTagline) + '</p>' +
    '<p class="footer-privacy">' + escapeHTML(Tc.home.footerPrivacy) + '</p></div>' +
    '<div class="footer-links">' +
    '<a href="#how">' + escapeHTML(Tc.nav.how) + '</a>' +
    '<a href="#pricing">' + escapeHTML(Tc.nav.pricing) + '</a>' +
    '<a href="#/studio">' + escapeHTML(Tc.nav.create) + '</a>' +
    '<a href="#/mission">' + escapeHTML(Tc.mission.liveTitle || mLabel) + '</a>' + hn + '<a href="' + attr(CONFIG.supportUrl || ('mailto:' + CONFIG.supportEmail)) + '"' + (CONFIG.supportUrl ? ' target="_blank" rel="noopener"' : '') + '>' + escapeHTML(state.lang === 'en' ? 'Contact' : state.lang === 'zh-Hans' ? '联系' : '聯絡') + '</a>' + (CONFIG.githubUrl ? '<a href="' + attr(CONFIG.githubUrl) + '" target="_blank" rel="noopener">GitHub</a>' : '')
    '</div>' +
    '<div class="footer-meta"><span>© 2026 Sealed</span><span>' + escapeHTML(Tc.home.eyebrow) + '</span></div>' +
    '</div></footer>';
}

/* --------------------------------------------------------------------------
   Landing page
   -------------------------------------------------------------------------- */
function themePaperStyle(id) {
  const th = THEMES[id];
  return 'background:linear-gradient(155deg,' + th.paper + ',' + (th.dark ? '#0a1422' : th.paper) + ');color:' + th.ink;
}
function renderHome() {
  const Tc = T();
  const lc = L();
  const themeNames = Object.keys(THEMES);
  const steps = Tc.home.steps.map((s, i) => '<article class="step"><div class="step-num">0' + (i + 1) + '</div><h3>' + escapeHTML(s.title) + '</h3><p>' + escapeHTML(s.body) + '</p></article>').join('');
  const featureIcons = ['shield', 'feather', 'mail', 'sparkle'];
  const features = Tc.home.features.map((f, i) => '<article class="feature"><div class="feature-icon">' + icon(featureIcons[i % featureIcons.length], 20) + '</div><div><h3>' + escapeHTML(f.title) + '</h3><p>' + escapeHTML(f.body) + '</p></div></article>').join('');
  const themeTiles = themeNames.map(id => {
    const th = THEMES[id]; const tm = Tc.themes[id] || { name: id, desc: '' };
    return '<button class="theme-tile" type="button" data-action="try-theme" data-theme="' + id + '">' +
      '<span class="theme-paper" style="' + themePaperStyle(id) + '"><span class="tp-mark">' + (id === 'midnight' ? 'SEALED · 2026' : 'SEALED · 2026') + '</span>' +
      '<div class="tp-dear">' + (state.lang === 'en' ? 'Dear 2026,' : '致 2026，') + '</div>' +
      '<div class="tp-line"></div><div class="tp-line"></div><div class="tp-line short"></div><div class="tp-line"></div>' +
      '<span class="tp-seal">' + sealSVG(state.monogram || '2026', th.seal) + '</span></span>' +
      '<span class="theme-name">' + escapeHTML(tm.name) + '</span><span class="theme-desc">' + escapeHTML(tm.desc) + '</span></button>';
  }).join('');
  const privacyPoints = Tc.home.privacyPoints.map(p => '<li><span class="check">' + icon('check', 11) + '</span><span>' + escapeHTML(p) + '</span></li>').join('');
  const tiers = TIER_ORDER.map(id => {
    const tier = Tc.pay.tiers[id];
    const featured = id === 'heirloom';
    return '<article class="price-card' + (featured ? ' featured' : '') + '">' + (featured ? '<span class="price-badge">' + escapeHTML(lc.mostComplete) + '</span>' : '') +
      '<h3 class="price-name">' + escapeHTML(tier.name) + '</h3><p class="price-tag">' + escapeHTML(tier.tagline) + '</p>' +
      '<div class="price-amount">' + escapeHTML(tier.price) + '<span class="price-once">' + escapeHTML(Tc.pay.oneTime) + '</span></div>' +
      '<ul class="price-features">' + tier.features.map(f => '<li><span class="tick">' + icon('check', 12) + '</span><span>' + escapeHTML(f) + '</span></li>').join('') + '</ul>' +
      '<button class="btn ' + (featured ? 'btn-primary' : 'btn-secondary') + '" data-action="choose-tier" data-tier="' + id + '">' + escapeHTML(lc.chooseTier(tier.name)) + ' <span class="arrow">→</span></button></article>';
  }).join('');
  const faqs = Tc.home.faq.map((f, i) => '<details class="faq-item"' + (i === 0 ? ' open' : '') + '><summary>' + escapeHTML(f.q) + '<span class="faq-icon">+</span></summary><div class="faq-a">' + escapeHTML(f.a) + '</div></details>').join('');
  const ctaHref = '#/studio';
  const html = navHTML('home') +
    '<main id="main">' +
    '<section class="hero"><div class="hero-inner">' +
      '<div class="hero-copy">' +
        '<div class="eyebrow">' + escapeHTML(Tc.home.eyebrow) + '</div>' +
        '<h1><span class="line">' + escapeHTML(Tc.home.heroLine1) + '</span><span class="line line-2">' + escapeHTML(Tc.home.heroLine2) + '</span></h1>' +
        '<p class="hero-sub">' + escapeHTML(Tc.home.heroSub) + '</p>' +
        '<div class="hero-cta"><a class="btn btn-primary btn-lg" href="' + ctaHref + '">' + escapeHTML(Tc.home.ctaPrimary) + ' <span class="arrow">→</span></a>' +
        '<a class="btn btn-secondary btn-lg" href="#/read?sample=1&lang=' + state.lang + '">' + escapeHTML(Tc.home.ctaSecondary) + '</a></div>' +
        '<div class="trust-line">' + Tc.home.trust.split('·').map((x, i) => (i ? '<span class="dot"></span>' : '') + '<span>' + escapeHTML(x.trim()) + '</span>').join('') + '</div>' +
        '<div class="hero-note-line"><span class="hero-mini-seal">' + sealSVG(state.monogram || '2026', 'burgundy') + '</span><p>' + escapeHTML(Tc.home.sampleQuote) + '</p></div>' +
      '</div>' +
      '<div class="hero-art" aria-hidden="true"><div class="hero-glow"></div>' +
        '<div class="hero-envelope"><span class="hero-env-seal">' + sealSVG('2026', 'burgundy') + '</span></div>' +
        '<div class="hero-letter-wrap"><div id="hero-letter" class="letter-mount"></div></div>' +
        '<img class="hero-sprig" src="./assets/sprig.svg" alt="">' +
        '<div class="hero-note">' + escapeHTML(lc.heroNote) + svgArrowDown() + '</div>' +
        '<div class="hero-stamp"><span class="stamp-star">✦</span><span class="stamp-year">' + escapeHTML(lc.heroStampYear) + '</span><span class="stamp-word">' + escapeHTML(lc.heroStamp) + '</span></div>' +
        '<div class="hero-caption">' + escapeHTML(Tc.home.sampleLabel) + '</div>' +
      '</div>' +
    '</div></section>' +
    '<section class="section section-line how" id="how"><div class="container">' +
      '<div class="section-head"><div class="eyebrow">' + escapeHTML(Tc.home.howEyebrow) + '</div><h2 class="section-title">' + escapeHTML(Tc.home.howTitle) + '</h2><p class="lede">' + escapeHTML(Tc.home.howSub) + '</p></div>' +
      '<div class="how-grid">' + steps + '</div>' +
    '</div></section>' +
    '<section class="section trend" id="trend"><div class="container"><div class="trend-grid">' +
      '<div><div class="eyebrow">' + escapeHTML(Tc.home.trendEyebrow) + '</div><h2 class="section-title">' + escapeHTML(Tc.home.trendTitle) + '</h2><p class="trend-body">' + escapeHTML(Tc.home.trendBody) + '</p>' +
        '<div class="trend-actions"><button class="btn btn-primary" data-action="open-prompt">' + escapeHTML(Tc.home.promptCopy) + ' <span class="arrow">→</span></button><a class="text-link" href="#/studio">' + escapeHTML(Tc.nav.create) + '</a></div>' +
        '<p class="trend-note">' + icon('lock', 14) + '<span>' + escapeHTML(Tc.home.promptNote) + '</span></p></div>' +
      '<div><div class="quote-card"><span class="quote-mark">“</span><p class="quote-text">' + escapeHTML(Tc.home.sampleQuote) + '</p><div class="quote-by"><span class="quote-author">' + escapeHTML(Tc.samples.author) + '</span><span class="quote-seal">' + sealSVG('M', 'burgundy') + '</span></div></div>' +
        '<div class="prompt-peek"><div class="prompt-peek-text"><strong>' + escapeHTML(Tc.prompts.aiTitle) + '</strong><br>' + escapeHTML(Tc.prompts.aiBody) + '</div><button class="btn btn-secondary btn-sm" data-action="open-prompt">' + escapeHTML(Tc.studio.copyPrompt) + '</button></div></div>' +
    '</div></div></section>' +
    '<section class="section section-line features"><div class="container">' +
      '<div class="section-head"><div class="eyebrow">' + escapeHTML(lc.featuresEyebrow) + '</div><h2 class="section-title">' + (state.lang === 'en' ? 'Made to be kept, not scrolled past.' : state.lang === 'zh-Hans' ? '为了被留下，而不是被划过。' : '為了被留下，而不是被划過。') + '</h2></div>' +
      '<div class="features-grid">' + features + '</div>' +
    '</div></section>' +
    '<section class="section themes" id="themes"><div class="container">' +
      '<div class="themes-head"><div><div class="eyebrow">' + escapeHTML(Tc.studio.theme) + '</div><h2 class="section-title" style="margin-bottom:10px">' + escapeHTML(Tc.home.themesTitle) + '</h2><p class="lede" style="max-width:620px">' + escapeHTML(Tc.home.themesSub) + '</p></div><a class="btn btn-secondary" href="#/studio">' + escapeHTML(lc.themesCta) + ' <span class="arrow">→</span></a></div>' +
      '<div class="theme-grid">' + themeTiles + '</div>' +
    '</div></section>' +
    '<section class="section privacy"><div class="container"><div class="privacy-panel">' +
      '<div class="privacy-copy"><div class="eyebrow">' + escapeHTML(Tc.home.privacyEyebrow) + '</div><h2 class="section-title">' + escapeHTML(Tc.home.privacyTitle) + '</h2><p class="privacy-body">' + escapeHTML(Tc.home.privacyBody) + '</p><ul class="privacy-points">' + privacyPoints + '</ul></div>' +
      '<div class="privacy-art"><div class="privacy-ring"></div><div class="privacy-ring r2"></div><div class="privacy-seal">' + sealSVG('2026', 'burgundy') + '</div><div class="privacy-stamp">' + escapeHTML(lc.privacyStamp) + '</div><div class="privacy-art-note">' + escapeHTML(lc.privacyNote) + '</div></div>' +
    '</div></div></section>' +
    '<section class="section section-line pricing" id="pricing"><div class="container">' +
      '<div class="pricing-head"><div class="eyebrow">' + escapeHTML(Tc.nav.pricing) + '</div><h2 class="section-title">' + escapeHTML(Tc.home.pricingTitle) + '</h2><p class="lede">' + escapeHTML(Tc.home.pricingSub) + '</p></div>' +
      '<div class="pricing-grid">' + tiers + '</div>' +
      '<div class="pricing-foot"><p>' + icon('lock', 13) + ' ' + escapeHTML(Tc.pay.secure) + '</p><a class="text-link" href="#/studio">' + escapeHTML(Tc.home.freeNote || Tc.pay.freeNote) + '</a></div>' +
    '</div></section>' +
    '<section class="section faq" id="faq"><div class="container"><div class="section-head"><div class="eyebrow">' + escapeHTML(lc.faqEyebrow) + '</div><h2 class="section-title">' + (state.lang === 'en' ? 'A few honest answers.' : state.lang === 'zh-Hans' ? '几个诚实的问题。' : '幾個誠實的問題。') + '</h2></div><div class="faq-list">' + faqs + '</div></div></section>' +
    '<section class="closing"><div class="closing-inner"><div class="closing-seal">' + sealSVG('2026', 'burgundy') + '</div><h2 class="closing-title">' + escapeHTML(Tc.home.closingTitle) + '</h2><p class="closing-body">' + escapeHTML(Tc.home.closingBody) + '</p><a class="btn btn-primary btn-lg" href="#/studio">' + escapeHTML(Tc.home.closingCta) + ' <span class="arrow">→</span></a></div></section>' +
    '</main>' + footerHTML();
  $('#app').innerHTML = html;
  setDocumentMeta(Tc);
  renderHeroLetter();
  currentView = 'home';
  document.body.dataset.page = 'home';
}
function renderHeroLetter() {
  const mount = $('#hero-letter');
  if (!mount) return;
  const Tc = T();
  const st = { text: sampleFor(state.lang), theme: 'linen', seal: 'burgundy', monogram: state.monogram || '', date: defaultDateIso(), fontSize: 'medium', photo: null };
  const res = renderLetter(mount, st, { lang: state.lang, copy: Tc, emptyText: '', maxHeight: 660 });
  if (res.count > 1) {
    // The hero shows one page; drop the rest and re-fit.
    res.pages.slice(1).forEach(p => p.remove());
    fitLetter(mount, { maxHeight: 660 });
  }
}

/* --------------------------------------------------------------------------
   Read / shared letter view
   -------------------------------------------------------------------------- */
let readState = null;
function readDataFromRoute() {
  const q = route.q || new URLSearchParams();
  if (q.get('sample') === '1') {
    const lang = COPY[q.get('lang')] ? q.get('lang') : state.lang;
    return { sample: true, lang, letter: { text: sampleFor(lang), theme: 'linen', seal: 'burgundy', monogram: '', date: defaultDateIso(), fontSize: 'medium', photo: null }, photo: false };
  }
  const d = q.get('d');
  if (!d) return null;
  try {
    const json = LZString.decompressFromEncodedURIComponent(d);
    if (!json) return null;
    const p = JSON.parse(json);
    if (!p || typeof p.x !== 'string' || !p.x.trim()) return null;
    const lang = COPY[p.l] ? p.l : state.lang;
    return {
      sample: false, lang,
      letter: {
        text: p.x,
        theme: THEMES[p.t] ? p.t : 'linen',
        seal: SEALS[p.s] ? p.s : (THEMES[p.t] ? THEMES[p.t].seal : 'burgundy'),
        monogram: String(p.m || '').slice(0, 3),
        date: /^\d{4}-\d{2}-\d{2}$/.test(p.d || '') ? p.d : defaultDateIso(),
        fontSize: ['small', 'medium', 'large'].includes(p.f) ? p.f : 'medium',
        photo: null
      },
      photo: !!p.ph,
      quote: p.q || ''
    };
  } catch (e) { return null; }
}
function renderRead() {
  const Tc = T();
  const lc = L();
  const data = readDataFromRoute();
  readState = data;
  document.body.dataset.page = 'read';
  setDocumentMeta(Tc);
  if (!data) {
    const html = navHTML('read') + '<main id="main" class="read-page"><div class="read-wrap"><div class="read-notfound"><div class="closing-seal" style="margin-bottom:20px">' + sealSVG('?', 'burgundy') + '</div><h1>' + escapeHTML((Tc.read.notFound.split(/[.。！？]/)[0] || 'The seal is broken') + (['zh-Hans', 'zh-Hant'].includes(state.lang) ? '。' : '.')) + '</h1><p>' + escapeHTML(Tc.read.notFound) + '</p><a class="btn btn-primary" href="#/studio">' + escapeHTML(Tc.read.ctaWrite) + ' <span class="arrow">→</span></a></div></div></main>' + footerHTML();
    $('#app').innerHTML = html;
    currentView = 'read';
    return;
  }
  const env = '<div class="read-top"><div class="eyebrow" style="justify-content:center">' + escapeHTML(lc.readEyebrow) + '</div><p class="read-sealed-line">' + escapeHTML(Tc.read.sealedFor) + '</p></div>' +
    '<div class="envelope-scene">' +
      '<div class="env" role="button" tabindex="0" data-action="reveal" aria-label="' + attr(Tc.read.reveal) + '">' +
        '<div class="env-stamp"><span class="es-year">2026</span><span class="es-word">' + escapeHTML(lc.envStampWord) + '</span></div>' +
        '<div class="env-inner"><div class="env-front"><div class="env-for">' + escapeHTML(lc.envFor) + '</div><div class="env-for-line"></div>' +
        '<div class="env-title">' + escapeHTML(lc.envTitleA) + ' <em>' + escapeHTML(lc.envYear) + '</em></div>' +
        '<div class="env-addr"><span></span><span></span></div></div></div>' +
        '<div class="env-seal" aria-hidden="true">' + sealSVG(data.letter.monogram || '2026', data.letter.seal) + '</div>' +
      '</div>' +
      '<div class="reveal-row"><button class="btn btn-primary btn-lg" data-action="reveal">' + escapeHTML(Tc.read.reveal) + ' <span class="arrow">→</span></button><p class="reveal-hint">' + escapeHTML(Tc.read.revealHint) + '</p></div>' +
    '</div>' +
    '<div id="read-letter-host" class="hidden"><div id="read-letter-mount" class="letter-mount read-letter"></div>' +
      (data.photo ? '<p class="read-photo-note">' + escapeHTML(Tc.read.photoHidden) + '</p>' : '') +
      '<div class="read-cta"><a class="btn btn-primary btn-lg" href="#/studio" data-action="read-write">' + escapeHTML(Tc.read.ctaWrite) + ' <span class="arrow">→</span></a><a class="btn btn-secondary btn-lg" href="#/studio" data-action="go-studio-fresh">' + escapeHTML(Tc.read.ctaGift) + '</a></div>' +
      '<div class="read-share"><span class="read-share-label">' + (state.lang === 'en' ? 'Share this letter' : state.lang === 'zh-Hans' ? '分享这封信' : '分享這封信') + '</span>' +
      '<a class="share-chip" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(Tc.read.sealedFor + ' ' + location.href) + '">WhatsApp</a>' +
      '<a class="share-chip" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(location.href) + '">Facebook</a>' +
      '<a class="share-chip" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=' + encodeURIComponent(Tc.read.sealedFor) + '&url=' + encodeURIComponent(location.href) + '">X</a>' +
      '<a class="share-chip" href="mailto:?subject=' + encodeURIComponent(Tc.read.sealedFor) + '&body=' + encodeURIComponent(location.href) + '">Email</a></div>' +
    '</div>' +
    '<p class="read-footer">' + escapeHTML(Tc.read.footer) + '</p>';
  const html = navHTML('read') + '<main id="main" class="read-page"><div class="read-wrap">' + env + '</div></main>' + footerHTML();
  $('#app').innerHTML = html;
  currentView = 'read';
}
function revealRead() {
  if (!readState) return;
  const host = $('#read-letter-host'); const mount = $('#read-letter-mount'); const scene = $('.envelope-scene');
  if (!host || !mount) return;
  if (!host.classList.contains('hidden')) return;
  host.classList.remove('hidden');
  const Tc = T();
  renderLetter(mount, readState.letter, { lang: readState.lang, copy: COPY[readState.lang] || Tc, emptyText: '', maxHeight: null });
  fitLetter(mount, {});
  if (scene) {
    scene.style.transition = 'opacity .38s ease, transform .38s ease';
    scene.style.opacity = '0'; scene.style.transform = 'translateY(-12px)';
    setTimeout(() => scene.classList.add('hidden'), 400);
  }
  setTimeout(() => scrollToId('read-letter-host'), 180);
}

/* --------------------------------------------------------------------------
   Mission / open books
   -------------------------------------------------------------------------- */
let missionTimer = null, missionCountdownTimer = null, missionRefreshTimer = null;
function renderMission() {
  const Tc = T(); const lc = L(); const M = Tc.mission;
  const hn = CONFIG.hnUrl ? '<a class="btn btn-secondary" href="' + attr(CONFIG.hnUrl) + '" target="_blank" rel="noopener">' + escapeHTML(lc.launchThread) + ' ' + icon('external', 14) + '</a>' : '';
  const body = (M.body || []).map(p => '<p class="mission-lede" style="margin-bottom:14px">' + escapeHTML(p) + '</p>').join('');
  const story = (M.story || []).map(p => '<p>' + escapeHTML(p) + '</p>').join('');
  const wallets = '<div class="wallet-row"><span>USDC · Base</span><code>' + escapeHTML(CONFIG.evmAddress) + '</code><a href="https://basescan.org/address/' + CONFIG.evmAddress + '" target="_blank" rel="noopener" aria-label="BaseScan">↗</a></div>' +
    '<div class="wallet-row"><span>USDT · Tron</span><code>' + escapeHTML(CONFIG.tronAddress) + '</code><a href="https://tronscan.org/#/address/' + CONFIG.tronAddress + '" target="_blank" rel="noopener" aria-label="TronScan">↗</a></div>';
  const html = navHTML('mission') + '<main id="main" class="mission-page"><div class="container">' +
    '<div class="mission-hero"><div class="mission-kicker"><span class="pulse"></span>' + escapeHTML(M.kicker) + '</div><h1 class="mission-title">' + escapeHTML(M.title) + '</h1>' + body + '</div>' +
    '<div class="mission-stats">' +
      '<div class="stat-card primary"><div class="stat-label"><span class="live-dot"></span>' + escapeHTML(M.revenueLabel) + '</div><div class="stat-value" id="mission-revenue">$0.00</div><div class="stat-sub" id="mission-wallet-sub">USDC on Base + USDT on Tron · ' + escapeHTML(lc.wait) + '…</div></div>' +
      '<div class="stat-card"><div class="stat-label">' + escapeHTML(M.targetLabel) + '</div><div class="stat-value">$1,000</div><div class="stat-sub">' + escapeHTML(M.goalLabel) + '</div></div>' +
      '<div class="stat-card"><div class="stat-label">' + escapeHTML(lc.timeRemaining) + '</div><div class="stat-value" id="mission-countdown" style="font-size:42px">—</div><div class="stat-sub">' + escapeHTML(lc.until) + '</div></div>' +
    '</div>' +
    '<div class="progress-wrap"><div class="progress-track"><div class="progress-bar" id="mission-progress" style="width:0%"></div></div><div class="progress-meta"><span id="mission-progress-label">$0 of $1,000</span><span>' + escapeHTML(M.liveTitle) + '</span></div></div>' +
    '<div class="mission-grid"><div class="mission-story"><div class="eyebrow">' + escapeHTML(lc.openBooks) + '</div><h2>' + escapeHTML(M.storyTitle) + '</h2>' + story + '<div class="mission-cta"><a class="btn btn-primary" href="#/studio">' + escapeHTML(Tc.nav.create) + ' <span class="arrow">→</span></a><a class="btn btn-secondary" href="#/read?sample=1&lang=' + state.lang + '">' + escapeHTML(Tc.home.ctaSecondary) + '</a>' + hn + '</div></div>' +
      '<aside class="mission-side"><div class="mission-card"><h3>' + escapeHTML(M.liveTitle) + '</h3><p>' + escapeHTML(M.updateNote) + '</p>' + wallets + '</div>' +
      '<div class="mission-card"><h3>' + (state.lang === 'en' ? 'The receipts' : state.lang === 'zh-Hans' ? '收据' : '收據') + '</h3><p>' + escapeHTML(state.lang === 'en' ? 'Revenue is read straight from the two wallets above. If it says $0, it is $0. When it changes, this page changes.' : state.lang === 'zh-Hans' ? '收入直接读取上面两个钱包。如果显示 $0，就是 $0；数字变化，这里也会变化。' : '收入直接讀取上面兩個錢包。如果顯示 $0，就是 $0；數字變化，這裡也會變化。') + '</p><div class="wallet-row"><span>' + escapeHTML(lc.updated) + '</span><code id="mission-updated-at">—</code></div></div>' +
      '</aside></div>' +
    '</div></main>' + footerHTML();
  $('#app').innerHTML = html;
  setDocumentMeta(Tc);
  currentView = 'mission';
  document.body.dataset.page = 'mission';
  hydrateMission();
}
async function hydrateMission() {
  clearInterval(missionCountdownTimer); clearInterval(missionRefreshTimer);
  const tick = () => {
    const el = $('#mission-countdown'); if (!el) return;
    const left = Math.max(0, new Date(CONFIG.deadlineIso).getTime() - Date.now());
    const h = Math.floor(left / 3600000), m = Math.floor((left % 3600000) / 60000), s = Math.floor((left % 60000) / 1000);
    el.textContent = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  };
  tick(); missionCountdownTimer = setInterval(tick, 1000);
  const refresh = async () => {
    if (currentView !== 'mission') return;
    const bal = await getWalletBalances();
    if (currentView !== 'mission') return;
    const rev = $('#mission-revenue'); if (rev) rev.textContent = '$' + Number(bal.total || 0).toFixed(2);
    const sub = $('#mission-wallet-sub');
    if (sub) sub.textContent = 'Base $' + Number(bal.usdcBase || 0).toFixed(2) + ' · Tron $' + Number(bal.usdtTron || 0).toFixed(2) + (bal.errors && bal.errors.length ? ' · ' + L().walletReadError : '');
    const prog = $('#mission-progress'); if (prog) prog.style.width = Math.min(100, (Number(bal.total || 0) / 1000) * 100).toFixed(2) + '%';
    const pl = $('#mission-progress-label'); if (pl) pl.textContent = '$' + Number(bal.total || 0).toFixed(2) + ' of $1,000';
    const ua = $('#mission-updated-at'); if (ua) ua.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (CONFIG.hnId) {
      try {
        const item = await fetch('https://hacker-news.firebaseio.com/v0/item/' + CONFIG.hnId + '.json').then(r => r.json());
        const ua2 = $('#mission-updated-at');
        if (item && ua2) ua2.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' · HN ' + (item.score || 0) + ' ' + L().hnPoints + ' · ' + (item.descendants || 0) + ' ' + L().hnComments;
      } catch (e) {}
    }
  };
  refresh();
  missionRefreshTimer = setInterval(refresh, 45000);
}

/* --------------------------------------------------------------------------
   Extra UI strings (kept close to the payment/download flows)
   -------------------------------------------------------------------------- */
Object.assign(LOCAL.en, {
  close: 'Close', checkNow: 'Check now', changePhoto: 'Change photo', saveLabel: 'Save', amountLabel: 'Amount', sendTo: 'Send to',
  stepSend: 'Send the exact amount to the address.', stepPaste: 'Paste the transaction ID below.', stepUnlock: 'We check the chain and unlock the files.',
  safePayShort: 'No wallet connection. No keys.', pendingNotice: 'Pending USDC checkout — finish it here or choose another edition.',
  freePreviewBusy: 'Preparing your preview…', freePreviewDone: 'Preview saved — it carries a small Sealed mark.', previewReady: 'Preview ready.',
  tierCta: n => 'Choose ' + n
});
Object.assign(LOCAL['zh-Hans'], {
  close: '关闭', checkNow: '立即检查', changePhoto: '更换照片', saveLabel: '保存', amountLabel: '金额', sendTo: '发送至',
  stepSend: '把准确金额发送到下面的地址。', stepPaste: '把交易 ID 粘贴到下方。', stepUnlock: '我们会核对链上记录并解锁文件。',
  safePayShort: '不连接钱包、不接触私钥。', pendingNotice: '有一笔待完成的 USDC 付款，可继续或换一个版本。',
  freePreviewBusy: '正在生成预览…', freePreviewDone: '预览已保存，带有小小的 Sealed 标记。', previewReady: '预览已就绪。',
  tierCta: n => '选择 ' + n
});
Object.assign(LOCAL['zh-Hant'], {
  close: '關閉', checkNow: '立即檢查', changePhoto: '更換照片', saveLabel: '儲存', amountLabel: '金額', sendTo: '發送至',
  stepSend: '把準確金額發送到下面的地址。', stepPaste: '把交易 ID 貼到下方。', stepUnlock: '我們會核對鏈上紀錄並解鎖檔案。',
  safePayShort: '不連接錢包、不接觸私鑰。', pendingNotice: '有一筆待完成的 USDC 付款，可繼續或換一個版本。',
  freePreviewBusy: '正在產生預覽…', freePreviewDone: '預覽已儲存，帶有小小的 Sealed 標記。', previewReady: '預覽已就緒。',
  tierCta: n => '選擇 ' + n
});

/* --------------------------------------------------------------------------
   Studio rendering
   -------------------------------------------------------------------------- */
let previewDirty = false, previewDebounce = null, previewCount = 1;

function designControlsHTML() {
  const Tc = T(); const lc = L();
  const themes = Object.keys(THEMES).map(id => {
    const th = THEMES[id]; const tm = Tc.themes[id] || { name: id };
    return '<button type="button" class="theme-opt' + (state.theme === id ? ' active' : '') + '" data-action="set-theme" data-theme="' + id + '" aria-pressed="' + (state.theme === id) + '" title="' + attr(tm.name) + '">' +
      '<span class="theme-swatch" style="' + themePaperStyle(id) + '"><span class="sw-seal" style="background:' + (SEALS[th.seal] && SEALS[th.seal].base || '#7b1f2a') + '"></span></span>' +
      '<span class="tname">' + escapeHTML(tm.name) + '</span></button>';
  }).join('');
  const seals = Object.keys(SEALS).map(id => {
    const s = SEALS[id];
    return '<button type="button" class="seal-opt' + (state.seal === id ? ' active' : '') + '" data-action="set-seal" data-seal="' + id + '" aria-label="' + attr(Tc.seals[id] || id) + '" aria-pressed="' + (state.seal === id) + '" style="background:radial-gradient(circle at 35% 28%,' + s.light + ',' + s.base + ' 58%,' + s.dark + ')"></button>';
  }).join('');
  const sizes = ['small', 'medium', 'large'].map(id => '<button type="button" class="seg-btn' + (state.fontSize === id ? ' active' : '') + '" data-action="set-size" data-size="' + id + '">' + escapeHTML(Tc.studio[id]) + '</button>').join('');
  return '<div class="design-section"><div class="control-label"><span>' + escapeHTML(Tc.studio.theme) + '</span></div><div class="theme-options">' + themes + '</div><p class="theme-desc" id="theme-desc">' + escapeHTML((Tc.themes[state.theme] || {}).desc || '') + '</p></div>' +
    '<div class="design-section"><div class="control-label"><span>' + escapeHTML(Tc.studio.sealColor) + '</span><span class="hint" id="seal-name">' + escapeHTML(Tc.seals[state.seal] || '') + '</span></div><div class="seal-options">' + seals + '</div></div>' +
    '<div class="design-section"><div class="field-row"><div class="field"><label for="monogram-input">' + escapeHTML(Tc.studio.monogram) + '</label><input class="input" id="monogram-input" data-model="monogram" maxlength="3" value="' + attr(state.monogram) + '" placeholder="' + attr(state.lang === 'en' ? 'e.g. M' : '如 M') + '" autocomplete="off" spellcheck="false"></div>' +
    '<div class="field"><label for="date-input">' + escapeHTML(Tc.studio.dateLabel) + '</label><input class="input" id="date-input" type="date" data-model="date" value="' + attr(state.date) + '"></div></div><p class="photo-note" style="margin-top:8px">' + escapeHTML(Tc.studio.monogramHint) + '</p></div>' +
    '<div class="design-section"><div class="control-label"><span>' + escapeHTML(Tc.studio.photo) + '</span></div><div class="photo-control">' +
      (state.photo ? '<img class="photo-thumb" src="' + attr(state.photo) + '" alt="">' : '') +
      '<button type="button" class="photo-btn" data-action="pick-photo">' + icon('image', 15) + ' ' + escapeHTML(Tc.studio.addPhoto) + '</button>' +
      (state.photo ? '<button type="button" class="link-btn" data-action="remove-photo">' + escapeHTML(Tc.studio.removePhoto) + '</button>' : '') +
      '<input type="file" id="photo-input" accept="image/png,image/jpeg,image/webp" class="hidden">' +
      '</div><p class="photo-note">' + escapeHTML(Tc.studio.photoNote) + '</p></div>' +
    '<div class="design-section"><div class="control-label"><span>' + escapeHTML(Tc.studio.fontSize) + '</span></div><div class="seg">' + sizes + '</div></div>';
}
function guidedFieldsHTML() {
  const Tc = T();
  const qs = Tc.studio.questions || [];
  const fields = qs.map((q, i) => '<div class="field"><label for="answer-' + i + '"><span class="qnum">0' + (i + 1) + '</span>' + escapeHTML(q.label) + '</label><textarea class="input" id="answer-' + i + '" data-model="answer-' + i + '" rows="2" placeholder="' + attr(q.placeholder || '') + '">' + escapeHTML(state.guided.answers[i] || '') + '</textarea></div>').join('');
  return '<p class="editor-hint">' + escapeHTML(Tc.studio.guidedIntro) + '</p>' +
    '<div class="field"><label for="guided-name">' + escapeHTML(Tc.studio.yourName) + '</label><input class="input" id="guided-name" data-model="guided-name" value="' + attr(state.guided.name) + '" placeholder="' + attr(Tc.studio.yourNamePlaceholder) + '" autocomplete="name"></div>' +
    fields +
    '<p class="guided-note">' + escapeHTML(Tc.guided.note || Tc.studio.guidedHint) + '</p>' +
    '<button type="button" class="btn btn-primary btn-block" data-action="compose">' + escapeHTML(state.text && state.text !== sampleFor(state.lang) ? Tc.studio.recompose : Tc.studio.compose) + ' <span class="arrow">→</span></button>';
}
function editorToolsHTML() {
  const Tc = T();
  return '<div class="editor-tools"><button type="button" class="link-btn" data-action="use-sample">' + escapeHTML(Tc.studio.sampleBtn) + '</button><span class="tool-sep">·</span><button type="button" class="link-btn" data-action="clear-letter">' + escapeHTML(Tc.studio.clearBtn) + '</button></div>';
}
function previewMetaText(n) { return L().previewMeta(n); }

function renderStudio() {
  const Tc = T(); const lc = L();
  const q = route.q || new URLSearchParams();
  if (q.get('theme') && THEMES[q.get('theme')]) { state.theme = q.get('theme'); state.seal = THEMES[state.theme].seal; }
  if (q.get('tier') && TIER_RANK[q.get('tier')]) state.preferredTier = q.get('tier');
  const activeTab = state.tab || 'paste';
  const html = navHTML('studio') +
    '<main id="main" class="studio-page"><div class="studio-wrap">' +
      '<div class="studio-head">' +
        '<div class="studio-title-wrap"><span class="studio-kicker">' + escapeHTML(lc.studioKicker) + '</span><h1 class="studio-title">' + escapeHTML(lc.studioTitle) + '</h1></div>' +
        '<div class="studio-actions">' +
          '<span class="pill' + (entitlement ? ' unlocked' : '') + '" id="studio-pill"><span class="dot"></span>' + escapeHTML(entitlement ? Tc.studio.paidPill : Tc.studio.freePill) + '</span>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-action="open-share">' + icon('share', 14) + ' ' + escapeHTML(Tc.studio.shareBtn) + '</button>' +
          '<button type="button" class="btn btn-primary btn-sm" id="studio-keep-btn" data-action="' + (entitlement ? 'open-downloads' : 'open-unlock') + '">' + escapeHTML(entitlement ? Tc.studio.downloadBtn : Tc.studio.unlockBtn) + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="steps-mobile" role="tablist" aria-label="Studio steps">' +
        '<button type="button" class="step-tab' + (state.mobileStep === 'write' ? ' active' : '') + '" data-action="set-mstep" data-step="write"><span class="n">01</span>' + escapeHTML(Tc.studio.stepWrite) + '</button>' +
        '<button type="button" class="step-tab' + (state.mobileStep === 'design' ? ' active' : '') + '" data-action="set-mstep" data-step="design"><span class="n">02</span>' + escapeHTML(Tc.studio.stepDesign) + '</button>' +
        '<button type="button" class="step-tab' + (state.mobileStep === 'preview' ? ' active' : '') + '" data-action="set-mstep" data-step="preview"><span class="n">03</span>' + escapeHTML(Tc.studio.stepKeep) + '</button>' +
      '</div>' +
      '<div class="studio-grid studio-shell" data-mstep="' + attr(state.mobileStep || 'write') + '">' +
        '<div class="studio-left">' +
          '<section class="panel panel-editor-wrap" aria-label="' + attr(Tc.studio.editor) + '">' +
            '<div class="panel-head"><div><div class="panel-kicker">01 · ' + escapeHTML(Tc.studio.editor) + '</div><h2 class="panel-title">' + escapeHTML(state.lang === 'en' ? 'Start with the words.' : state.lang === 'zh-Hans' ? '从文字开始。' : '從文字開始。') + '</h2></div></div>' +
            '<div class="tabs" role="tablist">' +
              '<button type="button" class="tab' + (activeTab === 'paste' ? ' active' : '') + '" role="tab" aria-selected="' + (activeTab === 'paste') + '" data-action="set-tab" data-tab="paste">' + escapeHTML(Tc.studio.modePaste) + '</button>' +
              '<button type="button" class="tab' + (activeTab === 'guided' ? ' active' : '') + '" role="tab" aria-selected="' + (activeTab === 'guided') + '" data-action="set-tab" data-tab="guided">' + escapeHTML(Tc.studio.modeGuided) + '</button>' +
              '<button type="button" class="tab' + (activeTab === 'write' ? ' active' : '') + '" role="tab" aria-selected="' + (activeTab === 'write') + '" data-action="set-tab" data-tab="write">' + escapeHTML(Tc.studio.modeWrite) + '</button>' +
            '</div>' +
            '<div id="editor-main" class="editor-pane' + (activeTab === 'guided' ? ' hidden' : '') + '">' +
              '<p class="editor-hint" id="editor-hint">' + escapeHTML(activeTab === 'write' ? lc.writeTabHint : Tc.studio.pasteHint) + '</p>' +
              '<textarea class="textarea" id="letter-text" data-model="text" lang="' + attr(state.lang) + '" spellcheck="true" placeholder="' + attr(activeTab === 'write' ? Tc.studio.writePlaceholder : Tc.studio.pastePlaceholder) + '"></textarea>' +
              '<div class="editor-meta"><span id="char-count"></span><span class="saved"><span class="dot"></span><span id="save-status">' + escapeHTML(Tc.studio.saveNote) + '</span></span></div>' +
              editorToolsHTML() +
              '<div class="prompt-box' + (activeTab === 'write' ? ' hidden' : '') + '" id="prompt-box"><div class="prompt-box-copy"><strong>' + escapeHTML(Tc.studio.promptTitle) + '</strong><span>' + escapeHTML(Tc.studio.promptBody) + '</span></div><button type="button" class="btn btn-secondary btn-sm" data-action="open-prompt">' + escapeHTML(Tc.studio.copyPrompt) + '</button></div>' +
            '</div>' +
            '<div id="editor-guided" class="editor-pane guided-panel' + (activeTab === 'guided' ? '' : ' hidden') + '">' + guidedFieldsHTML() + '</div>' +
          '</section>' +
          '<section class="panel panel-design-wrap" aria-label="' + attr(Tc.studio.designTitle) + '">' +
            '<div class="panel-head"><div><div class="panel-kicker">02 · ' + escapeHTML(Tc.studio.stepDesign) + '</div><h2 class="panel-title">' + escapeHTML(Tc.studio.designTitle) + '</h2></div></div>' +
            '<div id="design-panel-body">' + designControlsHTML() + '</div>' +
          '</section>' +
        '</div>' +
        '<section class="panel-preview-wrap" aria-label="' + attr(Tc.studio.preview) + '">' +
          '<div class="studio-preview"><div class="preview-frame">' +
            '<div class="preview-bar"><div class="preview-bar-left"><span class="dot"></span>' + escapeHTML(Tc.studio.preview) + '</div><div class="preview-bar-right" id="preview-meta"></div></div>' +
            '<div class="preview-canvas"><div id="preview-mount" class="letter-mount"></div></div>' +
            '<p class="preview-note">' + escapeHTML(Tc.studio.previewNote) + '</p>' +
            '<div class="preview-foot-row"><span class="tiny">' + icon('lock', 12) + ' ' + escapeHTML(lc.safePayShort) + '</span><span class="tiny">' + escapeHTML(Tc.downloads.printTip) + '</span></div>' +
          '</div></div>' +
        '</section>' +
      '</div>' +
    '</div></main>' +
    '<div class="studio-bottom-bar"><button type="button" class="btn btn-secondary btn-icon" data-action="open-share" aria-label="' + attr(Tc.studio.shareBtn) + '">' + icon('share', 17) + '</button><button type="button" class="btn btn-primary" data-action="bottom-primary" id="bottom-primary">' + escapeHTML(Tc.studio.mobilePreview) + '</button></div>' +
    footerHTML();
  $('#app').innerHTML = html;
  setDocumentMeta(Tc);
  const ta = $('#letter-text'); if (ta) ta.value = state.text;
  currentView = 'studio';
  document.body.dataset.page = 'studio';
  syncStudioUI();
  updateCharCount();
  renderPreview();
  if (state.mobileStep === 'preview') requestAnimationFrame(refitPreview);
}
function updateCharCount() {
  const el = $('#char-count'); if (!el) return;
  const Tc = T();
  const n = (state.text || '').length;
  const tooLong = n > 9000;
  el.innerHTML = n + ' ' + escapeHTML(Tc.studio.charCount) + (tooLong ? ' · <span style="color:#f0a7a7">' + escapeHTML(Tc.studio.tooLong) + '</span>' : '');
}
function syncStudioUI() {
  const Tc = T();
  const tab = state.tab || 'paste';
  $$('.tab').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); });
  const main = $('#editor-main'), guided = $('#editor-guided');
  if (main) main.classList.toggle('hidden', tab === 'guided');
  if (guided) guided.classList.toggle('hidden', tab !== 'guided');
  const hint = $('#editor-hint'), ta = $('#letter-text'), prompt = $('#prompt-box');
  if (hint) hint.textContent = tab === 'write' ? L().writeTabHint : Tc.studio.pasteHint;
  if (ta) ta.placeholder = tab === 'write' ? Tc.studio.writePlaceholder : Tc.studio.pastePlaceholder;
  if (prompt) prompt.classList.toggle('hidden', tab === 'write');
  const shell = $('.studio-shell'); if (shell) shell.dataset.mstep = state.mobileStep || 'write';
  $$('.step-tab').forEach(b => b.classList.toggle('active', b.dataset.step === state.mobileStep));
  $$('.theme-opt').forEach(b => { const on = b.dataset.theme === state.theme; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
  $$('.seal-opt').forEach(b => { const on = b.dataset.seal === state.seal; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
  $$('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.size === state.fontSize));
  const td = $('#theme-desc'); if (td) td.textContent = (Tc.themes[state.theme] || {}).desc || '';
  const sn = $('#seal-name'); if (sn) sn.textContent = Tc.seals[state.seal] || '';
  updateStudioStatus();
}
function updateStudioStatus() {
  if (currentView !== 'studio') return;
  const Tc = T();
  const pill = $('#studio-pill');
  if (pill) { pill.classList.toggle('unlocked', !!entitlement); pill.innerHTML = '<span class="dot"></span>' + escapeHTML(entitlement ? Tc.studio.paidPill : Tc.studio.freePill); }
  const keep = $('#studio-keep-btn');
  if (keep) { keep.textContent = entitlement ? Tc.studio.downloadBtn : Tc.studio.unlockBtn; keep.dataset.action = entitlement ? 'open-downloads' : 'open-unlock'; }
  const bottom = $('#bottom-primary');
  if (bottom) {
    if (state.mobileStep === 'preview') bottom.textContent = entitlement ? Tc.studio.downloadBtn : Tc.studio.unlockBtn;
    else bottom.textContent = Tc.studio.mobilePreview;
  }
}
function renderPreview() {
  clearTimeout(previewDebounce); previewDebounce = null; previewDirty = false;
  const mount = $('#preview-mount'); if (!mount) return null;
  const Tc = T();
  const maxH = window.innerWidth > 1020 ? Math.max(560, window.innerHeight - 280) : null;
  const st = { ...state, text: state.text };
  const res = renderLetter(mount, st, { lang: state.lang, copy: Tc, emptyText: Tc.studio.emptyPreview, maxHeight: maxH });
  previewCount = res.count;
  const meta = $('#preview-meta'); if (meta) meta.textContent = previewMetaText(res.count);
  return res;
}
function schedulePreview() {
  previewDirty = true;
  clearTimeout(previewDebounce);
  previewDebounce = setTimeout(() => renderPreview(), 130);
}
function refitPreview() {
  const mount = $('#preview-mount'); if (!mount || !mount.querySelector('.letter-pages')) return;
  const maxH = window.innerWidth > 1020 ? Math.max(560, window.innerHeight - 280) : null;
  fitLetter(mount, { maxHeight: maxH });
}
function fitCurrentView() {
  if (currentView === 'home') { const m = $('#hero-letter'); if (m) fitLetter(m, { maxHeight: 660 }); }
  else if (currentView === 'studio') refitPreview();
  else if (currentView === 'read') { const m = $('#read-letter-mount'); if (m && m.querySelector('.letter-pages')) fitLetter(m, {}); }
}
function applyTab(tab) {
  if (!['paste', 'guided', 'write'].includes(tab)) return;
  state.tab = tab; saveDraft(); syncStudioUI();
}
function applyTheme(theme) {
  if (!THEMES[theme]) return;
  state.theme = theme; state.seal = THEMES[theme].seal;
  saveDraft(); syncStudioUI(); schedulePreview();
}
function applySeal(seal) { if (!SEALS[seal]) return; state.seal = seal; saveDraft(); syncStudioUI(); schedulePreview(); }
function applySize(size) { if (!['small', 'medium', 'large'].includes(size)) return; state.fontSize = size; saveDraft(); syncStudioUI(); schedulePreview(); }
function setMobileStep(step) {
  if (!['write', 'design', 'preview'].includes(step)) return;
  state.mobileStep = step;
  const shell = $('.studio-shell'); if (shell) shell.dataset.mstep = step;
  $$('.step-tab').forEach(b => b.classList.toggle('active', b.dataset.step === step));
  updateStudioStatus();
  if (step === 'preview') { renderPreview(); requestAnimationFrame(refitPreview); }
  if (window.innerWidth <= 1020) window.scrollTo({ top: 64, behavior: 'smooth' });
}
function refreshDesign() {
  const host = $('#design-panel-body'); if (!host) return;
  host.innerHTML = designControlsHTML();
  syncStudioUI();
  updateCharCount();
}
async function handlePhoto(file) {
  if (!file) return;
  if (!/^image\//.test(file.type)) return;
  try {
    const dataUrl = await new Promise((resolve, reject) => { const fr = new FileReader(); fr.onload = () => resolve(fr.result); fr.onerror = reject; fr.readAsDataURL(file); });
    const img = await new Promise((resolve, reject) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = reject; im.src = dataUrl; });
    const max = 1200; let w = img.width || 800, h = img.height || 600;
    const s = Math.min(1, max / Math.max(w, h)); w = Math.max(1, Math.round(w * s)); h = Math.max(1, Math.round(h * s));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    let out = dataUrl;
    try { out = c.toDataURL('image/jpeg', 0.82); } catch (e) {}
    state.photo = out;
    saveDraft(); refreshDesign(); schedulePreview();
  } catch (e) { /* ignore bad image */ }
}
function composeGuided() {
  const Tc = T(); const G = Tc.guided || {};
  const answers = state.guided.answers.map(x => String(x || '').trim());
  if (!answers.some(Boolean)) { toast(Tc.studio.tooShort); return; }
  const fb = G.fallback || '';
  const tokens = { moment: answers[0] || fb, person: answers[1] || fb, proud: answers[2] || fb, hard: answers[3] || fb, lesson: answers[4] || fb, leaving: answers[5] || fb, carry: answers[6] || fb };
  const opening = String(G.opening || '').replace(/\{year\}/g, '2026');
  const paras = (G.paragraphs || []).map(p => String(p).replace(/\{(\w+)\}/g, (m, k) => (tokens[k] !== undefined && tokens[k] !== '' ? tokens[k] : m)));
  const closing = G.closing || '';
  const name = String(state.guided.name || '').trim();
  let signoff = String(G.signoff || '');
  if (name) signoff = signoff.replace(/\{name\}/g, name);
  else signoff = signoff.split('\n').filter(line => !line.includes('{name}')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const text = [opening, ...paras, closing, signoff].filter(Boolean).join('\n\n').trim();
  state.text = text; state.sampleLang = null; state.tab = 'paste';
  saveDraft();
  const ta = $('#letter-text'); if (ta) { ta.value = text; }
  syncStudioUI(); updateCharCount(); renderPreview();
  if (window.innerWidth <= 1020) { state.mobileStep = 'write'; syncStudioUI(); }
  const hint = $('#guided-composed'); // optional
  toast(state.lang === 'en' ? 'A draft, woven from your answers. Edit anything that isn’t true.' : state.lang === 'zh-Hans' ? '草稿已织好，改掉任何不像你的地方。' : '草稿已織好，改掉任何不像你的地方。');
  setTimeout(() => { const t = $('#letter-text'); if (t) t.focus(); }, 80);
}
function useSampleText() {
  state.text = sampleFor(state.lang); state.sampleLang = state.lang; state.tab = 'paste';
  saveDraft();
  const ta = $('#letter-text'); if (ta) ta.value = state.text;
  syncStudioUI(); updateCharCount(); schedulePreview();
}
function clearLetterText() {
  state.text = ''; state.sampleLang = null; state.tab = 'paste';
  saveDraft();
  const ta = $('#letter-text'); if (ta) ta.value = '';
  syncStudioUI(); updateCharCount(); schedulePreview();
  if (ta) ta.focus();
}
function chooseThemeFromHome(theme) {
  if (!THEMES[theme]) return;
  state.theme = theme; state.seal = THEMES[theme].seal; saveDraft();
  if (currentView === 'studio') { renderStudio(); } else { location.hash = '#/studio'; }
}
function chooseTierFromHome(tier) {
  if (!TIER_RANK[tier]) return;
  state.preferredTier = tier; saveDraft();
  if (currentView === 'studio') { renderStudio(); openUnlock(); } else { location.hash = '#/studio'; }
}
function freshStudio() {
  state.text = sampleFor(state.lang); state.sampleLang = state.lang; state.tab = 'paste'; state.mobileStep = 'write';
  saveDraft(true);
  if (currentView === 'studio') { renderStudio(); } else { location.hash = '#/studio'; }
}

/* --------------------------------------------------------------------------
   Modal state
   -------------------------------------------------------------------------- */
let modal = null;
let pay = { tier: 'keepsake', method: 'base', step: 'choose', order: null, error: '', restoreOpen: false, loading: false, txBusy: false, restoreBusy: false, checking: false, success: null };
let pollTimer = null, pollingId = null;
let restoreBaseFor = null;

function buildShareLink() {
  const Tc = T();
  const payload = { v: 1, l: state.lang, x: state.text, t: state.theme, s: state.seal, m: state.monogram || '', d: state.date, f: state.fontSize, q: deriveQuote(state.text, Tc.samples.quote), ph: state.photo ? 1 : 0 };
  const packed = LZString.compressToEncodedURIComponent(JSON.stringify(payload));
  const base = location.origin + location.pathname.replace(/\/[^/]*$/, '/');
  return base + '#/read?d=' + encodeURIComponent(packed);
}
function openPrompt() { modal = { type: 'prompt' }; renderModal(); }
function openShare() {
  if (!state.text.trim()) { toast(T().studio.tooShort); return; }
  trackEvent('share_click');
  modal = { type: 'share', link: buildShareLink() };
  renderModal();
}
function openDownloads() {
  if (!entitlement) { openUnlock(); return; }
  modal = { type: 'downloads' };
  renderModal();
}
function openUnlock() {
  if (entitlement) { openDownloads(); return; }
  trackEvent('unlock_click');
  const p = loadPending();
  pay = { tier: state.preferredTier || (p && p.tier) || 'keepsake', method: 'base', step: 'choose', order: null, error: '', restoreOpen: false, loading: false, txBusy: false, restoreBusy: false, checking: false, success: null };
  if (p) { pay.tier = p.tier || pay.tier; pay.order = p; pay.step = 'base'; }
  modal = { type: 'unlock' };
  renderModal();
  if (pay.step === 'base') startPolling();
}
function closeModal() {
  stopPolling();
  modal = null;
  const root = $('#overlay-root'); if (root) root.innerHTML = '';
  document.body.classList.remove('modal-open');
  if (currentView === 'studio') updateStudioStatus();
}
function stopPolling() { if (pollTimer) clearInterval(pollTimer); pollTimer = null; pollingId = null; }
function attachModalFocus() {
  const box = $('.modal');
  if (box) { box.setAttribute('tabindex', '-1'); setTimeout(() => { try { box.focus({ preventScroll: true }); } catch (e) {} }, 40); }
}

/* --------------------------------------------------------------------------
   Payment helpers / flows
   -------------------------------------------------------------------------- */
function extractTxHash(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const keys = ['transactionHash', 'txHash', 'tx_hash', 'hash', 'transaction_hash'];
  for (const k of keys) if (typeof obj[k] === 'string' && obj[k]) return obj[k];
  for (const v of Object.values(obj)) { if (v && typeof v === 'object') { const h = extractTxHash(v); if (h) return h; } }
  return null;
}
function grantEntitlement(tier, meta = {}) {
  if (!TIER_RANK[tier]) tier = 'keepsake';
  const cur = entitlement;
  if (!cur || TIER_RANK[tier] > TIER_RANK[cur.tier]) entitlement = { tier, at: new Date().toISOString(), ...meta };
  else entitlement = { ...cur, ...meta };
  try { localStorage.setItem(ENT_KEY, JSON.stringify(entitlement)); } catch (e) {}
  updateStudioStatus();
  if (currentView === 'studio') { const keep = $('#studio-keep-btn'); if (keep) { keep.textContent = T().studio.downloadBtn; keep.dataset.action = 'open-downloads'; } }
}
function finishPayment(tier, meta = {}) {
  const Tc = T();
  grantEntitlement(tier, meta);
  savePending(null);
  stopPolling();
  pay.tier = TIER_RANK[tier] ? tier : 'keepsake';
  pay.step = 'success'; pay.success = { tier: pay.tier, ...meta };
  pay.checking = false;
  renderModal();
  updateStudioStatus();
  trackEvent('purchase_unlocked', { tier: pay.tier, method: meta.method || '' });
}
async function startPayment() {
  if (pay.loading) return;
  const Tc = T();
  trackEvent('pay_open');
  pay.error = '';
  if (pay.method === 'tron') {
    pay.step = 'tron';
    renderModal();
    return;
  }
  pay.loading = true;
  pay.step = 'loading';
  renderModal();
  try {
    const order = await createOpenPayment(pay.tier);
    pay.order = { ...order, method: 'base', tier: pay.tier, createdAt: Date.now() };
    savePending(pay.order);
    pay.loading = false; pay.step = 'base';
    renderModal();
    startPolling();
  } catch (e) {
    pay.loading = false; pay.step = 'choose';
    pay.error = (e && e.message) ? (Tc.pay.paymentError + ' (' + e.message + ')') : Tc.pay.paymentError;
    renderModal();
  }
}
function startPolling() {
  const id = pay.order && pay.order.paymentId; if (!id) return;
  if (pollTimer && pollingId === id) return;
  stopPolling();
  pollingId = id;
  pollTimer = setInterval(() => pollOnce(false), 3500);
  pollOnce(false);
}
async function pollOnce(manual = false) {
  const Tc = T();
  const id = pollingId || (pay.order && pay.order.paymentId); if (!id) return;
  if (pay._checking) return;
  pay._checking = true;
  try {
    const res = await checkOpenPayment(id);
    if (res.paid) {
      if (modal && modal.type === 'unlock') {
        const h = extractTxHash(res.receipt);
        finishPayment(pay.tier, { method: 'base', paymentId: id, txHash: h || undefined });
      }
      return;
    }
    if (manual) {
      const w = $('#pay-wait-text'); if (w) w.textContent = Tc.pay.waiting;
      toast(Tc.pay.waiting);
    }
  } catch (e) {
    if (manual) {
      const err = $('#manual-error');
      if (err) { err.textContent = Tc.pay.paymentError; err.classList.remove('hidden'); }
      else toast(Tc.pay.paymentError);
    }
  } finally { pay._checking = false; }
}
async function verifyManual() {
  if (pay.txBusy) return;
  const Tc = T();
  const input = $('#manual-tx'); const errEl = $('#manual-error');
  const raw = input ? input.value.trim() : '';
  if (!raw) { if (errEl) { errEl.textContent = Tc.pay.invalidTx; errEl.classList.remove('hidden'); } return; }
  pay.txBusy = true;
  if (errEl) errEl.classList.add('hidden');
  const btn = $('[data-action="verify-manual"]'); if (btn) { btn.disabled = true; btn.textContent = L().txChecking; }
  try {
    const res = pay.method === 'tron' ? await verifyTronTx(raw) : await verifyBaseTx(raw);
    if (res.ok) {
      trackEvent('tx_submitted');
      finishPayment(res.tier, { method: pay.method, txHash: res.txHash, amount: res.amount });
      return;
    }
    if (errEl) {
      errEl.textContent = res.reason === 'rpc' ? Tc.pay.paymentError : (res.reason === 'pending' ? Tc.pay.invalidTx : Tc.pay.invalidTx);
      errEl.classList.remove('hidden');
    }
  } catch (e) {
    if (errEl) { errEl.textContent = Tc.pay.paymentError; errEl.classList.remove('hidden'); }
  } finally {
    pay.txBusy = false;
    const b = $('[data-action="verify-manual"]');
    if (b) { b.disabled = false; b.textContent = Tc.pay.verify; }
  }
}
async function restoreSubmit() {
  if (pay.restoreBusy) return;
  const Tc = T();
  const input = $('#restore-tx'); const errEl = $('#restore-error');
  const raw = input ? input.value.trim() : '';
  if (!raw) { if (errEl) { errEl.textContent = Tc.pay.invalidTx; errEl.classList.remove('hidden'); } return; }
  pay.restoreBusy = true;
  if (errEl) errEl.classList.add('hidden');
  const btn = $('[data-action="restore-submit"]'); if (btn) { btn.disabled = true; btn.textContent = L().restoring; }
  try {
    let res;
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw)) {
      const payRes = await checkOpenPayment(raw);
      if (payRes.paid) {
        const p = payRes.payment || {};
        const amount = p.price ? Number(BigInt(p.price)) / 1e6 : 0;
        const tier = tierForAmount(amount) || 'keepsake';
        finishPayment(tier, { method: 'base', paymentId: raw, txHash: extractTxHash(payRes.receipt) || undefined });
        return;
      }
      res = { ok: false, reason: 'not_found' };
    } else {
      res = await verifyAnyTx(raw);
    }
    if (res.ok) { trackEvent('tx_submitted'); finishPayment(res.tier, { method: res.chain || 'base', txHash: res.txHash, amount: res.amount }); return; }
    if (errEl) { errEl.textContent = res.reason === 'rpc' ? Tc.pay.paymentError : Tc.pay.restoreError; errEl.classList.remove('hidden'); }
  } catch (e) {
    if (errEl) { errEl.textContent = Tc.pay.restoreError; errEl.classList.remove('hidden'); }
  } finally {
    pay.restoreBusy = false;
    const b = $('[data-action="restore-submit"]');
    if (b) { b.disabled = false; b.textContent = Tc.pay.restoreBtn; }
  }
}

/* --------------------------------------------------------------------------
   Downloads
   -------------------------------------------------------------------------- */
function downloadItems(tier) {
  const Tc = T();
  const rank = TIER_RANK[tier] || 1;
  const multi = (previewCount || 1) > 1;
  const all = [
    { key: 'pdf', min: 1, icon: 'file', label: Tc.downloads.pdf, file: 'sealed-2026-letter.pdf' },
    { key: 'png', min: 1, icon: 'image', label: Tc.downloads.png, file: multi ? 'sealed-2026-letter-pngs.zip' : 'sealed-2026-letter.png' },
    { key: 'shareCard', min: 1, icon: 'share', label: Tc.downloads.shareCard, file: 'sealed-2026-share.png' },
    { key: 'storyCard', min: 2, icon: 'image', label: Tc.downloads.storyCard, file: 'sealed-2026-story.png' },
    { key: 'bundle', min: 2, icon: 'book', label: Tc.downloads.bundle, file: 'sealed-2026-print-bundle.pdf' },
    { key: 'envelope', min: 2, icon: 'envelope', label: Tc.downloads.envelope, file: 'sealed-2026-envelope.pdf' },
    { key: 'card2027', min: 2, icon: 'calendar', label: Tc.downloads.card2027, file: 'sealed-2026-2027-card.pdf' },
    { key: 'patronPage', min: 3, icon: 'star', label: Tc.downloads.patronPage, file: 'sealed-2026-patron.pdf' }
  ];
  return all.filter(i => i.min <= rank);
}
function dlItemHTML(item, Tc) {
  return '<div class="dl-item"><div class="dl-icon">' + icon(item.icon, 17) + '</div><div class="dl-copy"><div class="dl-name">' + escapeHTML(item.label) + '</div><div class="dl-sub">' + escapeHTML(item.file) + '</div></div><button type="button" class="dl-btn" data-action="download" data-key="' + item.key + '">' + icon('download', 13) + ' ' + escapeHTML(L().save) + '</button></div>';
}
function dlGridHTML(tier) {
  const Tc = T();
  return '<div class="dl-grid">' + downloadItems(tier).map(i => dlItemHTML(i, Tc)).join('') + '</div>';
}
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; a.style.display = 'none';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function ensureExport() {
  const EX = window.SealedExport;
  if (!EX || typeof EX.pageToPdf !== 'function') throw new Error('Export engine unavailable');
  return EX;
}
async function flushPreview() {
  try { await document.fonts.ready; } catch (e) {}
  if (!document.querySelector('#preview-mount .page')) { renderPreview(); }
  else if (previewDirty) { renderPreview(); }
  if (previewDebounce) { clearTimeout(previewDebounce); previewDebounce = null; }
  previewDirty = false;
}
function exportStage() {
  const stage = document.createElement('div'); stage.className = 'export-stage'; document.body.appendChild(stage); return stage;
}
async function downloadByKey(key) {
  const EX = ensureExport();
  const Tc = T();
  await flushPreview();
  const mount = $('#preview-mount');
  const pages = mount ? Array.from(mount.querySelectorAll('.page')) : [];
  if (!pages.length) throw new Error('No letter pages');
  const st = { ...state };
  const tier = entitlement ? entitlement.tier : 'keepsake';
  if (key === 'free') {
    await EX.elToPng(pages[0], { filename: 'sealed-2026-preview.png', scale: 2, watermark: 'SEALED 2026 · FREE PREVIEW' });
    return;
  }
  if (key === 'pdf') {
    await EX.pageToPdf(pages, { filename: 'sealed-2026-letter.pdf', scale: 2.2 });
    return;
  }
  if (key === 'png') {
    if (pages.length === 1) {
      await EX.elToPng(pages[0], { filename: 'sealed-2026-letter.png', scale: 2 });
      return;
    }
    const zip = new JSZip();
    for (let i = 0; i < pages.length; i++) {
      const blob = await EX.getBlob(pages[i], { scale: 2 });
      zip.file('sealed-2026-letter-page-' + String(i + 1).padStart(2, '0') + '.png', blob);
    }
    const out = await zip.generateAsync({ type: 'blob' });
    downloadBlob(out, 'sealed-2026-letter-pngs.zip');
    return;
  }
  if (key === 'shareCard' || key === 'storyCard') {
    const stage = exportStage();
    try {
      const el = shareCardElement(st, state.lang, key === 'storyCard' ? 'story' : 'square');
      el.style.position = 'absolute'; el.style.left = '0'; el.style.top = '0';
      stage.appendChild(el);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      await EX.elToPng(el, { filename: key === 'storyCard' ? 'sealed-2026-story.png' : 'sealed-2026-share.png', scale: 1 });
    } finally { stage.remove(); }
    return;
  }
  if (key === 'envelope' || key === 'card2027' || key === 'patronPage') {
    const stage = exportStage();
    try {
      let el;
      if (key === 'envelope') el = envelopeElement(st, state.lang);
      else if (key === 'card2027') el = card2027Element(st, state.lang);
      else el = patronElement(st, state.lang);
      stage.appendChild(el);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const fn = key === 'envelope' ? 'sealed-2026-envelope.pdf' : key === 'card2027' ? 'sealed-2026-2027-card.pdf' : 'sealed-2026-patron.pdf';
      await EX.pageToPdf([el], { filename: fn, scale: 2.2 });
    } finally { stage.remove(); }
    return;
  }
  if (key === 'bundle') {
    const stage = exportStage();
    try {
      const extras = [envelopeElement(st, state.lang), card2027Element(st, state.lang)];
      if (tier === 'patron') extras.push(patronElement(st, state.lang));
      extras.forEach(el => stage.appendChild(el));
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      await EX.pageToPdf([...pages, ...extras], { filename: 'sealed-2026-print-bundle.pdf', scale: 2.2 });
    } finally { stage.remove(); }
    return;
  }
  throw new Error('Unknown file');
}
async function handleDownload(key, btn) {
  const Tc = T();
  if (btn) { btn.disabled = true; const old = btn.innerHTML; btn.dataset.old = old; btn.innerHTML = '<span class="spinner" style="width:11px;height:11px"></span>'; }
  toast(Tc.downloads.preparing);
  try {
    await downloadByKey(key);
    toast(Tc.downloads.ready);
  } catch (e) {
    console.error('[download]', e);
    toast((e && e.message) ? e.message : 'Download failed');
  } finally {
    if (btn && document.body.contains(btn)) { btn.disabled = false; if (btn.dataset.old) btn.innerHTML = btn.dataset.old; }
  }
}
async function downloadFreePreview() {
  const Tc = T();
  toast(Tc.downloads.preparing);
  try {
    await downloadByKey('free');
    toast(L().freePreviewDone);
  } catch (e) { console.error('[free preview]', e); toast((e && e.message) ? e.message : Tc.pay.paymentError); }
}

/* --------------------------------------------------------------------------
   Modal HTML
   -------------------------------------------------------------------------- */
function methodCardHTML(id, selected) {
  const Tc = T(); const lc = L();
  const name = id === 'base' ? Tc.pay.baseName : Tc.pay.tronName;
  const body = id === 'base' ? Tc.pay.baseBody : Tc.pay.tronBody;
  const rec = id === 'base' ? lc.baseRec : lc.tronRec;
  return '<button type="button" class="method-card' + (selected ? ' active' : '') + '" data-action="select-method" data-method="' + id + '"><span class="method-radio"></span><span><span class="method-name">' + escapeHTML(name) + ' <span class="rec">' + escapeHTML(rec) + '</span></span><span class="method-desc">' + escapeHTML(body) + '</span></span></button>';
}
function tierCardsHTML(selected) {
  const Tc = T(); const lc = L();
  return '<div class="tier-grid">' + TIER_ORDER.map(id => {
    const t = Tc.pay.tiers[id];
    return '<button type="button" class="tier-card' + (selected === id ? ' active' : '') + '" data-action="select-tier" data-tier="' + id + '">' + (id === 'heirloom' ? '<span class="tc-badge">' + escapeHTML(lc.mostComplete) + '</span>' : '') + '<span class="tc-top"><span class="tc-name">' + escapeHTML(t.name) + '</span><span class="tc-price">' + escapeHTML(t.price) + '</span></span><span class="tc-tag">' + escapeHTML(t.tagline) + '</span></button>';
  }).join('') + '</div>';
}
function manualTxHTML(kind) {
  const Tc = T();
  return '<div class="pay-tx"><label for="manual-tx">' + escapeHTML(Tc.pay.manualTx) + '</label><div class="pay-tx-row"><input class="input" id="manual-tx" placeholder="' + attr(Tc.pay.txPlaceholder) + '" autocomplete="off" spellcheck="false"><button type="button" class="btn btn-secondary btn-sm" data-action="verify-manual">' + escapeHTML(Tc.pay.verify) + '</button></div><p class="error-text hidden" id="manual-error"></p></div>';
}
function restoreHTML() {
  const Tc = T();
  return '<div class="restore-panel"><button type="button" class="link-btn" data-action="restore-toggle">' + escapeHTML(Tc.pay.alreadyPaid) + '</button>' +
    (pay.restoreOpen ? '<div style="margin-top:10px"><div class="modal-label">' + escapeHTML(Tc.pay.restoreTitle) + '</div><p class="editor-hint">' + escapeHTML(Tc.pay.restoreBody) + '</p><div class="restore-row"><input class="input" id="restore-tx" placeholder="' + attr(L().restoreInput) + '" autocomplete="off" spellcheck="false"><button type="button" class="btn btn-secondary btn-sm" data-action="restore-submit">' + escapeHTML(Tc.pay.restoreBtn) + '</button></div><p class="error-text hidden" id="restore-error"></p></div>' : '') +
    '</div>';
}
function unlockHTML() {
  const Tc = T(); const lc = L();
  const tier = Tc.pay.tiers[pay.tier] || Tc.pay.tiers.keepsake;
  let inner = '';
  if (pay.step === 'choose' || pay.step === 'loading') {
    inner = '<div class="modal-head"><h2 class="modal-title">' + escapeHTML(Tc.pay.unlockTitle) + '</h2><p class="modal-sub">' + escapeHTML(Tc.pay.unlockBody) + '</p></div>' +
      '<div class="modal-section"><div class="modal-label">' + escapeHTML(Tc.pay.chooseTier) + '</div>' + tierCardsHTML(pay.tier) +
      '<div class="tier-detail"><ul>' + tier.features.map(f => '<li><span class="tick">' + icon('check', 11) + '</span><span>' + escapeHTML(f) + '</span></li>').join('') + '</ul></div></div>' +
      '<div class="modal-section"><div class="modal-label">' + escapeHTML(lc.paymentMethod) + '</div><div class="method-grid">' + methodCardHTML('base', pay.method === 'base') + methodCardHTML('tron', pay.method === 'tron') + '</div></div>' +
      (pay.error ? '<p class="error-text" style="margin-top:12px">' + escapeHTML(pay.error) + '</p>' : '') +
      '<div class="modal-actions"><button type="button" class="btn btn-primary btn-lg" data-action="start-payment"' + (pay.loading ? ' disabled' : '') + '>' + (pay.loading ? '<span class="spinner"></span> ' + escapeHTML(lc.preparingCheckout) : escapeHTML(Tc.pay.payNow) + ' · ' + escapeHTML(tier.price) + ' <span class="arrow">→</span>') + '</button></div>' +
      '<div class="secure-note">' + icon('lock', 13) + '<span>' + escapeHTML(Tc.pay.secure) + '</span></div>' +
      '<div class="free-strip"><p>' + escapeHTML(Tc.pay.freeNote) + '</p><button type="button" class="btn btn-secondary btn-sm" data-action="download-free">' + escapeHTML(Tc.pay.freePreview) + '</button></div>' +
      restoreHTML();
  } else if (pay.step === 'base') {
    const order = pay.order || {};
    const cfgTier = CONFIG.tiers[pay.tier] || CONFIG.tiers.keepsake;
    inner = '<div class="modal-head"><h2 class="modal-title">' + escapeHTML(Tc.pay.title) + '</h2><p class="modal-sub">' + escapeHTML(tier.name) + ' · ' + escapeHTML(tier.price) + ' · ' + escapeHTML(Tc.pay.oneTime) + '</p></div>' +
      '<div class="pay-step">' +
        '<div class="pay-panel"><div class="qr-wrap"><div class="qr-box"><img id="pay-qr" alt="QR code" width="360" height="360"></div><div class="qr-hint">' + escapeHTML(Tc.pay.scanQr) + '</div></div>' +
          '<a class="btn btn-primary btn-block" style="margin-top:14px" href="' + attr(order.url || '#') + '" target="_blank" rel="noopener">' + escapeHTML(Tc.pay.openPayment) + ' ' + icon('external', 14) + '</a>' +
          '<div class="pay-wait"><span class="spinner"></span><span id="pay-wait-text">' + escapeHTML(Tc.pay.waiting) + '</span></div>' +
          '<div style="margin-top:8px"><button type="button" class="link-btn" data-action="check-now">' + escapeHTML(Tc.pay.autoCheck) + '</button></div>' +
        '</div>' +
        '<div class="pay-panel"><h4>' + escapeHTML(Tc.pay.baseName) + '</h4><p>' + escapeHTML(Tc.pay.baseBody) + '</p>' +
          '<div class="amount-line"><span class="al-label">' + escapeHTML(lc.amountLabel) + '</span><span class="al-value">' + escapeHTML(cfgTier.usdc) + ' <small style="font-size:12px">USDC</small></span></div>' +
          '<div class="control-label" style="margin:0 0 6px"><span>' + escapeHTML(lc.sendTo) + '</span></div><div class="addr-box"><code>' + escapeHTML(CONFIG.evmAddress) + '</code><button type="button" class="copy-btn" data-action="copy" data-copy="' + attr(CONFIG.evmAddress) + '" data-toast="address">' + escapeHTML(Tc.pay.copyAddress) + '</button></div>' +
          '<div class="secure-note" style="margin-top:8px">' + icon('lock', 12) + '<span>' + escapeHTML(lc.safePay) + '</span></div>' +
          manualTxHTML('base') +
          '<div style="margin-top:12px"><button type="button" class="link-btn" data-action="pay-back">' + escapeHTML(lc.backToChoose) + '</button></div>' +
        '</div>' +
      '</div>';
  } else if (pay.step === 'tron') {
    const cfgTier = CONFIG.tiers[pay.tier] || CONFIG.tiers.keepsake;
    inner = '<div class="modal-head"><h2 class="modal-title">' + escapeHTML(Tc.pay.title) + '</h2><p class="modal-sub">' + escapeHTML(tier.name) + ' · ' + escapeHTML(tier.price) + ' · ' + escapeHTML(Tc.pay.oneTime) + '</p></div>' +
      '<div class="pay-step">' +
        '<div class="pay-panel"><div class="qr-wrap"><div class="qr-box"><img id="pay-qr" alt="QR code" width="360" height="360"></div><div class="qr-hint">' + escapeHTML(Tc.pay.scanQr) + '</div></div>' +
          '<div class="amount-line" style="margin-top:14px"><span class="al-label">' + escapeHTML(lc.amountLabel) + '</span><span class="al-value">' + escapeHTML(String(cfgTier.usdt)) + ' <small style="font-size:12px">USDT</small></span></div>' +
          '<ol class="qr-steps"><li>' + escapeHTML(lc.stepSend) + '</li><li>' + escapeHTML(lc.stepPaste) + '</li><li>' + escapeHTML(lc.stepUnlock) + '</li></ol>' +
        '</div>' +
        '<div class="pay-panel"><h4>' + escapeHTML(Tc.pay.tronName) + '</h4><p>' + escapeHTML(Tc.pay.tronBody) + '</p>' +
          '<div class="control-label" style="margin:0 0 6px"><span>' + escapeHTML(lc.sendTo) + '</span></div><div class="addr-box"><code>' + escapeHTML(CONFIG.tronAddress) + '</code><button type="button" class="copy-btn" data-action="copy" data-copy="' + attr(CONFIG.tronAddress) + '" data-toast="address">' + escapeHTML(Tc.pay.copyAddress) + '</button></div>' +
          '<div class="secure-note" style="margin-top:8px">' + icon('lock', 12) + '<span>' + escapeHTML(lc.safePay) + '</span></div>' +
          manualTxHTML('tron') +
          '<div style="margin-top:12px"><button type="button" class="link-btn" data-action="pay-back">' + escapeHTML(lc.backToChoose) + '</button></div>' +
        '</div>' +
      '</div>';
  } else if (pay.step === 'success') {
    const successTier = pay.tier || 'keepsake';
    inner = '<div class="success-hero"><div class="success-seal">' + sealSVG(state.monogram || '2026', state.seal) + '</div><h2 class="modal-title">' + escapeHTML(Tc.pay.successTitle) + '</h2><p class="modal-sub" style="margin:0 auto">' + escapeHTML(Tc.pay.successBody) + '</p></div>' +
      '<div class="modal-section"><div class="modal-label">' + escapeHTML(Tc.downloads.downloadsTitle) + '</div>' + dlGridHTML(successTier) + '<p class="editor-hint" style="margin-top:12px">' + escapeHTML(Tc.downloads.printTip) + '</p></div>' +
      '<div class="modal-actions"><button type="button" class="btn btn-primary" data-action="close-modal">' + escapeHTML(Tc.pay.back) + ' <span class="arrow">→</span></button></div>';
  }
  return '<button type="button" class="icon-btn modal-x" data-action="close-modal" aria-label="' + attr(lc.close) + '">' + icon('x', 18) + '</button><div class="modal" role="dialog" aria-modal="true" aria-label="' + attr(Tc.pay.title) + '">' + inner + '</div>';
}
function downloadsHTML() {
  const Tc = T();
  const tier = entitlement ? entitlement.tier : 'keepsake';
  return '<button type="button" class="icon-btn modal-x" data-action="close-modal" aria-label="' + attr(L().close) + '">' + icon('x', 18) + '</button><div class="modal" role="dialog" aria-modal="true" aria-label="' + attr(Tc.downloads.downloadsTitle) + '">' +
    '<div class="modal-head"><h2 class="modal-title">' + escapeHTML(Tc.downloads.downloadsTitle) + '</h2><p class="modal-sub">' + escapeHTML(Tc.downloads.downloadsBody) + '</p></div>' +
    '<div class="modal-section">' + dlGridHTML(tier) + '<p class="editor-hint" style="margin-top:12px">' + escapeHTML(Tc.downloads.printTip) + '</p></div>' +
    '<div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-modal">' + escapeHTML(Tc.pay.back) + '</button></div></div>';
}
function promptHTML() {
  const Tc = T();
  return '<button type="button" class="icon-btn modal-x" data-action="close-modal" aria-label="' + attr(L().close) + '">' + icon('x', 18) + '</button><div class="modal" role="dialog" aria-modal="true" aria-label="' + attr(Tc.prompts.aiTitle) + '">' +
    '<div class="modal-head"><h2 class="modal-title">' + escapeHTML(Tc.prompts.aiTitle) + '</h2><p class="modal-sub">' + escapeHTML(Tc.prompts.aiBody) + '</p></div>' +
    '<pre class="prompt-modal-pre">' + escapeHTML(Tc.prompts.promptText) + '</pre>' +
    '<p class="editor-hint" style="margin-top:12px">' + escapeHTML(Tc.prompts.promptNote) + '</p>' +
    '<div class="modal-actions"><button type="button" class="btn btn-primary" data-action="copy-prompt">' + icon('copy', 15) + ' ' + escapeHTML(Tc.studio.copyPrompt) + '</button><button type="button" class="btn btn-secondary" data-action="close-modal">' + escapeHTML(L().close) + '</button></div></div>';
}
function shareHTML() {
  const Tc = T(); const lc = L();
  const link = (modal && modal.link) || buildShareLink();
  const native = typeof navigator !== 'undefined' && navigator.share;
  return '<button type="button" class="icon-btn modal-x" data-action="close-modal" aria-label="' + attr(lc.close) + '">' + icon('x', 18) + '</button><div class="modal modal-share" role="dialog" aria-modal="true" aria-label="' + attr(Tc.studio.shareTitle) + '">' +
    '<div class="modal-head"><h2 class="modal-title">' + escapeHTML(Tc.studio.shareTitle) + '</h2><p class="modal-sub">' + escapeHTML(Tc.studio.shareBody) + '</p></div>' +
    '<div class="share-link-box"><input class="input" id="share-url" readonly value="' + attr(link) + '" aria-label="Share link"><button type="button" class="btn btn-primary btn-sm" data-action="copy-share">' + icon('copy', 14) + ' ' + escapeHTML(Tc.studio.shareCopy) + '</button></div>' +
    '<div class="modal-actions" style="margin-top:14px"><a class="btn btn-secondary" href="' + attr(link) + '" target="_blank" rel="noopener">' + escapeHTML(Tc.studio.shareOpen) + ' ' + icon('external', 14) + '</a>' + (native ? '<button type="button" class="btn btn-secondary" data-action="share-native">' + icon('share', 14) + ' ' + escapeHTML(lc.shareNative) + '</button>' : '') + '</div>' +
    '<div class="share-quick"><span class="share-quick-label">' + (state.lang === 'en' ? 'Share via' : '分享到') + '</span>' +
    '<a class="share-chip" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(Tc.read.sealedFor + ' ' + link) + '">WhatsApp</a>' +
    '<a class="share-chip" target="_blank" rel="noopener" href="https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent(Tc.read.sealedFor) + '">Telegram</a>' +
    '<a class="share-chip" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=' + encodeURIComponent(Tc.read.sealedFor) + '&url=' + encodeURIComponent(link) + '">X</a>' +
    '<a class="share-chip" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(link) + '&quote=' + encodeURIComponent(Tc.read.sealedFor) + '">Facebook</a>' +
    '<a class="share-chip" target="_blank" rel="noopener" href="https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(link) + '">LinkedIn</a>' +
    '<a class="share-chip" target="_blank" rel="noopener" href="https://www.reddit.com/submit?url=' + encodeURIComponent(link) + '&title=' + encodeURIComponent(Tc.read.sealedFor) + '">Reddit</a>' +
    '<a class="share-chip" href="mailto:?subject=' + encodeURIComponent(Tc.studio.shareTitle) + '&body=' + encodeURIComponent(link) + '">Email</a></div>' +
    '<div class="share-preview-mini"><span class="sp-seal">' + sealSVG(state.monogram || '2026', state.seal) + '</span><p><strong>' + escapeHTML(Tc.read.sealedFor) + '</strong><br>' + escapeHTML(lc.shareMini) + (state.photo ? '<br>' + escapeHTML(Tc.studio.photoNote) : '') + '</p></div>' +
    '<p class="editor-hint" style="margin-top:12px">' + escapeHTML(Tc.studio.shareNote) + '</p></div>';
}
function renderModal() {
  const root = $('#overlay-root'); if (!root) return;
  if (!modal) { root.innerHTML = ''; document.body.classList.remove('modal-open'); return; }
  let inner = '';
  if (modal.type === 'unlock') inner = unlockHTML();
  else if (modal.type === 'downloads') inner = downloadsHTML();
  else if (modal.type === 'prompt') inner = promptHTML();
  else if (modal.type === 'share') inner = shareHTML();
  root.innerHTML = '<div class="overlay" data-action="overlay">' + inner + '</div>';
  document.body.classList.add('modal-open');
  attachModalFocus();
  hydrateModal();
}
async function hydrateModal() {
  if (!modal) return;
  if (modal.type === 'unlock') {
    if (pay.step === 'base' && pay.order) {
      makeQr(pay.order.url).then(src => { const img = $('#pay-qr'); if (img) img.src = src; }).catch(() => {});
      startPolling();
    } else if (pay.step === 'tron') {
      stopPolling();
      makeQr(CONFIG.tronAddress).then(src => { const img = $('#pay-qr'); if (img) img.src = src; }).catch(() => {});
    } else {
      stopPolling();
    }
  } else {
    stopPolling();
  }
}
function toggleMobileMenu() {
  const m = $('#mobile-menu'); if (!m) return;
  const open = !m.classList.contains('open');
  m.classList.toggle('open', open);
  const b = $('.nav-burger'); if (b) b.setAttribute('aria-expanded', String(open));
}
function closeMobileMenu() { const m = $('#mobile-menu'); if (m) m.classList.remove('open'); const b = $('.nav-burger'); if (b) b.setAttribute('aria-expanded', 'false'); }
function trackEvent(name, props) {
  if (window.__sealedTrack) { try { window.__sealedTrack(name, props || {}); } catch (e) {} }
}

/* --------------------------------------------------------------------------
   Events
   -------------------------------------------------------------------------- */
function handleClick(e) {
  const actionEl = e.target.closest('[data-action]');
  if (!actionEl) {
    const m = $('#mobile-menu');
    if (m && m.classList.contains('open') && !e.target.closest('.nav-actions')) closeMobileMenu();
    return;
  }
  const action = actionEl.dataset.action;
  if (action === 'overlay') { if (e.target === actionEl) closeModal(); return; }
  if (action === 'close-menu') { closeMobileMenu(); return; }
  if (action === 'close-modal') { e.preventDefault(); closeModal(); return; }
  if (action === 'set-lang') { e.preventDefault(); setLang(actionEl.dataset.lang); return; }
  if (action === 'toggle-menu') { e.preventDefault(); toggleMobileMenu(); return; }
  if (action === 'try-theme') { e.preventDefault(); chooseThemeFromHome(actionEl.dataset.theme); return; }
  if (action === 'choose-tier') { e.preventDefault(); chooseTierFromHome(actionEl.dataset.tier); return; }
  if (action === 'open-prompt') { e.preventDefault(); openPrompt(); return; }
  if (action === 'copy-prompt') { e.preventDefault(); copyText(T().prompts.promptText, T().studio.copied); return; }
  if (action === 'copy') {
    e.preventDefault();
    const val = actionEl.dataset.copy || '';
    const key = actionEl.dataset.toast || '';
    const msg = key === 'address' ? L().addressCopied : (key === 'share' ? T().studio.shareCopied : L().copied);
    copyText(val, msg);
    return;
  }
  if (action === 'set-tab') { applyTab(actionEl.dataset.tab); return; }
  if (action === 'set-theme') { applyTheme(actionEl.dataset.theme); return; }
  if (action === 'set-seal') { applySeal(actionEl.dataset.seal); return; }
  if (action === 'set-size') { applySize(actionEl.dataset.size); return; }
  if (action === 'set-mstep') { setMobileStep(actionEl.dataset.step); return; }
  if (action === 'bottom-primary') {
    if (state.mobileStep !== 'preview') setMobileStep('preview');
    else if (entitlement) openDownloads(); else openUnlock();
    return;
  }
  if (action === 'use-sample') { useSampleText(); return; }
  if (action === 'clear-letter') { clearLetterText(); return; }
  if (action === 'compose') { composeGuided(); return; }
  if (action === 'pick-photo') { const inp = $('#photo-input'); if (inp) inp.click(); return; }
  if (action === 'remove-photo') { state.photo = null; saveDraft(); refreshDesign(); schedulePreview(); return; }
  if (action === 'open-share') { e.preventDefault(); openShare(); return; }
  if (action === 'open-unlock') { e.preventDefault(); openUnlock(); return; }
  if (action === 'open-downloads') { e.preventDefault(); openDownloads(); return; }
  if (action === 'select-tier') { if (TIER_RANK[actionEl.dataset.tier]) { pay.tier = actionEl.dataset.tier; pay.error = ''; renderModal(); } return; }
  if (action === 'select-method') { if (actionEl.dataset.method === 'base' || actionEl.dataset.method === 'tron') { pay.method = actionEl.dataset.method; pay.error = ''; trackEvent('pay_chain_' + pay.method); renderModal(); } return; }
  if (action === 'start-payment') { startPayment(); return; }
  if (action === 'pay-back') { pay.step = 'choose'; pay.error = ''; stopPolling(); renderModal(); return; }
  if (action === 'check-now') { pollOnce(true); return; }
  if (action === 'verify-manual') { verifyManual(); return; }
  if (action === 'restore-toggle') { pay.restoreOpen = !pay.restoreOpen; renderModal(); return; }
  if (action === 'restore-submit') { restoreSubmit(); return; }
  if (action === 'download') { const k = actionEl.dataset.key; if (k === 'pdf' || k === 'bundle' || k === 'envelope' || k === 'card2027' || k === 'patronPage') trackEvent('download_pdf'); else if (k === 'png' || k === 'shareCard' || k === 'storyCard') trackEvent('download_png'); handleDownload(k, actionEl); return; }
  if (action === 'download-free') { downloadFreePreview(); return; }
  if (action === 'copy-share') {
    e.preventDefault();
    const inp = $('#share-url');
    const val = inp ? inp.value : (modal && modal.link) || '';
    copyText(val, T().studio.shareCopied);
    return;
  }
  if (action === 'share-native') {
    e.preventDefault();
    const link = (modal && modal.link) || buildShareLink();
    if (navigator.share) {
      navigator.share({ title: document.title, text: T().studio.shareBody, url: link }).catch(() => {});
    }
    return;
  }
  if (action === 'reveal') { e.preventDefault(); revealRead(); return; }
  if (action === 'read-write') { trackEvent('read_cta_click'); return; }
  if (action === 'go-studio-fresh') { e.preventDefault(); trackEvent('read_cta_click'); freshStudio(); return; }
  if (action === 'scroll-top') { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  if (action === 'renew') { e.preventDefault(); closeModal(); freshStudio(); return; }
}
function handleInput(e) {
  const el = e.target.closest('[data-model]');
  if (!el) return;
  const m = el.dataset.model;
  if (m === 'text') {
    state.text = el.value;
    if (state.sampleLang && state.text !== sampleFor(state.sampleLang)) state.sampleLang = null;
    updateCharCount(); schedulePreview(); saveDraft();
  } else if (m === 'monogram') {
    state.monogram = el.value.slice(0, 3);
    if (el.value !== state.monogram) el.value = state.monogram;
    schedulePreview(); saveDraft();
  } else if (m === 'date') {
    state.date = /^\d{4}-\d{2}-\d{2}$/.test(el.value) ? el.value : defaultDateIso();
    schedulePreview(); saveDraft();
  } else if (m === 'guided-name') {
    state.guided.name = el.value; saveDraft();
  } else if (m.startsWith('answer-')) {
    const i = Number(m.slice(7));
    if (i >= 0 && i < 7) { state.guided.answers[i] = el.value; saveDraft(); }
  }
}
function handleChange(e) {
  if (e.target && e.target.id === 'photo-input') {
    const f = e.target.files && e.target.files[0];
    if (f) handlePhoto(f);
    e.target.value = '';
  }
}
function handleKeydown(e) {
  if (e.key === 'Escape') {
    if (modal) { closeModal(); return; }
    const m = $('#mobile-menu');
    if (m && m.classList.contains('open')) closeMobileMenu();
    return;
  }
  if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.classList && e.target.classList.contains('env')) {
    e.preventDefault(); revealRead();
  }
}
function handleScroll() {
  const n = $('#site-nav');
  if (n) n.classList.toggle('scrolled', window.scrollY > 12);
}
let resizeTimer = null;
function handleResize() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { fitCurrentView(); }, 140);
}
function handleRoute() {
  const next = parseRoute();
  const prev = currentView;
  route = next;
  if (next.name === 'home' && next.anchor && prev === 'home') { scrollToId(next.anchor); return; }
  if (modal) closeModal();
  closeMobileMenu();
  if (next.name === 'read') {
    const q = next.q || new URLSearchParams();
    if (q.get('sample') === '1') {
      const sl = q.get('lang');
      if (sl && COPY[sl] && state.lang !== sl) {
        if (state.sampleLang && state.text === sampleFor(state.lang)) { state.text = sampleFor(sl); state.sampleLang = sl; }
        state.lang = sl;
        try { localStorage.setItem(LANG_KEY, sl); } catch (e) {}
      }
    }
  }
  if (next.name === 'home') {
    renderHome();
    if (next.anchor) requestAnimationFrame(() => scrollToId(next.anchor)); else window.scrollTo(0, 0);
  } else if (next.name === 'studio') {
    renderStudio();
    window.scrollTo(0, 0);
  } else if (next.name === 'read') {
    renderRead();
    window.scrollTo(0, 0);
  } else if (next.name === 'mission') {
    renderMission();
    window.scrollTo(0, 0);
  }
  handleScroll();
  trackEvent('page_view', { route: next.name });
}
function bindEvents() {
  document.addEventListener('click', handleClick);
  document.addEventListener('input', handleInput);
  document.addEventListener('change', handleChange);
  document.addEventListener('keydown', handleKeydown);
  window.addEventListener('hashchange', handleRoute);
  window.addEventListener('scroll', handleScroll, { passive: true });
  window.addEventListener('resize', handleResize);
}
async function init() {
  try {
    const qlang = new URLSearchParams(location.search).get('lang');
    if (qlang && COPY[qlang] && state.lang !== qlang) {
      if (state.sampleLang && state.text === sampleFor(state.lang)) { state.text = sampleFor(qlang); state.sampleLang = qlang; }
      state.lang = qlang;
      try { localStorage.setItem(LANG_KEY, qlang); } catch (e) {}
    }
  } catch (e) {}
  bindEvents();
  try { await document.fonts.ready; } catch (e) {}
  handleRoute();
  // Local-only test hooks (never enabled on the deployed host).
  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.protocol === 'file:') {
    window.__sealedTest = {
      state: () => state,
      entitlement: () => entitlement,
      grant: (tier) => {
        grantEntitlement(TIER_RANK[tier] ? tier : 'keepsake', { method: 'test' });
        if (modal && modal.type === 'unlock') { pay.tier = tier; pay.step = 'success'; pay.success = { tier }; renderModal(); }
        updateStudioStatus();
        return tier;
      },
      reset: () => { try { localStorage.clear(); } catch (e) {} location.reload(); },
      setText: (text) => { state.text = text; const ta = $('#letter-text'); if (ta) ta.value = text; updateCharCount(); renderPreview(); },
      openUnlock, openDownloads, openShare, openPrompt, closeModal, buildShareLink
    };
  }
}
init();
