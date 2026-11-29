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
 assert.equal(await page.locator('.paper').count(),6);
 assert.equal(await page.locator('#summary').innerText(),'6 หน้า · 97 รายการ · 19,989 ชิ้น');
 assert.equal(await page.locator('#dataset').innerText(),'ใบขอราคา 97 รายการ');
 const cell=(r,c)=>page.locator(`.paper[data-page="5"] [data-section="primary"] [data-row="${r}"][data-column="${c}"]`);
 const quantities=['591','1,108','2,177','2,177','646','8,240','4,401'];
 for(let r=0;r<7;r++){
   assert.equal(await cell(r,'no').innerText(),String(91+r));
   assert.equal(await cell(r,'qty').innerText(),quantities[r]);
   assert.equal(await cell(r,'unit').innerText(),'ชิ้น');
   assert.equal(await cell(r,'remark').innerText(),'Acessories PP17 PP18 PP19');
 }
 for(let r=10;r<20;r++)assert.equal(await page.locator(`.paper[data-page="4"] [data-section="primary"] [data-row="${r}"][data-column="description"]`).innerText(),'');
 await page.locator('#select-cells').click();await cell(0,'qty').locator('..').click();await cell(6,'qty').locator('..').click({modifiers:['Shift']});
 assert.equal(await page.locator('#selection-sum').innerText(),'19,340');
 await page.keyboard.press('Escape');await page.locator('#select-cells').click();
 await page.locator('#edit').click();await cell(5,'qty').fill('8241');assert.equal(await cell(5,'no').innerText(),'96');await cell(5,'qty').fill('8240');await page.locator('#edit').click();
 const hide=await page.addStyleTag({content:'#rfq-tools{visibility:hidden!important}'});
 await page.locator('.paper').last().screenshot({path:path.join(dir,'preview-6.png')});await hide.evaluate(el=>el.remove());
 await page.evaluate(()=>window.showSaveFilePicker=undefined);
 const pending=page.waitForEvent('download');await page.locator('#save').click();const saved=path.resolve('tmp/merged-border-accessories-saved.html');await(await pending).saveAs(saved);
 await page.goto(pathToFileURL(saved).href);
 assert.equal(await cell(5,'qty').innerText(),'8,240');assert.equal(await cell(5,'no').innerText(),'96');
 assert.equal(await page.locator('.paper').count(),6);assert.equal(await page.locator('#dataset').innerText(),'ใบขอราคา 97 รายการ');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({passed:true,totalItems:97,pages:6,accessoryQuantity:19340,rivet:8240,saveReopen:true,errors}));
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
