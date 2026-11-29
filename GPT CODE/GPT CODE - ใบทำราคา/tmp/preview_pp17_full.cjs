const {chromium}=require('C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright');
const path=require('path');
const {pathToFileURL}=require('url');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1700,height:1300},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const dir=path.resolve('outputs/pp17_all_border_ac');
 await page.goto(pathToFileURL(path.join(dir,'BU2-DE-26xxx_PP17 ALL BORDER + AC.html')).href);
 await page.evaluate(()=>document.fonts.ready);
 const papers=page.locator('.paper');
 for(let i=0;i<await papers.count();i++)await papers.nth(i).screenshot({path:path.join(dir,`preview-${i+1}.png`)});
 for(const [id,ext] of [['save-pdf','pdf'],['save-excel','xlsx']]){
   const pending=page.waitForEvent('download',{timeout:90000});
   await page.locator('#'+id).click();
   const download=await pending;
   await download.saveAs(path.join(dir,'BU2-DE-26xxx_PP17 ALL BORDER + AC.'+ext));
 }
 console.log(JSON.stringify({errors,pages:await papers.count()}));
 await browser.close();
})();
