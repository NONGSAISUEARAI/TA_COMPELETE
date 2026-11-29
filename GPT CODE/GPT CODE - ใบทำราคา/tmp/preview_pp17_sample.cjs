const {chromium}=require('C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright');
const path=require('path');
const {pathToFileURL}=require('url');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1400,height:1050},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(path.resolve('outputs/pp17_sample_10/ตัวอย่างใบขอราคา_PP17 ALL BORDER + AC_10 รายการ.html')).href);
 await page.evaluate(()=>document.fonts.ready);
 await page.screenshot({path:'outputs/pp17_sample_10/preview.png',fullPage:true});
 console.log(JSON.stringify({errors,text:(await page.locator('body').innerText()).slice(-2200)}));
 await browser.close();
})();
