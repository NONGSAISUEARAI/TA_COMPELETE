const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright');
const dir=path.resolve('tmp/cell-selection-qa');fs.mkdirSync(dir,{recursive:true});
const source=fs.readFileSync('outputs/pp17_all_border_ac/BU2-DE-26xxx_PP17 ALL BORDER + AC.html','utf8');
const model=source.match(/<script\b[^>]*id="template-model"[^>]*>([\s\S]*?)<\/script>/)[1];
let html=fs.readFileSync('ฟอร์มกลาง/BU2-DE-26xxx-MASTER.html','utf8');
html=html.replace(/(<script\b[^>]*id="template-model"[^>]*>)[\s\S]*?(<\/script>)/,(_,a,b)=>a+model+b);
fs.writeFileSync(path.join(dir,'populated.html'),html);
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1600,height:1100}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(path.join(dir,'populated.html')).href);
 await page.evaluate(()=>document.fonts.ready);
 const cell=(p,r,c='qty',s='primary')=>page.locator(`.paper[data-page="${p}"] [data-section="${s}"] [data-column="${c}"][data-row="${r}"]`).locator('..');
 const sum=async()=>Number((await page.locator('#selection-sum').innerText()).replaceAll(',',''));
 const count=async()=>Number(await page.locator('#selection-count').innerText());
 await page.locator('#select-cells').click();
 await cell(0,0).click();assert.equal(await sum(),1);
 await cell(0,4).click({modifiers:['Shift']});assert.equal(await sum(),8);assert.equal(await count(),5);
 await cell(0,5).click({modifiers:['Control']});assert.equal(await sum(),12);
 await cell(0,2).click({modifiers:['Control']});assert.equal(await sum(),8);assert.equal(await count(),5);
 await cell(0,9).click({modifiers:['Shift']});assert.equal(await sum(),26);assert.equal(await count(),8);
 // Drag a vertical range.
 const a=await cell(0,0).boundingBox(),b=await cell(0,2).boundingBox();
 await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();
 await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:8});await page.mouse.up();
 assert.equal(await sum(),6);assert.equal(await count(),3);
 // Selection across pages and both the upper and lower tables.
 await cell(0,0).click();await cell(1,10).click({modifiers:['Shift']});
 assert.equal(await sum(),120);assert.equal(await count(),31);
 await cell(0,0,'thickness').click();await cell(0,1,'thickness').click({modifiers:['Shift']});
 assert.equal(await sum(),4);
 await cell(0,0,'description').click({modifiers:['Control']});assert.equal(await sum(),4);
 assert.equal(await page.locator('#selection-numeric-count').innerText(),'2');
 await cell(0,0,'qty','secondary').click();assert.equal(await sum(),0);assert.equal(await count(),1);
 // Rectangular selection and strict number parsing: blank, negative, decimal,
 // thousands separators, and numeric fragments in names are distinguished.
 await page.evaluate(()=>{
   const set=(r,c,v)=>document.querySelector(`.paper[data-page="0"] [data-section="primary"] [data-row="${r}"][data-column="${c}"]`).textContent=v;
   set(0,'width','1,234.5');set(0,'height','-2.25');set(0,'length','0');
   set(1,'width','');set(1,'height','12mm');set(1,'length','๓.๕');
 });
 await cell(0,0,'width').click();await cell(0,1,'length').click({modifiers:['Shift']});
 assert.equal(await count(),6);assert.equal(await sum(),1235.75);
 assert.equal(await page.locator('#selection-numeric-count').innerText(),'4');
 await page.emulateMedia({media:'print'});
 assert.equal(await page.locator('#cell-selection-status').isVisible(),false);
 assert.equal(await cell(0,0,'width').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
 await page.emulateMedia({media:'screen'});
 await page.locator('#clear-cell-selection').click();assert.equal(await count(),0);
 await cell(0,0).click();await page.keyboard.press('Escape');assert.equal(await count(),0);
 await page.locator('#edit').click();assert.equal(await page.locator('#select-cells').getAttribute('aria-pressed'),'false');
 await page.locator('#select-cells').click();assert.equal(await page.locator('#edit').getAttribute('aria-pressed'),'false');
 await cell(0,0).click();
 const download=page.waitForEvent('download');await page.locator('#save').click();
 await (await download).saveAs(path.join(dir,'saved.html'));
 await page.goto(pathToFileURL(path.join(dir,'saved.html')).href);
 assert.equal(await page.locator('#select-cells').getAttribute('aria-pressed'),'false');
 assert.equal(await page.locator('#cell-selection-status').isVisible(),false);
 await page.locator('#select-cells').click();await cell(0,0).click();await cell(1,10).click({modifiers:['Shift']});
 assert.equal(await sum(),120);
 await cell(0,0).click();await cell(0,4).click({modifiers:['Shift']});
 await page.screenshot({path:path.join(dir,'selection-preview.png')});
 await page.locator('#add-page').click();assert.equal(await count(),0);
 assert.equal(await page.locator('.paper').count(),3);
 // Source model remained intact through selection and saving.
 const savedModel=JSON.parse(fs.readFileSync(path.join(dir,'saved.html'),'utf8').match(/<script\b[^>]*id="template-model"[^>]*>([\s\S]*?)<\/script>/)[1]);
 assert.deepEqual(savedModel.current,JSON.parse(model).current);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({passed:true,checks:['single','ctrl add/remove','shift range','drag','cross-page total 120','rectangle','strict numbers','secondary table','clear/Esc','edit mode','print','save/reopen','add page','source data preserved'],errors}));
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
