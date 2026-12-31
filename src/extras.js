// Printable extras and social share cards for Sealed 2026.
import { CONFIG } from './config.js';
import { escapeHTML, sealSVG, deriveQuote, formatDate } from './letter.js';

export const EXTRA = {
  en: {
    cardKicker: 'The page after this one',
    cardTitle: 'A page for what comes next.',
    cardSub: 'Print it, leave it somewhere you will see it, and fill it in by hand.',
    cardPrompts: ['In 2027, I want to…', 'I will leave behind…', 'I will keep…', 'One word for the year…'],
    envKicker: 'For the letter',
    envTitle: 'An envelope for 2027.',
    envSub: 'A C6 envelope you can print, cut, fold and seal at home.',
    envNote: 'Print on A4 at 100%. Cut along the solid lines, fold along the dashed lines, tuck your letter inside (folded to A6), and close with a wax seal or a piece of tape.',
    envStamp: 'STAMP', envTo: 'TO', envFrom: 'FROM', envSeal: 'SEAL', envFront: 'A LETTER FROM 2026',
    patronKicker: 'Founding Patron',
    patronTitle: 'This edition exists because you said yes.',
    patronBody: ['Sealed 2026 was built in a single night, without a bank account, an audience, or a marketing budget. It exists because a small number of people decided the year was worth keeping — and decided to keep the free edition free for everyone else.', 'Thank you for reading to the end. May 2027 be kinder than you expect.'],
    patronSignature: 'With gratitude,',
    patronNote: 'Founding Patron · Sealed 2026',
    shareKicker: 'A letter to 2026',
    shareCta: 'Make yours at',
    madeWith: 'Sealed 2026',
    shareSide: 'A year worth keeping',
  },
  'zh-Hans': {
    cardKicker: '下一页',
    cardTitle: '写给接下来的一年。',
    cardSub: '打印出来，放在你会看见的地方，亲手填上。',
    cardPrompts: ['2027 年，我想……', '我要放下……', '我要留下……', '用一个词形容这一年……'],
    envKicker: '装信用的',
    envTitle: '一只给 2027 的信封。',
    envSub: '这是一个可以在家打印、裁剪、折叠、封口的 C6 信封。',
    envNote: '以 A4、100% 比例打印。沿实线裁剪，沿虚线折叠，把信折成 A6 大小放进去，再用火漆或胶带封口。',
    envStamp: '邮票', envTo: '收件人', envFrom: '寄件人', envSeal: '封口', envFront: '一封来自 2026 的信',
    patronKicker: '创始赞助人',
    patronTitle: '因为你说“好”，这一版才存在。',
    patronBody: ['Sealed 2026 是在一个晚上做出来的：没有银行账户、没有粉丝、没有推广预算。它存在，是因为有几个人觉得这一年值得留下，也让免费版能继续免费下去。', '谢谢你读到最后。愿 2027 比你以为的更温柔。'],
    patronSignature: '谢谢你，',
    patronNote: '创始赞助人 · Sealed 2026',
    shareKicker: '写给 2026 的一封信',
    shareCta: '写下你的那一封',
    madeWith: 'Sealed 2026',
    shareSide: '值得留下的一年',
  },
  'zh-Hant': {
    cardKicker: '下一頁',
    cardTitle: '寫給接下來的一年。',
    cardSub: '列印出來，放在你會看見的地方，親手填上。',
    cardPrompts: ['2027 年，我想……', '我要放下……', '我要留下……', '用一個詞形容這一年……'],
    envKicker: '裝信用的',
    envTitle: '一只給 2027 的信封。',
    envSub: '這是一個可以在家列印、裁剪、摺疊、封口的 C6 信封。',
    envNote: '以 A4、100% 比例列印。沿實線裁剪，沿虛線摺疊，把信摺成 A6 大小放進去，再用火漆或膠帶封口。',
    envStamp: '郵票', envTo: '收件人', envFrom: '寄件人', envSeal: '封口', envFront: '一封來自 2026 的信',
    patronKicker: '創始贊助人',
    patronTitle: '因為你說「好」，這一版才存在。',
    patronBody: ['Sealed 2026 是在一個晚上做出來的：沒有銀行帳戶、沒有粉絲、沒有推廣預算。它存在，是因為有幾個人覺得這一年值得留下，也讓免費版能繼續免費下去。', '謝謝你讀到最後。願 2027 比你想像的更溫柔。'],
    patronSignature: '謝謝你，',
    patronNote: '創始贊助人 · Sealed 2026',
    shareKicker: '寫給 2026 的一封信',
    shareCta: '寫下你的那一封',
    madeWith: 'Sealed 2026',
    shareSide: '值得留下的一年',
  }
};

export function extraCopy(lang) { return EXTRA[lang] || EXTRA.en; }

function pageShell({ lang, theme = 'linen', seal, monogram, extraClass = '', body = '', showSeal = false, date = '2026-12-31' }) {
  const mark = lang === 'en' ? 'SEALED' : '封存';
  const dateText = formatDate(date, lang);
  return `<article class="page extra-page ${extraClass}" data-theme="${theme}" lang="${lang}">
    <span class="page-grain" aria-hidden="true"></span><span class="page-border" aria-hidden="true"></span>
    <header class="page-head">
      <div class="page-mark"><span class="page-mark-dot"></span>${mark} <span class="page-mark-year">· 2026</span></div>
      <div class="page-date">${escapeHTML(dateText)}</div>
    </header>
    <div class="page-rule"><span></span></div>
    ${body}
    <footer class="page-foot"><span class="page-site">${escapeHTML(CONFIG.siteHost)}</span><span>Sealed 2026</span></footer>
    ${showSeal ? '<div class="page-seal" aria-hidden="true">' + sealSVG(monogram, seal) + '</div>' : ''}
  </article>`;
}

export function card2027Element(state, lang) {
  const E = extraCopy(lang);
  const prompts = E.cardPrompts.map(p => '<div><div class="card27-prompt">' + escapeHTML(p) + '</div><div class="card27-write"></div></div>').join('');
  const body = '<div class="extra-body">' +
    '<div class="extra-kicker">' + escapeHTML(E.cardKicker) + '</div>' +
    '<h1 class="extra-title">' + escapeHTML(E.cardTitle) + '</h1>' +
    '<p class="extra-sub">' + escapeHTML(E.cardSub) + '</p>' +
    '<div class="extra-rule"></div>' +
    '<div class="card27-lines">' + prompts + '</div>' +
    '</div><div class="card27-seal" aria-hidden="true">' + sealSVG(state.monogram, state.seal) + '</div>';
  const wrap = document.createElement('div');
  wrap.innerHTML = pageShell({ lang, theme: 'linen', seal: state.seal, monogram: state.monogram, body });
  return wrap.firstElementChild;
}

export function patronElement(state, lang) {
  const E = extraCopy(lang);
  const body = '<div class="extra-body">' +
    '<div class="extra-kicker">' + escapeHTML(E.patronKicker) + '</div>' +
    '<h1 class="extra-title">' + escapeHTML(E.patronTitle) + '</h1>' +
    '<div class="extra-rule"></div>' +
    '<div class="patron-lines">' + E.patronBody.map(p => '<p style="margin:0">' + escapeHTML(p) + '</p>').join('') + '</div>' +
    '<div class="patron-sign"><div><div class="extra-sub" style="margin:0 0 6px">' + escapeHTML(E.patronSignature) + '</div><div class="patron-script">' + escapeHTML(state.monogram || 'Sealed') + '</div><div style="font-family:var(--sans);font-size:9px;letter-spacing:.16em;text-transform:uppercase;color:var(--soft);margin-top:12px">' + escapeHTML(E.patronNote) + '</div></div><div class="patron-seal" aria-hidden="true">' + sealSVG(state.monogram, state.seal) + '</div></div>' +
    '</div>';
  const wrap = document.createElement('div');
  wrap.innerHTML = pageShell({ lang, theme: 'linen', seal: state.seal, monogram: state.monogram, body });
  return wrap.firstElementChild;
}

export function envelopeElement(state, lang) {
  const E = extraCopy(lang);
  const seal = sealSVG(state.monogram, state.seal);
  // C6-ish envelope net: 552 x 830 viewBox; solid cut lines, dashed folds, a wax-seal target, stamp box and address lines.
  const svg = `<svg viewBox="0 0 552 830" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Printable envelope template">
    <defs>
      <pattern id="env-hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="10" stroke="#b24a32" stroke-width="1" opacity=".18"/>
      </pattern>
      <filter id="env-soft" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#3a2a1a" flood-opacity=".12"/></filter>
    </defs>
    <!-- paper net fill -->
    <path d="M 72 128 L 480 128 L 480 710 L 450 808 L 102 808 L 72 710 Z" fill="#fbf4e6" stroke="none"/>
    <path d="M 72 128 L 38 128 L 38 710 L 72 710 Z" fill="url(#env-hatch)"/>
    <path d="M 480 128 L 514 128 L 514 710 L 480 710 Z" fill="url(#env-hatch)"/>
    <path d="M 72 128 L 92 0 L 460 0 L 480 128 Z" fill="url(#env-hatch)"/>
    <path d="M 72 710 L 102 808 L 450 808 L 480 710 Z" fill="url(#env-hatch)"/>
    <!-- cut outline -->
    <path d="M 72 128 L 92 0 L 460 0 L 480 128 L 514 128 L 514 710 L 480 710 L 450 808 L 102 808 L 72 710 L 38 710 L 38 128 Z" fill="none" stroke="#3e2c1e" stroke-width="1.7" stroke-linejoin="round"/>
    <!-- fold lines -->
    <g fill="none" stroke="#8b7254" stroke-width="1.1" stroke-dasharray="6 5" opacity=".9">
      <line x1="72" y1="128" x2="480" y2="128"/>
      <line x1="72" y1="710" x2="480" y2="710"/>
      <line x1="72" y1="128" x2="72" y2="710"/>
      <line x1="480" y1="128" x2="480" y2="710"/>
      <line x1="38" y1="128" x2="38" y2="710"/>
      <line x1="514" y1="128" x2="514" y2="710"/>
    </g>
    <!-- top flap: seal spot + label -->
    <g transform="translate(276 92)">
      <circle r="42" fill="none" stroke="#a9834f" stroke-width="1" stroke-dasharray="3 4" opacity=".8"/>
      <circle r="34" fill="#7b1f2a" opacity=".08"/>
      <text y="-48" text-anchor="middle" font-family="Inter, sans-serif" font-size="7.5" font-weight="700" letter-spacing="2.2" fill="#8b7254">${escapeHTML(E.envSeal)}</text>
    </g>
    <!-- front panel frame -->
    <rect x="88" y="146" width="376" height="546" fill="none" stroke="#a9834f" stroke-width=".8" opacity=".55"/>
    <rect x="94" y="152" width="364" height="534" fill="none" stroke="#a9834f" stroke-width=".5" opacity=".35"/>
    <!-- stamp box -->
    <g transform="translate(360 170)">
      <rect width="76" height="90" fill="#f6ecda" stroke="#8b7254" stroke-width="1" stroke-dasharray="4 3"/>
      <rect x="5" y="5" width="66" height="80" fill="none" stroke="#b24a32" stroke-width=".7" opacity=".6"/>
      <text x="38" y="46" text-anchor="middle" font-family="Inter, sans-serif" font-size="7" font-weight="700" letter-spacing="1.6" fill="#8b7254">${escapeHTML(E.envStamp)}</text>
      <text x="38" y="62" text-anchor="middle" font-family="Cormorant Garamond, serif" font-size="17" font-weight="600" fill="#8a2f2f">2026</text>
    </g>
    <!-- front title -->
    <g transform="translate(110 200)">
      <text font-family="Inter, sans-serif" font-size="7" font-weight="700" letter-spacing="2.4" fill="#8b7254">${escapeHTML(E.envKicker.toUpperCase())}</text>
      <text y="38" font-family="Cormorant Garamond, serif" font-size="36" fill="#2c2118">A letter from</text>
      <text y="76" font-family="Cormorant Garamond, serif" font-size="48" font-style="italic" fill="#8a2f2f">2026.</text>
      <line x1="0" y1="98" x2="190" y2="98" stroke="#a9834f" stroke-width="1"/>
    </g>
    <!-- address lines -->
    <g transform="translate(110 548)" font-family="Inter, sans-serif" font-size="7" font-weight="700" letter-spacing="2" fill="#8b7254">
      <text>${escapeHTML(E.envTo)}</text>
      <line x1="36" y1="2" x2="300" y2="2" stroke="#8b7254" stroke-width=".8" opacity=".6"/>
      <line x1="0" y1="36" x2="300" y2="36" stroke="#8b7254" stroke-width=".8" opacity=".45"/>
      <line x1="0" y1="64" x2="300" y2="64" stroke="#8b7254" stroke-width=".8" opacity=".45"/>
      <line x1="0" y1="92" x2="300" y2="92" stroke="#8b7254" stroke-width=".8" opacity=".45"/>
      <line x1="0" y1="120" x2="220" y2="120" stroke="#8b7254" stroke-width=".8" opacity=".45"/>
    </g>
    <g transform="translate(110 694)" font-family="Inter, sans-serif" font-size="7" font-weight="700" letter-spacing="2" fill="#8b7254">
      <text>${escapeHTML(E.envFrom)}</text>
      <line x1="48" y1="2" x2="300" y2="2" stroke="#8b7254" stroke-width="1.1" opacity=".6"/>
    </g>
    <!-- bottom flap note -->
    <text x="276" y="752" text-anchor="middle" font-family="Inter, sans-serif" font-size="6.5" letter-spacing="1.4" fill="#8b7254" opacity=".8">${escapeHTML(E.envFront)}</text>
    <!-- postmark -->
    <g transform="translate(402 320) rotate(-9)" opacity=".55">
      <circle r="34" fill="none" stroke="#5d6a64" stroke-width="1.2"/>
      <circle r="26" fill="none" stroke="#5d6a64" stroke-width=".6"/>
      <text y="-2" text-anchor="middle" font-family="Inter, sans-serif" font-size="6" font-weight="700" letter-spacing="1.4" fill="#5d6a64">SEALED</text>
      <text y="9" text-anchor="middle" font-family="Cormorant Garamond, serif" font-size="13" fill="#5d6a64">2026</text>
      <path d="M 34 -8 h 66 M 40 2 h 58 M 36 12 h 62" stroke="#5d6a64" stroke-width="1"/>
    </g>
    <!-- tiny seals / marks -->
    <g transform="translate(110 480)">
      <path d="M 0 0 c 8 -8 20 -8 28 0 M 4 6 c 6 -6 14 -6 20 0" fill="none" stroke="#b24a32" stroke-width="1.2" opacity=".6"/>
    </g>
  </svg>`;
  const body = '<div class="extra-body" style="display:flex;flex-direction:column;justify-content:center"><div class="env-sheet">' +
    '<div class="env-net">' + svg + '</div>' +
    '<div class="env-note">' + escapeHTML(E.envNote) + '</div></div></div>';
  const wrap = document.createElement('div');
  wrap.innerHTML = pageShell({ lang, theme: 'linen', seal: state.seal, monogram: state.monogram, body });
  return wrap.firstElementChild;
}

export function deriveSigner(text, fallback) {
  const lines = String(text || '').split(/\n+/).map(s => s.trim()).filter(Boolean);
  if (!lines.length) return fallback;
  const closing = /^(with|love|yours|sincerely|warmly|always|best|fondly|take care|dear|致|此致|祝|爱你的|你的|——|—|-)/i;
  const dateLike = /^(\d{1,2}\s+)?(january|february|march|april|may|june|july|august|september|october|november|december)\b/i;
  const dateLikeZh = /^\d{4}\s*[年./-]\s*\d{1,2}/;
  const numeric = /^[\d\s./-]+$/;
  const candidates = lines.slice(-4).reverse();
  for (const c of candidates) {
    const cleaned = c.replace(/^[—–-]+\s*/, '').replace(/[.。!！]+$/, '').trim();
    if (!cleaned || cleaned.length > 32) continue;
    if (closing.test(c) || /[,，:]$/.test(c)) continue;
    if (dateLike.test(cleaned) || dateLikeZh.test(cleaned) || numeric.test(cleaned)) continue;
    return cleaned;
  }
  return fallback;
}

export function shareCardElement(state, lang, type = 'square') {
  const E = extraCopy(lang);
  const quote = deriveQuote(state.text, '');
  const dateText = formatDate(state.date, lang);
  const author = deriveSigner(state.text, state.monogram ? state.monogram : (lang === 'en' ? 'A letter to 2026' : '写给 2026'));
  const isZh = lang !== 'en';
  const kind = type === 'story' ? 'story-card' : 'share-card';
  const seal = sealSVG(state.monogram, state.seal);
  const qText = quote || (lang === 'en' ? 'I hope I remember how much the ordinary days were worth.' : '愿我记得，平凡的日子有多值得。');
  const longCls = qText.length > 108 ? ' long' : '';
  const photo = state.photo ? '<div class="sc-photo" style="background-image:url(' + state.photo + ')"></div>' : '';
  const el = document.createElement('div');
  el.className = kind + (state.photo ? ' has-photo' : '');
  el.lang = lang;
  el.innerHTML = `
    <div class="sc-left">
      <span class="sc-left-frame" aria-hidden="true"></span>
      <div class="sc-top">
        <div class="sc-brand"><span class="sc-seal" aria-hidden="true">${sealSVG(state.monogram, state.seal)}</span>Sealed</div>
        <div class="sc-kicker">${escapeHTML(E.shareKicker)}</div>
      </div>
      <div class="sc-body">
        <div class="sc-mark">${lang === 'en' ? 'SEALED · 2026' : '封存 · 2026'}</div>
        <div class="sc-quote ${isZh ? 'zh' : ''}${longCls}"><span class="qmark">“</span>${escapeHTML(qText)}<span class="qmark">”</span></div>
        <div class="sc-by"><span class="sc-author">${escapeHTML(author)}</span><span class="sc-date">${escapeHTML(dateText)}</span></div>
      </div>
      <div class="sc-bottom">
        <div><div class="sc-cta">${escapeHTML(E.shareCta)}</div><div class="sc-url">${escapeHTML(CONFIG.siteHost)}</div></div>
        <div class="sc-made">${escapeHTML(E.madeWith)}</div>
      </div>
      <div class="sc-seal-big" aria-hidden="true">${seal}</div>
    </div>
    <div class="sc-right">
      ${photo}
      <div class="sc-right-scrim" aria-hidden="true"></div>
      <div class="sc-side-text">${escapeHTML(E.shareSide)}</div>
      <div class="sc-year">2026</div>
    </div>
    <span class="sc-grain" aria-hidden="true"></span>
    <span class="sc-frame" aria-hidden="true"></span>`;
  return el;
}
