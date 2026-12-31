import { chromium } from 'playwright';
import path from 'node:path';
const EXE = process.env.CHROMIUM_PATH || undefined;
const b = await chromium.launch({ headless: true, executablePath: EXE });
const base = 'http://127.0.0.1:8899';
// home
let p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
await p.goto(base + '/', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
await p.screenshot({ path: 'docs/screenshots/home.jpg', type: 'jpeg', quality: 86 });
await p.close();
// studio
p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
await p.goto(base + '/#/studio', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
await p.screenshot({ path: 'docs/screenshots/studio.jpg', type: 'jpeg', quality: 86 });
await p.close();
// read envelope
p = await b.newPage({ viewport: { width: 1200, height: 1000 } });
await p.goto(base + '/#/read?sample=1&lang=en', { waitUntil: 'networkidle' }); await p.waitForTimeout(900);
await p.screenshot({ path: 'docs/screenshots/envelope.jpg', type: 'jpeg', quality: 88 });
await p.locator('[data-action="reveal"]').last().click(); await p.waitForTimeout(1200);
await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(500);
await p.screenshot({ path: 'docs/screenshots/letter.jpg', type: 'jpeg', quality: 88 });
await p.close();
// mobile studio preview
p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto(base + '/#/studio', { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
await p.locator('[data-action="set-mstep"][data-step="preview"]').click(); await p.waitForTimeout(900);
await p.screenshot({ path: 'docs/screenshots/mobile.jpg', type: 'jpeg', quality: 86 });
await p.close();
await b.close();
console.log('shots done');
