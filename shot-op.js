const { chromium } = require('playwright');
(async()=>{
  const b = await chromium.launch({headless:true, executablePath:'/Users/ho/Library/Caches/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-mac-arm64/chrome-headless-shell'});
  const p = await b.newPage({viewport:{width:1280,height:1000}});
  await p.goto('https://openpayment.link/pay/?paymentId=e7e3957d-47fa-483f-9c96-afe9ef2a7a0f', {waitUntil:'domcontentloaded', timeout:60000}).catch(e=>console.log('goto',e.message));
  await p.waitForTimeout(5000);
  console.log((await p.locator('body').innerText()).slice(0,2500));
  await p.screenshot({path:'/tmp/op-pay.png', fullPage:false});
  await b.close();
})();
