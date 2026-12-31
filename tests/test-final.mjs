import { chromium } from 'playwright';
import fs from 'node:fs';
const EXE = process.env.CHROMIUM_PATH || undefined;
const b=await chromium.launch({headless:true, executablePath:EXE});
const errs=[];
const ctx=await b.newContext({viewport:{width:1440,height:1000}, acceptDownloads:true});
const p=await ctx.newPage();
p.on('pageerror', e=>errs.push('pageerror: '+e.message)); p.on('console', m=>{ if(m.type()==='error') errs.push('console: '+m.text()); });
// 1. Chinese home
await p.goto('http://127.0.0.1:8899/?lang=zh-Hans', {waitUntil:'networkidle'});
await p.waitForTimeout(800);
console.log('zh title:', await p.title(), '| h1:', (await p.locator('.hero h1').innerText()).replace(/\n/g,' / '));
console.log('zh scrollW:', await p.evaluate(()=>document.documentElement.scrollWidth));
await p.screenshot({path:'/tmp/zh-home.png'});
// 2. Chinese studio + long text multi-page
await p.goto('http://127.0.0.1:8899/?lang=zh-Hans#/studio', {waitUntil:'networkidle'});
await p.waitForTimeout(900);
const sample = await p.locator('#letter-text').inputValue();
const longText = (sample + '\n\n').repeat(3);
await p.locator('#letter-text').fill(longText);
await p.waitForTimeout(900);
console.log('zh pages:', await p.locator('#preview-mount .page').count(), 'chars:', await p.locator('#char-count').innerText());
await p.screenshot({path:'/tmp/zh-studio.png'});
const pageBoxes = await p.locator('#preview-mount .page').evaluateAll(els=>els.map(e=>{const r=e.getBoundingClientRect(); return {y:Math.round(r.y),h:Math.round(r.height)};}));
console.log('page boxes:', JSON.stringify(pageBoxes));
// free preview download
await p.locator('#studio-keep-btn').click();
await p.waitForTimeout(400);
const dlP = p.waitForEvent('download', {timeout:60000});
await p.locator('[data-action="download-free"]').click();
const dl = await dlP; await dl.saveAs('/tmp/free-preview.png');
console.log('free preview:', dl.suggestedFilename(), fs.statSync('/tmp/free-preview.png').size);
await p.locator('.modal-x').click();
// 3. Mocked OpenPayment success
await p.route('**/api.openpayment.link/x-payments**', async route => {
  const req = route.request();
  if (req.method() === 'POST') return route.fulfill({status:200, contentType:'application/json', body: JSON.stringify({paymentId:'test-pay-123'})});
  if (req.url().endsWith('/receipts')) return route.fulfill({status:200, contentType:'application/json', body: JSON.stringify({paymentId:'test-pay-123', count:1, receipts:[{transactionHash:'0x'+'a'.repeat(64)}]})});
  return route.fulfill({status:200, contentType:'application/json', body: JSON.stringify({paymentId:'test-pay-123', status:'paid', usageCount:1, price:'9000000', description:'Sealed 2026 · keepsake · TEST'})});
});
// ensure clean entitlement
await p.evaluate(()=>localStorage.removeItem('sealed2026.entitlement.v1'));
await p.reload({waitUntil:'networkidle'});
await p.waitForTimeout(700);
await p.locator('#studio-keep-btn').click();
await p.waitForTimeout(300);
await p.locator('[data-action="start-payment"]').click();
await p.waitForTimeout(5200);
console.log('after mock pay title:', await p.locator('.modal-title').innerText().catch(()=>'(none)'), 'steps:', await p.locator('.pay-step').count());
console.log('entitlement:', await p.evaluate(()=>localStorage.getItem('sealed2026.entitlement.v1')));
await p.screenshot({path:'/tmp/mock-success.png'});
// click share card download from success state
const dlP2 = p.waitForEvent('download', {timeout:60000});
await p.locator('[data-action="download"][data-key="shareCard"]').click();
const dl2 = await dlP2; await dl2.saveAs('/tmp/qa-share.png');
console.log('success download:', dl2.suggestedFilename(), fs.statSync('/tmp/qa-share.png').size);
await p.locator('.modal-x').click();
// 4. restore via UUID
await p.evaluate(()=>localStorage.removeItem('sealed2026.entitlement.v1'));
await p.reload({waitUntil:'networkidle'});
await p.waitForTimeout(700);
await p.locator('#studio-keep-btn').click();
await p.waitForTimeout(300);
await p.locator('[data-action="restore-toggle"]').click();
await p.locator('#restore-tx').fill('11111111-2222-3333-4444-555555555555');
await p.locator('[data-action="restore-submit"]').click();
await p.waitForTimeout(1800);
console.log('restore title:', await p.locator('.modal-title').innerText().catch(()=>'(none)'), 'ent:', await p.evaluate(()=>localStorage.getItem('sealed2026.entitlement.v1')));
await p.locator('.modal-x').click();
// 5. read sample + mobile read
await p.goto('http://127.0.0.1:8899/#/read?sample=1&lang=zh-Hant', {waitUntil:'networkidle'});
await p.waitForTimeout(700);
console.log('read sample env:', await p.locator('.env-title').innerText(), 'lang:', await p.evaluate(()=>document.documentElement.lang));
await p.locator('[data-action="reveal"]').last().click();
await p.waitForTimeout(900);
console.log('read pages:', await p.locator('#read-letter-mount .page').count());
await p.screenshot({path:'/tmp/read-zh.png'});
console.log('errors:', JSON.stringify(errs.slice(0,20)));
await b.close();
