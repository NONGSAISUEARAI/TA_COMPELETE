const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright');
const dir=path.resolve('tmp/html-save-qa');fs.mkdirSync(dir,{recursive:true});
const modelOf=p=>JSON.parse(fs.readFileSync(p,'utf8').match(/<script\b[^>]*id="template-model"[^>]*>([\s\S]*?)<\/script>/)[1]);
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1600,height:1000}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.exposeFunction('qaCommit',(name,content)=>{
   assert.ok(['first.html','second.html','third.html'].includes(name));
   fs.writeFileSync(path.join(dir,name),content);
 });
 await page.goto(pathToFileURL(path.resolve('outputs/pp17_all_border_ac_updated_20261129/BU2-DE-26xxx_PP17 ALL BORDER + AC.html')).href);
 console.log('Native picker available:',await page.evaluate(()=>typeof window.showSaveFilePicker==='function'&&window.isSecureContext));
 // Isolate native picker/permission UI; writes are committed to disposable QA files.
 await page.evaluate(()=>{
   window.qa={picks:0,next:'first.html',cancel:false,deny:false};
   window.showSaveFilePicker=async options=>{
     qa.picks++;qa.options=options;
     if(qa.cancel){qa.cancel=false;throw new DOMException('cancel','AbortError');}
     const name=qa.next;
     return {name,createWritable:async()=>{
       if(qa.deny)throw new DOMException('denied','NotAllowedError');
       let content='';return {write:async value=>{content=value},close:()=>qaCommit(name,content),abort:async()=>{}};
     }};
   };
 });
 await page.locator('#edit').click();
 const qty=page.locator('.paper[data-page="0"] [data-section="primary"] [data-row="0"][data-column="qty"]');
 await qty.fill('7');
 await page.locator('#toolbar-auto-hide').check();
 await page.locator('#save').click();
 await page.waitForFunction(()=>document.querySelector('#file-save-status').textContent==='บันทึกแล้ว: first.html');
 assert.equal(await page.evaluate(()=>qa.picks),1);
 let saved=modelOf(path.join(dir,'first.html'));assert.equal(saved.current[0].qty,'7');assert.equal(saved.fileNaming.baseName,'first');
 assert.equal(saved.pageCount,2);
 assert.ok(fs.readFileSync(path.join(dir,'first.html'),'utf8').includes('id="rfq-cell-selection"'));
 await qty.fill('9');await page.locator('#save').click();
 await page.waitForFunction(()=>!document.querySelector('#save').disabled);
 assert.equal(await page.evaluate(()=>qa.picks),1);assert.equal(modelOf(path.join(dir,'first.html')).current[0].qty,'9');
 await page.evaluate(()=>qa.next='second.html');await page.locator('#save-as').click();
 await page.waitForFunction(()=>document.querySelector('#file-save-status').textContent==='บันทึกแล้ว: second.html');
 assert.equal(await page.evaluate(()=>qa.picks),2);assert.equal(modelOf(path.join(dir,'second.html')).fileNaming.baseName,'second');
 // A cancelled Save As keeps the previous Save destination.
 await page.evaluate(()=>qa.cancel=true);await page.locator('#save-as').click();
 await page.waitForFunction(()=>document.querySelector('#file-save-status').textContent==='ยกเลิกการบันทึก');
 await qty.fill('11');await page.keyboard.press('Control+s');
 await page.waitForFunction(()=>document.querySelector('#file-save-status').textContent==='บันทึกแล้ว: second.html');
 assert.equal(modelOf(path.join(dir,'second.html')).current[0].qty,'11');
 assert.equal(modelOf(path.join(dir,'first.html')).current[0].qty,'9');
 await page.evaluate(()=>qa.deny=true);const before=fs.readFileSync(path.join(dir,'second.html'),'utf8');
 await page.locator('#save').click();
 await page.waitForFunction(()=>document.querySelector('#file-save-status').textContent.startsWith('บันทึกไม่สำเร็จ'));
 assert.equal(fs.readFileSync(path.join(dir,'second.html'),'utf8'),before);
 await page.evaluate(()=>{qa.deny=false;qa.next='third.html'});await page.keyboard.press('Control+Shift+s');
 await page.waitForFunction(()=>document.querySelector('#file-save-status').textContent==='บันทึกแล้ว: third.html');
 assert.equal(modelOf(path.join(dir,'third.html')).current[0].qty,'11');
 await page.screenshot({path:path.join(dir,'save-preview.png')});
 // Unsupported browsers download and explicitly identify the fallback.
 await page.evaluate(()=>window.showSaveFilePicker=undefined);
 const pending=page.waitForEvent('download');await page.locator('#save-as').click();
 const fallback=path.join(dir,'fallback.html');await(await pending).saveAs(fallback);
 assert.match(await page.locator('#file-save-status').innerText(),/ยังไม่ได้เขียนทับไฟล์เดิม/);
 await page.goto(pathToFileURL(fallback).href);
 assert.equal(await page.locator('#save').isEnabled(),true);assert.equal(await page.locator('#save-as').isEnabled(),true);
 assert.equal(await page.locator('#edit').getAttribute('aria-pressed'),'false');
 assert.equal(await page.locator('#toolbar-auto-hide').isChecked(),true);
 assert.equal(await page.locator('.paper').count(),2);
 await page.locator('#select-cells').click();
 const cell=(p,r)=>page.locator(`.paper[data-page="${p}"] [data-section="primary"] [data-row="${r}"][data-column="qty"]`).locator('..');
 await cell(0,0).click();await cell(1,13).click({modifiers:['Shift']});
 assert.equal(await page.locator('#selection-sum').innerText(),'225');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({passed:true,checks:['first Save picks target','repeat Save overwrites selected target','Save As new file','cancel preserves target','write denial preserves file','Ctrl+S / Ctrl+Shift+S','download fallback','saved HTML reopens','settings and selection preserved'],errors}));
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
