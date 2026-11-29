const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1600,height:1600}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const dir=path.resolve('outputs/pp17_pp18_pp19_header_20261130');
 await page.goto(pathToFileURL(path.join(dir,'BU2-DE-26xxx_PP17-PP18-PP19 ALL BORDER + AC.html')).href);
 await page.evaluate(()=>document.fonts.ready);
 const expected={project:'MRT PURPLE LINE 4 STATION (PP17 - PP20)',customer:'CKST',requester:'ตะวัน',requestDate:'30/11/26'};
 assert.equal(await page.locator('.paper').count(),5);
 for(let i=0;i<5;i++)for(const [key,value] of Object.entries(expected))
  assert.equal(await page.locator(`.paper[data-page="${i}"] [data-header="${key}"]`).innerText(),value);
 const filled=await page.locator('[data-section="primary"] [role="row"]').evaluateAll(rows=>rows.map(row=>Object.fromEntries([...row.querySelectorAll('[data-column]')].map(el=>[el.dataset.column,el.textContent]))).filter(row=>row.no));
 assert.equal(filled.length,90);
 for(let i=0;i<90;i++){
   assert.equal(filled[i].unit,'ชิ้น');
   assert.equal(filled[i].remark,i<34?'PP17':i<66?'PP18':'PP19');
 }
 await page.locator('.paper').first().screenshot({path:path.join(dir,'preview-1.png')});
 await page.locator('.paper').last().screenshot({path:path.join(dir,'preview-5.png')});
 assert.match(await page.locator('#summary').innerText(),/90 รายการ · 649 ชิ้น/);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({passed:true,headersVerifiedOnPages:5,unitsAndStationsVerified:90,items:90,quantity:649,errors}));
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
