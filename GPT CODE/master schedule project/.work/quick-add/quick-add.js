// Quick-add is a separate browser draft. Only Move changes schedule-data.
const QUICK_ADD_FIELDS=['groupId','productId','level','parentId','name','owner','start','end','actualStart','actualEnd','progress'];
const QUICK_ADD_LIMIT=500,quickAddStorageKey='master-schedule-quick-add:'+state.projectId;
let quickAddRows=[],quickAddProjectId=state.groups?.[0]?.id||'',quickAddSequence=0,quickAddStorageOK=true,quickAddInitialized=false,quickAddLastRole=null;
const quickAddMoving=new Set();
function quickAddId(prefix='qa'){return prefix+Date.now().toString(36)+'-'+(++quickAddSequence).toString(36)+'-'+Math.random().toString(36).slice(2,8)}
function quickAddLoad(){
 try{
  const raw=localStorage.getItem(quickAddStorageKey);if(!raw)return;if(raw.length>2000000)throw Error('draft too large');const saved=JSON.parse(raw);
  if(saved.version!==1||!Array.isArray(saved.rows)||saved.rows.length>QUICK_ADD_LIMIT)throw Error('invalid draft');
  const ids=new Set();quickAddRows=saved.rows.map(value=>{
   if(!value||typeof value!=='object')throw Error('invalid row');const row={id:quickAddId()};
   if(typeof value.id==='string'&&value.id.length<200&&!ids.has(value.id))row.id=value.id;ids.add(row.id);
   for(const key of QUICK_ADD_FIELDS)row[key]=typeof value[key]==='string'?value[key].slice(0,key==='name'?200:key==='owner'?80:200):'';
   row.issues={};row.warnings=[];row.duplicateOK=false;return row;
  });
 }catch{quickAddRows=[];quickAddStorageOK=false}
}
function quickAddPersist(){
 try{localStorage.setItem(quickAddStorageKey,JSON.stringify({version:1,rows:quickAddRows.map(row=>Object.fromEntries(['id',...QUICK_ADD_FIELDS].map(key=>[key,row[key]])))}));quickAddStorageOK=true}catch{quickAddStorageOK=false}
 if(quickAddInitialized)quickAddNote();
}
function quickAddNote(){
 $('quick-add-note').textContent=(isEditor?'กรอกหนึ่งงานต่อหนึ่งบรรทัด แล้วกด Move ท้ายแถว':'ปลดล็อก Editor เพื่อเตรียมงานและ Move')+' · '+(quickAddStorageOK?'เก็บร่างแยกในเบราว์เซอร์ ยังไม่เข้าตารางหลัก':'ร่างอยู่เฉพาะหน้านี้ — เบราว์เซอร์ยังเก็บร่างไม่ได้');
}
function quickAddBlank(groupId,seed={}){
 const row={id:quickAddId(),groupId,productId:seed.productId||'',level:seed.level||'work',parentId:seed.parentId||'',name:'',owner:'',start:'',end:'',actualStart:'',actualEnd:'',progress:'',issues:{},warnings:[],duplicateOK:false};
 if(row.level==='work')row.parentId=row.productId;return row;
}
function quickAddRow(id){return quickAddRows.find(row=>row.id===id)}
function quickAddLocked(record){return !record||record.treeLocked===true||hiddenByTreeLock(record)}
function quickAddProducts(groupId){return state.tasks.filter(task=>task.groupId===groupId&&treeLevel(task)===2&&!quickAddLocked(task))}
function quickAddProductFor(record){let task=record,seen=new Set();while(task?.parentId){if(seen.has(task.id))return null;seen.add(task.id);task=state.tasks.find(t=>t.id===task.parentId)}return task||null}
function quickAddParents(row){return state.tasks.filter(task=>task.groupId===row.groupId&&treeLevel(task)===3&&quickAddProductFor(task)?.id===row.productId&&!quickAddLocked(task))}
function quickAddDate(value){
 value=String(value??'').trim();if(!value)return null;
 const local=value.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);if(local){let year=Number(local[3]);if(year>=2400)year-=543;value=String(year).padStart(4,'0')+'-'+local[2].padStart(2,'0')+'-'+local[1].padStart(2,'0')}
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!validRecordDate(value))throw Error('ใช้วันที่ yyyy-mm-dd หรือ dd/mm/yyyy ที่ถูกต้อง');return value;
}
function quickAddValidate(row){
 const issues={},warnings=[],group=state.groups.find(g=>g.id===row.groupId),product=state.tasks.find(t=>t.id===row.productId),parent=state.tasks.find(t=>t.id===row.parentId);
 const fail=(field,message)=>issues[field]=message;
 if(!group)fail('groupId','ไม่พบโครงการ กรุณาเลือกใหม่');else if(quickAddLocked(group))fail('groupId','โครงการถูกล็อก ให้ปลดล็อกในตารางหลักก่อน');
 if(!product||product.groupId!==row.groupId||treeLevel(product)!==2)fail('productId','เลือก Product / หัวข้อ LV2 ในโครงการนี้');else if(quickAddLocked(product))fail('productId','หัวข้อ Product ถูกล็อก');
 if(!['work','activity'].includes(row.level))fail('level','เลือก Description หรือ Activity');
 const expected=row.level==='activity'?3:2;
 if(!parent||parent.groupId!==row.groupId||treeLevel(parent)!==expected||quickAddProductFor(parent)?.id!==row.productId)fail('parentId',row.level==='activity'?'เลือก Description LV3 ใต้ Product นี้':'เลือก Product LV2 เป็นหัวข้อแม่');else if(quickAddLocked(parent))fail('parentId','หัวข้อแม่หรือหัวข้อเหนือกว่าถูกล็อก');
 if(group&&isDatabaseGroup(group)){
  if(!group.pjCode?.trim()||!group.projectWorks?.trim())fail('groupId','PJ / Project Works ของโครงการยังไม่ครบ');
  if(product&&(!product.product?.trim()||!product.drawingGroup?.trim()||product.nodeType!=='section'))fail('productId','ข้อมูล Group Drawing / Product ของหัวข้อ LV2 ยังไม่ครบ');
 }
 const name=String(row.name||'').trim(),owner=String(row.owner||'').trim();if(!name||name.length>200)fail('name','กรอกชื่องาน 1–200 ตัวอักษร');if(owner.length>80)fail('owner','ผู้รับผิดชอบยาวเกิน 80 ตัวอักษร');
 const dates={};for(const key of ['start','end','actualStart','actualEnd'])try{
  const date=quickAddDate(row[key]);dates[key]=nextWorkingDay(date);if(date!==dates[key])warnings.push(({start:'Plan เริ่ม',end:'Plan จบ',actualStart:'Actual เริ่ม',actualEnd:'Actual จบ'}[key])+' เลื่อนอาทิตย์เป็น '+dates[key]);
 }catch(error){fail(key,String(row[key]).slice(0,40)+' — '+error.message);dates[key]=null}
 for(const [first,last]of [['start','end'],['actualStart','actualEnd']])if(dates[first]&&dates[last]){
  if(dates[last]<dates[first])fail(last,'วันจบต้องไม่ก่อนวันเริ่ม');else if(dateNumber(dates[last])-dateNumber(dates[first])>DAY*366*10)fail(last,'ช่วงวันต้องไม่เกิน 10 ปี');
 }
 const text=String(row.progress??'').trim().replace(/%$/,'').trim(),progress=text===''?null:Number(text);if(progress!==null&&(!Number.isInteger(progress)||progress<0||progress>100))fail('progress','ผลงานต้องเป็นจำนวนเต็ม 0–100 หรือว่าง');
 for(const key of row.invalidFields||[])fail(key,'กรอกค่าช่องนี้ให้ครบและถูกต้อง');
 const sameName=value=>String(value).normalize('NFC').trim().toLocaleLowerCase('th-TH'),duplicate=Boolean(name&&state.tasks.some(t=>t.groupId===row.groupId&&(t.parentId||null)===(row.parentId||null)&&sameName(t.name)===sameName(name)));
 if(duplicate)warnings.push('ชื่อซ้ำใต้หัวข้อแม่เดียวกัน — ติ๊ก “ยอมรับชื่อซ้ำ” หากตั้งใจเพิ่มอีกงาน');
 return {issues,warnings,duplicate,group,product,parent,values:{name,owner,groupId:row.groupId,parentId:row.parentId,nodeType:'task',area:product?.product||product?.area||product?.name||'',category:parent?.category||product?.category||'งานแบบและเอกสาร',...dates,progress,quantity:null,approvedDate:null,barColor:null,note:'',dateMode:'auto',planStart:null,planEnd:null,actualDateMode:dates.actualStart||dates.actualEnd?'manual':'auto'}};
}
function quickAddOptions(records,value,label,placeholder){
 const found=records.some(record=>record.id===value);return '<option value="">'+escapeHTML(value&&!found?'ไม่พบรายการเดิม — เลือกใหม่':placeholder)+'</option>'+records.map(record=>'<option value="'+escapeHTML(record.id)+'"'+(record.id===value?' selected':'')+'>'+escapeHTML(label(record))+'</option>').join('');
}
function quickAddFeedback(row){
 const messages=[...Object.values(row.issues||{}),...(row.warnings||[])];return messages.length?messages.join(' · '):row.checked?'ข้อมูลพร้อม Move':'ยังไม่เข้าตารางหลัก';
}
function quickAddField(row,key,type='text'){
 const label={name:'ชื่องาน',owner:'ผู้รับผิดชอบ',start:'Plan เริ่ม',end:'Plan จบ',actualStart:'Actual เริ่ม',actualEnd:'Actual จบ',progress:'ผลงาน (%)'}[key],error=row.issues?.[key];
 return '<input data-qa-field="'+key+'" aria-label="'+label+'" type="'+type+'" value="'+escapeHTML(row[key]||'')+'"'+(key==='progress'?' min="0" max="100" step="1"':key==='name'?' maxlength="200"':key==='owner'?' maxlength="80"':'')+(error?' aria-invalid="true" title="'+escapeHTML(error)+'"':'')+(isEditor?'':' disabled')+'>';
}
function quickAddRowMarkup(row,index,paths){
 const disabled=isEditor?'':' disabled',products=quickAddProducts(row.groupId),parents=row.level==='activity'?quickAddParents(row):products,issue=Object.keys(row.issues||{}).length>0;
 const select=(field,options)=>'<select data-qa-field="'+field+'" aria-label="'+({groupId:'โครงการ',productId:'Product / หัวข้อ LV2',level:'ระดับงาน',parentId:'หัวข้อแม่'}[field])+'"'+(row.issues?.[field]?' aria-invalid="true" title="'+escapeHTML(row.issues[field])+'"':'')+disabled+'>'+(field==='level'&&!['work','activity'].includes(row.level)?'<option value="" selected>เลือกระดับที่ถูกต้อง</option>':'')+options+'</select>';
 return '<tr data-qa-row="'+escapeHTML(row.id)+'"'+(issue?' class="qa-invalid"':'')+'><td class="qa-number">'+(index+1)+'</td><td>'+select('groupId',quickAddOptions(state.groups,row.groupId,g=>(g.pjCode||g.name)+(g.projectWorks?' / '+g.projectWorks:''),'เลือกโครงการ'))+'</td><td>'+select('productId',quickAddOptions(products,row.productId,t=>t.product||t.name,'เลือก Product / LV2'))+'</td><td>'+select('level','<option value="work"'+(row.level==='work'?' selected':'')+'>LV3 · Description</option><option value="activity"'+(row.level==='activity'?' selected':'')+'>LV4 · Activity</option>')+'</td><td>'+select('parentId',quickAddOptions(parents,row.parentId,t=>(paths.get(t.id)||'')+' · '+t.name,row.level==='activity'?'เลือก Description แม่':'เลือกหัวข้อแม่ LV2'))+'</td><td class="qa-name">'+quickAddField(row,'name')+'</td><td>'+quickAddField(row,'owner')+'</td>'+['start','end','actualStart','actualEnd'].map(key=>'<td>'+quickAddField(row,key,'date')+'</td>').join('')+'<td>'+quickAddField(row,'progress','number')+'</td><td class="qa-feedback" role="status" title="'+escapeHTML(quickAddFeedback(row))+'">'+escapeHTML(quickAddFeedback(row))+'</td><td class="qa-actions"><div><label class="qa-duplicate"'+(row.duplicate?'':' hidden')+'><input type="checkbox" data-qa-field="duplicateOK"'+(row.duplicateOK?' checked':'')+disabled+'>ยอมรับชื่อซ้ำ</label><button type="button" data-qa-action="copy"'+disabled+'>คัดลอก</button><button type="button" data-qa-action="delete"'+disabled+'>ลบ</button><button type="button" data-qa-action="check"'+disabled+'>ตรวจ</button><button type="button" class="primary" data-qa-action="move"'+disabled+'>Move → ตารางหลัก</button></div></td></tr>';
}
function renderQuickAdd(){
 quickAddLastRole=isEditor;
 const projectIds=[...new Set([...state.groups.map(g=>g.id),...quickAddRows.map(row=>row.groupId)])];if(!projectIds.includes(quickAddProjectId))quickAddProjectId=projectIds[0]||'';
 if(isEditor&&quickAddProjectId&&!quickAddRows.some(row=>row.groupId===quickAddProjectId))quickAddRows.push(quickAddBlank(quickAddProjectId));
 $('quick-add-projects').innerHTML=projectIds.map(id=>{const group=state.groups.find(g=>g.id===id),count=quickAddRows.filter(row=>row.groupId===id&&row.name.trim()).length;return '<button type="button" data-qa-project="'+escapeHTML(id)+'" role="tab" title="'+escapeHTML(group?.projectWorks||group?.name||'โครงการเดิมไม่พบ')+'" aria-selected="'+(id===quickAddProjectId)+'" aria-controls="quick-add-scroll">'+escapeHTML(group?.name||'โครงการเดิมไม่พบ')+' <span>'+count+'</span></button>'}).join('');
 const rows=quickAddRows.filter(row=>row.groupId===quickAddProjectId),paths=taskPaths();$('quick-add-rows').innerHTML=rows.map((row,index)=>quickAddRowMarkup(row,index,paths)).join('');
 $('quick-add-new-row').disabled=!isEditor||!quickAddProjectId||quickAddRows.length>=QUICK_ADD_LIMIT;
 quickAddNote();
}
function refreshQuickAddRole(){
 if(!quickAddInitialized)return;if(quickAddLastRole!==isEditor){renderQuickAdd();return}
 $('quick-add-rows').querySelectorAll('[data-qa-field],[data-qa-action]').forEach(input=>input.disabled=!isEditor||input.dataset.qaAction==='move'&&saving);
 $('quick-add-new-row').disabled=!isEditor||!quickAddProjectId||quickAddRows.length>=QUICK_ADD_LIMIT;
}
function quickAddPaintFeedback(row){
 const badge=$('quick-add-projects').querySelector('[data-qa-project="'+CSS.escape(row.groupId)+'"] span');if(badge)badge.textContent=quickAddRows.filter(item=>item.groupId===row.groupId&&item.name.trim()).length;
 const element=$('quick-add-rows').querySelector('[data-qa-row="'+CSS.escape(row.id)+'"]');if(!element)return;
 element.classList.toggle('qa-invalid',Object.keys(row.issues||{}).length>0);const feedback=element.querySelector('.qa-feedback');if(feedback){feedback.textContent=quickAddFeedback(row);feedback.title=feedback.textContent}
 element.querySelectorAll('[data-qa-field]').forEach(input=>{const message=row.issues?.[input.dataset.qaField];input.setAttribute('aria-invalid',String(Boolean(message)));input.title=message||''});
 const duplicate=element.querySelector('.qa-duplicate');if(duplicate)duplicate.hidden=!row.duplicate;
}
function quickAddNew(seed=null){
 if(!requireEditor()||!quickAddProjectId)return null;if(quickAddRows.length>=QUICK_ADD_LIMIT){toast('พื้นที่เตรียมงานรองรับไม่เกิน '+QUICK_ADD_LIMIT+' แถว');return null}
 const previous=seed||quickAddRows.filter(row=>row.groupId===quickAddProjectId).at(-1)||{},row=quickAddBlank(quickAddProjectId,previous);quickAddRows.push(row);quickAddPersist();renderQuickAdd();$('quick-add-rows').querySelector('[data-qa-row="'+CSS.escape(row.id)+'"] [data-qa-field="name"]')?.focus();return row;
}
function quickAddCopy(id){
 if(!requireEditor())return null;const row=quickAddRow(id);if(!row||quickAddRows.length>=QUICK_ADD_LIMIT)return null;
 const copy={...row,id:quickAddId(),issues:{},warnings:[],duplicateOK:false,duplicate:false,checked:false,invalidFields:[]};quickAddRows.splice(quickAddRows.indexOf(row)+1,0,copy);quickAddPersist();renderQuickAdd();return copy;
}
function quickAddDelete(id){if(!requireEditor())return false;const index=quickAddRows.findIndex(row=>row.id===id);if(index<0)return false;quickAddRows.splice(index,1);quickAddPersist();renderQuickAdd();return true}
function quickAddCheck(id){
 if(!requireEditor())return null;const row=quickAddRow(id);if(!row)return null;const result=quickAddValidate(row);row.issues=result.issues;row.warnings=result.warnings;row.duplicate=result.duplicate;row.checked=true;quickAddPaintFeedback(row);return result;
}
function quickAddUpdate(id,key,value,badInput=false){
 if(!requireEditor()||!QUICK_ADD_FIELDS.includes(key)&&key!=='duplicateOK')return false;const row=quickAddRow(id);if(!row)return false;
 row[key]=key==='duplicateOK'?Boolean(value):String(value);row.checked=false;row.issues={};row.warnings=[];
 if(key!=='duplicateOK'){row.duplicateOK=false;row.duplicate=false}
 const invalid=new Set(row.invalidFields||[]);if(badInput)invalid.add(key);else invalid.delete(key);row.invalidFields=[...invalid];
 if(key==='groupId'){row.productId='';row.parentId='';quickAddProjectId=row.groupId}
 if(key==='productId')row.parentId=row.level==='work'?row.productId:'';
 if(key==='level')row.parentId=row.level==='work'?row.productId:'';
 quickAddPersist();if(['groupId','productId','level','parentId'].includes(key))renderQuickAdd();else quickAddPaintFeedback(row);return true;
}
function quickAddMove(id){
 if(!requireEditor()||saving||quickAddMoving.has(id))return null;const row=quickAddRow(id);if(!row)return null;
 if(inlineEditor){row.issues={name:'บันทึกหรือยกเลิกช่องที่กำลังแก้ในตารางหลักก่อน'};quickAddPaintFeedback(row);return null}
 const check=quickAddCheck(id);if(!check||Object.keys(check.issues).length)return null;
 if(check.duplicate&&!row.duplicateOK){quickAddPaintFeedback(row);return null}
 if(state.tasks.length+state.groups.length>=20000){row.issues={name:'ตารางหลักครบจำนวน 20,000 รายการแล้ว'};quickAddPaintFeedback(row);return null}
 quickAddMoving.add(id);
 try{
  let taskId;do{taskId=quickAddId('t')}while(state.tasks.some(t=>t.id===taskId)||state.groups.some(g=>g.id===taskId));
  const task={id:taskId,...check.values};
  // Preserve an existing leaf's explicit dates before it becomes a Description summary.
  if(treeLevel(check.parent)===3&&!taskChildren(check.parent.id).length){
   if(check.parent.dateMode!=='manual'&&(check.parent.start||check.parent.end)){check.parent.dateMode='manual';check.parent.planStart=check.parent.start||null;check.parent.planEnd=check.parent.end||null}
   if(check.parent.actualDateMode!=='manual'&&(check.parent.actualStart||check.parent.actualEnd))check.parent.actualDateMode='manual';
  }
  state.tasks.push(task);arrangeTaskTree();quickAddRows=quickAddRows.filter(item=>item.id!==id);
  if(!quickAddRows.some(item=>item.groupId===row.groupId))quickAddRows.push(quickAddBlank(row.groupId,row));
  quickAddPersist();changed();renderQuickAdd();toast('Move แล้ว '+taskPaths().get(taskId)+' · '+task.name+' · บันทึก HTML เพื่อเก็บลงไฟล์');return task;
 }finally{quickAddMoving.delete(id)}
}
function quickAddResolve(records,text,aliases){
 const value=String(text).normalize('NFC').trim();if(!value)return '';
 const byId=records.find(record=>record.id===value);if(byId)return byId.id;
 const entries=records.map(record=>({record,labels:aliases(record)})),width=Math.max(0,...entries.map(entry=>entry.labels.length));
 for(let index=0;index<width;index++){const found=entries.filter(entry=>String(entry.labels[index]||'').normalize('NFC').trim()===value);if(found.length===1)return found[0].record.id;if(found.length>1)return value}
 return value;
}
function quickAddPaste(id,field,text){
 if(!requireEditor())return false;const source=quickAddRow(id),start=QUICK_ADD_FIELDS.indexOf(field);if(!source||start<0)return false;
 if(text.length>500000)throw Error('ข้อมูลที่วางยาวเกินกำหนด กรุณาแบ่งวางเป็นชุด');
 const cells=parseCSVRecords(text,'\t').filter(row=>row.some(cell=>cell.trim()));if(!cells.length)return false;
 if(cells.length+quickAddRows.length-1>QUICK_ADD_LIMIT)throw Error('พื้นที่เตรียมงานรองรับไม่เกิน '+QUICK_ADD_LIMIT+' แถว');
 if(cells.some(row=>start+row.length>QUICK_ADD_FIELDS.length))throw Error('ข้อมูลเกินคอลัมน์ % กรุณาวางให้ตรงกับช่องเริ่มต้น');
 const paths=taskPaths(),rows=cells.map((line,index)=>{
  const row=index?quickAddBlank(source.groupId,source):{...source};row.issues={};row.warnings=[];row.checked=false;row.duplicateOK=false;row.duplicate=false;row.invalidFields=[];
  line.forEach((value,column)=>row[QUICK_ADD_FIELDS[start+column]]=value.trim());
  row.groupId=quickAddResolve(state.groups,row.groupId,g=>[g.name,g.pjCode,(g.pjCode||g.name)+(g.projectWorks?' / '+g.projectWorks:'')]);
  row.productId=quickAddResolve(quickAddProducts(row.groupId),row.productId,t=>[t.name,t.product]);
  if(/^(?:work|description|(?:lv)?3)$/i.test(row.level)||/description/i.test(row.level))row.level='work';else if(/^(?:activity|(?:lv)?4)$/i.test(row.level)||/activity/i.test(row.level))row.level='activity';
  if(row.level==='work')row.parentId=row.productId;else row.parentId=quickAddResolve(quickAddParents(row),row.parentId,t=>[t.name,(paths.get(t.id)||'')+' · '+t.name]);
  for(const key of ['start','end','actualStart','actualEnd'])try{row[key]=quickAddDate(row[key])||''}catch{}
  if(row.progress.endsWith('%'))row.progress=row.progress.slice(0,-1).trim();return row;
 });
 for(const row of rows){for(const key of QUICK_ADD_FIELDS)if(String(row[key]).length>(key==='owner'?80:200))throw Error('ข้อความที่วางยาวเกินกำหนดในช่อง '+key);const result=quickAddValidate(row);row.issues=result.issues;row.warnings=result.warnings;row.duplicate=result.duplicate;row.checked=true}
 // Stage the complete paste only after checking its dimensions. Never write schedule-data here.
 quickAddRows.splice(quickAddRows.indexOf(source),1,...rows);quickAddProjectId=rows[0].groupId;quickAddPersist();renderQuickAdd();return true;
}
function initQuickAdd(){
 quickAddLoad();quickAddInitialized=true;renderQuickAdd();
 $('quick-add-new-row').onclick=()=>quickAddNew();
 $('quick-add-projects').onclick=event=>{const tab=event.target.closest('[data-qa-project]');if(tab){quickAddProjectId=tab.dataset.qaProject;renderQuickAdd()}};
 $('quick-add-projects').addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;const tabs=[...$('quick-add-projects').querySelectorAll('[data-qa-project]')],index=tabs.indexOf(event.target);if(index<0)return;event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:tabs.length-1))%tabs.length;quickAddProjectId=tabs[next].dataset.qaProject;renderQuickAdd();$('quick-add-projects').querySelector('[data-qa-project="'+CSS.escape(quickAddProjectId)+'"]')?.focus();
 });
 $('quick-add-rows').addEventListener('input',event=>{const input=event.target,row=input.closest('[data-qa-row]');if(row&&input.dataset.qaField&&!['SELECT','checkbox'].includes(input.tagName)&&input.type!=='checkbox')quickAddUpdate(row.dataset.qaRow,input.dataset.qaField,input.value,Boolean(input.validity?.badInput))});
 $('quick-add-rows').addEventListener('change',event=>{const input=event.target,row=input.closest('[data-qa-row]');if(row&&input.dataset.qaField)quickAddUpdate(row.dataset.qaRow,input.dataset.qaField,input.type==='checkbox'?input.checked:input.value,Boolean(input.validity?.badInput))});
 $('quick-add-rows').onclick=event=>{const action=event.target.closest('[data-qa-action]'),row=action?.closest('[data-qa-row]');if(!row)return;({copy:quickAddCopy,delete:quickAddDelete,check:quickAddCheck,move:quickAddMove})[action.dataset.qaAction]?.(row.dataset.qaRow)};
 $('quick-add-rows').addEventListener('paste',event=>{const input=event.target,row=input.closest('[data-qa-row]'),text=event.clipboardData?.getData('text/plain');if(!row||!input.dataset.qaField||!text||!/[\t\r\n]/.test(text))return;event.preventDefault();try{quickAddPaste(row.dataset.qaRow,input.dataset.qaField,text)}catch(error){toast(error.message)}});
}
