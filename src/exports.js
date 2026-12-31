/**
 * Sealed 2026 — client-side export engine (PDF + PNG)
 * =====================================================
 * Browser-only module. Bundled by esbuild into the Sealed 2026 app.
 *
 *   import { pageToPdf, elToPng, getCanvas, getBlob } from './exports.js';
 *   // or, when esbuild emits an IIFE entry:  window.SealedExport.pageToPdf(...)
 *
 * Public API (also exposed as window.SealedExport):
 *
 *   pageToPdf(pages, options?) -> Promise<{ blob, filename, bytes, pageCount, ... }>
 *       pages: Array/NodeList/HTMLCollection of DOM elements (or a selector string).
 *       Each page is rendered at its natural A4 size (794 x 1123 CSS px, class "page")
 *       with html2canvas into an offscreen clone, then placed 1:1 on an A4 portrait
 *       jsPDF page (210 x 297 mm), preserving aspect ratio and backgrounds.
 *       options:
 *         filename      default 'sealed-2026-letter.pdf'
 *         scale         html2canvas scale, default 2.2 (~211 DPI on A4)
 *         imageType     'JPEG' (default, quality 0.95) or 'PNG' (lossless, larger)
 *         imageQuality  JPEG quality 0.5..1, default 0.95
 *         watermark     false (default) | string | { text, mode, ... } — see below
 *         overflow      'trim' (default; exact page edge) | 'fit' (capture children
 *                       that extend outside the 794x1123 box and fit the whole
 *                       capture onto the A4 page with a matte background)
 *         fitPadding    px added around expanded capture in 'fit' mode, default 16
 *         maxOverflow   px of overflow padding captured in 'fit' mode, default 160
 *         matteColor    CSS color for the A4 backdrop in 'fit' mode (default: page
 *                       background color, or sampled paper color, or white)
 *         keepPageShadow  default false: the captured element's own box-shadow is
 *                       suppressed because html2canvas 1.4.1 paints it over the
 *                       element's contents (tinting cream paper dark). Child
 *                       shadows (photos, seals, cards) are always preserved.
 *         backgroundColor  forwarded to html2canvas (default null = keep page bg)
 *         title/author/subject/keywords/creator  PDF metadata
 *         download      default true; set false to only return the blob
 *         onProgress    optional callback ({ phase, page, total, filename })
 *
 *   elToPng(el, options?) -> Promise<{ blob, filename, width, height, bytes, ... }>
 *       Renders any fixed-size DOM element (letter page, 1080x1080 share card,
 *       1080x1920 story card, 120mm x 60mm tag, ...) to a PNG and downloads it.
 *       Parent transforms / CSS scale previews are neutralised by cloning the
 *       element into a natural-size offscreen stage, so the exported pixels match
 *       its natural CSS size * scale. Works for px and mm sized elements.
 *       options:
 *         filename      default 'sealed-2026.png' (.png appended if missing)
 *         scale         default 2 (use 1 for 1080x1080 / 1080x1920 share cards)
 *         watermark     false (default) | string | { text, mode, ... }
 *         bleed         0 (default) | number of CSS px | 'auto' (capture overflowing
 *                       children and crop to content; no-op when nothing overflows)
 *         bleedPadding  px padding added around auto-cropped content, default 12
 *         maxOverflow   max px captured around the element for bleed 'auto', default 160
 *         backgroundColor, keepPageShadow (default false, see note), download,
 *         onProgress as above
 *
 *   getCanvas(el, options?) -> Promise<HTMLCanvasElement>
 *       Same rendering pipeline, returns the canvas (no download). Handy for
 *       custom encoding, previews, or tests. Accepts elToPng options.
 *
 *   getBlob(elOrCanvas, options?) -> Promise<Blob>   (PNG, never downloads)
 *       e.g. getBlob(pageEl, { scale: 2, watermark: 'Sealed 2026 · Free preview' })
 *       for zipping multi-page letter PNGs with JSZip.
 *
 *   getPdfBlob(pages, options?) -> Promise<Blob>     (PDF, never downloads)
 *       Convenience wrapper around pageToPdf(pages, { ...options, download: false }).
 *       pageToPdf itself resolves after triggering the browser download and returns
 *       { blob, filename, bytes, pageCount, pages }; pass download:false (or use
 *       getPdfBlob) when you want the raw PDF Blob without a download.
 *
 * Watermark option (for free previews):
 *   watermark: true | 'Free preview label' | { text, mode, ... }
 *   mode: 'both' (default: tiled diagonal text + bottom pill label) |
 *         'tile' (tiled diagonal text only) | 'diagonal' (single large diagonal) |
 *         'bottom' (small bottom pill label only)
 *   extras: label (bottom text), tileText (tiled text; default text uppercased),
 *           color (tile ink; default auto contrast), tileOpacity, labelOpacity,
 *           fontSize, labelFontSize, angle (degrees, default -26).
 *   Auto contrast samples canvas luminance; a light halo is drawn behind the tile
 *   text so it stays legible over mixed photo/paper designs. The bottom label is
 *   rendered as a high-contrast pill and stays readable at reduced size.
 *
 * Design notes
 *   - html2canvas 1.4.1 renders an element at its *visual* (getBoundingClientRect)
 *     size. If an ancestor has \`transform: scale(...)\`, capturing the live element
 *     produces a low-resolution, reflowed result. We therefore clone the element
 *     into an offscreen fixed stage at its natural size with ancestor CSS context
 *     (classes, data-*, ids and CSS custom properties) preserved and transforms,
 *     margins and offsets neutralised. html2canvas is then run against the stage
 *     with a desktop-width virtual viewport (>= 1280px) so responsive mobile rules
 *     cannot alter the print layout.
 *   - Injecting the clone into a stage and then letting html2canvas clone the whole
 *     document also makes \`windowWidth\` deterministic, and handles pages that sit
 *     in a display:none parent (the clone is still laid out). Pages hidden directly
 *     (display:none on the page itself / hidden attribute) cannot be measured and
 *     reject with a clear error; call export when the page is laid out.
 *   - Copying CSS custom properties + inherited typography from the original
 *     ancestor chain keeps theme variables and fonts working even if the page's
 *     styles depend on ancestors. Ancestor wrappers keep classes/data-* for
 *     descendant selectors such as \`.theme-midnight .page p\`.
 *   - <img> object-fit: cover / contain / scale-down is emulated on the clone by
 *     pre-cropping the image into a canvas, because html2canvas 1.4.1 otherwise
 *     stretches images into their box (the app's fixed-height page-photo frames
 *     rely on cover). Images must be data URLs or CORS-enabled; cross-origin images
 *     without CORS taint the canvas and fail export.
 *   - Known html2canvas limits: CSS pseudo-elements (::before/::after), CSS filters
 *     (e.g. filter: drop-shadow / sepia — shadows disappear, photos export without
 *     the tint), mix-blend-mode, background-clip:text and some newer CSS are not
 *     rendered. Use real DOM elements / inline SVG / box-shadow for essential
 *     decoration. writing-mode: vertical-rl is supported by html2canvas.
 *   - Chinese text is rasterised from the rendered page with the system fonts
 *     (Songti SC / PingFang SC on macOS, plus whatever the app bundles), so the PDF
 *     contains pixel-perfect Chinese without embedding fonts. The PDF is therefore
 *     image-based (not selectable/searchable text) — deliberate, to preserve layout.
 */

import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

const VERSION = '1.0.0';

/** Canonical A4 page geometry (96 DPI CSS px == 210 x 297 mm). */
const A4 = Object.freeze({
  width: 794,
  height: 1123,
  widthMm: 210,
  heightMm: 297,
  widthPt: 595.28,
  heightPt: 841.89,
});

const DEFAULTS = Object.freeze({
  pdfScale: 2.2,
  pngScale: 2,
  pdfFilename: 'sealed-2026-letter.pdf',
  pngFilename: 'sealed-2026.png',
  jpegQuality: 0.95,
  maxOverflow: 160,
  fitPadding: 16,
  bleedPadding: 12,
  watermarkText: 'Sealed 2026 · Free preview',
});

const WATERMARK_SERIF =
  '"Iowan Old Style", "Palatino Linotype", Palatino, Baskerville, Georgia, "Songti SC", "STSong", "Noto Serif CJK SC", serif';
const WATERMARK_SANS =
  '"Avenir Next", "Helvetica Neue", "PingFang SC", "Hiragino Sans GB", "Segoe UI", Arial, sans-serif';

/* -------------------------------------------------------------------------- */
/* Small utilities                                                            */
/* -------------------------------------------------------------------------- */

function isElement(node) {
  return !!node && node.nodeType === 1;
}

function isHTMLElement(node) {
  if (!isElement(node)) return false;
  if (typeof HTMLElement !== 'undefined' && node instanceof HTMLElement) return true;
  // Cross-realm / unusual elements: accept anything with layout boxes.
  return typeof node.getBoundingClientRect === 'function' && typeof node.offsetWidth === 'number';
}

function finiteNumber(value, fallback) {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizeScale(scale, fallback) {
  if (scale === undefined || scale === null || scale === '') return fallback;
  const n = Number(scale);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return clamp(n, 0.25, 4);
}

function sanitizeFilename(filename, fallback) {
  let s = String(filename === undefined || filename === null ? '' : filename).trim();
  s = s.replace(/[\u0000-\u001f\u007f]/g, '').replace(/[\\/]+/g, '-').trim();
  return s || fallback;
}

function ensureExtension(filename, ext) {
  return filename.toLowerCase().endsWith(ext) ? filename : filename + ext;
}

function resolveElements(input, fnName) {
  let list = [];
  if (typeof input === 'string') {
    try {
      list = Array.from(document.querySelectorAll(input));
    } catch (err) {
      throw new Error('SealedExport.' + fnName + ': invalid selector "' + input + '".');
    }
  } else if (isElement(input)) {
    list = [input];
  } else if (input && typeof input !== 'string' && typeof input[Symbol.iterator] === 'function') {
    list = Array.from(input);
  } else if (input && typeof input.length === 'number') {
    list = Array.from(input);
  }
  return list.filter(function (n) {
    return isElement(n) && !/^(SCRIPT|STYLE|LINK|META|TITLE|HEAD)$/i.test(n.tagName);
  });
}

function resolveSingleElement(input, fnName) {
  let el = input;
  if (typeof input === 'string') {
    try {
      el = document.querySelector(input);
    } catch (err) {
      throw new Error('SealedExport.' + fnName + ': invalid selector "' + input + '".');
    }
  } else if (input && !isElement(input) && typeof input.length === 'number') {
    el = input[0];
  }
  if (!isElement(el)) {
    throw new Error(
      'SealedExport.' + fnName + ': expected a rendered DOM element (or a selector matching one).'
    );
  }
  if (!isHTMLElement(el)) {
    throw new Error(
      'SealedExport.' + fnName + ': expected an HTML element with layout (SVG elements are not supported as the target).'
    );
  }
  return el;
}

async function waitForFonts() {
  try {
    if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
  } catch (err) {
    /* font loading APIs are best-effort */
  }
}

function reportProgress(callback, payload) {
  if (typeof callback !== 'function') return;
  try {
    callback(payload);
  } catch (err) {
    /* a progress UI error must never abort an export */
  }
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  (document.body || document.documentElement).appendChild(a);
  a.click();
  a.remove();
  // Give the browser time to start the download before revoking the object URL.
  setTimeout(function () {
    try {
      URL.revokeObjectURL(url);
    } catch (err) {
      /* ignore */
    }
  }, 30000);
}

function canvasToBlob(canvas, type, quality) {
  return new Promise(function (resolve, reject) {
    if (canvas.toBlob) {
      canvas.toBlob(
        function (blob) {
          if (blob) resolve(blob);
          else reject(new Error('Canvas encoding returned an empty blob.'));
        },
        type || 'image/png',
        quality
      );
      return;
    }
    try {
      const dataUrl = canvas.toDataURL(type || 'image/png', quality);
      const parts = dataUrl.split(',');
      const bin = atob(parts[1]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      resolve(new Blob([bytes], { type: type || 'image/png' }));
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * html2canvas leaves the target 2D context translated by the offscreen stage
 * offset (e.g. +100000px) when it finishes. Reset it so watermark drawing and
 * callers of getCanvas() get a clean, identity-transform context.
 */
function resetCanvasContext(canvas) {
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (typeof ctx.setTransform === 'function') ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    try {
      ctx.filter = 'none';
    } catch (err) {
      /* ignore */
    }
    try {
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
    } catch (err) {
      /* ignore */
    }
    try {
      ctx.setLineDash([]);
    } catch (err) {
      /* ignore */
    }
  } catch (err) {
    /* ignore */
  }
}

function copyCanvas(source) {
  const out = document.createElement('canvas');
  out.width = source.width;
  out.height = source.height;
  const ctx = out.getContext('2d');
  if (ctx) ctx.drawImage(source, 0, 0);
  return out;
}

/** Convert any CSS color to { r, g, b, a } using a 1x1 canvas. */
function colorToRgba(color) {
  if (!color || typeof color !== 'string') return null;
  try {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000000';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
  } catch (err) {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Clone stage: neutralise preview transforms, preserve CSS context           */
/* -------------------------------------------------------------------------- */

const ROOT_FALLBACK_PROPS = [
  'color',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'font-stretch',
  'font-variant',
  'letter-spacing',
  'line-height',
  'text-align',
  'text-indent',
  'text-transform',
  'white-space',
  'word-spacing',
  'word-break',
  'overflow-wrap',
  'hyphens',
  'direction',
  'writing-mode',
  '-webkit-font-smoothing',
  'font-feature-settings',
  'font-variation-settings',
  'text-rendering',
  'background-color',
  'background-image',
  'background-size',
  'background-position',
  'background-repeat',
  'background-origin',
  'background-clip',
  'background-attachment',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'border-top-left-radius',
  'border-top-right-radius',
  'border-bottom-right-radius',
  'border-bottom-left-radius',
  'border-top-width',
  'border-right-width',
  'border-bottom-width',
  'border-left-width',
  'border-top-style',
  'border-right-style',
  'border-bottom-style',
  'border-left-style',
  'border-top-color',
  'border-right-color',
  'border-bottom-color',
  'border-left-color',
];

/** Read own/inherited CSS custom properties from an element's computed style. */
function collectCustomProperties(node) {
  const out = [];
  let cs;
  try {
    cs = getComputedStyle(node);
  } catch (err) {
    return out;
  }
  if (!cs) return out;
  try {
    const len = cs.length || 0;
    for (let i = 0; i < len; i++) {
      const prop = cs[i];
      if (prop && prop.indexOf('--') === 0) out.push([prop, cs.getPropertyValue(prop)]);
    }
  } catch (err) {
    /* computed style may not be iterable in old engines */
  }
  return out;
}

/** Copy custom properties from the original element's ancestor chain (closest wins). */
function copyCustomPropertiesFromChain(original, target, includeSelf) {
  const chain = [];
  let node = includeSelf ? original : original.parentElement;
  while (node && node.nodeType === 1) {
    chain.unshift(node);
    node = node.parentElement;
  }
  for (let i = 0; i < chain.length; i++) {
    const props = collectCustomProperties(chain[i]);
    for (let j = 0; j < props.length; j++) {
      try {
        target.style.setProperty(props[j][0], props[j][1]);
      } catch (err) {
        /* ignore invalid custom property values */
      }
    }
  }
}

/**
 * Copy computed inherited/root visual properties from the live element to the clone
 * when they differ (e.g. because an ancestor rule or theme variable was lost).
 */
function applyRootFallbacks(original, clone) {
  let ocs;
  let ccs;
  try {
    ocs = getComputedStyle(original);
    ccs = getComputedStyle(clone);
  } catch (err) {
    return;
  }
  if (!ocs || !ccs) return;
  for (let i = 0; i < ROOT_FALLBACK_PROPS.length; i++) {
    const prop = ROOT_FALLBACK_PROPS[i];
    const ov = ocs.getPropertyValue(prop);
    const cv = ccs.getPropertyValue(prop);
    if (ov && ov !== cv) {
      try {
        clone.style.setProperty(prop, ov);
      } catch (err) {
        /* ignore */
      }
    }
  }
}

function rootInclusive(root, selector) {
  const list = Array.from(root.querySelectorAll(selector));
  if (root.matches && root.matches(selector)) list.unshift(root);
  return list;
}

/** Carry live JS state (canvases, images, form fields) over to the clone. */
function syncLiveState(original, clone) {
  // Canvases: cloneNode does not copy pixels.
  try {
    const srcCanvases = rootInclusive(original, 'canvas');
    const dstCanvases = rootInclusive(clone, 'canvas');
    const n = Math.min(srcCanvases.length, dstCanvases.length);
    for (let i = 0; i < n; i++) {
      const s = srcCanvases[i];
      const d = dstCanvases[i];
      if (!s.width || !s.height) continue;
      d.width = s.width;
      d.height = s.height;
      const ctx = d.getContext('2d');
      if (ctx) ctx.drawImage(s, 0, 0);
    }
  } catch (err) {
    /* non-fatal */
  }

  // Images whose src/currentSrc was assigned through JS properties.
  try {
    const srcImgs = rootInclusive(original, 'img');
    const dstImgs = rootInclusive(clone, 'img');
    const n = Math.min(srcImgs.length, dstImgs.length);
    for (let i = 0; i < n; i++) {
      const s = srcImgs[i];
      const d = dstImgs[i];
      try {
        d.loading = 'eager';
        d.decoding = 'sync';
      } catch (err) {
        /* ignore */
      }
      const sAttr = s.getAttribute('src');
      const dAttr = d.getAttribute('src');
      if (sAttr !== dAttr) {
        const live = s.currentSrc || s.src;
        if (live) {
          try {
            d.src = live;
          } catch (err) {
            /* ignore */
          }
        }
      }
    }
  } catch (err) {
    /* non-fatal */
  }

  // Form field state.
  try {
    const sel = 'input, textarea, select';
    const srcFields = rootInclusive(original, sel);
    const dstFields = rootInclusive(clone, sel);
    const n = Math.min(srcFields.length, dstFields.length);
    for (let i = 0; i < n; i++) {
      const s = srcFields[i];
      const d = dstFields[i];
      try {
        if (s.tagName === 'INPUT') {
          d.checked = s.checked;
          if (s.type !== 'file') d.value = s.value;
        } else if (s.tagName === 'TEXTAREA') {
          d.value = s.value;
        } else if (s.tagName === 'SELECT') {
          d.selectedIndex = s.selectedIndex;
        }
      } catch (err) {
        /* ignore */
      }
    }
  } catch (err) {
    /* non-fatal */
  }
}

function waitForCloneImages(clone) {
  let imgs = [];
  try {
    imgs = rootInclusive(clone, 'img');
  } catch (err) {
    return Promise.resolve();
  }
  if (!imgs.length) return Promise.resolve();
  return Promise.all(
    imgs.map(function (img) {
      return new Promise(function (resolve) {
        if (img.complete) {
          resolve();
          return;
        }
        let settled = false;
        const finish = function () {
          if (settled) return;
          settled = true;
          img.removeEventListener('load', finish);
          img.removeEventListener('error', finish);
          resolve();
        };
        img.addEventListener('load', finish);
        img.addEventListener('error', finish);
        setTimeout(finish, 8000);
      });
    })
  );
}

/**
 * Parse a computed CSS object-position into normalized 0..1 fractions.
 * Handles keywords and percentages; pixel offsets fall back to centre.
 */
function parseObjectPosition(value) {
  if (!value || typeof value !== 'string') return { x: 0.5, y: 0.5 };
  const tokens = value.trim().toLowerCase().split(/\s+/);
  let x = null;
  let y = null;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === 'left') x = 0;
    else if (t === 'right') x = 1;
    else if (t === 'top') y = 0;
    else if (t === 'bottom') y = 1;
    else if (t === 'center') {
      if (x === null) x = 0.5;
      else if (y === null) y = 0.5;
    } else {
      const m = /^(-?[\d.]+)(%|px)?$/.exec(t);
      if (m && m[2] !== 'px') {
        const v = clamp(parseFloat(m[1]) / 100, 0, 1);
        if (x === null) x = v;
        else if (y === null) y = v;
      }
    }
  }
  return { x: x === null ? 0.5 : x, y: y === null ? 0.5 : y };
}

/**
 * html2canvas 1.4.1 has no object-fit support: an <img> with object-fit: cover
 * is painted stretched into its box. The Sealed 2026 letter pages use
 * `height: 168px; object-fit: cover` photo frames, so in the clone we replace
 * such images with a canvas holding the correctly cropped/letterboxed pixels
 * (at renderScale resolution) and copy the image's box styles across.
 * Supports cover / contain / scale-down; fill (the default) is left untouched.
 */
async function emulateObjectFit(clone, renderScale) {
  let imgs;
  try {
    imgs = Array.from(clone.querySelectorAll('img'));
  } catch (err) {
    return;
  }
  if (!imgs.length) return;
  const pxScale = clamp(finiteNumber(renderScale, 2), 1, 4);
  const BOX_PROPS = [
    'display',
    'position',
    'top',
    'right',
    'bottom',
    'left',
    'width',
    'height',
    'min-width',
    'min-height',
    'max-width',
    'max-height',
    'margin-top',
    'margin-right',
    'margin-bottom',
    'margin-left',
    'padding-top',
    'padding-right',
    'padding-bottom',
    'padding-left',
    'border-top-width',
    'border-right-width',
    'border-bottom-width',
    'border-left-width',
    'border-top-style',
    'border-right-style',
    'border-bottom-style',
    'border-left-style',
    'border-top-color',
    'border-right-color',
    'border-bottom-color',
    'border-left-color',
    'border-top-left-radius',
    'border-top-right-radius',
    'border-bottom-right-radius',
    'border-bottom-left-radius',
    'box-shadow',
    'transform',
    'transform-origin',
    'opacity',
    'z-index',
    'flex',
    'flex-grow',
    'flex-shrink',
    'flex-basis',
    'align-self',
    'order',
    'float',
    'vertical-align',
    'box-sizing',
    'overflow',
    'background-color',
  ];
  for (let i = 0; i < imgs.length; i++) {
    const img = imgs[i];
    let cs;
    try {
      cs = getComputedStyle(img);
    } catch (err) {
      continue;
    }
    const fit = (cs.objectFit || 'fill').toLowerCase();
    if (fit !== 'cover' && fit !== 'contain' && fit !== 'scale-down') continue;
    if (!img.complete || !img.naturalWidth || !img.naturalHeight) continue;
    const contentW = img.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
    const contentH = img.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
    if (contentW < 1 || contentH < 1) continue;
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    const targetW = Math.max(1, Math.round(contentW * pxScale));
    const targetH = Math.max(1, Math.round(contentH * pxScale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    const pos = parseObjectPosition(cs.objectPosition);
    try {
      if (fit === 'cover') {
        const s = Math.max(contentW / nw, contentH / nh);
        const sw = contentW / s;
        const sh = contentH / s;
        const sx = clamp((nw - sw) * pos.x, 0, Math.max(0, nw - sw));
        const sy = clamp((nh - sh) * pos.y, 0, Math.max(0, nh - sh));
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
      } else {
        let s = Math.min(contentW / nw, contentH / nh);
        if (fit === 'scale-down') s = Math.min(1, s);
        const dw = nw * s;
        const dh = nh * s;
        const dx = (contentW - dw) * pos.x;
        const dy = (contentH - dh) * pos.y;
        ctx.drawImage(img, 0, 0, nw, nh, dx * pxScale, dy * pxScale, dw * pxScale, dh * pxScale);
      }
    } catch (err) {
      continue;
    }
    // Copy the image's box styling onto the replacement canvas.
    for (let p = 0; p < BOX_PROPS.length; p++) {
      const prop = BOX_PROPS[p];
      const val = cs.getPropertyValue(prop);
      if (val) {
        try {
          canvas.style.setProperty(prop, val);
        } catch (err) {
          /* ignore */
        }
      }
    }
    if (img.className && typeof img.className === 'string') canvas.className = img.className;
    try {
      img.replaceWith(canvas);
    } catch (err) {
      /* ignore */
    }
  }
}

function normalizeMargin(margin) {
  if (typeof margin === 'number') {
    const m = Math.max(0, margin);
    return { top: m, right: m, bottom: m, left: m };
  }
  if (margin && typeof margin === 'object') {
    return {
      top: Math.max(0, finiteNumber(margin.top, 0)),
      right: Math.max(0, finiteNumber(margin.right, 0)),
      bottom: Math.max(0, finiteNumber(margin.bottom, 0)),
      left: Math.max(0, finiteNumber(margin.left, 0)),
    };
  }
  return { top: 0, right: 0, bottom: 0, left: 0 };
}

/**
 * Mount a natural-size clone of \`el\` into an offscreen fixed stage.
 * Returns measurements + a cleanup function.
 */
async function mountClone(el, options) {
  const opts = options || {};
  const pageMode = !!opts.pageMode;
  const margin = normalizeMargin(opts.margin);
  // html2canvas 1.4.1 paints a captured element's own box-shadow over its
  // contents (a huge dark tint on cream paper). Suppress the root shadow by
  // default; child shadows (photos, cards, seals) render normally.
  const suppressPageShadow = opts.suppressPageShadow !== false;
  const origRect = el.getBoundingClientRect();

  // Initial stage size. In page mode we always target the canonical A4 box.
  let stageContentW = pageMode
    ? A4.width
    : Math.max(1, Math.ceil(el.offsetWidth || origRect.width || 1));
  let stageContentH = pageMode
    ? A4.height
    : Math.max(1, Math.ceil(el.offsetHeight || origRect.height || 1));

  // Clone first (before mounting) so we can read the original's computed styles.
  let clone;
  try {
    clone = el.cloneNode(true);
  } catch (err) {
    throw new Error('could not clone element for export');
  }
  clone.removeAttribute('data-sealed-export-stage');

  // Neutralise preview transforms / offsets / margins on the clone.
  const cs = getComputedStyle(el);
  const forced = function (prop, value) {
    try {
      clone.style.setProperty(prop, value, 'important');
    } catch (err) {
      /* ignore */
    }
  };
  forced('transform', 'none');
  forced('translate', 'none');
  forced('rotate', 'none');
  forced('scale', 'none');
  forced('zoom', '1');
  forced('margin', '0');
  forced('float', 'none');
  forced('animation', 'none');
  forced('transition', 'none');
  if (cs && cs.position && cs.position !== 'static') {
    forced('position', 'relative');
    forced('top', 'auto');
    forced('left', 'auto');
    forced('right', 'auto');
    forced('bottom', 'auto');
  }
  if (suppressPageShadow) forced('box-shadow', 'none');

  // CSS custom properties: ancestors + element itself.
  copyCustomPropertiesFromChain(el, clone, true);

  // Live state (canvas bitmaps, images set via JS, form values).
  syncLiveState(el, clone);

  // Build stage + ancestor context wrappers (classes/data-* keep CSS scoping).
  const stage = document.createElement('div');
  stage.setAttribute('data-sealed-export-stage', 'true');
  stage.style.cssText =
    'all: initial; display: block; position: fixed; left: -100000px; top: 0;' +
    ' box-sizing: content-box; width: ' + stageContentW + 'px; height: ' + stageContentH + 'px;' +
    ' padding: ' + margin.top + 'px ' + margin.right + 'px ' + margin.bottom + 'px ' + margin.left + 'px;' +
    ' margin: 0; border: 0; overflow: visible; background: transparent; opacity: 1;' +
    ' pointer-events: none; z-index: -2147483647; transform: none; zoom: 1; contain: none;';

  let host = stage;
  const chain = [];
  let anc = el.parentElement;
  while (anc && anc !== document.documentElement) {
    chain.unshift(anc);
    anc = anc.parentElement;
  }
  for (let i = 0; i < chain.length; i++) {
    const a = chain[i];
    const w = document.createElement('div');
    try {
      w.style.setProperty('all', 'unset', 'important');
    } catch (err) {
      w.style.cssText = 'all: unset;';
    }
    if (a.className && typeof a.className === 'string') w.className = a.className;
    for (let j = 0; j < a.attributes.length; j++) {
      const attr = a.attributes[j];
      if (attr.name === 'class' || attr.name === 'style') continue;
      if (
        attr.name === 'id' ||
        attr.name === 'lang' ||
        attr.name === 'dir' ||
        attr.name === 'role' ||
        attr.name.indexOf('data-') === 0
      ) {
        try {
          w.setAttribute(attr.name, attr.value);
        } catch (err) {
          /* ignore */
        }
      }
    }
    // Custom properties declared on (or inherited at) the ancestor.
    const vars = collectCustomProperties(a);
    for (let k = 0; k < vars.length; k++) {
      try {
        w.style.setProperty(vars[k][0], vars[k][1]);
      } catch (err) {
        /* ignore */
      }
    }
    host.appendChild(w);
    host = w;
  }
  host.appendChild(clone);

  let cleaned = false;
  const cleanup = function () {
    if (cleaned) return;
    cleaned = true;
    try {
      stage.remove();
    } catch (err) {
      /* ignore */
    }
  };

  try {
    document.body.appendChild(stage);
    // Restore inherited/root styles that the detached wrapper chain lost.
    applyRootFallbacks(el, clone);
    await waitForCloneImages(clone);
    // html2canvas has no object-fit support; swap cover/contain images for
    // pre-cropped canvases at the target render resolution.
    await emulateObjectFit(clone, opts.renderScale);

    let pageRect = clone.getBoundingClientRect();
    if (!pageRect || pageRect.width < 0.5 || pageRect.height < 0.5) {
      throw new Error(
        'element has no rendered size (it may be display:none or detached); export while it is laid out'
      );
    }

    if (pageMode) {
      // Enforce the canonical 794x1123 A4 box; only force if the clone drifted
      // (lost ancestor sizing, mobile media queries, etc.).
      if (Math.abs(pageRect.width - A4.width) > 2 || Math.abs(pageRect.height - A4.height) > 2) {
        forced('width', A4.width + 'px');
        forced('height', A4.height + 'px');
        forced('box-sizing', 'border-box');
        pageRect = clone.getBoundingClientRect();
      }
      if (Math.abs(pageRect.width - A4.width) > 3 || Math.abs(pageRect.height - A4.height) > 3) {
        throw new Error(
          'page measured ' +
            Math.round(pageRect.width) +
            'x' +
            Math.round(pageRect.height) +
            ' after normalisation; expected ' +
            A4.width +
            'x' +
            A4.height
        );
      }
    } else {
      // Natural-size elements (mm/px/fixed cards): adopt the clone's measured
      // natural box so fractional sizes (e.g. 120mm = 453.53px) render exactly.
      const nw = pageRect.width;
      const nh = pageRect.height;
      if (Math.abs(nw - stageContentW) > 0.01 || Math.abs(nh - stageContentH) > 0.01) {
        stageContentW = nw;
        stageContentH = nh;
        stage.style.width = stageContentW + 'px';
        stage.style.height = stageContentH + 'px';
        pageRect = clone.getBoundingClientRect();
      }
    }

    const stageRect = stage.getBoundingClientRect();
    const offsetLeft = pageRect.left - stageRect.left;
    const offsetTop = pageRect.top - stageRect.top;
    return {
      stage: stage,
      clone: clone,
      pageW: pageRect.width,
      pageH: pageRect.height,
      offsetLeft: offsetLeft,
      offsetTop: offsetTop,
      margin: margin,
      cleanup: cleanup,
    };
  } catch (err) {
    cleanup();
    throw err;
  }
}

async function renderStageToCanvas(ctx, options) {
  const opts = options || {};
  const scale = normalizeScale(opts.scale, 2);
  const stageRect = ctx.stage.getBoundingClientRect();
  const winW = Math.max(1280, Math.ceil(stageRect.width) + 96);
  const winH = Math.max(900, Math.ceil(stageRect.height) + 96);
  const h2cOptions = {
    backgroundColor: opts.backgroundColor === undefined ? null : opts.backgroundColor,
    scale: scale,
    logging: false,
    useCORS: true,
    allowTaint: false,
    imageTimeout: finiteNumber(opts.imageTimeout, 20000),
    windowWidth: winW,
    windowHeight: winH,
    scrollX: 0,
    scrollY: 0,
  };
  return html2canvas(ctx.stage, h2cOptions);
}

/* -------------------------------------------------------------------------- */
/* Watermark                                                                  */
/* -------------------------------------------------------------------------- */

const WATERMARK_MODES = { both: true, tile: true, diagonal: true, bottom: true };

function normalizeWatermark(watermark) {
  if (!watermark) return null;
  let raw;
  if (typeof watermark === 'string') raw = { text: watermark };
  else if (watermark === true) raw = {};
  else if (typeof watermark === 'object') raw = watermark;
  else raw = {};

  let mode = String(raw.mode || raw.style || 'both').toLowerCase().trim();
  if (mode === 'full' || mode === 'tile+bottom' || mode === 'tiles' || mode === 'both') mode = 'both';
  else if (mode === 'tiled' || mode === 'tile') mode = 'tile';
  else if (mode === 'label' || mode === 'label-only' || mode === 'bottom') mode = 'bottom';
  else if (mode === 'single' || mode === 'diagonal') mode = 'diagonal';
  else mode = 'both';
  if (!WATERMARK_MODES[mode]) mode = 'both';

  const cleanText = function (v) {
    return typeof v === 'string' && v.trim() ? v.trim() : null;
  };
  const textFallback = cleanText(raw.text) || DEFAULTS.watermarkText;
  const text = textFallback;
  const tileText = cleanText(raw.tileText) || text.toUpperCase();
  const labelText = cleanText(raw.label) || cleanText(raw.labelText) || text;
  const optNum = function (v, fallback) {
    if (v === undefined || v === null || v === '') return fallback;
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  return {
    mode: mode,
    text: text,
    tileText: tileText,
    labelText: labelText,
    color: cleanText(raw.color),
    tileOpacity: optNum(raw.tileOpacity !== undefined ? raw.tileOpacity : raw.opacity, null),
    labelOpacity: optNum(raw.labelOpacity, null),
    fontSize: optNum(raw.fontSize, null),
    labelFontSize: optNum(raw.labelFontSize, null),
    angle: optNum(raw.angle, -26),
  };
}

function setCanvasLetterSpacing(ctx, px) {
  try {
    if ('letterSpacing' in ctx) ctx.letterSpacing = px + 'px';
  } catch (err) {
    /* older browser: no letter spacing on canvas */
  }
}

function roundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/** Downsampled luminance stats to pick watermark contrast automatically. */
function sampleCanvasStats(canvas) {
  try {
    const sw = 160;
    const sh = Math.max(1, Math.round((canvas.height * sw) / Math.max(1, canvas.width)));
    const c = document.createElement('canvas');
    c.width = sw;
    c.height = sh;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { meanLuminance: 0.9, opaqueRatio: 1 };
    ctx.drawImage(canvas, 0, 0, sw, sh);
    const data = ctx.getImageData(0, 0, sw, sh).data;
    let sum = 0;
    let weight = 0;
    let opaque = 0;
    let total = 0;
    for (let i = 0; i < data.length; i += 4) {
      total++;
      const a = data[i + 3] / 255;
      if (a < 0.08) continue;
      opaque++;
      const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
      sum += lum * a;
      weight += a;
    }
    return { meanLuminance: weight ? sum / weight : 0.9, opaqueRatio: total ? opaque / total : 1 };
  } catch (err) {
    return { meanLuminance: 0.9, opaqueRatio: 1 };
  }
}

function drawTileWatermark(ctx, W, H, wm, palette) {
  const size = Math.max(14, Math.round(wm.fontSize || palette.minDim * 0.03));
  const angle = (wm.angle * Math.PI) / 180;
  const diag = Math.hypot(W, H);
  ctx.save();
  ctx.font = '600 ' + size + 'px ' + WATERMARK_SERIF;
  setCanvasLetterSpacing(ctx, Math.max(1, Math.round(size * 0.075)));
  const text = wm.tileText;
  let tw = size * 4;
  try {
    tw = ctx.measureText(text).width || tw;
  } catch (err) {
    /* keep estimate */
  }
  const colGap = Math.max(tw + size * 5.6, size * 8.5);
  const rowGap = Math.max(size * 5.2, 44);
  const rowCount = Math.ceil(diag / rowGap / 2) + 1;
  const colCount = Math.ceil(diag / colGap / 2) + 1;
  ctx.translate(W / 2, H / 2);
  ctx.rotate(angle);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1, size * 0.045);
  for (let r = -rowCount; r <= rowCount; r++) {
    const y = r * rowGap;
    const xShift = Math.abs(r % 2) === 0 ? 0 : colGap / 2;
    for (let c = -colCount; c <= colCount; c++) {
      const x = c * colGap + xShift;
      // Soft halo of the opposite tone keeps text legible over photos/paper.
      ctx.globalAlpha = Math.min(1, palette.opacity * 0.85);
      ctx.strokeStyle = palette.halo;
      ctx.strokeText(text, x, y);
      ctx.globalAlpha = Math.min(1, palette.opacity);
      ctx.fillStyle = palette.ink;
      ctx.fillText(text, x, y);
    }
  }
  ctx.restore();
}

function drawDiagonalWatermark(ctx, W, H, wm, palette) {
  const diag = Math.hypot(W, H);
  const text = wm.tileText;
  let size = Math.max(16, Math.round(wm.fontSize || palette.minDim * 0.07));
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (let attempt = 0; attempt < 5; attempt++) {
    ctx.font = '600 ' + size + 'px ' + WATERMARK_SERIF;
    setCanvasLetterSpacing(ctx, Math.max(1, Math.round(size * 0.06)));
    let tw = 0;
    try {
      tw = ctx.measureText(text).width;
    } catch (err) {
      tw = 0;
    }
    if (!tw || tw <= diag * 0.82 || size <= 16) break;
    size = Math.max(16, Math.floor((size * diag * 0.82) / tw));
  }
  ctx.translate(W / 2, H / 2);
  ctx.rotate((wm.angle * Math.PI) / 180);
  ctx.lineWidth = Math.max(1, size * 0.045);
  ctx.globalAlpha = Math.min(1, palette.opacity * 0.85);
  ctx.strokeStyle = palette.halo;
  ctx.strokeText(text, 0, 0);
  ctx.globalAlpha = Math.min(1, palette.opacity * 1.05);
  ctx.fillStyle = palette.ink;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function drawLabelWatermark(ctx, W, H, wm, palette) {
  const ls = palette.labelSize;
  const text = wm.labelText;
  ctx.save();
  ctx.font = '600 ' + ls + 'px ' + WATERMARK_SANS;
  setCanvasLetterSpacing(ctx, Math.max(0.3, ls * 0.02));
  let tw = 0;
  try {
    tw = ctx.measureText(text).width;
  } catch (err) {
    tw = text.length * ls * 0.6;
  }
  const dot = Math.max(6, Math.round(ls * 0.36));
  const dotGap = Math.round(ls * 0.52);
  const padX = Math.round(ls * 1.2);
  const pillW = Math.ceil(padX * 2 + dot + dotGap + tw + 1);
  const pillH = Math.round(ls * 2.16);
  const bottom = Math.max(26, Math.round(palette.minDim * 0.042));
  const x = Math.round((W - pillW) / 2);
  const y = Math.max(8, H - bottom - pillH);
  const radius = pillH / 2;
  const darkBg = palette.darkBg;

  // Pill with a soft shadow for legibility over photos and grain.
  ctx.globalAlpha = palette.labelOpacity;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = ls * 0.7;
  ctx.shadowOffsetY = ls * 0.18;
  ctx.fillStyle = darkBg ? 'rgba(248, 241, 229, 0.97)' : 'rgba(43, 32, 24, 0.94)';
  roundedRectPath(ctx, x, y, pillW, pillH, radius);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.globalAlpha = Math.min(1, palette.labelOpacity * 0.8);
  ctx.lineWidth = Math.max(1, ls * 0.045);
  ctx.strokeStyle = darkBg ? 'rgba(43, 32, 24, 0.30)' : 'rgba(255, 248, 236, 0.34)';
  roundedRectPath(ctx, x, y, pillW, pillH, radius);
  ctx.stroke();

  const cy = y + pillH / 2;
  ctx.globalAlpha = 1;
  ctx.fillStyle = darkBg ? '#8f2f28' : '#e7c98f';
  ctx.beginPath();
  ctx.arc(x + padX + dot / 2, cy, dot / 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = darkBg ? '#2b2018' : '#fbf4e6';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + padX + dot + dotGap, cy + ls * 0.04);
  ctx.restore();
}

/** Draw a watermark onto a rendered canvas (mutates it in place). */
function applyWatermark(canvas, watermarkOption) {
  const wm = normalizeWatermark(watermarkOption);
  if (!wm) return;
  // html2canvas can leave a non-identity context transform; normalise first.
  resetCanvasContext(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  if (!W || !H) return;
  const stats = sampleCanvasStats(canvas);
  const darkBg = stats.meanLuminance < 0.58;
  const ink = wm.color || (darkBg ? '#f8f0e1' : '#2b2018');
  const halo = darkBg ? 'rgba(12, 9, 7, 0.95)' : 'rgba(255, 248, 236, 0.95)';
  const minDim = Math.min(W, H);
  const tileOpacity = wm.tileOpacity === null ? (darkBg ? 0.19 : 0.15) : clamp(wm.tileOpacity, 0, 1);
  const labelOpacity = wm.labelOpacity === null ? 0.97 : clamp(wm.labelOpacity, 0, 1);
  const palette = {
    ink: ink,
    halo: halo,
    opacity: tileOpacity,
    darkBg: darkBg,
    minDim: minDim,
    labelSize: Math.max(13, Math.round(wm.labelFontSize || minDim * 0.024)),
    labelOpacity: labelOpacity,
  };
  ctx.save();
  if (wm.mode === 'both' || wm.mode === 'tile') drawTileWatermark(ctx, W, H, wm, palette);
  else if (wm.mode === 'diagonal') drawDiagonalWatermark(ctx, W, H, wm, palette);
  if (wm.mode === 'both' || wm.mode === 'bottom') drawLabelWatermark(ctx, W, H, wm, palette);
  ctx.restore();
}

/* -------------------------------------------------------------------------- */
/* Auto-bleed: find overflowing content via alpha scan                        */
/* -------------------------------------------------------------------------- */

function detectContentBounds(canvas, threshold) {
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    const W = canvas.width;
    const H = canvas.height;
    const data = ctx.getImageData(0, 0, W, H).data;
    const step = 2;
    const minAlpha = threshold === undefined ? 8 : threshold;
    let minX = W;
    let minY = H;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < H; y += step) {
      const row = y * W * 4;
      for (let x = 0; x < W; x += step) {
        if (data[row + x * 4 + 3] > minAlpha) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return null;
    return {
      minX: Math.max(0, minX - step),
      minY: Math.max(0, minY - step),
      maxX: Math.min(W - 1, maxX + step),
      maxY: Math.min(H - 1, maxY + step),
    };
  } catch (err) {
    return null;
  }
}

function clampRectToCanvas(rect, canvas) {
  const x0 = clamp(Math.round(rect.x), 0, canvas.width - 1);
  const y0 = clamp(Math.round(rect.y), 0, canvas.height - 1);
  const x1 = clamp(Math.round(rect.x + rect.w), x0 + 1, canvas.width);
  const y1 = clamp(Math.round(rect.y + rect.h), y0 + 1, canvas.height);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Crop the page, or page+overflow (+padding) when anything spills out. */
function autoCropCanvas(canvas, pageRect, options) {
  const opts = options || {};
  const pad = Math.max(0, finiteNumber(opts.padding, 0));
  const threshold = finiteNumber(opts.threshold, 8);
  const page = clampRectToCanvas(pageRect, canvas);
  const bounds = detectContentBounds(canvas, threshold);
  if (!bounds) return { canvas: cropCanvas(canvas, page), cropped: false, overflowed: false };
  const tolerance = 2;
  const overflowed =
    bounds.minX < page.x - tolerance ||
    bounds.minY < page.y - tolerance ||
    bounds.maxX > page.x + page.w + tolerance ||
    bounds.maxY > page.y + page.h + tolerance;
  if (!overflowed) {
    return { canvas: cropCanvas(canvas, page), cropped: true, overflowed: false };
  }
  const x0 = clamp(Math.min(page.x, bounds.minX) - pad, 0, canvas.width - 1);
  const y0 = clamp(Math.min(page.y, bounds.minY) - pad, 0, canvas.height - 1);
  const x1 = clamp(Math.max(page.x + page.w, bounds.maxX + 1) + pad, x0 + 1, canvas.width);
  const y1 = clamp(Math.max(page.y + page.h, bounds.maxY + 1) + pad, y0 + 1, canvas.height);
  const crop = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  return { canvas: cropCanvas(canvas, crop), cropped: true, overflowed: true };
}

function cropCanvas(canvas, rect) {
  const r = clampRectToCanvas(rect, canvas);
  if (r.x === 0 && r.y === 0 && r.w === canvas.width && r.h === canvas.height) return canvas;
  const out = document.createElement('canvas');
  out.width = r.w;
  out.height = r.h;
  const ctx = out.getContext('2d');
  if (ctx) ctx.drawImage(canvas, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
  return out;
}

/** Sample the page's paper color for 'fit' mode matte (computed bg or rendered corners). */
function deriveMatteColor(canvas, pageRect, originalEl, explicitColor) {
  if (explicitColor) {
    const c = colorToRgba(explicitColor);
    if (c) return c;
  }
  try {
    const cs = getComputedStyle(originalEl);
    const bg = cs && cs.backgroundColor;
    const c = colorToRgba(bg);
    if (c && c.a > 0.5) return c;
  } catch (err) {
    /* fall through to pixel sampling */
  }
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      const inset = Math.max(4, Math.round(Math.min(pageRect.w, pageRect.h) * 0.02));
      const pts = [
        [pageRect.x + inset, pageRect.y + inset],
        [pageRect.x + pageRect.w - inset, pageRect.y + inset],
        [pageRect.x + inset, pageRect.y + pageRect.h - inset],
        [pageRect.x + pageRect.w - inset, pageRect.y + pageRect.h - inset],
      ];
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let i = 0; i < pts.length; i++) {
        const px = clamp(Math.round(pts[i][0]), 0, canvas.width - 1);
        const py = clamp(Math.round(pts[i][1]), 0, canvas.height - 1);
        const d = ctx.getImageData(px, py, 1, 1).data;
        if (d[3] > 16) {
          r += d[0];
          g += d[1];
          b += d[2];
          n++;
        }
      }
      if (n) return { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n), a: 1 };
    }
  } catch (err) {
    /* ignore */
  }
  return { r: 255, g: 255, b: 255, a: 1 };
}

/* -------------------------------------------------------------------------- */
/* Core element capture                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Capture an element to a canvas.
 * options: pageMode, bleed (0|number|'auto'), fitPadding/bleedPadding, maxOverflow,
 *          scale, backgroundColor, watermark, keepPageShadow, deriveMatte, matteColor
 */
async function captureElement(el, options) {
  const opts = options || {};
  const scale = normalizeScale(opts.scale, DEFAULTS.pngScale);
  const keepPageShadow = opts.keepPageShadow === true;
  const isAuto = opts.bleed === 'auto';
  const numericBleed = typeof opts.bleed === 'number' && opts.bleed > 0 ? opts.bleed : 0;
  const maxOverflow = clamp(finiteNumber(opts.maxOverflow, DEFAULTS.maxOverflow), 0, 600);
  const autoPadding = isAuto
    ? maxOverflow + clamp(finiteNumber(opts.fitPadding !== undefined ? opts.fitPadding : opts.bleedPadding, DEFAULTS.fitPadding), 0, 200)
    : 0;
  const margin = isAuto ? autoPadding : numericBleed;
  const pageMode = !!opts.pageMode;

  const ctx = await mountClone(el, {
    pageMode: pageMode,
    margin: margin,
    suppressPageShadow: !keepPageShadow,
    renderScale: scale,
  });
  let canvas;
  let matte = null;
  let result;
  try {
    canvas = await renderStageToCanvas(ctx, {
      scale: scale,
      backgroundColor: opts.backgroundColor,
    });
    resetCanvasContext(canvas);
    const offsetX = Math.round(ctx.offsetLeft * scale);
    const offsetY = Math.round(ctx.offsetTop * scale);
    const pageRect = {
      x: offsetX,
      y: offsetY,
      w: Math.round(ctx.pageW * scale),
      h: Math.round(ctx.pageH * scale),
    };
    if (opts.deriveMatte) {
      matte = deriveMatteColor(canvas, pageRect, el, opts.matteColor);
    }
    if (isAuto) {
      const autoPad = clamp(
        finiteNumber(opts.fitPadding !== undefined ? opts.fitPadding : opts.bleedPadding, DEFAULTS.fitPadding),
        0,
        200
      );
      const crop = autoCropCanvas(canvas, pageRect, {
        padding: Math.round(autoPad * scale),
        threshold: finiteNumber(opts.alphaThreshold, 8),
      });
      const source = crop.canvas;
      if (source !== canvas) {
        try {
          canvas.width = 0;
          canvas.height = 0;
        } catch (err) {
          /* ignore */
        }
      }
      result = {
        canvas: source,
        pageW: ctx.pageW,
        pageH: ctx.pageH,
        scale: scale,
        cropped: crop.cropped,
        overflowed: crop.overflowed,
        autoPadding: autoPadding,
        margin: margin,
        matte: matte,
      };
    } else {
      result = {
        canvas: canvas,
        pageW: ctx.pageW,
        pageH: ctx.pageH,
        scale: scale,
        cropped: false,
        overflowed: false,
        autoPadding: 0,
        margin: margin,
        matte: matte,
      };
    }
  } finally {
    ctx.cleanup();
  }

  if (opts.watermark) applyWatermark(result.canvas, opts.watermark);
  return result;
}

/* -------------------------------------------------------------------------- */
/* Public API                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Render an element (page, share card, fixed mm/px tag) to a canvas.
 * @param {Element|string} elOrSelector
 * @param {object} [options]
 * @returns {Promise<HTMLCanvasElement>}
 */
async function getCanvas(elOrSelector, options) {
  const opts = options || {};
  const el = resolveSingleElement(elOrSelector, 'getCanvas');
  const bleed = opts.bleed === 'auto' ? 'auto' : Math.max(0, finiteNumber(opts.bleed, 0));
  await waitForFonts();
  try {
    const captured = await captureElement(el, {
      pageMode: false,
      bleed: bleed,
      fitPadding: finiteNumber(opts.bleedPadding !== undefined ? opts.bleedPadding : opts.fitPadding, DEFAULTS.bleedPadding),
      maxOverflow: finiteNumber(opts.maxOverflow, DEFAULTS.maxOverflow),
      scale: normalizeScale(opts.scale, DEFAULTS.pngScale),
      backgroundColor: opts.backgroundColor,
      watermark: opts.watermark,
      keepPageShadow: opts.keepPageShadow === true,
    });
    return captured.canvas;
  } catch (err) {
    throw new Error('SealedExport.getCanvas: ' + (err && err.message ? err.message : String(err)));
  }
}

/**
 * Render an element (or an existing canvas) to a PNG Blob. Never downloads.
 * @param {Element|string|HTMLCanvasElement} source
 * @param {object} [options]
 * @returns {Promise<Blob>}
 */
async function getBlob(source, options) {
  const opts = options || {};
  if (source && source.nodeType === 1 && source.tagName === 'CANVAS') {
    const copy = copyCanvas(source);
    if (opts.watermark) applyWatermark(copy, opts.watermark);
    try {
      return await canvasToBlob(copy, 'image/png');
    } finally {
      copy.width = 0;
      copy.height = 0;
    }
  }
  const canvas = await getCanvas(source, opts);
  try {
    return await canvasToBlob(canvas, 'image/png');
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Render an element to a PNG file and trigger a browser download.
 * @param {Element|string} elOrSelector
 * @param {object} [options]
 * @returns {Promise<{blob: Blob, filename: string, width: number, height: number, bytes: number}>}
 */
async function elToPng(elOrSelector, options) {
  const opts = options || {};
  const el = resolveSingleElement(elOrSelector, 'elToPng');
  const filename = ensureExtension(
    sanitizeFilename(opts.filename, DEFAULTS.pngFilename),
    '.png'
  );
  const scale = normalizeScale(opts.scale, DEFAULTS.pngScale);
  const bleed = opts.bleed === 'auto' ? 'auto' : Math.max(0, finiteNumber(opts.bleed, 0));
  const download = opts.download !== false;
  await waitForFonts();
  const progress = opts.onProgress;
  reportProgress(progress, { phase: 'start', page: 0, total: 1, filename: filename });

  let captured;
  try {
    captured = await captureElement(el, {
      pageMode: false,
      bleed: bleed,
      fitPadding: finiteNumber(opts.bleedPadding !== undefined ? opts.bleedPadding : opts.fitPadding, DEFAULTS.bleedPadding),
      maxOverflow: finiteNumber(opts.maxOverflow, DEFAULTS.maxOverflow),
      scale: scale,
      backgroundColor: opts.backgroundColor,
      watermark: opts.watermark,
      keepPageShadow: opts.keepPageShadow === true,
    });
  } catch (err) {
    throw new Error('SealedExport.elToPng: ' + (err && err.message ? err.message : String(err)));
  }

  const canvas = captured.canvas;
  const width = canvas.width;
  const height = canvas.height;
  let blob;
  try {
    blob = await canvasToBlob(canvas, 'image/png');
  } catch (err) {
    throw new Error('SealedExport.elToPng: could not encode PNG: ' + (err && err.message ? err.message : String(err)));
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
  if (download) triggerDownload(blob, filename);
  reportProgress(progress, { phase: 'done', page: 1, total: 1, filename: filename });
  return {
    blob: blob,
    filename: filename,
    width: width,
    height: height,
    bytes: blob.size,
    scale: scale,
    bleed: bleed,
    cropped: captured.cropped,
    overflowed: captured.overflowed,
  };
}

/**
 * Render 1..N A4 page elements into a PDF Blob without triggering a download.
 * @param {Array<Element>|NodeList|HTMLCollection|Element|string} pages
 * @param {object} [options]
 * @returns {Promise<Blob>}
 */
async function getPdfBlob(pages, options) {
  const opts = Object.assign({}, options || {}, { download: false });
  const result = await pageToPdf(pages, opts);
  return result.blob;
}

/**
 * Render 1..N A4 page elements into a multi-page A4 PDF and trigger a download.
 * @param {Array<Element>|NodeList|HTMLCollection|Element|string} pages
 * @param {object} [options]
 * @returns {Promise<{blob: Blob, filename: string, bytes: number, pageCount: number, pages: Array}>}
 */
async function pageToPdf(pages, options) {
  const opts = options || {};
  const els = resolveElements(pages, 'pageToPdf');
  if (!els.length) {
    throw new Error(
      'SealedExport.pageToPdf: no pages found. Pass an array/NodeList of rendered .page elements (or a selector).'
    );
  }
  for (let i = 0; i < els.length; i++) {
    if (!isHTMLElement(els[i])) {
      throw new Error(
        'SealedExport.pageToPdf: page ' + (i + 1) + ' is not a rendered HTML element.'
      );
    }
  }
  const filename = ensureExtension(
    sanitizeFilename(opts.filename, DEFAULTS.pdfFilename),
    '.pdf'
  );
  const scale = normalizeScale(opts.scale, DEFAULTS.pdfScale);
  const overflow = opts.overflow === 'fit' ? 'fit' : 'trim';
  const imageType = String(opts.imageType || 'JPEG').toUpperCase() === 'PNG' ? 'PNG' : 'JPEG';
  const imageQuality = clamp(finiteNumber(opts.imageQuality, DEFAULTS.jpegQuality), 0.5, 1);
  const maxOverflow = finiteNumber(opts.maxOverflow, DEFAULTS.maxOverflow);
  const fitPadding = finiteNumber(opts.fitPadding, DEFAULTS.fitPadding);
  const keepPageShadow = opts.keepPageShadow === true;
  const download = opts.download !== false;
  const total = els.length;
  const progress = opts.onProgress;

  await waitForFonts();
  reportProgress(progress, { phase: 'start', page: 0, total: total, filename: filename });

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  try {
    doc.setProperties({
      title: opts.title || 'Sealed 2026',
      subject: opts.subject || 'A private year-end letter keepsake',
      author: opts.author || '',
      creator: opts.creator || 'Sealed 2026',
      keywords: opts.keywords || 'Sealed 2026, year-end letter, keepsake',
    });
  } catch (err) {
    /* metadata is best-effort */
  }

  const pageShapes = [];
  const P_W = A4.widthMm;
  const P_H = A4.heightMm;

  for (let i = 0; i < total; i++) {
    reportProgress(progress, { phase: 'rendering', page: i + 1, total: total, filename: filename });
    let captured;
    try {
      captured = await captureElement(els[i], {
        pageMode: true,
        bleed: overflow === 'fit' ? 'auto' : 0,
        fitPadding: fitPadding,
        maxOverflow: maxOverflow,
        scale: scale,
        backgroundColor: opts.backgroundColor,
        watermark: opts.watermark,
        keepPageShadow: keepPageShadow,
        deriveMatte: overflow === 'fit',
        matteColor: opts.matteColor,
      });
    } catch (err) {
      throw new Error(
        'SealedExport.pageToPdf: failed to render page ' +
          (i + 1) +
          ' of ' +
          total +
          ': ' +
          (err && err.message ? err.message : String(err))
      );
    }

    let canvas = captured.canvas;
    try {
      // In 'fit' mode the expanded capture has transparent margins (and transparent
      // areas around overflowing children). JPEG would encode those as black, so
      // composite the capture onto the paper matte first, then draw the same matte
      // under the image on the PDF page.
      if (overflow === 'fit' && captured.matte) {
        const filled = document.createElement('canvas');
        filled.width = canvas.width;
        filled.height = canvas.height;
        const fctx = filled.getContext('2d');
        if (fctx) {
          fctx.fillStyle =
            'rgb(' + captured.matte.r + ', ' + captured.matte.g + ', ' + captured.matte.b + ')';
          fctx.fillRect(0, 0, filled.width, filled.height);
          fctx.drawImage(canvas, 0, 0);
        }
        try {
          canvas.width = 0;
          canvas.height = 0;
        } catch (err) {
          /* ignore */
        }
        canvas = filled;
      }
      if (i > 0) doc.addPage('a4', 'portrait');

      if (overflow === 'fit' && captured.matte) {
        doc.setFillColor(captured.matte.r, captured.matte.g, captured.matte.b);
        doc.rect(0, 0, P_W, P_H, 'F');
      }

      let dataUrl;
      try {
        dataUrl =
          imageType === 'PNG'
            ? canvas.toDataURL('image/png')
            : canvas.toDataURL('image/jpeg', imageQuality);
      } catch (err) {
        throw new Error(
          'canvas could not be encoded (a cross-origin image may have tainted the canvas; use data URLs or CORS-enabled images)'
        );
      }
      if (!dataUrl || dataUrl.indexOf('data:image/') !== 0 || dataUrl.length < 200) {
        throw new Error('canvas encoding produced an empty image (canvas may be too large or tainted)');
      }

      // Preserve aspect ratio and centre on the A4 page.
      const ratio = Math.min(P_W / canvas.width, P_H / canvas.height);
      let drawW = canvas.width * ratio;
      let drawH = canvas.height * ratio;
      let drawX = (P_W - drawW) / 2;
      let drawY = (P_H - drawH) / 2;
      // Guard against floating point drift when the image is already A4-proportioned.
      if (drawX < 0) drawX = 0;
      if (drawY < 0) drawY = 0;
      if (drawW > P_W) drawW = P_W;
      if (drawH > P_H) drawH = P_H;

      doc.addImage(dataUrl, imageType, drawX, drawY, drawW, drawH, undefined, 'FAST');
      pageShapes.push({
        page: i + 1,
        pixelWidth: canvas.width,
        pixelHeight: canvas.height,
        drawWidthMm: Math.round(drawW * 100) / 100,
        drawHeightMm: Math.round(drawH * 100) / 100,
        drawXmm: Math.round(drawX * 100) / 100,
        drawYmm: Math.round(drawY * 100) / 100,
        overflowed: !!captured.overflowed,
      });
      reportProgress(progress, { phase: 'page', page: i + 1, total: total, filename: filename });
    } catch (err) {
      if (err && err.message && err.message.indexOf('SealedExport.') === 0) throw err;
      throw new Error(
        'SealedExport.pageToPdf: failed to add page ' +
          (i + 1) +
          ' of ' +
          total +
          ': ' +
          (err && err.message ? err.message : String(err))
      );
    } finally {
      try {
        canvas.width = 0;
        canvas.height = 0;
      } catch (err) {
        /* ignore */
      }
    }
  }

  let actualPages = total;
  try {
    if (typeof doc.getNumberOfPages === 'function') actualPages = doc.getNumberOfPages();
  } catch (err) {
    /* fall back to total */
  }
  if (actualPages !== total) {
    throw new Error(
      'SealedExport.pageToPdf: expected ' + total + ' PDF pages but jsPDF produced ' + actualPages + '.'
    );
  }

  let blob;
  try {
    blob = doc.output('blob');
  } catch (err) {
    throw new Error(
      'SealedExport.pageToPdf: could not assemble PDF: ' + (err && err.message ? err.message : String(err))
    );
  }
  if (download) triggerDownload(blob, filename);
  reportProgress(progress, { phase: 'done', page: total, total: total, filename: filename });

  return {
    blob: blob,
    filename: filename,
    bytes: blob.size,
    pageCount: total,
    pageSize: { width: P_W, height: P_H, unit: 'mm' },
    pageSizePx: { width: A4.width, height: A4.height, unit: 'px' },
    scale: scale,
    imageType: imageType,
    overflow: overflow,
    pages: pageShapes,
  };
}

/* -------------------------------------------------------------------------- */
/* Global + module exports                                                    */
/* -------------------------------------------------------------------------- */

const SealedExport = {
  version: VERSION,
  A4: A4,
  DEFAULTS: DEFAULTS,
  pageToPdf: pageToPdf,
  elToPng: elToPng,
  getCanvas: getCanvas,
  getBlob: getBlob,
  getPdfBlob: getPdfBlob,
};

if (typeof window !== 'undefined') {
  window.SealedExport = SealedExport;
}

export { pageToPdf, elToPng, getCanvas, getBlob, getPdfBlob, A4, VERSION };
export default SealedExport;
