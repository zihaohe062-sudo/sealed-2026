#!/usr/bin/env node
/**
 * Sealed 2026 — export module test suite
 * ======================================
 * Run:  node tests/test-export.mjs        (from the project root)
 *
 * What it does
 *   1. Bundles src/exports.js with esbuild exactly like the browser app
 *      (IIFE, browser platform) -> tests/out/exports.bundle.js.
 *   2. Serves tests/ over local HTTP and loads tests/export-fixture.html in
 *      Playwright Chromium (cached headless shell; see CHROME below).
 *   3. Exercises window.SealedExport through real browser downloads and
 *      validates the actual bytes:
 *        - PDFs: 1, 2, 3, 4 pages; /Type /Page count; /Count; A4 MediaBox;
 *          embedded image count + pixel dimensions + DCT/Flate filters;
 *          jsPDF blob return; download event; independent decode with macOS
 *          sips where available.
 *        - PNGs: 1588x2246 letter (scale 2), 1080x1080 square share card and
 *          1080x1920 story card (scale 1), 120mm x 60mm tag in a scaled parent,
 *          overflow page trim vs bleed:'auto'.
 *        - Pixels (decoded PNGs): cream/sage/midnight paper, dark ink text,
 *          Chinese glyph regions, photos (incl. CSS background-image cover),
 *          burgundy/gold wax seals, ink stamp, photo shadow, watermark contrast
 *          and mode semantics (both / tile / diagonal / bottom), bleed capture
 *          in all four overflow directions.
 *        - API: pageToPdf, elToPng, getCanvas, getBlob, getPdfBlob; download:false;
 *          filename extension handling; empty/hidden/invalid input rejection;
 *          DOM integrity (no mutations, no leftover stages/anchors).
 *        - Mobile viewport (390x844): preview transforms differ; export still
 *          produces the natural 794x1123 page and 1080x1080 card.
 *
 * Outputs all land in tests/out/ (PDFs, PNGs, PDF first-page renders in
 * tests/out/pdf-check/, test-report.json). Exit code 0 iff every check passes.
 *
 * Environment overrides:
 *   SEALED_CHROMIUM   path to a Chromium executable (defaults to the cached
 *                     headless shell path below, then Playwright's default).
 */

import { build } from 'esbuild';
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const TESTS_DIR = path.dirname(__filename);
const ROOT = path.resolve(TESTS_DIR, '..');
const OUT = path.join(TESTS_DIR, 'out');
const FIXTURE = path.join(TESTS_DIR, 'export-fixture.html');
const ENTRY = path.join(ROOT, 'src', 'exports.js');
const BUNDLE = path.join(OUT, 'exports.bundle.js');
const PDF_CHECK_DIR = path.join(OUT, 'pdf-check');

const DEFAULT_CHROMIUM =
  process.env.CHROMIUM_PATH || undefined;

const A4 = { width: 794, height: 1123, widthMm: 210, heightMm: 297, widthPt: 595.28, heightPt: 841.89 };
const PLAYWRIGHT_VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules', 'playwright', 'package.json'), 'utf8')).version;
const WATERMARK_TEXT = 'Sealed 2026 · Free preview';

/* -------------------------------------------------------------------------- */
/* Tiny assertion / reporting harness                                         */
/* -------------------------------------------------------------------------- */

const checks = [];
let currentSection = '';
const timings = [];
const artifacts = [];

function section(name) {
  currentSection = name;
  console.log('\n── ' + name + ' ' + '─'.repeat(Math.max(4, 70 - name.length)));
}

function assert(name, condition, detail) {
  const ok = !!condition;
  checks.push({ section: currentSection, name, ok, detail: detail === undefined ? '' : String(detail) });
  const line = (ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined && detail !== '' ? '  ' + String(detail) : '');
  if (ok) console.log(line);
  else {
    console.error(line);
    const err = new Error('CHECK FAILED: ' + name + (detail ? ' — ' + detail : ''));
    err.isCheckFailure = true;
    throw err;
  }
  return ok;
}

function info(msg) {
  console.log('    · ' + msg);
}

function round(n, d = 2) {
  const p = Math.pow(10, d);
  return Math.round(n * p) / p;
}

function pct(n) {
  return (n * 100).toFixed(1) + '%';
}

async function recordArtifact(relPath, buffer, extra) {
  const abs = path.join(OUT, relPath);
  await fsp.mkdir(path.dirname(abs), { recursive: true });
  if (buffer) await fsp.writeFile(abs, buffer);
  const stat = await fsp.stat(abs);
  const entry = Object.assign({ file: relPath, bytes: stat.size }, extra || {});
  artifacts.push(entry);
  return entry;
}

/* -------------------------------------------------------------------------- */
/* PDF structural inspection (no external dependency)                         */
/* -------------------------------------------------------------------------- */

function inspectPdf(buffer) {
  const text = buffer.toString('latin1');
  const header = text.slice(0, 8);
  const pageCount = (text.match(/\/Type\s*\/Page(?!s)\b/g) || []).length;
  const counts = Array.from(text.matchAll(/\/Count\s+(\d+)/g)).map((m) => Number(m[1]));
  const mediaBoxes = Array.from(text.matchAll(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/g)).map((m) => ({
    x1: Number(m[1]),
    y1: Number(m[2]),
    x2: Number(m[3]),
    y2: Number(m[4]),
    width: Number(m[3]) - Number(m[1]),
    height: Number(m[4]) - Number(m[2]),
  }));

  // Image XObjects: inspect a window around each /Subtype /Image marker.
  const images = [];
  const imageRe = /\/Subtype\s*\/Image/g;
  let m;
  while ((m = imageRe.exec(text))) {
    const chunk = text.slice(Math.max(0, m.index - 300), Math.min(text.length, m.index + 600));
    const w = /\/Width\s+(\d+)/.exec(chunk);
    const h = /\/Height\s+(\d+)/.exec(chunk);
    const f = /\/Filter\s*\/([A-Za-z0-9]+)/.exec(chunk);
    const len = /\/Length\s+(\d+)/.exec(chunk);
    images.push({
      width: w ? Number(w[1]) : null,
      height: h ? Number(h[1]) : null,
      filter: f ? f[1] : null,
      length: len ? Number(len[1]) : null,
    });
  }

  return {
    bytes: buffer.length,
    header,
    eof: /%%EOF\s*$/.test(text),
    hasXref: /\nxref\s/.test(text) || /\r\nxref\s/.test(text),
    hasTrailer: /trailer\s*<</.test(text),
    pageCount,
    counts,
    mediaBoxes,
    images,
    dctCount: (text.match(/\/Filter\s*\/DCTDecode/g) || []).length,
    flateCount: (text.match(/\/Filter\s*\/FlateDecode/g) || []).length,
  };
}

function sipsRenderPdf(pdfRelPath, outRelPath) {
  if (process.platform !== 'darwin' || !fs.existsSync('/usr/bin/sips')) {
    return { skipped: true, reason: 'sips is only available on macOS' };
  }
  const pdfAbs = path.join(OUT, pdfRelPath);
  const outAbs = path.join(OUT, outRelPath);
  fs.mkdirSync(path.dirname(outAbs), { recursive: true });
  const res = spawnSync('/usr/bin/sips', ['-s', 'format', 'png', pdfAbs, '--out', outAbs], { encoding: 'utf8' });
  if (res.status !== 0 || !fs.existsSync(outAbs)) {
    return { ok: false, error: ((res.stderr || '') + ' ' + (res.stdout || '')).trim().slice(0, 240) };
  }
  const png = fs.readFileSync(outAbs);
  const meta = parsePng(png);
  return { ok: true, width: meta.width, height: meta.height, bytes: png.length, file: outRelPath };
}

/* -------------------------------------------------------------------------- */
/* Minimal PNG parser + RGBA decoder (enough for html2canvas canvas PNGs)     */
/* -------------------------------------------------------------------------- */

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function parsePng(buffer) {
  if (!buffer || buffer.length < 33 || !buffer.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Not a PNG file (bad signature)');
  }
  let off = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let sawIhdr = false;
  let sawIend = false;
  const idat = [];
  while (off + 8 <= buffer.length) {
    const len = buffer.readUInt32BE(off);
    const type = buffer.toString('ascii', off + 4, off + 8);
    const data = buffer.subarray(off + 8, off + 8 + len);
    off += 12 + len;
    if (type === 'IHDR') {
      sawIhdr = true;
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      sawIend = true;
      break;
    }
  }
  if (!sawIhdr || !sawIend) throw new Error('PNG missing IHDR/IEND');
  return {
    bytes: buffer.length,
    width,
    height,
    bitDepth,
    colorType,
    interlace,
    idat,
    colorTypeName: colorType === 6 ? 'RGBA' : colorType === 2 ? 'RGB' : String(colorType),
  };
}

function decodePng(buffer) {
  const meta = parsePng(buffer);
  if (meta.bitDepth !== 8 || meta.interlace !== 0 || (meta.colorType !== 6 && meta.colorType !== 2)) {
    throw new Error('Unsupported PNG layout for decoder: bitDepth=' + meta.bitDepth + ' colorType=' + meta.colorType + ' interlace=' + meta.interlace);
  }
  const bpp = meta.colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(meta.idat));
  const stride = meta.width * bpp;
  const data = Buffer.alloc(meta.height * stride);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < meta.height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const cur = data.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      let v = line[x];
      if (filter === 1) v = (v + a) & 0xff;
      else if (filter === 2) v = (v + b) & 0xff;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        v = (v + pr) & 0xff;
      } else if (filter !== 0) {
        throw new Error('Unsupported PNG filter ' + filter);
      }
      cur[x] = v;
    }
    prev = cur;
  }
  return { width: meta.width, height: meta.height, bpp, data, meta };
}

function pixel(img, x, y) {
  const xi = Math.min(img.width - 1, Math.max(0, Math.round(x)));
  const yi = Math.min(img.height - 1, Math.max(0, Math.round(y)));
  const i = (yi * img.width + xi) * img.bpp;
  return [img.data[i], img.data[i + 1], img.data[i + 2], img.bpp === 4 ? img.data[i + 3] : 255];
}

function luma(r, g, b) {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/** Pixel statistics in a normalized (0..1) rectangle of an image. */
function regionStats(img, rect) {
  const x0 = Math.max(0, Math.floor(rect.x * img.width));
  const y0 = Math.max(0, Math.floor(rect.y * img.height));
  const x1 = Math.min(img.width, Math.ceil((rect.x + rect.w) * img.width));
  const y1 = Math.min(img.height, Math.ceil((rect.y + rect.h) * img.height));
  let n = 0;
  let sumL = 0;
  let sumL2 = 0;
  let dark = 0;
  let ink72 = 0;
  let bright55 = 0;
  let bright70 = 0;
  let burgundy = 0;
  let gold = 0;
  let warm = 0;
  let chroma = 0;
  let minL = 1;
  let maxL = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const [r, g, b] = pixel(img, x, y);
      const l = luma(r, g, b);
      n++;
      sumL += l;
      sumL2 += l * l;
      if (l < 0.4) dark++;
      if (l < 0.72) ink72++;
      if (l > 0.55) bright55++;
      if (l > 0.7) bright70++;
      if (r > 90 && r > g + 35 && r > b + 30) burgundy++;
      if (r > 150 && g > 100 && b < 150 && r > b + 40) gold++;
      if (r - b > 18 && r > 90) warm++;
      chroma += Math.max(r, g, b) - Math.min(r, g, b);
      if (l < minL) minL = l;
      if (l > maxL) maxL = l;
    }
  }
  const meanL = sumL / n;
  return {
    n,
    meanL: round(meanL, 3),
    sdL: round(Math.sqrt(Math.max(0, sumL2 / n - meanL * meanL)), 3),
    minL: round(minL, 2),
    maxL: round(maxL, 2),
    darkFrac: round(dark / n, 4),
    ink72Frac: round(ink72 / n, 4),
    bright55Frac: round(bright55 / n, 4),
    bright70Frac: round(bright70 / n, 4),
    burgundyFrac: round(burgundy / n, 4),
    goldFrac: round(gold / n, 4),
    warmFrac: round(warm / n, 4),
    meanChroma: round(chroma / n, 1),
  };
}

function probeRect(probes, id, key) {
  const p = probes[id] && probes[id][key];
  if (!p) throw new Error('Missing probe ' + id + '/' + key);
  return p;
}

/** Compare two equally sized images; returns change fractions overall / mid / bottom. */
function compareImages(clean, marked, label) {
  if (clean.width !== marked.width || clean.height !== marked.height) {
    throw new Error((label || 'images') + ' dimensions differ: ' + clean.width + 'x' + clean.height + ' vs ' + marked.width + 'x' + marked.height);
  }
  const W = clean.width;
  const H = clean.height;
  let changed = 0;
  let midChanged = 0;
  let midN = 0;
  let bottomChanged = 0;
  let bottomN = 0;
  let cleanLumaChanged = 0;
  let markedLumaChanged = 0;
  let cleanLumaAll = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * clean.bpp;
      const j = (y * W + x) * marked.bpp;
      const cr = clean.data[i], cg = clean.data[i + 1], cb = clean.data[i + 2];
      const mr = marked.data[j], mg = marked.data[j + 1], mb = marked.data[j + 2];
      const cl = luma(cr, cg, cb);
      cleanLumaAll += cl;
      const delta = Math.abs(cr - mr) + Math.abs(cg - mg) + Math.abs(cb - mb);
      const isChanged = delta > 18;
      const yf = y / H;
      if (yf >= 0.15 && yf <= 0.85) {
        midN++;
        if (isChanged) midChanged++;
      }
      if (yf >= 0.86) {
        bottomN++;
        if (isChanged) bottomChanged++;
      }
      if (isChanged) {
        changed++;
        cleanLumaChanged += cl;
        markedLumaChanged += luma(mr, mg, mb);
      }
    }
  }
  const total = W * H;
  return {
    width: W,
    height: H,
    changed,
    changedFrac: round(changed / total, 4),
    midChangedFrac: round(midN ? midChanged / midN : 0, 4),
    bottomChangedFrac: round(bottomN ? bottomChanged / bottomN : 0, 4),
    cleanLumaChanged: round(changed ? cleanLumaChanged / changed : 0, 3),
    markedLumaChanged: round(changed ? markedLumaChanged / changed : 0, 3),
    cleanMeanLuma: round(cleanLumaAll / total, 3),
  };
}

/** Find the opaque page rectangle inside a bleed:'auto' PNG (transparent margins). */
function findOpaquePageBounds(img) {
  const alphaAt = (x, y) => {
    const i = (y * img.width + x) * img.bpp;
    return img.bpp === 4 ? img.data[i + 3] : 255;
  };
  const rowY = Math.min(img.height - 1, Math.round(img.height * 0.42));
  const colX = Math.min(img.width - 1, Math.round(img.width * 0.55));
  let left = -1;
  let right = -1;
  for (let x = 0; x < img.width; x++) {
    if (alphaAt(x, rowY) > 128) {
      if (left < 0) left = x;
      right = x;
    }
  }
  let top = -1;
  let bottom = -1;
  for (let y = 0; y < img.height; y++) {
    if (alphaAt(colX, y) > 128) {
      if (top < 0) top = y;
      bottom = y;
    }
  }
  return { left, right, top, bottom, width: right - left + 1, height: bottom - top + 1 };
}

/* -------------------------------------------------------------------------- */
/* Browser download helper                                                    */
/* -------------------------------------------------------------------------- */

async function downloadExport(page, fn, arg, filename) {
  const timeout = 120000;
  const dlPromise = page.waitForEvent('download', { timeout }).then(
    (d) => d,
    () => null
  );
  const started = Date.now();
  let result;
  try {
    result = await page.evaluate(fn, arg);
  } catch (err) {
    // The download promise resolves/rejects later; swallow it.
    dlPromise.catch(() => {});
    throw err;
  }
  const download = await dlPromise;
  const ms = Date.now() - started;
  if (!download) throw new Error('No browser download event fired for ' + filename);
  const dest = path.join(OUT, filename);
  await download.saveAs(dest);
  const buffer = await fsp.readFile(dest);
  const suggested = download.suggestedFilename();
  if (!buffer.length) throw new Error('Downloaded file is empty: ' + filename);
  timings.push({ step: filename, ms });
  return { result, buffer, suggested, ms, path: dest };
}

/* -------------------------------------------------------------------------- */
/* Static server for tests/                                                   */
/* -------------------------------------------------------------------------- */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
};

function startStaticServer(rootDir) {
  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      let rel = decodeURIComponent(url.pathname);
      if (rel === '/') rel = '/export-fixture.html';
      const abs = path.resolve(rootDir, '.' + rel);
      if (!abs.startsWith(rootDir + path.sep) && abs !== rootDir) {
        res.writeHead(403);
        res.end('forbidden');
        return;
      }
      if (!fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
        res.writeHead(404);
        res.end('not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(fs.readFileSync(abs));
    } catch (err) {
      res.writeHead(500);
      res.end(String(err && err.message ? err.message : err));
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

/* -------------------------------------------------------------------------- */
/* Main                                                                       */
/* -------------------------------------------------------------------------- */

const startedAt = Date.now();
let report = null;
let browser = null;
let serverHandle = null;

async function main() {
  // Refresh only this suite's automated outputs; leave manual verification
  // artifacts (README.md, contact sheets, pdf-check/full renders, integration-*.png,
  // integration-app-letter.pdf) untouched when the suite is re-run.
  await fsp.mkdir(OUT, { recursive: true });
  const stalePatterns = [
    /^exports\.bundle\.js$/,
    /^fixture-probes\.json$/,
    /^fixture-preview\.png$/,
    /^test-report\.json$/,
    /^letter-.*\.(pdf|png)$/,
    /^share-(square|story|square-free|story-free|square-tile|square-diagonal|square-bottom|square-blob)\.png$/,
    /^watermark-midnight\.png$/,
    /^sealed-2026-gift-tag\.png$/,
    /^overflow-(trim|fit)\.pdf$/,
    /^overflow-page(-bleed)?\.png$/,
    /^raw-.*\.pdf$/,
    /^mobile-.*\.png$/,
  ];
  for (const name of await fsp.readdir(OUT)) {
    if (stalePatterns.some((re) => re.test(name))) {
      await fsp.rm(path.join(OUT, name), { force: true });
    }
  }

  // 1. Build the browser bundle with esbuild (no Node builtins allowed).
  const buildResult = await build({
    entryPoints: [ENTRY],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['chrome100'],
    outfile: BUNDLE,
    minify: false,
    legalComments: 'none',
    logLevel: 'warning',
    metafile: true,
  });
  const bundleBytes = (await fsp.stat(BUNDLE)).size;
  console.log('Built ' + path.relative(ROOT, BUNDLE) + ' (' + bundleBytes + ' bytes) from ' + path.relative(ROOT, ENTRY));
  const bundleText = await fsp.readFile(BUNDLE, 'utf8');
  assert('esbuild bundles exports.js for the browser (IIFE)', bundleBytes > 500000, bundleBytes + ' bytes');
  assert('bundle exposes window.SealedExport', bundleText.includes('window.SealedExport'), 'global assignment present');
  assert('bundle has no unresolved Node builtins', !/\brequire\(["'](fs|path|http|zlib|child_process)["']\)/.test(bundleText), 'no fs/path/http requires');

  // 2. Static server + fixture sanity.
  assert('fixture tests/export-fixture.html exists', fs.existsSync(FIXTURE), path.relative(ROOT, FIXTURE));
  const fixtureStat = await fsp.stat(FIXTURE);
  assert('fixture is self-contained and realistic', fixtureStat.size > 300000, fixtureStat.size + ' bytes with embedded photos + inline SVG seals');
  serverHandle = await startStaticServer(TESTS_DIR);
  const url = 'http://127.0.0.1:' + serverHandle.port + '/export-fixture.html';
  info('Serving tests/ at ' + url);

  // 3. Launch Chromium (cached headless shell; default Playwright download is missing).
  let chromePath = process.env.SEALED_CHROMIUM || DEFAULT_CHROMIUM;
  if (!fs.existsSync(chromePath)) {
    try {
      chromePath = chromium.executablePath();
    } catch (err) {
      /* ignore */
    }
  }
  if (!chromePath || !fs.existsSync(chromePath)) {
    throw new Error(
      'Chromium executable not found. Set SEALED_CHROMIUM or install Playwright Chromium. Tried: ' + (process.env.SEALED_CHROMIUM || DEFAULT_CHROMIUM)
    );
  }
  info('Chromium: ' + chromePath);
  browser = await chromium.launch({ executablePath: chromePath, headless: true });

  const desktopContext = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
    deviceScaleFactor: 1,
    acceptDownloads: true,
  });
  const page = await desktopContext.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err && err.message ? err.message : err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__fixtureReady === true, null, { timeout: 30000 });
  const fixtureError = await page.evaluate(() => window.__fixtureError);
  assert('fixture loads and fonts/images are ready', fixtureError === null, fixtureError || 'no fixture error');

  // 4. Fixture diagnostics + probes.
  section('Fixture integrity & preview transforms');
  const fixtureInfo = await page.evaluate(() => {
    const stage = document.getElementById('letter-stage');
    const shareStage = document.getElementById('share-stage');
    const page1 = document.getElementById('page-1');
    const square = document.getElementById('share-square');
    const mm = document.getElementById('mm-card');
    const cs = getComputedStyle(stage);
    const pageRect = page1.getBoundingClientRect();
    const sqRect = square.getBoundingClientRect();
    const mmRect = mm.getBoundingClientRect();
    const headingFont = getComputedStyle(page1.querySelector('h1')).fontFamily;
    const bodyFont = getComputedStyle(page1.querySelector('.cover-lede')).fontFamily;
    const zhFont = getComputedStyle(page1.querySelector('.cover-zh')).fontFamily;
    const probes = {};
    for (const id of ['page-1', 'page-2', 'page-3', 'page-4', 'share-square', 'share-story', 'mm-card', 'overflow-page']) {
      const root = document.getElementById(id);
      const rr = root.getBoundingClientRect();
      const o = {};
      for (const el of root.querySelectorAll('[data-probe]')) {
        const r = el.getBoundingClientRect();
        const k = el.dataset.probe;
        if (!o[k]) {
          o[k] = {
            x: +((r.left - rr.left) / rr.width).toFixed(4),
            y: +((r.top - rr.top) / rr.height).toFixed(4),
            w: +(r.width / rr.width).toFixed(4),
            h: +(r.height / rr.height).toFixed(4),
          };
        }
      }
      probes[id] = o;
    }
    const imgs = Array.from(document.images).map((im) => ({ alt: im.alt, naturalWidth: im.naturalWidth, naturalHeight: im.naturalHeight }));
    return {
      pageCount: document.querySelectorAll('#letter-stage .page').length,
      page1: { offsetW: page1.offsetWidth, offsetH: page1.offsetHeight, rectW: +pageRect.width.toFixed(2), rectH: +pageRect.height.toFixed(2) },
      square: { offsetW: square.offsetWidth, offsetH: square.offsetHeight, rectW: +sqRect.width.toFixed(2), rectH: +sqRect.height.toFixed(2) },
      mm: { offsetW: mm.offsetWidth, offsetH: mm.offsetHeight, rectW: +mmRect.width.toFixed(2), rectH: +mmRect.height.toFixed(2) },
      letterTransform: cs.transform,
      shareTransform: shareStage ? getComputedStyle(shareStage).transform : 'none',
      headingFont,
      bodyFont,
      zhFont,
      coverObjectFit: getComputedStyle(document.querySelector('.cover-photo img')).objectFit,
      coverObjectPosition: getComputedStyle(document.querySelector('.cover-photo img')).objectPosition,
      fonts: {
        serif: document.fonts.check('20px "Sealed Serif"'),
        song: document.fonts.check('20px "Sealed Song"'),
        hand: document.fonts.check('20px "Sealed Hand"'),
        sans: document.fonts.check('20px "Sealed Sans"'),
      },
      seals: document.querySelectorAll('svg.seal-svg').length,
      imgs,
      probes,
    };
  });
  await fsp.writeFile(path.join(OUT, 'fixture-probes.json'), JSON.stringify(fixtureInfo.probes, null, 2));
  const probes = fixtureInfo.probes;
  assert('fixture has 4 letter pages', fixtureInfo.pageCount === 4, 'pages=' + fixtureInfo.pageCount);
  assert('each .page is naturally 794x1123', fixtureInfo.page1.offsetW === 794 && fixtureInfo.page1.offsetH === 1123, fixtureInfo.page1.offsetW + 'x' + fixtureInfo.page1.offsetH);
  assert('letter preview is CSS-transform-scaled (0.36x)', fixtureInfo.letterTransform !== 'none' && Math.abs(fixtureInfo.page1.rectW / 794 - 0.36) < 0.01, fixtureInfo.letterTransform + ' → rect ' + fixtureInfo.page1.rectW + 'x' + fixtureInfo.page1.rectH);
  assert('share cards are natural 1080x1080 / 1080x1920 inside a 0.34x parent', fixtureInfo.square.offsetW === 1080 && fixtureInfo.square.offsetH === 1080 && fixtureInfo.square.rectW < 400, 'square offset ' + fixtureInfo.square.offsetW + 'x' + fixtureInfo.square.offsetH + ', visual ' + fixtureInfo.square.rectW);
  assert('120mm x 60mm tag is ~453.5x226.8 CSS px inside a 0.8x parent', fixtureInfo.mm.offsetW === 454 && fixtureInfo.mm.offsetH === 227 && fixtureInfo.mm.rectW < 380, 'offset ' + fixtureInfo.mm.offsetW + 'x' + fixtureInfo.mm.offsetH + ', visual ' + fixtureInfo.mm.rectW);
  assert('custom font families resolve (Sealed Serif + Sealed Song, local system faces)', /Sealed Serif/.test(fixtureInfo.headingFont) && /Sealed Song/.test(fixtureInfo.zhFont), 'heading=' + fixtureInfo.headingFont.slice(0, 42) + '…');
  assert('fixture images decoded (data-URI photo + bokeh)', fixtureInfo.imgs.length === 2 && fixtureInfo.imgs.every((im) => im.naturalWidth > 0), fixtureInfo.imgs.map((im) => im.naturalWidth + 'x' + im.naturalHeight).join(', '));
  assert('inline SVG wax seals present', fixtureInfo.seals >= 8, fixtureInfo.seals + ' seals');
  assert('fixture photo frame uses object-fit: cover (mirrors app .page-photo img)', fixtureInfo.coverObjectFit === 'cover', fixtureInfo.coverObjectFit + ' / ' + fixtureInfo.coverObjectPosition);
  assert('CSS custom properties inherited from .studio ancestor', /Iowan Old Style|Sealed Serif/.test(fixtureInfo.headingFont), 'heading font stack resolved');
  // Snapshot the live fixture for visual review (previews are scaled; pages stay natural size).
  const fixtureShot = await page.screenshot({ fullPage: true });
  const fixtureShotMeta = parsePng(fixtureShot);
  await recordArtifact('fixture-preview.png', fixtureShot, { kind: 'screenshot', width: fixtureShotMeta.width, height: fixtureShotMeta.height, note: 'live fixture at 1440px; CSS-scaled previews (0.36x/0.34x/0.8x), natural-size pages/cards' });

  // 5. PDFs: 1..4 pages, trim default, PNG embedding, overflow trim/fit.
  section('PDF export (1..4 pages, A4, embedded images, trim/fit)');

  const pdfSummary = {};
  async function checkPdf(name, result, opts) {
    const { buffer, suggested } = result;
    const pdf = inspectPdf(buffer);
    pdfSummary[name] = pdf;
    await recordArtifact(name + '.pdf', buffer, { kind: 'pdf', pages: pdf.pageCount, embeddedImages: pdf.images.length, bytes: pdf.bytes });
    assert(name + ': suggested filename is ' + name + '.pdf', suggested === name + '.pdf', 'got ' + suggested);
    assert(name + ': file starts with %PDF header', pdf.header.startsWith('%PDF-1.'), pdf.header.trim());
    assert(name + ': file ends with %%EOF, has xref + trailer', pdf.eof && pdf.hasXref && pdf.hasTrailer, 'eof=' + pdf.eof + ' xref=' + pdf.hasXref + ' trailer=' + pdf.hasTrailer);
    assert(name + ': page count from /Type /Page == ' + opts.pages, pdf.pageCount === opts.pages, 'found ' + pdf.pageCount + '; /Count=' + JSON.stringify(pdf.counts));
    assert(name + ': /Count matches ' + opts.pages, pdf.counts.some((c) => c === opts.pages), 'counts=' + JSON.stringify(pdf.counts));
    assert(name + ': ' + opts.pages + ' A4 MediaBox(es) (595.28 x 841.89 pt)', pdf.mediaBoxes.length === opts.pages && pdf.mediaBoxes.every((b) => Math.abs(b.width - A4.widthPt) < 0.1 && Math.abs(b.height - A4.heightPt) < 0.1), pdf.mediaBoxes.map((b) => round(b.width, 2) + 'x' + round(b.height, 2)).join(', '));
    assert(name + ': embedded image XObject count == ' + opts.pages, pdf.images.length === opts.pages, 'images=' + pdf.images.length);
    assert(name + ': embedded images carry valid pixel dimensions', pdf.images.every((im) => im.width > 500 && im.height > 500), pdf.images.map((im) => im.width + 'x' + im.height).join(', '));
    if (opts.imageType === 'PNG') {
      assert(name + ': PNG pages are embedded losslessly (FlateDecode, no DCT)', pdf.images.every((im) => im.filter === 'FlateDecode') && pdf.dctCount === 0, 'filters=' + JSON.stringify(pdf.images.map((im) => im.filter)) + ' flate=' + pdf.flateCount + ' dct=' + pdf.dctCount);
    } else {
      assert(name + ': JPEG pages are embedded as DCTDecode streams', pdf.images.every((im) => im.filter === 'DCTDecode') && pdf.dctCount === opts.pages, 'filters=' + JSON.stringify(pdf.images.map((im) => im.filter)) + ' dct=' + pdf.dctCount);
    }
    const minBytesPerPage = opts.imageType === 'PNG' ? 150000 : 100000;
    assert(name + ': non-trivial file size (>' + Math.round(minBytesPerPage / 1024) + 'KB/page)', pdf.bytes > minBytesPerPage * opts.pages, pdf.bytes + ' bytes');
    // Embedded image dimensions should reflect html2canvas scale (2.2 by default -> ~1746x2470).
    if (opts.expectedImage) {
      const im = pdf.images[0];
      assert(
        name + ': embedded page raster is high resolution (~' + opts.expectedImage.width + 'x' + opts.expectedImage.height + ')',
        Math.abs(im.width - opts.expectedImage.width) <= 6 && Math.abs(im.height - opts.expectedImage.height) <= 6,
        im.width + 'x' + im.height
      );
      if (opts.imageType !== 'PNG') {
        assert(name + ': page raster preserves A4 aspect ratio', Math.abs(im.width / im.height - 794 / 1123) < 0.005, 'ratio=' + round(im.width / im.height, 4));
      }
    }
    // jsPDF return shape (from evaluate) & download timing.
    const r = result.result || {};
    assert(name + ': pageToPdf resolves with { blob, filename, bytes, pageCount, pages }', r.blobIsBlob === true && r.filename === name + '.pdf' && r.bytes === pdf.bytes && r.pageCount === opts.pages && Array.isArray(r.pages) && r.pages.length === opts.pages, JSON.stringify({ blobIsBlob: r.blobIsBlob, bytes: r.bytes, pageCount: r.pageCount }));
    const expectedOverflow = opts.expectedOverflow || 'trim';
    if (expectedOverflow === 'trim') {
      assert(name + ': default overflow mode is trim', r.overflow === 'trim', 'overflow=' + r.overflow);
      assert(name + ': result pages report trim draw geometry', r.pages.every((p) => p.overflowed === false && Math.abs(p.drawHeightMm - A4.heightMm) < 0.2), r.pages.map((p) => p.drawWidthMm + 'x' + p.drawHeightMm + 'mm').join(', '));
    } else {
      assert(name + ': overflow mode is fit', r.overflow === 'fit', 'overflow=' + r.overflow);
    }

    // Independent decoder: sips opens the PDF and renders page 1.
    const sips = sipsRenderPdf(name + '.pdf', path.join('pdf-check', name + '-p1.png'));
    if (!sips.skipped) {
      // sips renders PDF pages at 72 DPI: A4 = 595x842 px; verifies the PDF decodes outside jsPDF.
      assert(name + ': macOS sips independently opens & renders page 1', sips.ok && sips.width >= 590 && sips.width <= 600 && sips.height >= 836 && sips.height <= 848 && Math.abs(sips.width / sips.height - 794 / 1123) < 0.01, sips.ok ? sips.width + 'x' + sips.height + ' px' : sips.error);
      await recordArtifact(path.join('pdf-check', name + '-p1.png'), null, { kind: 'pdf-first-page-render', from: name + '.pdf', width: sips.width, height: sips.height });
    } else {
      info('sips check skipped: ' + sips.reason);
    }
    return pdf;
  }

  // 1 page — also tests single-element input, default scale (2.2), custom filename without extension.
  const pdf1 = await downloadExport(
    page,
    async () => {
      const r = await window.SealedExport.pageToPdf(document.getElementById('page-1'), { filename: 'letter-1page' });
      return { filename: r.filename, bytes: r.bytes, pageCount: r.pageCount, pages: r.pages, overflow: r.overflow, imageType: r.imageType, scale: r.scale, blobIsBlob: r.blob instanceof Blob, blobType: r.blob.type };
    },
    null,
    'letter-1page.pdf'
  );
  assert('1-page PDF: default scale is 2.2', pdf1.result.scale === 2.2, 'scale=' + pdf1.result.scale);
  assert('1-page PDF: blob type is application/pdf', pdf1.result.blobType === 'application/pdf', pdf1.result.blobType);
  await checkPdf('letter-1page', pdf1, { pages: 1, imageType: 'JPEG', expectedImage: { width: 1746, height: 2470 } });

  // 2 pages — array input.
  const pdf2 = await downloadExport(
    page,
    async () => {
      const p = Array.from(document.querySelectorAll('#letter-stage .page')).slice(0, 2);
      const r = await window.SealedExport.pageToPdf(p, { filename: 'letter-2pages.pdf' });
      return { filename: r.filename, bytes: r.bytes, pageCount: r.pageCount, pages: r.pages, overflow: r.overflow, imageType: r.imageType, scale: r.scale, blobIsBlob: r.blob instanceof Blob };
    },
    null,
    'letter-2pages.pdf'
  );
  await checkPdf('letter-2pages', pdf2, { pages: 2, imageType: 'JPEG', expectedImage: { width: 1746, height: 2470 } });

  // 3 pages — array input.
  const pdf3 = await downloadExport(
    page,
    async () => {
      const p = Array.from(document.querySelectorAll('#letter-stage .page')).slice(0, 3);
      const r = await window.SealedExport.pageToPdf(p, { filename: 'letter-3pages' });
      return { filename: r.filename, bytes: r.bytes, pageCount: r.pageCount, pages: r.pages, overflow: r.overflow, imageType: r.imageType, scale: r.scale, blobIsBlob: r.blob instanceof Blob };
    },
    null,
    'letter-3pages.pdf'
  );
  await checkPdf('letter-3pages', pdf3, { pages: 3, imageType: 'JPEG', expectedImage: { width: 1746, height: 2470 } });

  // 4 pages — NodeList input (what the app will pass), full letter.
  const pdf4 = await downloadExport(
    page,
    async () => {
      const p = document.querySelectorAll('#letter-stage .page');
      const r = await window.SealedExport.pageToPdf(p, { filename: 'letter-4pages.pdf' });
      return { filename: r.filename, bytes: r.bytes, pageCount: r.pageCount, pages: r.pages, overflow: r.overflow, imageType: r.imageType, scale: r.scale, blobIsBlob: r.blob instanceof Blob };
    },
    null,
    'letter-4pages.pdf'
  );
  const pdf4Info = await checkPdf('letter-4pages', pdf4, { pages: 4, imageType: 'JPEG', expectedImage: { width: 1746, height: 2470 } });
  assert('4-page PDF: per-page embedded rasters are distinct (content pages differ)', new Set(pdf4Info.images.map((im) => im.length)).size >= 2, 'stream lengths=' + PDF_LENGTHS(pdf4Info));
  function PDF_LENGTHS(info) {
    return info.images.map((im) => Math.round((im.length || 0) / 1024) + 'KB').join(', ');
  }
  assert('4-page PDF: every page maps 1:1 to A4 height (preserved aspect, centred)', pdf4.result.pages.every((p) => Math.abs(p.drawHeightMm - A4.heightMm) < 0.15 && p.drawXmm >= 0 && p.drawXmm < 0.2), pdf4.result.pages.map((p) => p.drawWidthMm + 'x' + p.drawHeightMm + 'mm').join(', '));

  // Lossless PNG-embedded PDF (option coverage; bigger file, Flate streams).
  const pdfPng = await downloadExport(
    page,
    async () => {
      const r = await window.SealedExport.pageToPdf([document.getElementById('page-1')], { filename: 'letter-1page-png', imageType: 'PNG' });
      return { filename: r.filename, bytes: r.bytes, pageCount: r.pageCount, pages: r.pages, overflow: r.overflow, imageType: r.imageType, scale: r.scale, blobIsBlob: r.blob instanceof Blob };
    },
    null,
    'letter-1page-png.pdf'
  );
  const pdfPngInfo = await checkPdf('letter-1page-png', pdfPng, { pages: 1, imageType: 'PNG', expectedImage: { width: 1746, height: 2470 } });
  assert('PNG PDF: lossless page is larger than JPEG version', pdfPngInfo.bytes > pdf1.buffer.length * 1.3, (pdfPngInfo.bytes / 1024).toFixed(0) + 'KB vs ' + (pdf1.buffer.length / 1024).toFixed(0) + 'KB');

  // Overflow page: default trim cuts at the A4 page edge.
  const ovTrim = await downloadExport(
    page,
    async () => {
      const r = await window.SealedExport.pageToPdf(document.getElementById('overflow-page'), { filename: 'overflow-trim' });
      return { filename: r.filename, bytes: r.bytes, pageCount: r.pageCount, pages: r.pages, overflow: r.overflow, imageType: r.imageType, scale: r.scale, blobIsBlob: r.blob instanceof Blob };
    },
    null,
    'overflow-trim.pdf'
  );
  const ovTrimInfo = await checkPdf('overflow-trim', ovTrim, { pages: 1, imageType: 'JPEG', expectedImage: { width: 1746, height: 2470 } });
  assert('overflow trim: page edge exactly A4 ratio (out-of-bounds clipped at trim)', Math.abs(ovTrimInfo.images[0].width / ovTrimInfo.images[0].height - 794 / 1123) < 0.005, 'embedded ' + ovTrimInfo.images[0].width + 'x' + ovTrimInfo.images[0].height);

  // Overflow page with overflow:'fit' — captures ribbon/seal/stamp/disc and fits onto A4.
  const ovFit = await downloadExport(
    page,
    async () => {
      const r = await window.SealedExport.pageToPdf(document.getElementById('overflow-page'), { filename: 'overflow-fit.pdf', overflow: 'fit' });
      return { filename: r.filename, bytes: r.bytes, pageCount: r.pageCount, pages: r.pages, overflow: r.overflow, imageType: r.imageType, scale: r.scale, blobIsBlob: r.blob instanceof Blob };
    },
    null,
    'overflow-fit.pdf'
  );
  const ovFitInfo = await checkPdf('overflow-fit', ovFit, { pages: 1, imageType: 'JPEG', expectedImage: null, expectedOverflow: 'fit' });
  assert('overflow fit: expanded capture is wider than the trimmed page raster', ovFitInfo.images[0].width > ovTrimInfo.images[0].width + 100, ovFitInfo.images[0].width + ' vs ' + ovTrimInfo.images[0].width + ' px');
  assert('overflow fit: expanded capture aspect differs from A4 (layout preserved, fitted + matte)', Math.abs(ovFitInfo.images[0].width / ovFitInfo.images[0].height - 794 / 1123) > 0.02, 'fit ratio=' + round(ovFitInfo.images[0].width / ovFitInfo.images[0].height, 3) + ' vs A4 ' + round(794 / 1123, 3));
  // Capture aspect 0.741 is wider than A4 (0.707) -> fit by width (210mm), height 283.26mm, centred vertically in 297mm.
  assert('overflow fit: expanded capture is fitted inside A4, width-constrained and vertically centred', ovFit.result.pages[0].overflowed === true && Math.abs(ovFit.result.pages[0].drawWidthMm - A4.widthMm) < 0.2 && ovFit.result.pages[0].drawHeightMm > 270 && ovFit.result.pages[0].drawHeightMm < 290 && ovFit.result.pages[0].drawYmm > 3 && Math.abs(ovFit.result.pages[0].drawYmm * 2 + ovFit.result.pages[0].drawHeightMm - A4.heightMm) < 0.2, JSON.stringify(ovFit.result.pages[0]));
  assert('overflow fit: overall page is A4 (MediaBox unchanged)', ovFitInfo.mediaBoxes[0] && Math.abs(ovFitInfo.mediaBoxes[0].width - A4.widthPt) < 0.1 && Math.abs(ovFitInfo.mediaBoxes[0].height - A4.heightPt) < 0.1, 'MediaBox ' + round(ovFitInfo.mediaBoxes[0].width, 2) + 'x' + round(ovFitInfo.mediaBoxes[0].height, 2));
  assert('overflow fit: result reports overflow: fit', ovFit.result.overflow === 'fit', 'overflow=' + ovFit.result.overflow);
  // Inspect the independently rendered PDF page: the fit matte must be paper-coloured, not black.
  const fitRenderPath = path.join(OUT, 'pdf-check', 'overflow-fit-p1.png');
  if (fs.existsSync(fitRenderPath)) {
    const fitRender = decodePng(fs.readFileSync(fitRenderPath));
    const corners = [
      [8, 8],
      [fitRender.width - 8, 8],
      [8, fitRender.height - 8],
      [fitRender.width - 8, fitRender.height - 8],
    ].map(([x, y]) => pixel(fitRender, x, y));
    const cornerMeanL = corners.reduce((sum, p) => sum + luma(p[0], p[1], p[2]), 0) / corners.length;
    assert('overflow fit: matte backdrop is paper-coloured (no black/transparent JPEG leak)', cornerMeanL > 0.68 && corners.every((p) => p[3] === 255), 'corner meanL=' + round(cornerMeanL, 3) + ' rgb ' + corners.map((p) => p.slice(0, 3).join('/')).join(' '));
  }

  // Raw PDF blob without download: download:false + getPdfBlob.
  section('Raw blobs & download control');
  const noDlPdf = page.waitForEvent('download', { timeout: 1300 }).then(() => true, () => false);
  const pdfBlobRes = await page.evaluate(async () => {
    const p = document.getElementById('page-1');
    const r = await window.SealedExport.pageToPdf(p, { download: false, scale: 1.5, filename: 'raw-download-false' });
    const arr = new Uint8Array(await r.blob.arrayBuffer());
    let binary = '';
    for (let i = 0; i < arr.length; i += 0x8000) binary += String.fromCharCode.apply(null, arr.subarray(i, i + 0x8000));
    return { filename: r.filename, pageCount: r.pageCount, bytes: r.bytes, isBlob: r.blob instanceof Blob, type: r.blob.type, b64: btoa(binary), pages: r.pages };
  });
  const sawDownload = await noDlPdf;
  assert('pageToPdf({download:false}) does not trigger a download', sawDownload === false, 'download event=' + sawDownload);
  const rawPdfBuf = Buffer.from(pdfBlobRes.b64, 'base64');
  const rawPdfInfo = inspectPdf(rawPdfBuf);
  await recordArtifact('raw-pageToPdf-download-false.pdf', rawPdfBuf, { kind: 'pdf', pages: rawPdfInfo.pageCount, bytes: rawPdfBuf.length, note: 'raw blob from pageToPdf({download:false}) at scale 1.5' });
  assert('pageToPdf({download:false}) returns the raw PDF blob bytes', pdfBlobRes.isBlob && pdfBlobRes.type === 'application/pdf' && rawPdfBuf.length === pdfBlobRes.bytes && rawPdfInfo.pageCount === 1, rawPdfBuf.length + ' bytes, pageCount=' + rawPdfInfo.pageCount);
  assert('download:false respects custom scale (1.5 → ~1191x1684 raster)', Math.abs(rawPdfInfo.images[0].width - 1191) <= 6 && Math.abs(rawPdfInfo.images[0].height - 1684) <= 6, rawPdfInfo.images[0].width + 'x' + rawPdfInfo.images[0].height);
  assert('download:false keeps extension normalisation (raw-download-false → .pdf)', pdfBlobRes.filename === 'raw-download-false.pdf', pdfBlobRes.filename);

  const noDlBlobPdf = page.waitForEvent('download', { timeout: 1300 }).then(() => true, () => false);
  const getPdfBlobRes = await page.evaluate(async () => {
    const blob = await window.SealedExport.getPdfBlob([document.getElementById('page-1')], { scale: 1.5 });
    const arr = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    for (let i = 0; i < arr.length; i += 0x8000) binary += String.fromCharCode.apply(null, arr.subarray(i, i + 0x8000));
    return { isBlob: blob instanceof Blob, type: blob.type, bytes: blob.size, b64: btoa(binary) };
  });
  const sawBlobDownload = await noDlBlobPdf;
  const pdfBlobBuf = Buffer.from(getPdfBlobRes.b64, 'base64');
  const pdfBlobInfo = inspectPdf(pdfBlobBuf);
  await recordArtifact('raw-getPdfBlob.pdf', pdfBlobBuf, { kind: 'pdf', pages: pdfBlobInfo.pageCount, bytes: pdfBlobBuf.length, note: 'raw blob from getPdfBlob() at scale 1.5' });
  assert('getPdfBlob returns a raw PDF Blob without downloading', sawBlobDownload === false && getPdfBlobRes.isBlob && getPdfBlobRes.type === 'application/pdf' && pdfBlobBuf.length === getPdfBlobRes.bytes && pdfBlobInfo.pageCount === 1, pdfBlobInfo.pageCount + ' page, ' + pdfBlobBuf.length + ' bytes, download=' + sawBlobDownload);

  // Progress callback phases (for the app's export progress UI).
  const progressRes = await page.evaluate(async () => {
    window.__sealedProgress = [];
    const r = await window.SealedExport.pageToPdf([document.getElementById('page-1')], {
      download: false,
      scale: 0.5,
      filename: 'progress-test',
      onProgress: (p) => window.__sealedProgress.push({ phase: p.phase, page: p.page, total: p.total, filename: p.filename }),
    });
    return { phases: window.__sealedProgress, pageCount: r.pageCount, bytes: r.bytes };
  });
  assert('onProgress reports start → rendering → page → done', JSON.stringify(progressRes.phases.map((p) => p.phase)) === JSON.stringify(['start', 'rendering', 'page', 'done']), JSON.stringify(progressRes.phases));
  assert('onProgress pages/total/filename are populated', progressRes.phases.every((p) => p.total === 1 && p.filename === 'progress-test.pdf' && (p.phase === 'start' ? p.page === 0 : p.page === 1)), JSON.stringify(progressRes.phases));

  // Export while the app page is scrolled (offscreen stage + scrollX/Y:0 must be independent of scroll).
  const scrollRes = await page.evaluate(async () => {
    window.scrollTo(0, 420);
    const y = window.scrollY;
    const c = await window.SealedExport.getCanvas(document.getElementById('share-square'), { scale: 0.5 });
    const ctx = c.getContext('2d');
    const px = Array.from(ctx.getImageData(20, 20, 1, 1).data);
    window.scrollTo(0, 0);
    return { scrollY: y, w: c.width, h: c.height, px };
  });
  assert('export works while the app is scrolled (stage is viewport-independent)', scrollRes.scrollY > 300 && scrollRes.w === 540 && scrollRes.h === 540 && scrollRes.px[0] > 235 && scrollRes.px[1] > 225, 'scrollY=' + scrollRes.scrollY + ', canvas=' + scrollRes.w + 'x' + scrollRes.h + ', corner rgb(' + scrollRes.px.slice(0, 3).join(',') + ')');

  // 6. Letter PNGs (clean + free preview watermark) at scale 2.
  section('Letter PNG (scale 2 → 1588x2246) & free-preview watermark');
  const letterClean = await downloadExport(
    page,
    async () => {
      const r = await window.SealedExport.elToPng(document.getElementById('page-1'), { filename: 'letter-page1.png', scale: 2 });
      return { filename: r.filename, width: r.width, height: r.height, bytes: r.bytes, isBlob: r.blob instanceof Blob, type: r.blob.type, scale: r.scale, bleed: r.bleed, cropped: r.cropped, overflowed: r.overflowed };
    },
    null,
    'letter-page1.png'
  );
  const letterFree = await downloadExport(
    page,
    async () => {
      const r = await window.SealedExport.elToPng(document.getElementById('page-1'), { filename: 'letter-page1-free.png', scale: 2, watermark: 'Sealed 2026 · Free preview' });
      return { filename: r.filename, width: r.width, height: r.height, bytes: r.bytes, isBlob: r.blob instanceof Blob, type: r.blob.type, scale: r.scale };
    },
    null,
    'letter-page1-free.png'
  );
  await recordArtifact('letter-page1.png', letterClean.buffer, { kind: 'png', width: 1588, height: 2246, note: 'clean letter PNG at scale 2 (1588x2246)' });
  await recordArtifact('letter-page1-free.png', letterFree.buffer, { kind: 'png', width: 1588, height: 2246, note: 'free-preview watermark: both (tile + bottom label) at scale 2' });
  const letterCleanMeta = parsePng(letterClean.buffer);
  const letterFreeMeta = parsePng(letterFree.buffer);
  const letterCleanImg = decodePng(letterClean.buffer);
  const letterFreeImg = decodePng(letterFree.buffer);
  assert('letter PNG: suggested filename is letter-page1.png', letterClean.suggested === 'letter-page1.png', letterClean.suggested);
  assert('letter PNG: exact 1588x2246 pixels (2x A4)', letterCleanMeta.width === 1588 && letterCleanMeta.height === 2246, letterCleanMeta.width + 'x' + letterCleanMeta.height);
  assert('letter PNG: RGBA PNG, decoded size matches IHDR', letterCleanMeta.colorType === 6 && letterCleanMeta.bitDepth === 8 && letterCleanImg.width === 1588 && letterCleanImg.height === 2246, letterCleanMeta.colorTypeName + ' ' + letterCleanMeta.bitDepth + '-bit');
  assert('letter PNG: elToPng result reports exact dimensions & PNG blob', letterClean.result.width === 1588 && letterClean.result.height === 2246 && letterClean.result.bytes === letterClean.buffer.length && letterClean.result.isBlob && letterClean.result.type === 'image/png', JSON.stringify({ w: letterClean.result.width, h: letterClean.result.height, bytes: letterClean.result.bytes }));
  assert('letter PNG: free preview keeps exact 1588x2246 dimensions', letterFreeMeta.width === 1588 && letterFreeMeta.height === 2246, letterFreeMeta.width + 'x' + letterFreeMeta.height);

  const p1Bg = pixel(letterCleanImg, 40, 40);
  const p1Heading = regionStats(letterCleanImg, probeRect(probes, 'page-1', 'heading'));
  const p1Chinese = regionStats(letterCleanImg, probeRect(probes, 'page-1', 'chinese'));
  const p1Photo = regionStats(letterCleanImg, probeRect(probes, 'page-1', 'photo'));
  const p1Seal = regionStats(letterCleanImg, probeRect(probes, 'page-1', 'seal'));
  const p1Sig = regionStats(letterCleanImg, probeRect(probes, 'page-1', 'signature'));
  assert('letter PNG: cream paper background at corner', p1Bg[0] > 235 && p1Bg[1] > 225 && p1Bg[2] > 200 && p1Bg[0] > p1Bg[2], 'rgb(' + p1Bg.slice(0, 3).join(',') + ')');
  assert('letter PNG: serif heading rendered as dark ink', p1Heading.ink72Frac > 0.06 && p1Heading.darkFrac > 0.04, 'ink=' + pct(p1Heading.ink72Frac) + ' dark=' + pct(p1Heading.darkFrac));
  assert('letter PNG: Chinese heading rendered (ink pixels in Chinese band)', p1Chinese.ink72Frac > 0.04 && p1Chinese.meanL < 0.95, 'ink=' + pct(p1Chinese.ink72Frac) + ' meanL=' + p1Chinese.meanL);
  assert('letter PNG: data-URI photo rendered (variance + warm hues)', p1Photo.sdL > 0.1 && p1Photo.warmFrac > 0.3 && p1Photo.meanChroma > 25, 'sd=' + p1Photo.sdL + ' warm=' + pct(p1Photo.warmFrac) + ' chroma=' + p1Photo.meanChroma);
  assert('letter PNG: burgundy wax seal rendered', p1Seal.burgundyFrac > 0.2 && p1Seal.meanChroma > 40, 'burgundy=' + pct(p1Seal.burgundyFrac) + ' chroma=' + p1Seal.meanChroma);
  assert('letter PNG: handwritten ink signature rendered in accent red', p1Sig.ink72Frac > 0.05 && p1Sig.burgundyFrac > 0.02, 'ink=' + pct(p1Sig.ink72Frac) + ' burgundy=' + pct(p1Sig.burgundyFrac));
  // Photo-frame box-shadow: scan below the rotated photo frame for a shadow band darker than adjacent paper.
  const photoProbe = probeRect(probes, 'page-1', 'photo');
  const shadowCx = Math.round((photoProbe.x + photoProbe.w * 0.5) * 1588);
  const photoBottom = Math.round((photoProbe.y + photoProbe.h) * 2246);
  let minShadowL = 1;
  let paperRefL = 1;
  for (let dy = 24; dy <= 70; dy += 2) {
    const yy = photoBottom + dy;
    if (yy >= 2246) break;
    const sp = pixel(letterCleanImg, shadowCx, yy);
    const sl = luma(sp[0], sp[1], sp[2]);
    if (sl < minShadowL) minShadowL = sl;
    const pp = pixel(letterCleanImg, 24, yy);
    const pl = luma(pp[0], pp[1], pp[2]);
    if (Math.abs(dy - 48) < 2) paperRefL = pl;
  }
  assert('letter PNG: photo frame drop shadow rendered on paper', minShadowL < paperRefL - 0.03, 'shadow minL=' + round(minShadowL, 3) + ' vs paper L=' + round(paperRefL, 3));

  const letterDiff = compareImages(letterCleanImg, letterFreeImg, 'letter');
  assert('letter watermark: clean vs free PNG differ (tile + label applied)', letterDiff.changedFrac > 0.02, 'changed=' + pct(letterDiff.changedFrac) + ' of pixels');
  assert('letter watermark: tiled diagonal text covers the middle of the page', letterDiff.midChangedFrac > 0.01, 'mid band changed=' + pct(letterDiff.midChangedFrac));
  assert('letter watermark: bottom label changes the footer band', letterDiff.bottomChangedFrac > 0.02, 'bottom band changed=' + pct(letterDiff.bottomChangedFrac));
  assert('letter watermark: auto contrast picks dark ink on cream', letterDiff.markedLumaChanged < letterDiff.cleanLumaChanged - 0.05, 'clean changed L=' + letterDiff.cleanLumaChanged + ' → marked L=' + letterDiff.markedLumaChanged);

  // 7. Share cards (scale 1 exact dimensions) + watermark modes.
  section('Share cards (1080x1080 / 1080x1920, scale 1) & watermark modes');
  const squareClean = await downloadExport(
    page,
    async () => {
      const r = await window.SealedExport.elToPng(document.getElementById('share-square'), { filename: 'share-square.png', scale: 1 });
      return { filename: r.filename, width: r.width, height: r.height, bytes: r.bytes, isBlob: r.blob instanceof Blob, type: r.blob.type };
    },
    null,
    'share-square.png'
  );
  const storyClean = await downloadExport(
    page,
    async () => {
      const r = await window.SealedExport.elToPng(document.getElementById('share-story'), { filename: 'share-story.png', scale: 1 });
      return { filename: r.filename, width: r.width, height: r.height, bytes: r.bytes, isBlob: r.blob instanceof Blob, type: r.blob.type };
    },
    null,
    'share-story.png'
  );
  await recordArtifact('share-square.png', squareClean.buffer, { kind: 'png', width: 1080, height: 1080, note: 'clean square share card at scale 1' });
  await recordArtifact('share-story.png', storyClean.buffer, { kind: 'png', width: 1080, height: 1920, note: 'clean story share card at scale 1' });
  const squareCleanMeta = parsePng(squareClean.buffer);
  const storyCleanMeta = parsePng(storyClean.buffer);
  const squareCleanImg = decodePng(squareClean.buffer);
  const storyCleanImg = decodePng(storyClean.buffer);
  assert('share square: exact 1080x1080 pixels at scale 1', squareCleanMeta.width === 1080 && squareCleanMeta.height === 1080 && squareClean.result.width === 1080 && squareClean.result.height === 1080, squareCleanMeta.width + 'x' + squareCleanMeta.height);
  assert('share story: exact 1080x1920 pixels at scale 1', storyCleanMeta.width === 1080 && storyCleanMeta.height === 1920 && storyClean.result.width === 1080 && storyClean.result.height === 1920, storyCleanMeta.width + 'x' + storyCleanMeta.height);
  assert('share cards are exact 1:1 pixel captures (no preview-scale leakage)', squareClean.suggested === 'share-square.png' && storyClean.suggested === 'share-story.png', squareClean.suggested + ', ' + storyClean.suggested);

  const sqPhoto = regionStats(squareCleanImg, probeRect(probes, 'share-square', 'photo'));
  const sqQuote = regionStats(squareCleanImg, probeRect(probes, 'share-square', 'quote'));
  const sqZh = regionStats(squareCleanImg, probeRect(probes, 'share-square', 'chinese'));
  const sqSeal = regionStats(squareCleanImg, probeRect(probes, 'share-square', 'seal'));
  const sqBg = pixel(squareCleanImg, 24, 24);
  assert('square card: cream paper background', sqBg[0] > 235 && sqBg[1] > 225 && sqBg[2] > 200, 'rgb(' + sqBg.slice(0, 3).join(',') + ')');
  assert('square card: quote rendered in dark ink', sqQuote.ink72Frac > 0.05 && sqQuote.darkFrac > 0.04, 'ink=' + pct(sqQuote.ink72Frac));
  assert('square card: Chinese line rendered', sqZh.ink72Frac > 0.05, 'ink=' + pct(sqZh.ink72Frac));
  assert('square card: CSS background-image photo (cover) rendered', sqPhoto.warmFrac > 0.3 && sqPhoto.sdL > 0.08 && sqPhoto.meanChroma > 25, 'sd=' + sqPhoto.sdL + ' warm=' + pct(sqPhoto.warmFrac) + ' chroma=' + sqPhoto.meanChroma);
  assert('square card: burgundy seal overlaps photo/paper boundary', sqSeal.burgundyFrac > 0.25 && sqSeal.meanChroma > 40, 'burgundy=' + pct(sqSeal.burgundyFrac));

  const stPhoto = regionStats(storyCleanImg, probeRect(probes, 'share-story', 'photo'));
  const stQuote = regionStats(storyCleanImg, probeRect(probes, 'share-story', 'quote'));
  const stZh = regionStats(storyCleanImg, probeRect(probes, 'share-story', 'chinese'));
  const stSeal = regionStats(storyCleanImg, probeRect(probes, 'share-story', 'seal'));
  const stCream = pixel(storyCleanImg, 36, 1300);
  assert('story card: cream lower panel', stCream[0] > 220 && stCream[1] > 210 && stCream[2] > 185 && stCream[0] > stCream[2], 'rgb(' + stCream.slice(0, 3).join(',') + ')');
  assert('story card: quote rendered in dark ink on cream', stQuote.ink72Frac > 0.05 && stQuote.darkFrac > 0.04, 'ink=' + pct(stQuote.ink72Frac));
  assert('story card: Chinese line rendered', stZh.ink72Frac > 0.03, 'ink=' + pct(stZh.ink72Frac));
  assert('story card: photo band rendered (cover, warm sunset)', stPhoto.warmFrac > 0.25 && stPhoto.sdL > 0.1 && stPhoto.meanChroma > 25, 'sd=' + stPhoto.sdL + ' warm=' + pct(stPhoto.warmFrac));
  assert('story card: burgundy wax seal rendered over photo/panel seam', stSeal.burgundyFrac > 0.25, 'burgundy=' + pct(stSeal.burgundyFrac));

  // Free-preview share cards via elToPng downloads.
  const squareFree = await downloadExport(
    page,
    async () => {
      const r = await window.SealedExport.elToPng(document.getElementById('share-square'), { filename: 'share-square-free.png', scale: 1, watermark: { text: 'Sealed 2026 · Free preview', mode: 'both' } });
      return { filename: r.filename, width: r.width, height: r.height, bytes: r.bytes };
    },
    null,
    'share-square-free.png'
  );
  const storyFree = await downloadExport(
    page,
    async () => {
      const r = await window.SealedExport.elToPng(document.getElementById('share-story'), { filename: 'share-story-free.png', scale: 1, watermark: 'Sealed 2026 · Free preview' });
      return { filename: r.filename, width: r.width, height: r.height, bytes: r.bytes };
    },
    null,
    'share-story-free.png'
  );
  await recordArtifact('share-square-free.png', squareFree.buffer, { kind: 'png', width: 1080, height: 1080, note: 'free-preview watermark both (tile + bottom label)' });
  await recordArtifact('share-story-free.png', storyFree.buffer, { kind: 'png', width: 1080, height: 1920, note: 'free-preview watermark both (auto contrast; default string watermark)' });
  const squareFreeMeta = parsePng(squareFree.buffer);
  const storyFreeMeta = parsePng(storyFree.buffer);
  const squareFreeImg = decodePng(squareFree.buffer);
  const storyFreeImg = decodePng(storyFree.buffer);
  assert('watermarked square keeps exact 1080x1080', squareFreeMeta.width === 1080 && squareFreeMeta.height === 1080, squareFreeMeta.width + 'x' + squareFreeMeta.height);
  assert('watermarked story keeps exact 1080x1920', storyFreeMeta.width === 1080 && storyFreeMeta.height === 1920, storyFreeMeta.width + 'x' + storyFreeMeta.height);
  const sqDiff = compareImages(squareCleanImg, squareFreeImg, 'square');
  const stDiff = compareImages(storyCleanImg, storyFreeImg, 'story');
  assert('square free card: watermark visibly changes pixels (tile + label)', sqDiff.changedFrac > 0.03 && sqDiff.midChangedFrac > 0.01 && sqDiff.bottomChangedFrac > 0.02, 'all=' + pct(sqDiff.changedFrac) + ' mid=' + pct(sqDiff.midChangedFrac) + ' bottom=' + pct(sqDiff.bottomChangedFrac));
  assert('square free card: auto contrast uses dark ink + dark pill on paper', sqDiff.markedLumaChanged < sqDiff.cleanLumaChanged - 0.04, 'clean L=' + sqDiff.cleanLumaChanged + ' → marked L=' + sqDiff.markedLumaChanged);
  assert('story free card: watermark visible across photo + cream panel', stDiff.changedFrac > 0.03 && stDiff.midChangedFrac > 0.01 && stDiff.bottomChangedFrac > 0.01, 'all=' + pct(stDiff.changedFrac) + ' mid=' + pct(stDiff.midChangedFrac) + ' bottom=' + pct(stDiff.bottomChangedFrac));

  // Watermark modes (in-page pixel diffs; artifact renders saved from the same canvases).
  const modeRes = await page.evaluate(async (text) => {
    const el = document.getElementById('share-square');
    const clean = await window.SealedExport.getCanvas(el, { scale: 1 });
    const modes = {};
    const dataUrls = {};
    for (const mode of ['both', 'tile', 'diagonal', 'bottom']) {
      const c = await window.SealedExport.getCanvas(el, { scale: 1, watermark: { text, mode } });
      modes[mode] = c;
      dataUrls[mode] = c.toDataURL('image/png');
    }
    function stats(a, b) {
      const ad = a.getContext('2d').getImageData(0, 0, a.width, a.height).data;
      const bd = b.getContext('2d').getImageData(0, 0, b.width, b.height).data;
      const H = a.height, W = a.width;
      let changed = 0, midChanged = 0, midN = 0, bottomChanged = 0, bottomN = 0, cleanL = 0, markedL = 0, cleanAll = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const cr = ad[i], cg = ad[i + 1], cb = ad[i + 2], mr = bd[i], mg = bd[i + 1], mb = bd[i + 2];
        const cl = (0.2126 * cr + 0.7152 * cg + 0.0722 * cb) / 255;
        const ml = (0.2126 * mr + 0.7152 * mg + 0.0722 * mb) / 255;
        cleanAll += cl;
        const delta = Math.abs(cr - mr) + Math.abs(cg - mg) + Math.abs(cb - mb);
        const yf = y / H;
        if (yf >= 0.15 && yf <= 0.85) { midN++; if (delta > 18) midChanged++; }
        if (yf >= 0.86) { bottomN++; if (delta > 18) bottomChanged++; }
        if (delta > 18) { changed++; cleanL += cl; markedL += ml; }
      }
      return {
        changedFrac: +(changed / (W * H)).toFixed(4),
        midChangedFrac: +(midChanged / midN).toFixed(4),
        bottomChangedFrac: +(bottomChanged / bottomN).toFixed(4),
        cleanMeanLuma: +(cleanAll / (W * H)).toFixed(3),
        cleanLumaChanged: +(changed ? cleanL / changed : 0).toFixed(3),
        markedLumaChanged: +(changed ? markedL / changed : 0).toFixed(3),
        changed,
      };
    }
    const out = { stats: {}, dataUrls, dims: {} };
    for (const mode of ['both', 'tile', 'diagonal', 'bottom']) {
      out.stats[mode] = stats(clean, modes[mode]);
      out.dims[mode] = { w: modes[mode].width, h: modes[mode].height };
    }
    return out;
  }, WATERMARK_TEXT);
  for (const mode of ['tile', 'diagonal', 'bottom']) {
    await recordArtifact('share-square-' + mode + '.png', Buffer.from(modeRes.dataUrls[mode].split(',')[1], 'base64'), { kind: 'png', width: 1080, height: 1080, watermarkMode: mode });
  }
  assert('watermark mode tile: diagonal text across middle, no bottom-only restriction', modeRes.stats.tile.midChangedFrac > 0.01 && modeRes.stats.tile.bottomChangedFrac > 0.01, 'mid=' + pct(modeRes.stats.tile.midChangedFrac) + ' bottom=' + pct(modeRes.stats.tile.bottomChangedFrac));
  assert('watermark mode diagonal: single large diagonal text crosses the middle', modeRes.stats.diagonal.midChangedFrac > 0.01 && modeRes.stats.diagonal.changedFrac > 0.01, 'mid=' + pct(modeRes.stats.diagonal.midChangedFrac) + ' all=' + pct(modeRes.stats.diagonal.changedFrac));
  assert('watermark mode bottom: only the bottom label band changes', modeRes.stats.bottom.midChangedFrac === 0 && modeRes.stats.bottom.bottomChangedFrac > 0.02, 'mid=' + pct(modeRes.stats.bottom.midChangedFrac) + ' bottom=' + pct(modeRes.stats.bottom.bottomChangedFrac));
  assert('watermark mode both: tile + label (more changed pixels than tile alone)', modeRes.stats.both.midChangedFrac > 0.01 && modeRes.stats.both.bottomChangedFrac > modeRes.stats.tile.bottomChangedFrac && modeRes.stats.both.changed > modeRes.stats.tile.changed, 'both=' + pct(modeRes.stats.both.changedFrac) + ' tile=' + pct(modeRes.stats.tile.changedFrac) + ' bottom band ' + pct(modeRes.stats.both.bottomChangedFrac) + ' vs ' + pct(modeRes.stats.tile.bottomChangedFrac));
  assert('watermark mode both: dark ink on light card (auto contrast)', modeRes.stats.both.markedLumaChanged < modeRes.stats.both.cleanLumaChanged - 0.04, 'clean changed L=' + modeRes.stats.both.cleanLumaChanged + ' → marked L=' + modeRes.stats.both.markedLumaChanged);
  assert('watermark modes all keep 1080x1080 exact dimensions', Object.values(modeRes.dims).every((d) => d.w === 1080 && d.h === 1080), JSON.stringify(modeRes.dims));

  // 8. Theme pages 3 & 4 (sage CSS background-photo, midnight dark + auto light watermark).
  section('Sage & midnight pages (CSS background photo, dark theme, light watermark)');
  const page3 = await downloadExport(
    page,
    async () => {
      const r = await window.SealedExport.elToPng(document.getElementById('page-3'), { filename: 'letter-page3-sage.png', scale: 1 });
      return { filename: r.filename, width: r.width, height: r.height, bytes: r.bytes };
    },
    null,
    'letter-page3-sage.png'
  );
  await recordArtifact('letter-page3-sage.png', page3.buffer, { kind: 'png', width: 794, height: 1123, note: 'sage theme page: CSS background-photo cards, gradient panel, gold seal' });
  const p3img = decodePng(page3.buffer);
  assert('sage page: 794x1123 at scale 1', p3img.width === 794 && p3img.height === 1123, p3img.width + 'x' + p3img.height);
  const p3Bg = pixel(p3img, 24, 24);
  const p3Heading = regionStats(p3img, probeRect(probes, 'page-3', 'heading'));
  const p3Zh = regionStats(p3img, probeRect(probes, 'page-3', 'chinese'));
  const p3Polaroid = regionStats(p3img, probeRect(probes, 'page-3', 'polaroid'));
  const p3BgPhoto = regionStats(p3img, probeRect(probes, 'page-3', 'bg-photo'));
  const p3Panel = regionStats(p3img, probeRect(probes, 'page-3', 'green-panel'));
  const p3Seal = regionStats(p3img, probeRect(probes, 'page-3', 'seal'));
  assert('sage page: sage-green paper background (G channel dominant)', p3Bg[1] > p3Bg[0] - 3 && p3Bg[1] > p3Bg[2] + 4 && luma(p3Bg[0], p3Bg[1], p3Bg[2]) > 0.8, 'rgb(' + p3Bg.slice(0, 3).join(',') + ')');
  assert('sage page: serif title rendered', p3Heading.ink72Frac > 0.03, 'ink=' + pct(p3Heading.ink72Frac));
  assert('sage page: Chinese title rendered', p3Zh.ink72Frac > 0.015, 'ink=' + pct(p3Zh.ink72Frac));
  assert('sage page: <img> polaroid photo rendered (dark bokeh, high variance)', p3Polaroid.sdL > 0.15 && p3Polaroid.darkFrac > 0.3, 'sd=' + p3Polaroid.sdL + ' dark=' + pct(p3Polaroid.darkFrac));
  assert('sage page: CSS background-image photo card rendered (cover)', p3BgPhoto.warmFrac > 0.2 && p3BgPhoto.sdL > 0.1 && p3BgPhoto.meanChroma > 20, 'sd=' + p3BgPhoto.sdL + ' warm=' + pct(p3BgPhoto.warmFrac));
  assert('sage page: dark green gradient panel rendered', p3Panel.meanL < 0.55 && p3Panel.darkFrac > 0.6, 'meanL=' + p3Panel.meanL);
  assert('sage page: gold wax seal inside gradient panel rendered', p3Seal.goldFrac > 0.2 && p3Seal.meanChroma > 40, 'gold=' + pct(p3Seal.goldFrac) + ' chroma=' + p3Seal.meanChroma);

  const midnightRes = await page.evaluate(async (text) => {
    const el = document.getElementById('page-4');
    const clean = await window.SealedExport.getCanvas(el, { scale: 1 });
    const marked = await window.SealedExport.getCanvas(el, { scale: 1, watermark: text });
    const ad = clean.getContext('2d').getImageData(0, 0, clean.width, clean.height).data;
    const bd = marked.getContext('2d').getImageData(0, 0, marked.width, marked.height).data;
    const W = clean.width, H = clean.height;
    let changed = 0, cleanL = 0, markedL = 0, midChanged = 0, midN = 0, bottomChanged = 0, bottomN = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const cr = ad[i], cg = ad[i + 1], cb = ad[i + 2], mr = bd[i], mg = bd[i + 1], mb = bd[i + 2];
      const cl = (0.2126 * cr + 0.7152 * cg + 0.0722 * cb) / 255;
      const ml = (0.2126 * mr + 0.7152 * mg + 0.0722 * mb) / 255;
      const yf = y / H;
      const delta = Math.abs(cr - mr) + Math.abs(cg - mg) + Math.abs(cb - mb);
      if (yf >= 0.15 && yf <= 0.85) { midN++; if (delta > 18) midChanged++; }
      if (yf >= 0.86) { bottomN++; if (delta > 18) bottomChanged++; }
      if (delta > 18) { changed++; cleanL += cl; markedL += ml; }
    }
    return {
      changedFrac: +(changed / (W * H)).toFixed(4),
      midChangedFrac: +(midChanged / midN).toFixed(4),
      bottomChangedFrac: +(bottomChanged / bottomN).toFixed(4),
      cleanLumaChanged: +(changed ? cleanL / changed : 0).toFixed(3),
      markedLumaChanged: +(changed ? markedL / changed : 0).toFixed(3),
      dims: { w: marked.width, h: marked.height },
      data: marked.toDataURL('image/png'),
    };
  }, WATERMARK_TEXT);
  await recordArtifact('watermark-midnight.png', Buffer.from(midnightRes.data.split(',')[1], 'base64'), { kind: 'png', width: 794, height: 1123, note: 'page 4 with light auto-contrast watermark' });
  const midnightImg = decodePng(Buffer.from(midnightRes.data.split(',')[1], 'base64'));
  assert('midnight page: watermark mode "both" applied at 794x1123', midnightRes.dims.w === 794 && midnightRes.dims.h === 1123 && midnightRes.changedFrac > 0.03 && midnightRes.midChangedFrac > 0.01, 'changed=' + pct(midnightRes.changedFrac) + ' mid=' + pct(midnightRes.midChangedFrac));
  assert('midnight page: auto contrast flips to light watermark on dark paper', midnightRes.markedLumaChanged > midnightRes.cleanLumaChanged + 0.05, 'clean changed L=' + midnightRes.cleanLumaChanged + ' → marked L=' + midnightRes.markedLumaChanged);
  const mBgPts = [[24, 24], [770, 24], [400, 24], [24, 1100], [770, 1100]].map(([x, y]) => pixel(midnightImg, x, y));
  const mBgL = mBgPts.reduce((sum, p) => sum + luma(p[0], p[1], p[2]), 0) / mBgPts.length;
  const mQuote = regionStats(midnightImg, probeRect(probes, 'page-4', 'quote'));
  const mZh = regionStats(midnightImg, probeRect(probes, 'page-4', 'chinese'));
  const mSeal = regionStats(midnightImg, probeRect(probes, 'page-4', 'seal'));
  assert('midnight page: dark ink-blue background (low luminance across edges)', mBgL < 0.2 && mBgPts.every((p) => p[2] >= p[0] - 4), 'mean corner L=' + round(mBgL, 3) + ', rgb ' + mBgPts.map((p) => p.slice(0, 3).join('/')).join(' '));
  assert('midnight page: cream quote + gold Chinese rendered on dark paper', mQuote.bright55Frac > 0.05 && mZh.bright55Frac > 0.02, 'quote bright=' + pct(mQuote.bright55Frac) + ' zh bright=' + pct(mZh.bright55Frac));
  assert('midnight page: gold wax seal rendered', mSeal.goldFrac > 0.2 && mSeal.meanChroma > 35, 'gold=' + pct(mSeal.goldFrac));

  // 9. Fixed mm element inside a transformed parent.
  section('Fixed mm tag inside scaled parent (bonus)');
  const mm = await downloadExport(
    page,
    async () => {
      const r = await window.SealedExport.elToPng(document.getElementById('mm-card'), { filename: 'sealed-2026-gift-tag', scale: 2 });
      return { filename: r.filename, width: r.width, height: r.height, bytes: r.bytes, isBlob: r.blob instanceof Blob };
    },
    null,
    'sealed-2026-gift-tag.png'
  );
  await recordArtifact('sealed-2026-gift-tag.png', mm.buffer, { kind: 'png', width: 908, height: 454, note: '120mm x 60mm tag at scale 2 inside a scaled parent' });
  const mmImg = decodePng(mm.buffer);
  const mmExpectedW = (120 * 96 / 25.4) * 2; // 907.09 px at 2x
  const mmExpectedH = (60 * 96 / 25.4) * 2; // 453.54 px at 2x
  assert('mm tag: filename extension appended (.png)', mm.suggested === 'sealed-2026-gift-tag.png', mm.suggested);
  assert('mm tag: rendered at natural 120mm x 60mm (not parent 0.8x scale)', Math.abs(mmImg.width - mmExpectedW) <= 2 && Math.abs(mmImg.height - mmExpectedH) <= 2 && mmImg.width > 880, mmImg.width + 'x' + mmImg.height + ' vs expected ~' + round(mmExpectedW, 1) + 'x' + round(mmExpectedH, 1));
  assert('mm tag: 2:1 aspect ratio preserved', Math.abs(mmImg.width / mmImg.height - 2) < 0.01, 'ratio=' + round(mmImg.width / mmImg.height, 4));
  assert('mm tag: result width/height match decoded PNG', mm.result.width === mmImg.width && mm.result.height === mmImg.height, mm.result.width + 'x' + mm.result.height);
  const mmTitle = regionStats(mmImg, probeRect(probes, 'mm-card', 'title'));
  const mmZh = regionStats(mmImg, probeRect(probes, 'mm-card', 'chinese'));
  const mmSeal = regionStats(mmImg, probeRect(probes, 'mm-card', 'seal'));
  const mmBg = pixel(mmImg, 20, 20);
  assert('mm tag: cream paper + ink title + Chinese + burgundy seal rendered', mmBg[0] > 235 && mmTitle.ink72Frac > 0.05 && mmZh.ink72Frac > 0.03 && mmSeal.burgundyFrac > 0.2, 'title ink=' + pct(mmTitle.ink72Frac) + ' zh ink=' + pct(mmZh.ink72Frac) + ' seal=' + pct(mmSeal.burgundyFrac));

  // 9b. object-fit emulation (html2canvas has no object-fit; app page photos use fixed-height cover frames).
  section('Image object-fit emulation (app .page-photo pattern)');
  const ofRes = await page.evaluate(async () => {
    // 1000x700 source: green top 100px, red middle 500px, yellow bottom 100px.
    const ic = document.createElement('canvas');
    ic.width = 1000;
    ic.height = 700;
    const ix = ic.getContext('2d');
    ix.fillStyle = '#22aa22';
    ix.fillRect(0, 0, 1000, 100);
    ix.fillStyle = '#cc2222';
    ix.fillRect(0, 100, 1000, 500);
    ix.fillStyle = '#e6e622';
    ix.fillRect(0, 600, 1000, 100);
    const url = ic.toDataURL('image/png');
    const host = document.createElement('div');
    host.style.cssText = 'display:flex;gap:12px;';
    document.querySelector('.studio').appendChild(host);
    async function make(fit, position) {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:relative;width:400px;height:200px;background:#ffffff;';
      const img = document.createElement('img');
      img.src = url;
      img.style.cssText = 'display:block;width:400px;height:200px;object-fit:' + fit + ';object-position:' + position + ';';
      wrap.appendChild(img);
      host.appendChild(wrap);
      await img.decode();
      return wrap;
    }
    async function probe(wrap) {
      const c = await window.SealedExport.getCanvas(wrap, { scale: 1 });
      const ctx = c.getContext('2d');
      const at = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data).slice(0, 3);
      return { w: c.width, h: c.height, top: at(200, 5), mid: at(200, 100), bottom: at(200, 195), left: at(20, 100) };
    }
    const coverCenter = await probe(await make('cover', 'center'));
    const coverTop = await probe(await make('cover', 'top'));
    const contain = await probe(await make('contain', 'center'));
    host.remove();
    return { coverCenter, coverTop, contain };
  });
  const isRed = (p) => p[0] > 160 && p[1] < 90 && p[2] < 90;
  const isGreen = (p) => p[1] > 120 && p[0] < 90 && p[2] < 90;
  const isYellow = (p) => p[0] > 180 && p[1] > 180 && p[2] < 90;
  const isWhite = (p) => p[0] > 235 && p[1] > 235 && p[2] > 235;
  assert('object-fit: cover center crops green/yellow bands away (not stretched)', isRed(ofRes.coverCenter.top) && isRed(ofRes.coverCenter.mid) && isRed(ofRes.coverCenter.bottom), JSON.stringify(ofRes.coverCenter));
  assert('object-fit: cover + object-position: top keeps the green top band and crops the bottom', isGreen(ofRes.coverTop.top) && isRed(ofRes.coverTop.mid) && isRed(ofRes.coverTop.bottom), JSON.stringify(ofRes.coverTop));
  assert('object-fit: contain letterboxes the full image (green top, red mid, yellow bottom, white sides)', isGreen(ofRes.contain.top) && isRed(ofRes.contain.mid) && isYellow(ofRes.contain.bottom) && isWhite(ofRes.contain.left), JSON.stringify(ofRes.contain));

  // 10. Overflow PNG: trim vs bleed:'auto' (transparent margins + all four overflow directions).
  section('Overflow page PNG: trim vs bleed auto');
  const ovTrimPng = await downloadExport(
    page,
    async () => {
      const r = await window.SealedExport.elToPng(document.getElementById('overflow-page'), { filename: 'overflow-page.png', scale: 1 });
      return { filename: r.filename, width: r.width, height: r.height, bytes: r.bytes, bleed: r.bleed, cropped: r.cropped, overflowed: r.overflowed };
    },
    null,
    'overflow-page.png'
  );
  const ovAutoPng = await downloadExport(
    page,
    async () => {
      const r = await window.SealedExport.elToPng(document.getElementById('overflow-page'), { filename: 'overflow-page-bleed.png', scale: 1, bleed: 'auto', bleedPadding: 0 });
      return { filename: r.filename, width: r.width, height: r.height, bytes: r.bytes, bleed: r.bleed, cropped: r.cropped, overflowed: r.overflowed };
    },
    null,
    'overflow-page-bleed.png'
  );
  await recordArtifact('overflow-page.png', ovTrimPng.buffer, { kind: 'png', width: 794, height: 1123, note: 'overflow test page, default trim (out-of-bounds clipped at page edge)' });
  await recordArtifact('overflow-page-bleed.png', ovAutoPng.buffer, { kind: 'png', width: 863, height: 1169, note: "overflow test page, bleed:'auto' (transparent margins; all 4 overflow directions captured)" });
  const ovTrimImg = decodePng(ovTrimPng.buffer);
  const ovAutoImg = decodePng(ovAutoPng.buffer);
  assert('overflow PNG trim: exact 794x1123, opaque page, no bleed', ovTrimImg.width === 794 && ovTrimImg.height === 1123 && ovTrimPng.result.overflowed === false && ovTrimPng.result.cropped === false && ovTrimPng.result.bleed === 0, ovTrimImg.width + 'x' + ovTrimImg.height + ' overflowed=' + ovTrimPng.result.overflowed);
  // trim: seal is clipped at the right page edge (still visible).
  const trimSeal = regionStats(ovTrimImg, { x: 0.9, y: 0.74, w: 0.1, h: 0.1 });
  assert('overflow PNG trim: overhanging seal is clipped cleanly at the right page edge', trimSeal.burgundyFrac > 0.15, 'burgundy at right edge=' + pct(trimSeal.burgundyFrac));
  assert('overflow PNG bleed auto: reports cropped + overflowed, grows beyond page', ovAutoPng.result.bleed === 'auto' && ovAutoPng.result.overflowed === true && ovAutoPng.result.cropped === true && ovAutoImg.width > 830 && ovAutoImg.height > 1140, ovAutoImg.width + 'x' + ovAutoImg.height + ' overflowed=' + ovAutoPng.result.overflowed);
  const pBounds = findOpaquePageBounds(ovAutoImg);
  assert('overflow PNG bleed auto: page region inside crop is still 794x1123', Math.abs(pBounds.width - 794) <= 4 && Math.abs(pBounds.height - 1123) <= 4, 'page bounds ' + pBounds.width + 'x' + pBounds.height + ' at (' + pBounds.left + ',' + pBounds.top + ') in ' + ovAutoImg.width + 'x' + ovAutoImg.height);
  // Corners outside the page/overflow should be transparent.
  assert('overflow PNG bleed auto: margins are transparent (no solid background rectangle)', pixel(ovAutoImg, 2, 2)[3] < 40 && pixel(ovAutoImg, ovAutoImg.width - 3, 2)[3] < 40, 'corner alpha=' + pixel(ovAutoImg, 2, 2)[3] + '/' + pixel(ovAutoImg, ovAutoImg.width - 3, 2)[3]);
  // Right overflow (seal, burgundy) beyond page right edge.
  let rightOverflow = 0;
  let rightMaxX = -1;
  for (let y = 0; y < ovAutoImg.height; y++) {
    for (let x = pBounds.right + 6; x < ovAutoImg.width; x++) {
      const [r, g, b, a] = pixel(ovAutoImg, x, y);
      if (a > 128 && r > 90 && r > g + 30 && r > b + 25) {
        rightOverflow++;
        if (x > rightMaxX) rightMaxX = x;
      }
    }
  }
  assert('overflow PNG bleed auto: seal captured beyond the right page edge', rightOverflow > 200 && rightMaxX > pBounds.right + 20, 'pixels=' + rightOverflow + ' maxX=+' + (rightMaxX - pBounds.right) + 'px');
  // Top overflow (ribbon, burgundy) above page top edge, around x 100..220.
  let topOverflow = 0;
  let topMinY = 999;
  for (let y = 0; y < pBounds.top - 4; y++) {
    for (let x = Math.max(0, pBounds.left + 80); x < Math.min(ovAutoImg.width, pBounds.left + 220); x++) {
      const [r, g, b, a] = pixel(ovAutoImg, x, y);
      if (a > 128 && r > 90 && r > g + 25 && r > b + 20) {
        topOverflow++;
        if (y < topMinY) topMinY = y;
      }
    }
  }
  assert('overflow PNG bleed auto: ribbon captured above the top page edge', topOverflow > 200 && topMinY < pBounds.top - 10, 'pixels=' + topOverflow + ' minY=-' + (pBounds.top - topMinY) + 'px');
  // Left overflow (ink stamp, burgundy border) left of page edge, y around 0.58..0.68 of page.
  let leftOverflow = 0;
  let leftMinX = 999;
  for (let y = pBounds.top + 560; y < Math.min(ovAutoImg.height, pBounds.top + 760); y++) {
    for (let x = 0; x < pBounds.left - 4; x++) {
      const [r, g, b, a] = pixel(ovAutoImg, x, y);
      if (a > 100 && r > 80 && r > g + 20 && r > b + 15) {
        leftOverflow++;
        if (x < leftMinX) leftMinX = x;
      }
    }
  }
  assert('overflow PNG bleed auto: ink stamp captured beyond the left page edge', leftOverflow > 40 && leftMinX < pBounds.left - 5, 'pixels=' + leftOverflow + ' minX=-' + (pBounds.left - leftMinX) + 'px');
  // Bottom overflow (gold disc) below page bottom edge.
  let bottomOverflow = 0;
  let bottomMaxY = -1;
  for (let y = pBounds.bottom + 5; y < ovAutoImg.height; y++) {
    for (let x = Math.max(0, pBounds.left + 140); x < Math.min(ovAutoImg.width, pBounds.left + 340); x++) {
      const [r, g, b, a] = pixel(ovAutoImg, x, y);
      if (a > 128 && r > 140 && g > 90 && b < 170 && r > b + 30) {
        bottomOverflow++;
        if (y > bottomMaxY) bottomMaxY = y;
      }
    }
  }
  assert('overflow PNG bleed auto: gold disc captured below the bottom page edge', bottomOverflow > 150 && bottomMaxY > pBounds.bottom + 8, 'pixels=' + bottomOverflow + ' maxY=+' + (bottomMaxY - pBounds.bottom) + 'px');

  // 11. getBlob, getCanvas, download:false & numeric bleed.
  section('getBlob / getCanvas / download:false / numeric bleed');
  const noDlBlob = page.waitForEvent('download', { timeout: 1500 }).then(() => true, () => false);
  const blobRes = await page.evaluate(async () => {
    const blob = await window.SealedExport.getBlob(document.getElementById('share-square'), { scale: 1 });
    const arr = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    for (let i = 0; i < arr.length; i += 0x8000) binary += String.fromCharCode.apply(null, arr.subarray(i, i + 0x8000));
    const canvas = await window.SealedExport.getCanvas(document.getElementById('share-square'), { scale: 0.5, bleed: 20 });
    const wmBlob = await window.SealedExport.getBlob(document.getElementById('share-square'), { scale: 0.5, watermark: 'Free preview' });
    return {
      isBlob: blob instanceof Blob,
      type: blob.type,
      bytes: blob.size,
      b64: btoa(binary),
      canvas: { w: canvas.width, h: canvas.height },
      wmBlobSize: wmBlob.size,
    };
  });
  const sawBlobDl = await noDlBlob;
  const blobBuf = Buffer.from(blobRes.b64, 'base64');
  await recordArtifact('share-square-blob.png', blobBuf, { kind: 'png', width: 1080, height: 1080, note: 'from getBlob(element), no download' });
  const blobImg = decodePng(blobBuf);
  assert('getBlob(share-square) returns a PNG Blob without triggering a download', sawBlobDl === false && blobRes.isBlob && blobRes.type === 'image/png' && blobRes.bytes === blobBuf.length, 'download=' + sawBlobDl + ', ' + blobRes.bytes + ' bytes');
  assert('getBlob PNG is exact 1080x1080', blobImg.width === 1080 && blobImg.height === 1080, blobImg.width + 'x' + blobImg.height);
  assert('getBlob PNG pixels match clean share square', pixel(blobImg, 24, 24)[0] > 235 && regionStats(blobImg, probeRect(probes, 'share-square', 'quote')).ink72Frac > 0.05, 'cream corner rgb(' + pixel(blobImg, 24, 24).slice(0, 3).join(',') + ')');
  assert('getCanvas(scale 0.5, bleed 20) = (1080+40)x(1080+40) at 0.5 → 560x560', blobRes.canvas.w === 560 && blobRes.canvas.h === 560, blobRes.canvas.w + 'x' + blobRes.canvas.h);
  assert('getBlob with watermark returns a different (larger) PNG', blobRes.wmBlobSize !== blobRes.bytes && blobRes.wmBlobSize > 0, blobRes.wmBlobSize + ' vs ' + blobRes.bytes + ' bytes');

  const noDlPng = page.waitForEvent('download', { timeout: 1600 }).then(() => true, () => false);
  const noDlPngRes = await page.evaluate(async () => {
    const r = await window.SealedExport.elToPng(document.getElementById('share-square'), { scale: 0.5, download: false, watermark: 'Free preview' });
    return { width: r.width, height: r.height, bytes: r.bytes, isBlob: r.blob instanceof Blob, filename: r.filename };
  });
  const sawPngDl = await noDlPng;
  assert('elToPng({download:false}) returns blob + dims without downloading', sawPngDl === false && noDlPngRes.isBlob && noDlPngRes.width === 540 && noDlPngRes.height === 540 && noDlPngRes.bytes > 0, 'download=' + sawPngDl + ', ' + noDlPngRes.width + 'x' + noDlPngRes.height + ', ' + noDlPngRes.bytes + ' bytes');
  assert('elToPng filename normalisation adds .png', noDlPngRes.filename === 'sealed-2026.png', noDlPngRes.filename);

  // 12. Mobile viewport (390x844): scaled previews must not affect natural-size exports.
  section('Mobile viewport (390x844): scaled previews, natural exports');
  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, acceptDownloads: true });
  const mobilePage = await mobileContext.newPage();
  const mobileErrors = [];
  mobilePage.on('pageerror', (err) => mobileErrors.push(String(err && err.message ? err.message : err)));
  await mobilePage.goto(url, { waitUntil: 'load' });
  await mobilePage.waitForFunction(() => window.__fixtureReady === true, null, { timeout: 30000 });
  const mobileInfo = await mobilePage.evaluate(() => {
    const stage = document.getElementById('letter-stage');
    const p1 = document.getElementById('page-1');
    const sq = document.getElementById('share-square');
    return {
      transform: getComputedStyle(stage).transform,
      page: { offsetW: p1.offsetWidth, rectW: +p1.getBoundingClientRect().width.toFixed(2) },
      square: { offsetW: sq.offsetWidth, rectW: +sq.getBoundingClientRect().width.toFixed(2) },
    };
  });
  assert('mobile: preview uses a different (mobile) CSS scale', mobileInfo.transform !== 'none' && mobileInfo.page.rectW / 794 < 0.34 && mobileInfo.page.offsetW === 794, mobileInfo.transform + ' → rect ' + mobileInfo.page.rectW + ' (offset ' + mobileInfo.page.offsetW + ')');
  const mobileRes = await mobilePage.evaluate(async () => {
    const p1 = await window.SealedExport.getCanvas(document.getElementById('page-1'), { scale: 1 });
    const sq = await window.SealedExport.getCanvas(document.getElementById('share-square'), { scale: 1 });
    return {
      page: { w: p1.width, h: p1.height, url: p1.toDataURL('image/png') },
      square: { w: sq.width, h: sq.height, url: sq.toDataURL('image/png') },
    };
  });
  await recordArtifact('mobile-page1.png', Buffer.from(mobileRes.page.url.split(',')[1], 'base64'), { kind: 'png', width: mobileRes.page.w, height: mobileRes.page.h, note: 'mobile viewport 390x844, scaled 0.30x preview' });
  await recordArtifact('mobile-share-square.png', Buffer.from(mobileRes.square.url.split(',')[1], 'base64'), { kind: 'png', width: mobileRes.square.w, height: mobileRes.square.h, note: 'mobile viewport 390x844, scaled 0.24x preview' });
  assert('mobile: page exports at natural 794x1123 (not 0.30x preview size)', mobileRes.page.w === 794 && mobileRes.page.h === 1123, mobileRes.page.w + 'x' + mobileRes.page.h);
  assert('mobile: share square exports at exact 1080x1080 (not 0.24x preview size)', mobileRes.square.w === 1080 && mobileRes.square.h === 1080, mobileRes.square.w + 'x' + mobileRes.square.h);
  const mobPageImg = decodePng(Buffer.from(mobileRes.page.url.split(',')[1], 'base64'));
  const mobSqImg = decodePng(Buffer.from(mobileRes.square.url.split(',')[1], 'base64'));
  const mobBg = pixel(mobPageImg, 20, 20);
  assert('mobile: exported page is fully rendered (cream paper, dark heading, seal)', mobBg[0] > 235 && regionStats(mobPageImg, probeRect(probes, 'page-1', 'heading')).ink72Frac > 0.06 && regionStats(mobPageImg, probeRect(probes, 'page-1', 'seal')).burgundyFrac > 0.2, 'bg=' + mobBg.slice(0, 3).join(','));
  assert('mobile: exported share square is fully rendered', pixel(mobSqImg, 24, 24)[0] > 235 && regionStats(mobSqImg, probeRect(probes, 'share-square', 'quote')).ink72Frac > 0.05, 'bg=' + pixel(mobSqImg, 24, 24).slice(0, 3).join(','));
  assert('mobile: no page errors', mobileErrors.length === 0, mobileErrors.join(' | ') || 'none');
  await mobileContext.close();

  // 13. Export from a page inside a display:none parent (e.g. hidden mobile preview tab).
  section('Hidden-parent export (display:none ancestor)');
  const hiddenParentRes = await page.evaluate(async () => {
    const studio = document.getElementById('letter-stage').parentElement;
    const host = document.createElement('div');
    host.style.cssText = 'display:none;';
    const art = document.createElement('article');
    art.className = 'page theme-sage';
    art.style.cssText = 'position:relative;';
    art.innerHTML =
      '<div class="page-content" style="padding:60px;display:block;">' +
      '<h1 style="font-family:var(--serif);font-size:46px;line-height:1.05;margin:0 0 14px;color:var(--ink);">Hidden parent export</h1>' +
      '<p class="zh" style="font-family:var(--song);font-size:22px;color:var(--ink-soft);margin:0;">隐藏的页面也可以导出。</p>' +
      '</div>' +
      '<div style="position:absolute;right:60px;bottom:60px;width:104px;height:104px;border-radius:50%;background:radial-gradient(circle at 35% 30%, #d06b5e, #a23a31 45%, #501513);"></div>';
    host.appendChild(art);
    studio.appendChild(host);
    const hiddenBefore = { offsetW: art.offsetWidth, offsetH: art.offsetHeight, rects: art.getClientRects().length };
    let err = null;
    let canvas = null;
    try {
      canvas = await window.SealedExport.getCanvas(art, { scale: 1 });
    } catch (e) {
      err = String((e && e.message) || e);
    }
    const out = { hiddenBefore, err, w: canvas ? canvas.width : 0, h: canvas ? canvas.height : 0, bg: null, dark: 0, seal: 0 };
    if (canvas) {
      const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      out.bg = [d[(20 * canvas.width + 20) * 4], d[(20 * canvas.width + 20) * 4 + 1], d[(20 * canvas.width + 20) * 4 + 2]];
      for (let y = 80; y < 260; y += 2) for (let x = 60; x < 700; x += 2) {
        const i = (y * canvas.width + x) * 4;
        if (d[i] + d[i + 1] + d[i + 2] < 300) out.dark++;
      }
      for (let y = 850; y < 1080; y += 2) for (let x = 600; x < 760; x += 2) {
        const i = (y * canvas.width + x) * 4;
        if (d[i] > 90 && d[i] > d[i + 1] + 35 && d[i] > d[i + 2] + 30) out.seal++;
      }
    }
    host.remove();
    return out;
  });
  assert('hidden parent: source page is genuinely unrendered (offset 0 / no client rects)', hiddenParentRes.hiddenBefore.rects === 0 && hiddenParentRes.hiddenBefore.offsetW === 0, JSON.stringify(hiddenParentRes.hiddenBefore));
  assert('hidden parent: getCanvas still renders the page at natural 794x1123', hiddenParentRes.err === null && hiddenParentRes.w === 794 && hiddenParentRes.h === 1123, hiddenParentRes.err || hiddenParentRes.w + 'x' + hiddenParentRes.h);
  assert('hidden parent: hidden page content (sage paper, ink text, seal) is present in output', hiddenParentRes.bg && hiddenParentRes.bg[1] >= hiddenParentRes.bg[0] - 3 && hiddenParentRes.bg[1] > hiddenParentRes.bg[2] + 4 && hiddenParentRes.dark > 300 && hiddenParentRes.seal > 100, 'bg=' + JSON.stringify(hiddenParentRes.bg) + ' darkPx=' + hiddenParentRes.dark + ' sealPx=' + hiddenParentRes.seal);

  // 14. Error handling.
  section('Validation & error handling');
  const errorRes = await page.evaluate(async () => {
    const out = {};
    async function capture(fn) {
      try {
        await fn();
        return null;
      } catch (err) {
        return String((err && err.message) || err);
      }
    }
    out.emptyPages = await capture(() => window.SealedExport.pageToPdf([]));
    out.missingSelector = await capture(() => window.SealedExport.elToPng('#not-a-real-element'));
    out.nullInput = await capture(() => window.SealedExport.elToPng(null));
    out.missingPagesSelector = await capture(() => window.SealedExport.pageToPdf('.not-a-page'));
    const hidden = document.createElement('div');
    hidden.id = '__sealed_hidden_probe';
    hidden.style.cssText = 'display:none;width:120px;height:80px;background:#f6efe0;';
    document.body.appendChild(hidden);
    out.hidden = await capture(() => window.SealedExport.elToPng(hidden, { scale: 1 }));
    hidden.remove();
    // Invalid scale falls back to defaults instead of producing 0x0.
    const c = await window.SealedExport.getCanvas(document.getElementById('mm-card'), { scale: 0 });
    out.invalidScale = { w: c.width, h: c.height };
    return out;
  });
  assert('pageToPdf([]) rejects with a clear message', !!errorRes.emptyPages && /no pages/i.test(errorRes.emptyPages), (errorRes.emptyPages || '').slice(0, 110));
  assert('elToPng(missing selector) rejects with a clear message', !!errorRes.missingSelector && /expected a rendered DOM element|selector/i.test(errorRes.missingSelector), (errorRes.missingSelector || '').slice(0, 110));
  assert('elToPng(null) rejects with a clear message', !!errorRes.nullInput && /expected a rendered DOM element/i.test(errorRes.nullInput), (errorRes.nullInput || '').slice(0, 110));
  assert('pageToPdf(unknown selector) rejects with a clear message', !!errorRes.missingPagesSelector && /no pages/i.test(errorRes.missingPagesSelector), (errorRes.missingPagesSelector || '').slice(0, 110));
  assert('hidden element rejects with a helpful layout message', !!errorRes.hidden && /no rendered size|display:none|laid out/i.test(errorRes.hidden), (errorRes.hidden || '').slice(0, 130));
  assert('invalid scale (0) falls back to default 2x, not 0x0', errorRes.invalidScale.w === 908 && errorRes.invalidScale.h === 454, errorRes.invalidScale.w + 'x' + errorRes.invalidScale.h);

  // 15. DOM integrity & environment hygiene.
  section('DOM integrity & runtime hygiene');
  const integrity = await page.evaluate(() => ({
    stageNodes: document.querySelectorAll('[data-sealed-export-stage]').length,
    downloadAnchors: document.querySelectorAll('a[download]').length,
    pages: document.querySelectorAll('#letter-stage .page').length,
    page1Style: document.getElementById('page-1').getAttribute('style'),
    page1Class: document.getElementById('page-1').className,
    squareStyle: document.getElementById('share-square').getAttribute('style'),
    probes: document.querySelectorAll('[data-probe]').length,
    scrollY: window.scrollY,
    bodyChildren: document.body.children.length,
    fonts: Array.from(document.fonts).map((f) => f.family + ':' + f.status),
  }));
  assert('no leftover offscreen export stages after exports', integrity.stageNodes === 0, 'stage nodes=' + integrity.stageNodes);
  assert('no leftover download anchors', integrity.downloadAnchors === 0, 'anchors=' + integrity.downloadAnchors);
  assert('all 4 pages still present and untouched (no inline style mutation)', integrity.pages === 4 && integrity.page1Style === null && integrity.page1Class === 'page theme-linen page--cover' && integrity.squareStyle === null, 'pages=' + integrity.pages + ', page1 style=' + integrity.page1Style);
  assert('fixture DOM node count unchanged (probes + body children)', integrity.probes > 30 && integrity.bodyChildren === 4, 'probes=' + integrity.probes + ', body children=' + integrity.bodyChildren);

  assert('no uncaught page errors during the whole run', pageErrors.length === 0, pageErrors.join(' | ') || 'none');
  assert('no console errors during the whole run', consoleErrors.length === 0, consoleErrors.join(' | ') || 'none');

  return {
    bundleBytes,
    pdfSummary,
    fixtureInfo: { pageCount: fixtureInfo.pageCount, fonts: fixtureInfo.fonts, headingFont: fixtureInfo.headingFont, zhFont: fixtureInfo.zhFont },
    environment: {
      node: process.version,
      platform: process.platform + ' ' + process.arch,
      chromium: chromePath,
      playwright: PLAYWRIGHT_VERSION,
      viewport: '1440x1100 desktop + 390x844 mobile',
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Entry point                                                                */
/* -------------------------------------------------------------------------- */

try {
  const summary = await main();
  report = {
    ok: true,
    generatedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    summary,
    checks,
    timings,
    artifacts,
  };
} catch (err) {
  report = {
    ok: false,
    error: String((err && err.stack) || err),
    generatedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    checks,
    timings,
    artifacts,
  };
  console.error('\n✗ TEST RUN FAILED: ' + (err && err.message ? err.message : err));
  if (err && !err.isCheckFailure && err.stack) console.error(err.stack);
} finally {
  try {
    if (browser) await browser.close();
  } catch (err) {
    /* ignore */
  }
  try {
    if (serverHandle && serverHandle.server) await new Promise((resolve) => serverHandle.server.close(resolve));
  } catch (err) {
    /* ignore */
  }
  await fsp.mkdir(OUT, { recursive: true });
  await fsp.writeFile(path.join(OUT, 'test-report.json'), JSON.stringify(report, null, 2));
  const passed = checks.filter((c) => c.ok).length;
  const failed = checks.filter((c) => !c.ok).length;
  console.log('\n' + '═'.repeat(74));
  console.log((report.ok ? 'PASS' : 'FAIL') + ' — ' + passed + ' checks passed, ' + failed + ' failed; ' + artifacts.length + ' artifacts; ' + ((Date.now() - startedAt) / 1000).toFixed(1) + 's');
  console.log('Report: ' + path.relative(ROOT, path.join(OUT, 'test-report.json')));
  for (const a of artifacts) {
    if (a.kind === 'pdf') console.log('  PDF  ' + a.file.padEnd(34) + String(a.pages == null ? '?' : a.pages).padStart(2) + ' pages  ' + (a.bytes / 1024).toFixed(0).padStart(5) + ' KB');
    else if (a.kind === 'png') console.log('  PNG  ' + a.file.padEnd(34) + String(a.width || '?').padStart(4) + 'x' + String(a.height || '?').padEnd(5) + '  ' + (a.bytes / 1024).toFixed(0).padStart(5) + ' KB');
    else if (a.kind === 'pdf-first-page-render') console.log('  PDF→PNG ' + a.file.padEnd(31) + String(a.width || '?').padStart(4) + 'x' + String(a.height || '?').padEnd(5) + '  ' + (a.bytes / 1024).toFixed(0).padStart(5) + ' KB');
  }
  console.log('═'.repeat(74));
  if (!report.ok) process.exitCode = 1;
}
