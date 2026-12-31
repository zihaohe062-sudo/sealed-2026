import { chromium } from 'playwright';
const EXE = process.env.CHROMIUM_PATH || undefined;
const b=await chromium.launch({headless:true, executablePath:EXE});
const p=await b.newPage({viewport:{width:1440,height:1000}, deviceScaleFactor:1});
const errs=[];
p.on('console', m=>{ if(m.type()==='error') errs.push('console: '+m.text()); });
p.on('pageerror', e=>errs.push('pageerror: '+e.message));
await p.goto('http://127.0.0.1:8899/#/studio', {waitUntil:'networkidle'});
await p.waitForTimeout(1000);
// theme change
await p.locator('[data-action="set-theme"][data-theme="midnight"]').click();
await p.waitForTimeout(500);
console.log('theme:', await p.locator('#preview-mount .page').getAttribute('data-theme'), 'seal:', await p.locator('#seal-name').innerText());
await p.screenshot({path:'/tmp/studio-midnight.png'});
// guided tab
await p.locator('[data-action="set-tab"][data-tab="guided"]').click();
await p.waitForTimeout(200);
await p.locator('#guided-name').fill('Maya');
const answers = ['the night we missed the last ferry','my sister, who called every Sunday','finishing the thing I was scared of','the month I did not tell anyone I was struggling','that rest is not a reward','the habit of apologising for taking up space','Sunday mornings without my phone'];
for (let i=0;i<7;i++) await p.locator('#answer-'+i).fill(answers[i]);
await p.screenshot({path:'/tmp/studio-guided.png'});
await p.locator('[data-action="compose"]').click();
await p.waitForTimeout(500);
console.log('after compose chars:', await p.locator('#char-count').innerText(), 'pages:', await p.locator('#preview-mount .page').count());
console.log('composed head:', (await p.locator('#letter-text').inputValue()).slice(0,180).replace(/\n/g,' | '));
await p.screenshot({path:'/tmp/studio-composed.png'});
// reset to sample via link
await p.locator('[data-action="use-sample"]').click();
await p.waitForTimeout(300);
// unlock modal
await p.locator('#studio-keep-btn').click();
await p.waitForTimeout(500);
console.log('modal title:', await p.locator('.modal-title').innerText());
await p.screenshot({path:'/tmp/modal-unlock.png'});
// select heirloom + tron
await p.locator('[data-action="select-tier"][data-tier="heirloom"]').click();
await p.locator('[data-action="select-method"][data-method="tron"]').click();
await p.waitForTimeout(300);
await p.locator('[data-action="start-payment"]').click();
await p.waitForTimeout(1200);
console.log('tron modal title:', await p.locator('.modal-title').innerText(), 'qr:', await p.locator('#pay-qr').getAttribute('src').then(s=>s? s.slice(0,30):'(none)'));
await p.screenshot({path:'/tmp/modal-tron.png'});
await p.locator('.modal-x').click();
await p.waitForTimeout(300);
// share modal
await p.locator('[data-action="open-share"]').first().click();
await p.waitForTimeout(600);
const shareLink = await p.locator('#share-url').inputValue();
console.log('share link len:', shareLink.length, 'head:', shareLink.slice(0,90));
await p.screenshot({path:'/tmp/modal-share.png'});
await p.locator('.modal-x').click();
// read page via new page
const p2 = await b.newPage({viewport:{width:1200,height:1000}});
const errs2=[]; p2.on('pageerror', e=>errs2.push(e.message));
await p2.goto(shareLink, {waitUntil:'networkidle'});
await p2.waitForTimeout(800);
console.log('read env visible:', await p2.locator('.env').isVisible(), 'title:', await p2.locator('.env-title').innerText());
await p2.screenshot({path:'/tmp/read-envelope.png'});
await p2.locator('[data-action="reveal"]').last().click();
await p2.waitForTimeout(1200);
console.log('read pages:', await p2.locator('#read-letter-mount .page').count(), 'host visible:', await p2.locator('#read-letter-host').isVisible());
await p2.screenshot({path:'/tmp/read-letter.png'});
console.log('read errors:', JSON.stringify(errs2));
// mission
await p.goto('http://127.0.0.1:8899/#/mission', {waitUntil:'networkidle'});
await p.waitForTimeout(1200);
console.log('mission revenue:', await p.locator('#mission-revenue').innerText(), 'countdown:', await p.locator('#mission-countdown').innerText());
await p.screenshot({path:'/tmp/mission.png', fullPage:true});
console.log('errors:', JSON.stringify(errs.slice(0,20)));
await b.close();
