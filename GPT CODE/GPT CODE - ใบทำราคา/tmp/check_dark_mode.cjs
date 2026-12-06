const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {pathToFileURL}=require('node:url');
const {chromium}=require('C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1205-35-0_26.1205.35.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright');
const out=path.resolve('tmp/dark-mode-qa');fs.mkdirSync(out,{recursive:true});
const files=[['bu2','ฟอร์มกลาง/BU2-DE-26xxx-MASTER.html'],['it3','ฟอร์มกลาง/IT3-M3-YYYY-xxxx-MASTER_daft2.html'],['project','outputs/pp17_pp18_pp19_header_20261130/BU2-DE-26xxx_PP17-PP18-PP19 ALL BORDER + AC.html']];
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 const reports=[];
 for(const [key,file] of files){
  const html=fs.readFileSync(file,'utf8');let scripts=0;
  for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)){
   if(/type=["']application\/(?:json|octet-stream)["']/.test(match[1]))continue;
   new vm.Script(match[2]);scripts++;
  }
  const context=await browser.newContext({viewport:{width:1500,height:1500}});
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(path.resolve(file)).href);await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.locator('#dark-mode').count(),1);
  assert.equal(await page.locator('html').getAttribute('data-rfq-theme'),'dark');
  assert.equal(await page.locator('#dark-mode').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(21, 25, 31)');
  assert.match(await page.locator('.paper').first().evaluate(el=>getComputedStyle(el).filter),/invert/);
  const colorDark=await page.locator('.paper .ink').first().evaluate(el=>getComputedStyle(el).color);
  const model=await page.evaluate(()=>JSON.stringify(model));
  await page.screenshot({path:path.join(out,key+'-dark-screen.png'),fullPage:false});
  if(process.argv.includes('--screens-only')){await context.close();continue;}
  await page.emulateMedia({media:'print'});
  assert.equal(await page.locator('.paper').first().evaluate(el=>getComputedStyle(el).filter),'none');
  assert.equal(await page.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');
  assert.equal(await page.locator('#rfq-tools').isVisible(),false);
  await page.emulateMedia({media:'screen'});
  if(key!=='project'){
   const pending=page.waitForEvent('download',{timeout:90000});await page.locator('#save-pdf').click();await(await pending).saveAs(path.join(out,key+'-dark.pdf'));
  }
  await page.locator('#dark-mode').click();
  assert.equal(await page.locator('html').getAttribute('data-rfq-theme'),'light');
  assert.equal(await page.locator('.paper').first().evaluate(el=>getComputedStyle(el).filter),'none');
  assert.equal(await page.locator('.paper .ink').first().evaluate(el=>getComputedStyle(el).color),colorDark);
  if(key!=='project'){
   const pending=page.waitForEvent('download',{timeout:90000});await page.locator('#save-pdf').click();await(await pending).saveAs(path.join(out,key+'-light.pdf'));
  }
  await page.reload();await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.locator('html').getAttribute('data-rfq-theme'),'light');
  assert.equal(await page.locator('#dark-mode').getAttribute('aria-pressed'),'false');
  // Native picker is outside this theme change; exercise the saved HTML fallback.
  await page.evaluate(()=>window.showSaveFilePicker=undefined);
  const pending=page.waitForEvent('download');await page.locator('#save-as').click();
  const saved=path.join(out,key+'-saved.html');await(await pending).saveAs(saved);
  const savedHtml=fs.readFileSync(saved,'utf8');assert.ok(savedHtml.includes('data-rfq-theme="light"'));
  const reopenedContext=await browser.newContext({viewport:{width:1500,height:1500}});
  const reopened=await reopenedContext.newPage();await reopened.goto(pathToFileURL(saved).href);
  assert.equal(await reopened.locator('html').getAttribute('data-rfq-theme'),'light');
  assert.equal(await reopened.locator('#dark-mode').getAttribute('aria-pressed'),'false');
  assert.deepEqual(JSON.parse(await reopened.locator('#template-model').textContent()),JSON.parse(model));
  await reopened.locator('#dark-mode').click();await reopened.reload();
  assert.equal(await reopened.locator('html').getAttribute('data-rfq-theme'),'dark');
  await reopenedContext.close();
  // Existing controls work with the dark display filter applied.
  await page.locator('#dark-mode').click();
  await page.locator('#edit').click();await page.locator('#edit').click();
  const pagesBefore=await page.locator('.paper').count();await page.locator('#add-page').click();
  assert.equal(await page.locator('.paper').count(),pagesBefore+1);
  assert.match(await page.locator('.paper').last().evaluate(el=>getComputedStyle(el).filter),/invert/);
  await page.locator('#select-cells').click();assert.equal(await page.locator('#select-cells').getAttribute('aria-pressed'),'true');
  assert.deepEqual(errors,[]);
  reports.push({form:key,syntaxScripts:scripts,themeToggle:true,persistence:true,printWhite:true,saveReopen:true,errors});
  await context.close();
 }
 await browser.close();console.log(JSON.stringify(reports));
})().catch(e=>{console.error(e);process.exit(1)});
