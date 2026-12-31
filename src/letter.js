// Letter rendering, pagination, and wax seal generation for Sealed 2026.
import { CONFIG } from './config.js';

export const THEMES = {
  linen: { paper: '#f7efdf', ink: '#2a211a', muted: '#7c6b58', accent: '#8a2f2f', gold: '#ad884c', seal: 'burgundy', dark: false },
  midnight: { paper: '#0f1a2a', ink: '#f1e5cf', muted: '#b8ac98', accent: '#d0a760', gold: '#d0a760', seal: 'gold', dark: true },
  sage: { paper: '#e8ebdf', ink: '#24322a', muted: '#5c6d60', accent: '#48624f', gold: '#9a8752', seal: 'forest', dark: false },
  blush: { paper: '#f7e8e2', ink: '#3a2828', muted: '#7d5f5d', accent: '#a4565e', gold: '#c29a78', seal: 'burgundy', dark: false },
  postcard: { paper: '#efe3cc', ink: '#2c251e', muted: '#6e604e', accent: '#b24a32', gold: '#9f7a44', seal: 'burgundy', dark: false }
};

export const SEALS = {
  burgundy: { light: '#b24650', base: '#7b1f2a', dark: '#420d14', text: '#f5d9c8' },
  forest: { light: '#4c7a5c', base: '#254b36', dark: '#0d2417', text: '#efe5c9' },
  gold: { light: '#e8cb8c', base: '#b9914f', dark: '#6f5224', text: '#3a2a12' },
  ink: { light: '#5a5650', base: '#252321', dark: '#090807', text: '#eee8dc' }
};

const MONTHS_EN = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const MONTHS_ZH = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];

export function escapeHTML(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

export function formatDate(iso, lang) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date();
  if (lang === 'en') return MONTHS_EN[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear();
  if (lang === 'zh-Hans') return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
}

export function defaultDateIso() { return '2026-12-31'; }

export function deriveQuote(text, fallback) {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return fallback || '';
  const body = cleaned.replace(/^(dear|to|亲爱的|致)\s*[^,，:：\n]{0,40}[,，:：]?\s*/i, '');
  const sentences = body.match(/[^.!?。！？…]+[.!?。！？…]+["”’」』]?/g) || [body];
  const pick = sentences.map(s => s.trim()).find(s => s.length >= 24 && s.length <= 150) || sentences[0] || body;
  return pick.trim().replace(/^["“]|["”]$/g, '');
}

let sealUid = 0;

export function sealSVG(monogram, sealKey, opts = {}) {
  const uid = 's' + (++sealUid);
  const c = SEALS[sealKey] || SEALS.burgundy;
  let text = String(monogram || '2026').trim() || '2026';
  if (text !== '2026') text = text.slice(0, 3) || '2026';
  const ringText = opts.ringText || 'SEALED · 2026 · SEALED · 2026 · ';
  const isCJK = /[\u3400-\u9fff]/.test(text);
  const fs = text.length >= 4 ? 21 : text.length === 3 ? 25 : text.length === 2 ? 31 : 38;
  const font = isCJK ? "'Songti SC','Noto Serif CJK SC',serif" : "'Cormorant Garamond','Times New Roman',serif";
  // A gently irregular wax blob: 28 points around a circle with varied radii.
  const N = 28, cx = 60, cy = 60;
  const pts = [];
  for (let i = 0; i < N; i++) {
    const a = (Math.PI * 2 * i) / N;
    const wob = [0, 1.7, 0.6, 2.2, 0.4, 1.4, 0.2, 1.8, 0.7, 2.0, 0.5, 1.5, 0.9, 2.3, 0.3, 1.6, 0.6, 1.9, 0.8, 1.2, 0.5, 2.1, 0.4, 1.3, 0.9, 1.8, 0.2, 1.5][i] || 0;
    const r = 52 + wob;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  let d = 'M' + pts[0][0].toFixed(2) + ',' + pts[0][1].toFixed(2);
  for (let i = 1; i < N; i++) {
    const p0 = pts[(i - 1 + N) % N], p1 = pts[i], p2 = pts[(i + 1) % N];
    const mx = (p1[0] + p2[0]) / 2, my = (p1[1] + p2[1]) / 2;
    d += ' Q' + p1[0].toFixed(2) + ',' + p1[1].toFixed(2) + ' ' + mx.toFixed(2) + ',' + my.toFixed(2);
  }
  d += ' Z';
  return `<svg class="wax-seal-svg" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Sealed wax stamp">
    <defs>
      <radialGradient id="${uid}-base" cx="34%" cy="28%" r="82%">
        <stop offset="0%" stop-color="${c.light}"/>
        <stop offset="46%" stop-color="${c.base}"/>
        <stop offset="100%" stop-color="${c.dark}"/>
      </radialGradient>
      <radialGradient id="${uid}-edge" cx="50%" cy="50%" r="55%">
        <stop offset="68%" stop-color="${c.dark}" stop-opacity="0"/>
        <stop offset="100%" stop-color="${c.dark}" stop-opacity=".72"/>
      </radialGradient>
      <linearGradient id="${uid}-shine" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ffffff" stop-opacity=".38"/>
        <stop offset="42%" stop-color="#ffffff" stop-opacity="0"/>
      </linearGradient>
      <filter id="${uid}-soft" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="1.1"/>
      </filter>
      <path id="${uid}-ring" d="M 17,60 A 43,43 0 1,1 103,60 A 43,43 0 1,1 17,60" fill="none"/>
    </defs>
    <path d="${d}" fill="${c.dark}" opacity=".35" transform="translate(1.4 2.2)"/>
    <path d="${d}" fill="url(#${uid}-base)"/>
    <path d="${d}" fill="url(#${uid}-edge)"/>
    <path d="${d}" fill="none" stroke="${c.light}" stroke-opacity=".32" stroke-width=".8" transform="translate(-0.8 -0.9)"/>
    <circle cx="60" cy="60" r="43.5" fill="none" stroke="${c.light}" stroke-opacity=".55" stroke-width="1.1"/>
    <circle cx="60" cy="60" r="38.2" fill="none" stroke="${c.dark}" stroke-opacity=".55" stroke-width=".8"/>
    <text font-family="'Inter','Helvetica Neue',sans-serif" font-size="6.6" font-weight="600" letter-spacing="1.9" fill="${c.text}" opacity=".92">
      <textPath href="#${uid}-ring" startOffset="0%">${escapeHTML(ringText)}</textPath>
    </text>
    <text x="60" y="${isCJK ? 67 : 69}" text-anchor="middle" font-family="${font}" font-size="${fs}" font-weight="600" fill="${c.text}" style="letter-spacing:.5px">${escapeHTML(text)}</text>
    <text x="60" y="83" text-anchor="middle" font-family="'Inter',sans-serif" font-size="5.2" font-weight="600" letter-spacing="1.6" fill="${c.text}" opacity=".72">MMXXVI</text>
    <path d="M 22,48 A 44,44 0 0 1 72,15" fill="none" stroke="url(#${uid}-shine)" stroke-width="5" stroke-linecap="round" opacity=".8" filter="url(#${uid}-soft)"/>
    <ellipse cx="38" cy="32" rx="14" ry="7" fill="#fff" opacity=".10" transform="rotate(-28 38 32)"/>
  </svg>`;
}

function normalizeText(text) {
  return String(text || '').replace(/\r\n/g, '\n').replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').trim();
}

function splitBlocks(text) {
  return normalizeText(text).split(/\n\s*\n+/).map(b => b.trim()).filter(Boolean);
}

function splitSentences(block) {
  // Split at sentence punctuation, keeping the punctuation and closing quotes.
  const out = [];
  let cur = '';
  const enders = new Set(['.', '!', '?', '。', '！', '？', '…']);
  const closers = new Set(['"', '”', '’', '»', ')', '）', ']', '】', '」', '』']);
  for (let i = 0; i < block.length; i++) {
    const ch = block[i];
    cur += ch;
    if (enders.has(ch)) {
      let j = i + 1;
      while (j < block.length && (enders.has(block[j]) || closers.has(block[j]))) { cur += block[j]; j++; }
      if (j >= block.length || /\s/.test(block[j])) {
        out.push(cur.trim());
        cur = '';
        i = j - 1;
        while (i + 1 < block.length && /\s/.test(block[i + 1])) i++;
      }
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out.length ? out : [block];
}

function isCJK(ch) { return /[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(ch || ''); }
function joinSpace(a, b) {
  if (!a || !b) return '';
  const ac = a[a.length - 1], bc = b[0];
  if (isCJK(ac) || isCJK(bc) || /[，。！？；：、」』）】]/.test(ac) || /[，。！？；：、」』）】]/.test(bc)) return '';
  return ' ';
}

function fragmentHTML(text) {
  return escapeHTML(text).replace(/\n/g, '<br>');
}

function wordize(segment) {
  // Units that should stay together when splitting a very long sentence.
  const units = [];
  let cur = '';
  for (const ch of segment) {
    if (isCJK(ch)) {
      if (cur) { units.push(cur); cur = ''; }
      units.push(ch);
    } else if (/\s/.test(ch)) {
      if (cur) { units.push(cur); cur = ''; }
      units.push(' ');
    } else {
      cur += ch;
    }
  }
  if (cur) units.push(cur);
  // Merge spaces with following unit for cleaner splits.
  const merged = [];
  for (const u of units) {
    if (u === ' ' && merged.length) merged[merged.length - 1] += ' ';
    else merged.push(u);
  }
  return merged;
}

function createPage({ theme, seal, monogram, dateText, lang, photo, showSeal, wordmark, siteHost }) {
  const page = document.createElement('article');
  page.className = 'page';
  page.dataset.theme = theme;
  page.setAttribute('lang', lang);
  const mark = lang === 'en' ? 'SEALED' : '封存';
  page.innerHTML = `
    <span class="page-grain" aria-hidden="true"></span><span class="page-border" aria-hidden="true"></span>
    <header class="page-head">
      <div class="page-mark"><span class="page-mark-dot"></span>${mark} <span class="page-mark-year">· 2026</span></div>
      <div class="page-date">${escapeHTML(dateText)}</div>
    </header>
    <div class="page-rule"><span></span></div>
    ${photo ? '<figure class="page-photo"><img alt="" src="' + photo + '"><span class="tape tape-a"></span><span class="tape tape-b"></span></figure>' : ''}
    <div class="page-body"></div>
    <footer class="page-foot">
      <span class="page-site">${escapeHTML(siteHost || 'sealed2026.deed.page')}</span>
      <span class="page-num"></span>
    </footer>
    ${showSeal ? '<div class="page-seal" aria-hidden="true">' + sealSVG(monogram, seal) + '</div>' : ''}
  `;
  return page;
}

/**
 * Build letter pages into a mount element. Uses an offscreen natural-size stage for robust measurement,
 * then moves pages into the mount and applies responsive fitting.
 */
export function renderLetter(mount, state, ctx) {
  const { lang = 'en', copy, emptyText = '', maxHeight = null } = ctx || {};
  const theme = THEMES[state.theme] ? state.theme : 'linen';
  const seal = SEALS[state.seal] ? state.seal : (THEMES[theme].seal || 'burgundy');
  const dateText = formatDate(state.date, lang);
  const text = normalizeText(state.text);
  const blocks = splitBlocks(text);
  const size = ['small', 'medium', 'large'].includes(state.fontSize) ? state.fontSize : 'medium';

  const stage = document.createElement('div');
  stage.className = 'letter-stage';
  stage.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;z-index:-1;visibility:hidden;pointer-events:none;';
  const wrap = document.createElement('div');
  wrap.className = 'letter-pages';
  wrap.dataset.theme = theme;
  wrap.dataset.size = size;
  wrap.dataset.lang = lang;
  stage.appendChild(wrap);
  document.body.appendChild(stage);

  const pages = [];
  let currentPage = null, currentBody = null;

  function newPage() {
    const first = pages.length === 0;
    const page = createPage({
      theme, seal, monogram: state.monogram, dateText, lang,
      photo: first && state.photo ? state.photo : null,
      showSeal: false, siteHost: CONFIG.siteHost
    });
    wrap.appendChild(page);
    pages.push(page);
    currentPage = page;
    currentBody = page.querySelector('.page-body');
    return page;
  }

  function fits() {
    return currentBody.scrollHeight <= currentBody.clientHeight + 1;
  }

  function appendParagraph(text, cls) {
    const p = document.createElement('p');
    if (cls) p.className = cls;
    p.innerHTML = fragmentHTML(text);
    currentBody.appendChild(p);
    return p;
  }

  newPage();
  if (!blocks.length) {
    const p = document.createElement('p');
    p.className = 'empty-note';
    p.textContent = emptyText || '';
    currentBody.appendChild(p);
  } else {
    for (let bi = 0; bi < blocks.length; bi++) {
      const block = blocks[bi];
      // Try the whole block as one paragraph on the current page.
      const hasContent = currentBody.children.length > 0;
      const p = appendParagraph(block, hasContent ? '' : 'first');
      if (fits()) continue;
      if (p) p.remove();
      // If the page already had content, start a new page for the block before splitting it.
      if (hasContent) newPage();
      const segments = splitSentences(block);
      let firstSeg = true;
      for (const seg of segments) {
        let targetP = currentBody.lastElementChild;
        let isNewP = !targetP || (targetP.classList.contains('empty-note'));
        if (isNewP) {
          targetP = document.createElement('p');
          targetP.className = (bi === 0 && firstSeg && currentBody === pages[0].querySelector('.page-body')) ? 'first' : 'cont';
          targetP.dataset.joined = '';
          currentBody.appendChild(targetP);
        }
        const prevHTML = targetP.innerHTML;
        if (prevHTML) {
          const prevText = targetP.textContent || '';
          targetP.innerHTML = prevHTML + escapeHTML(joinSpace(prevText, seg)) + fragmentHTML(seg);
        } else {
          targetP.innerHTML = fragmentHTML(seg);
        }
        if (fits()) { firstSeg = false; continue; }
        // Undo; move segment to a new page.
        targetP.innerHTML = prevHTML;
        if (!prevHTML) targetP.remove();
        newPage();
        targetP = document.createElement('p');
        targetP.className = 'cont';
        currentBody.appendChild(targetP);
        targetP.innerHTML = fragmentHTML(seg);
        if (fits()) { firstSeg = false; continue; }
        // A single segment is too long for a page: break it into words/characters.
        targetP.innerHTML = '';
        const units = wordize(seg);
        let firstUnit = true;
        for (const u of units) {
          const prev = targetP.innerHTML;
          if (prev) {
            const prevText = targetP.textContent || '';
            targetP.innerHTML = prev + escapeHTML(joinSpace(prevText, u)) + fragmentHTML(u);
          } else {
            targetP.innerHTML = fragmentHTML(u);
          }
          if (fits()) { firstUnit = false; continue; }
          targetP.innerHTML = prev;
          if (!prev) targetP.remove();
          newPage();
          targetP = document.createElement('p');
          targetP.className = 'cont';
          currentBody.appendChild(targetP);
          targetP.innerHTML = fragmentHTML(u);
          firstUnit = false;
        }
        firstSeg = false;
      }
    }
  }

  // Decorate pages: page numbers and seal on the last page.
  const total = pages.length;
  pages.forEach((page, i) => {
    page.querySelector('.page-num').textContent = String(i + 1).padStart(2, '0') + ' / ' + String(total).padStart(2, '0');
    if (i === total - 1) {
      const sealEl = document.createElement('div');
      sealEl.className = 'page-seal';
      sealEl.setAttribute('aria-hidden', 'true');
      sealEl.innerHTML = sealSVG(state.monogram, seal);
      page.appendChild(sealEl);
    }
  });

  // Move to target mount.
  mount.replaceChildren(wrap);
  stage.remove();
  wrap.style.width = '794px';
  fitLetter(mount, { maxHeight });
  return { pages: Array.from(wrap.querySelectorAll('.page')), count: total };
}

export function fitLetter(mount, opts = {}) {
  const wrap = mount.querySelector('.letter-pages');
  if (!wrap) return;
  const availW = Math.max(200, mount.clientWidth || 794);
  let scale = Math.min(1, availW / 794);
  if (opts.maxHeight && wrap.querySelectorAll('.page').length <= 1) {
    const naturalH = wrap.offsetHeight || 1123;
    scale = Math.min(scale, opts.maxHeight / naturalH);
  }
  wrap.style.transform = 'scale(' + scale + ')';
  wrap.style.transformOrigin = 'top left';
  wrap.style.position = 'absolute';
  wrap.style.left = '0';
  wrap.style.top = '0';
  const h = Math.ceil(wrap.offsetHeight * scale);
  mount.style.height = h + 'px';
  mount.dataset.scale = scale.toFixed(4);
}

export function fitAllLetters(root = document) {
  root.querySelectorAll('.letter-mount').forEach(m => {
    const maxH = m.dataset.maxHeight ? Number(m.dataset.maxHeight) : null;
    fitLetter(m, { maxHeight: maxH });
  });
}
