import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXE = process.env.CHROMIUM_PATH || '/Users/ho/Library/Caches/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-mac-arm64/chrome-headless-shell';
const qr = fs.readFileSync(path.join(ROOT, 'deliverables/sealed-2026-qr.png')).toString('base64');
const fontsCss = 'file://' + path.join(ROOT, 'assets/fonts/fonts.css');
const LOC = {
  'zh-hant': {
    kicker: 'SEALED 2026 · A YEAR-END LETTER KEEPSAKE',
    h1: '有些年份，<br>不該只留在<br>聊天視窗裡。',
    sub: '把 AI 寫的年終信，排進五種紙、蓋上一枚火漆、加一張照片——<br>可以打印，也可以生成一條像拆信封一樣的私密連結。',
    pills: ['免費寫信', '無需註冊', '私密連結', '$9 起留住它'],
    url: 'sealed2026.deed.page',
    urlNote: 'SCAN TO WRITE · 免費寫一封',
    fine: 'GitHub · zihaohe062-sudo/sealed-2026<br>AI 用一個晚上做成 · 帳本公開在 /mission',
    top: '寫給 2026 的一封信',
    stamp: '2026',
  },
  'zh-hans': {
    kicker: 'SEALED 2026 · A YEAR-END LETTER KEEPSAKE',
    h1: '有些年份，<br>不该只留在<br>聊天框里。',
    sub: '把 AI 写的年终信，排进五种纸、盖上一枚火漆、加一张照片——<br>可以打印，也可以生成一条像拆信封一样的私密链接。',
    pills: ['免费写信', '无需注册', '私密链接', '$9 起留住它'],
    url: 'sealed2026.deed.page',
    urlNote: 'SCAN TO WRITE · 免费写一封',
    fine: 'GitHub · zihaohe062-sudo/sealed-2026<br>AI 用一个晚上做成 · 账本公开在 /mission',
    top: '写给 2026 的一封信',
    stamp: '2026',
  },
  en: {
    kicker: 'SEALED 2026 · A YEAR-END LETTER KEEPSAKE',
    h1: 'Some years<br>deserve more than<br>a chat bubble.',
    sub: 'Turn the year-end letter your AI wrote into a letterpress-style A4 keepsake — paper, wax seal, photo. Print it, or send a link that opens like a sealed envelope.',
    pills: ['Free to make', 'No sign-up', 'Private link', '$9 to keep'],
    url: 'sealed2026.deed.page',
    urlNote: 'SCAN TO WRITE · FREE',
    fine: 'GitHub · zihaohe062-sudo/sealed-2026<br>Built in one night by an AI agent and a very tired human.',
    top: 'A letter to 2026',
    stamp: '2026',
  },
};
const seal = (size = 92) => `<svg width="${size}" height="${size}" viewBox="0 0 120 120" aria-hidden="true"><defs><radialGradient id="sg" cx="38%" cy="30%" r="75%"><stop offset="0" stop-color="#a4383d"/><stop offset=".58" stop-color="#7e2228"/><stop offset="1" stop-color="#59161b"/></radialGradient><path id="arcT" d="M 17 60 A 43 43 0 0 1 103 60"/><path id="arcB" d="M 103 60 A 43 43 0 0 1 17 60"/></defs><circle cx="60" cy="60" r="56" fill="#5e181d" opacity=".35"/><circle cx="60" cy="60" r="53" fill="url(#sg)"/><circle cx="60" cy="60" r="47" fill="none" stroke="#e9c9a2" stroke-opacity=".55" stroke-width="1"/><circle cx="60" cy="60" r="32" fill="none" stroke="#e9c9a2" stroke-opacity=".35" stroke-width=".8"/><text font-family="Inter, sans-serif" font-size="6.2" letter-spacing="2.1" fill="#f2ddc4" text-anchor="middle"><textPath href="#arcT" startOffset="50%">SEALED 2026 · SEALED 2026 ·</textPath></text><text x="60" y="67" font-family="'Cormorant Garamond', serif" font-size="25" font-weight="600" fill="#f7e8d6" text-anchor="middle">2026</text><text font-family="Inter, sans-serif" font-size="5.2" letter-spacing="1.8" fill="#f2ddc4" text-anchor="middle"><textPath href="#arcB" startOffset="50%">MMXXVI · KEEP THE YEAR</textPath></text></svg>`;
const htmlFor = (lang, w, h, story) => {
  const L = LOC[lang];
  const sealMarkup = seal(story ? 108 : 88);
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><link rel="stylesheet" href="${fontsCss}"><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { background: #e8e1d3; }
  .poster { position: relative; width: ${w}px; height: ${h}px; overflow: hidden; background: #f4eee3; color: #211d1a; font-family: 'Songti SC', 'Noto Serif SC', 'STSong', serif; }
  .paper { position: absolute; inset: 0; background: radial-gradient(110% 80% at 18% 0%, #fbf7ef 0%, #f4eee3 42%, #eee5d5 76%, #e7dcc9 100%); }
  .paper::after { content: ''; position: absolute; inset: 0; background-image: url('file://${ROOT}/assets/grain.png'); background-size: 520px; opacity: .5; mix-blend-mode: multiply; }
  .frame { position: absolute; left: 40px; top: 40px; right: 40px; bottom: 40px; border: 1px solid rgba(98, 72, 34, .32); pointer-events: none; }
  .frame::before { content: ''; position: absolute; inset: 8px; border: 1px solid rgba(98, 72, 34, .14); }
  .inner { position: relative; z-index: 2; height: 100%; padding: ${story ? '72px 82px 66px' : '64px 76px 58px'}; display: flex; flex-direction: column; }
  header { display: flex; align-items: center; justify-content: space-between; }
  .brand { display: flex; align-items: center; gap: 18px; }
  .brand .name { font-family: 'Cormorant Garamond', serif; font-size: ${story ? 44 : 38}px; font-weight: 600; letter-spacing: .01em; line-height: 1; }
  .brand .tag { font-family: 'Inter', sans-serif; font-size: 9px; font-weight: 600; letter-spacing: .22em; color: #8a6a45; margin-top: 7px; }
  .top-note { font-family: 'Songti SC', 'Noto Serif SC', serif; font-size: 15px; letter-spacing: .14em; color: #7b5c44; }
  main { flex: 1; display: flex; flex-direction: column; justify-content: center; padding: ${story ? '30px 0 34px' : '22px 0 26px'}; }
  .kicker { font-family: 'Inter', sans-serif; font-size: 10px; font-weight: 600; letter-spacing: .28em; color: #9a3a3d; margin-bottom: ${story ? 34 : 26}px; }
  h1 { font-weight: 500; font-size: ${story ? 92 : 78}px; line-height: 1.16; letter-spacing: -.02em; color: #1e1a17; }
  .sub { margin-top: ${story ? 40 : 30}px; font-size: ${story ? 24 : 20.5}px; line-height: 1.85; color: #4b4036; max-width: ${story ? 830 : 760}px; letter-spacing: .015em; }
  .pills { display: flex; flex-wrap: wrap; gap: 10px; margin-top: ${story ? 38 : 30}px; }
  .pill { font-family: 'Inter', 'Songti SC', sans-serif; font-size: 11.5px; font-weight: 500; letter-spacing: .05em; color: #5c452f; border: 1px solid rgba(120, 88, 48, .34); border-radius: 999px; padding: 9px 16px; background: rgba(255, 252, 246, .45); }
  footer { display: flex; align-items: flex-end; justify-content: space-between; gap: 26px; border-top: 1px solid rgba(98, 72, 34, .28); padding-top: ${story ? 38 : 28}px; }
  .qr-card { width: ${story ? 190 : 168}px; height: ${story ? 190 : 168}px; padding: 9px; background: #fbf7ef; border: 1px solid rgba(98, 72, 34, .25); border-radius: 10px; flex: none; box-shadow: 0 14px 34px rgba(60, 38, 16, .12); }
  .qr-card img { width: 100%; height: 100%; display: block; }
  .cta { flex: 1; min-width: 0; padding-bottom: 4px; }
  .url { font-family: 'Cormorant Garamond', serif; font-size: ${story ? 42 : 38}px; font-weight: 600; color: #8e2d32; line-height: 1; }
  .url-note { font-family: 'Inter', sans-serif; font-size: 9px; letter-spacing: .2em; font-weight: 600; color: #8a6a45; margin-top: 9px; }
  .fine { font-family: 'Songti SC', 'Inter', sans-serif; font-size: 11.5px; line-height: 1.8; color: #75614c; margin-top: 14px; }
  .year { font-family: 'Cormorant Garamond', serif; font-size: ${story ? 154 : 128}px; font-weight: 500; line-height: .78; color: rgba(126, 34, 40, .14); letter-spacing: -.04em; flex: none; }
  .story .sub { max-width: 860px; }
</style></head><body><div class="poster ${story ? 'story' : ''}"><div class="paper"></div><div class="frame"></div><div class="inner">
  <header><div class="brand">${sealMarkup}<div><div class="name">Sealed</div><div class="tag">YEAR-END LETTER KEEPSAKE STUDIO</div></div></div><div class="top-note">${L.top}</div></header>
  <main><div class="kicker">${L.kicker}</div><h1>${L.h1}</h1><p class="sub">${L.sub}</p><div class="pills">${L.pills.map(p => `<span class="pill">${p}</span>`).join('')}</div></main>
  <footer><div class="qr-card"><img src="data:image/png;base64,${qr}" alt="QR: sealed2026.deed.page"></div><div class="cta"><div class="url">${L.url}</div><div class="url-note">${L.urlNote}</div><div class="fine">${L.fine}</div></div><div class="year">2026</div></footer>
</div></div></body></html>`;
};
const b = await chromium.launch({ headless: true, executablePath: EXE });
for (const lang of ['zh-hant', 'zh-hans', 'en']) {
  for (const [name, w, h, story] of [['poster', 1080, 1350, false], ['story', 1080, 1920, true]]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await p.setContent(htmlFor(lang, w, h, story), { waitUntil: 'load' });
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(800);
    const out = `deliverables/sealed-2026-${name}-${lang}.png`;
    await p.screenshot({ path: out, fullPage: false });
    await p.close();
    console.log('saved', out, fs.statSync(out).size);
  }
}
await b.close();
