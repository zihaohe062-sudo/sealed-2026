import { chromium } from 'playwright';
import fs from 'node:fs';
const EXE = process.env.CHROMIUM_PATH || undefined;
const b=await chromium.launch({headless:true, executablePath:EXE});
const ctx=await b.newContext({viewport:{width:1440,height:1000}, acceptDownloads:true});
const p=await ctx.newPage();
const errs=[]; p.on('pageerror', e=>errs.push('pageerror: '+e.message)); p.on('console', m=>{ if(m.type()==='error') errs.push('console: '+m.text()); });
await p.goto('http://127.0.0.1:8899/#/studio', {waitUntil:'networkidle'});
await p.waitForTimeout(1200);
// Grant heirloom locally
await p.evaluate(()=>window.__sealedTest.grant('heirloom'));
await p.waitForTimeout(300);
await p.locator('#studio-keep-btn').click();
await p.waitForTimeout(700);
console.log('downloads modal title:', await p.locator('.modal-title').innerText());
console.log('items:', await p.locator('.dl-item').count());
await p.screenshot({path:'/tmp/modal-downloads.png'});
// Download each
const keys=['pdf','png','shareCard','storyCard','bundle','envelope','card2027'];
for (const key of keys) {
  try {
    const dPromise = p.waitForEvent('download', {timeout: 90000});
    await p.locator(`[data-action="download"][data-key="${key}"]`).click();
    const dl = await dPromise;
    const fn = dl.suggestedFilename();
    const path = `tests/out/app/${fn}`;
    await dl.saveAs(path);
    const st = fs.statSync(path);
    console.log('OK', key, fn, st.size);
  } catch(e) { console.log('FAIL', key, e.message.slice(0,200)); }
  await p.waitForTimeout(600);
}
// Free preview
await p.locator('.modal-x').click();
await p.waitForTimeout(300);
await p.locator('#studio-keep-btn').click();
await p.waitForTimeout(400);
// open unlock via direct call? entitlement exists so opens downloads; instead call download-free through test hook by clearing entitlement? skip; use page eval
console.log('errors:', JSON.stringify(errs.slice(0,20)));
await b.close();
