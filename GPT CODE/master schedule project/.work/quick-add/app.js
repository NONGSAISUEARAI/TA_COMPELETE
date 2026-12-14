
'use strict';
const initialHTML=document.documentElement.outerHTML;
const $=id=>document.getElementById(id);
let state=JSON.parse($('schedule-data').textContent),fileHandle=null,dirty=false,saving=false,saveTimer=null,toastTimer=null,editingId=null,revision=0,savedRevision=0,isEditor=false;
const draftKey='master-schedule-draft:'+state.projectId,DAY=86400000;
const colorDrafts={task:null,group:null};
const expandedFileLists=new Set();
const collapsedGroups=new Set();let activeTreeLevel=null,followedOnly=false;let editingGroupId=null,lastFilterKey=null,datePlanDraft=null;
function ensureGroups(data){if(!Array.isArray(data.groups))data.groups=[];for(const t of data.tasks){if(!data.groups.some(g=>g.id===t.groupId)){const key=(t.category||'งานทั่วไป')+(t.category==='งานติดตั้ง'&&t.area&&t.area!=='ทั้งหมด'?' · '+t.area:'');let group=data.groups.find(g=>g.legacyKey===key);if(!group){group={id:'g'+Date.now().toString(36)+Math.random().toString(36).slice(2,7),name:key,area:t.area||'ทั้งหมด',owner:'',note:'',legacyKey:key};data.groups.push(group)}t.groupId=group.id}}
 const map=new Map(data.tasks.map(t=>[t.id,t]));for(const t of data.tasks){if(!t.parentId||t.parentId===t.id||!map.has(t.parentId))t.parentId=null}
 for(const t of data.tasks){const seen=new Set([t.id]);let ancestor=t;while(ancestor.parentId){if(seen.has(ancestor.parentId)){t.parentId=null;break}seen.add(ancestor.parentId);ancestor=map.get(ancestor.parentId)}}
 for(const t of data.tasks){let root=t;while(root.parentId)root=map.get(root.parentId);t.groupId=root.groupId}return data}
ensureGroups(state);
const dateNumber=value=>value?Date.parse(value+'T00:00:00Z'):NaN;
const hasPlan=t=>Number.isFinite(dateNumber(t.start))&&Number.isFinite(dateNumber(t.end))&&t.end>=t.start;
const hasProgress=t=>typeof t.progress==='number'&&Number.isFinite(t.progress)&&t.progress>=0&&t.progress<=100;
const dateISO=value=>new Date(value).toISOString().slice(0,10);
const dayFormat=(value,year=false)=>!Number.isFinite(dateNumber(value))?'—':new Intl.DateTimeFormat('th-TH-u-ca-gregory',{day:'numeric',month:'short',...(year?{year:'numeric'}:{}),timeZone:'UTC'}).format(new Date(dateNumber(value)));
function nextWorkingDay(value){const n=dateNumber(value);return Number.isFinite(n)&&new Date(n).getUTCDay()===0?dateISO(n+DAY):value}
function workingDays(first,last){const start=dateNumber(first),end=dateNumber(last);if(!Number.isFinite(start)||!Number.isFinite(end)||end<start)return 0;const span=Math.round((end-start)/DAY)+1,weeks=Math.floor(span/7);let count=weeks*6;for(let i=weeks*7;i<span;i++)if(new Date(start+i*DAY).getUTCDay()!==0)count++;return count}
const duration=t=>workingDays(t.start,t.end);
function updateDurationPreview(){const start=$('f-start').value,end=$('f-end').value;$('f-duration').textContent=start&&end&&end>=start?workingDays(nextWorkingDay(start),nextWorkingDay(end))+' วันทำงาน':'เลือกวันเริ่มและวันจบ'}
function normalizeDateInput(id){const el=$(id),next=nextWorkingDay(el.value);if(next!==el.value){el.value=next;toast('วันอาทิตย์เป็นวันหยุด เลื่อนเป็น '+dayFormat(next,true)+' แล้ว')}if(id==='f-start'||id==='f-end')updateDurationPreview()}
function normalizeBarColor(value){return typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value.trim())?value.trim().toLowerCase():null}
function barColorPaint(value){const color=normalizeBarColor(value);if(!color)return null;const base=[21,33,45],parts=[1,3,5].map((i,k)=>Math.round(parseInt(color.slice(i,i+2),16)*0.6+base[k]*0.4).toString(16).padStart(2,'0'));return {plan:'#'+parts.join(''),done:color}}
function lighterBarColor(value){const color=normalizeBarColor(value)||'#72cdae',parts=[1,3,5].map(i=>Math.round(parseInt(color.slice(i,i+2),16)*.45+255*.55).toString(16).padStart(2,'0'));return '#'+parts.join('')}
function defaultBarPaint(kind){return kind==='group'?{plan:'#41636a',done:'#9bc7c4'}:kind==='summary'?{plan:'#39596a',done:'#88b5cf'}:{plan:'#355a55',done:'#72cdae'}}
function renderBarColorEditor(prefix){const draft=colorDrafts[prefix];if(!draft)return;const paint=barColorPaint(draft.value)||defaultBarPaint(draft.kind);$(prefix+'-bar-color').value=draft.value||paint.done;$(prefix+'-color-name').textContent=draft.value||'สีเริ่มต้น';$(prefix+'-color-preview').style.backgroundColor=paint.plan;$(prefix+'-color-fill').style.backgroundColor=paint.done}
function initBarColorEditor(prefix,record,kind){colorDrafts[prefix]={value:normalizeBarColor(record.barColor),kind};renderBarColorEditor(prefix)}
function pickBarColor(prefix,value){if(!requireEditor()||!colorDrafts[prefix])return;const color=normalizeBarColor(value);if(!color)return;colorDrafts[prefix].value=color;colorDrafts[prefix].changed=true;renderBarColorEditor(prefix)}
function resetBarColor(prefix){if(!requireEditor()||!colorDrafts[prefix])return;colorDrafts[prefix].value=null;colorDrafts[prefix].changed=true;renderBarColorEditor(prefix)}

function timelineBars(t,origin,totalDays){
 const paint=barColorPaint(t.barColor),style=paint?';--custom-plan:'+paint.plan+';--custom-done:'+paint.done:'',custom=paint?' custom-color':'';let bars='';
 function segments(first,last,kind,partial=false){const phaseColor=normalizeBarColor(t[kind==='plan'?'planBarColor':'actualBarColor']),segmentStyle=phaseColor?';--custom-plan:'+phaseColor+';--custom-done:'+phaseColor:style,segmentCustom=phaseColor?' custom-color':custom;if(!first||!last||!validRecordDate(first)||!validRecordDate(last)||last<first)return;const firstDay=dateNumber(first),lastDay=dateNumber(last),count=Math.round((lastDay-firstDay)/DAY)+1,left=(firstDay-origin)/DAY/totalDays*100,width=count/totalDays*100,progress=kind==='actual'&&!partial&&hasProgress(t)?Math.max(0,Math.min(100,Number(t.progress))):null,actualColor=phaseColor||(paint&&paint.done),progressMarkup=progress===null?'':'<span class="actual-progress-fill" style="width:'+progress+'%;--actual-progress:'+lighterBarColor(actualColor)+'"></span><span class="actual-progress-label">'+progress+'%</span>';bars+='<div role="button" tabindex="-1" aria-disabled="true" aria-label="เปลี่ยนสี '+(kind==='plan'?'Plan':'Actual')+' · '+escapeHTML(t.name)+'" data-bar-color-id="'+escapeHTML(t.id)+'" data-bar-color-kind="'+(state.groups.some(g=>g.id===t.id)?'group':'task')+'" class="bar '+kind+'-bar'+segmentCustom+(kind==='plan'&&status(t)==='late'?' late':'')+(partial?' partial-date':'')+'" data-date-kind="'+kind+'" data-work-start="'+first+'" data-work-end="'+last+'" style="left:calc('+left+'% + 1px);width:calc('+width+'% - 2px)'+segmentStyle+'" title="'+escapeHTML(t.name)+' · '+(kind==='plan'?'Plan':'Actual')+' · '+dayFormat(first,true)+' – '+(partial?'ยังระบุวันที่ไม่ครบ':dayFormat(last,true))+'">'+progressMarkup+'</div>'}
 if(hasPlan(t))segments(t.start,t.end,'plan');if(t.actualStart&&t.actualEnd)segments(t.actualStart,t.actualEnd,'actual');else if(t.actualStart||t.actualEnd){const known=t.actualStart||t.actualEnd;segments(known,known,'actual',true)}return bars;
}

const escapeHTML=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const status=t=>t.summaryStatus?t.summaryStatus:t.progress===100?'complete':!hasPlan(t)||!hasProgress(t)?'unscheduled':t.end<state.project.reportDate?'late':t.progress>0?'active':'pending';
const statusNames={complete:'เสร็จแล้ว',late:'เลยกำหนด',active:'กำลังทำ',pending:'ยังไม่เริ่ม',unscheduled:'รอข้อมูล'};
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,5500)}
function requireEditor(){if(isEditor)return true;toast('กรุณาปลดล็อก Editor ก่อนแก้ไขหรือบันทึกไฟล์');return false}
function applyRole(){document.body.dataset.role=isEditor?'editor':'viewer';$('access-mode').textContent=isEditor?'Editor · แก้ไขได้':'Viewer · ดูอย่างเดียว';$('access-mode').classList.toggle('editor',isEditor);$('access-description').textContent=isEditor?'เพิ่ม แก้ไข ลบงาน และบันทึกแผนงานได้':'ดูแผนงาน ค้นหา กรองข้อมูล พิมพ์ และบันทึกสำเนาได้';$('unlock-editor').hidden=isEditor;$('lock-viewer').hidden=!isEditor;$('lock-viewer').disabled=saving;document.querySelectorAll('[data-editor-only], .edit').forEach(el=>{el.hidden=!isEditor;if('disabled' in el)el.disabled=!isEditor||(el.id==='save'&&saving)});$('autosave').disabled=!isEditor;setFileScanning(fileScanning);refreshOrderUI();refreshInlineRole();refreshBatchDateUI();refreshTimelineColors();refreshRowColors();refreshOverdueTextControls();refreshCompletedTextControls();if(!isEditor)cancelInlineEdit()}
function lockViewer(){if(saving){toast('กรุณารอให้บันทึกไฟล์เสร็จก่อนล็อก');return}clearCSVImport();clearHTMLImport();cancelOrderMove();isEditor=false;clearTimeout(saveTimer);$('autosave').checked=false;['html-import-dialog','csv-import-dialog','file-dialog','delete-dialog','task-dialog','project-dialog','group-dialog','unlock-dialog','quick-follow-dialog','quick-copy-dialog'].forEach(id=>{if($(id).open)$(id).close()});$('unlock-password').value='';applyRole();toast(dirty?'ล็อกเป็น Viewer แล้ว ยังมีข้อมูลที่ต้องปลดล็อกเพื่อบันทึก':'ล็อกเป็น Viewer แล้ว')}
function draft(){try{localStorage.setItem(draftKey,JSON.stringify(state));$('draft-status').textContent='ฉบับร่างในเบราว์เซอร์: บันทึกแล้ว'}catch(e){$('draft-status').textContent='ฉบับร่าง: บันทึกไม่ได้ กรุณาเซฟ HTML'}}
function saveStatus(){if(saving){$('save-status').textContent='กำลังบันทึกลงไฟล์…';return}if(fileHandle){$('save-status').textContent=dirty?'มีการแก้ไขที่ยังไม่ลงไฟล์':'บันทึกลงไฟล์แล้ว';$('save-detail').textContent=fileHandle.name+(state.savedAt?' · '+new Date(state.savedAt).toLocaleTimeString('th-TH'):'')}else{$('save-status').textContent=dirty?'มีการแก้ไข — ยังไม่ได้บันทึกลงไฟล์':'ข้อมูลจากไฟล์ HTML';$('save-detail').textContent='เลือกปลายทางด้วย “บันทึก HTML” หรือเชื่อมไฟล์เดิมก่อนเปิด Auto-save'}}
function changed(){if(!requireEditor())return;state.updatedAt=Math.max(Date.now(),state.updatedAt+1);revision++;dirty=true;draft();
render();saveStatus();clearTimeout(saveTimer);if($('autosave').checked&&fileHandle)saveTimer=setTimeout(()=>saveFile(false),1500)}
function progressOf(tasks){if(!tasks.length||tasks.some(t=>!hasProgress(t)))return null;if(tasks.every(t=>t.progress===100))return 100;if(tasks.some(t=>!hasPlan(t)))return null;const days=tasks.reduce((n,t)=>n+duration(t),0);return days?Math.min(99,Math.round(tasks.reduce((n,t)=>n+duration(t)*t.progress,0)/days)):null}
function taskChildren(id){return state.tasks.filter(t=>t.parentId===id)}
function descendantIds(id){const result=new Set(),stack=taskChildren(id).map(t=>t.id);while(stack.length){const current=stack.pop();if(current===id||result.has(current))continue;result.add(current);stack.push(...taskChildren(current).map(t=>t.id))}return result}
function leafTasks(tasks=state.tasks){const parents=new Set(tasks.map(t=>t.parentId).filter(Boolean));return tasks.filter(t=>!parents.has(t.id)&&t.nodeType!=='section')}
function taskLeaves(task){const ids=descendantIds(task.id);if(!ids.size)return task.nodeType==='section'?[]:[task];return leafTasks(state.tasks.filter(t=>ids.has(t.id)))}

let drawingCoreHidden=true;
const DRAWING_FIELD_KEYS=['pjCode','projectWorks','drawingGroup','product','currentInfo','unit','quantity','workStatus','action','approvedDate','remark'];
// View preference only. Resizing never changes schedule data, drafts or revisions.
const descriptionWidthKey='master-schedule-description-width:'+state.projectId;
const DESCRIPTION_WIDTH_MIN=280,DESCRIPTION_WIDTH_MAX=1200;
function storedDescriptionWidth(){try{const value=localStorage.getItem(descriptionWidthKey),n=Number(value);return value!==null&&value!==''&&Number.isFinite(n)&&n>=DESCRIPTION_WIDTH_MIN&&n<=DESCRIPTION_WIDTH_MAX?Math.round(n):null}catch{return null}}
let descriptionColumnWidth=storedDescriptionWidth(),descriptionResize=null;
function defaultDescriptionWidth(){const maxDepth=Math.max(0,...[...taskPaths().values()].map(code=>code.split('.').length-1));return Math.max(360,240+(maxDepth+1)*22)}
function currentDescriptionWidth(){return descriptionColumnWidth??defaultDescriptionWidth()}
function syncDescriptionResizeHandle(){const handle=$('description-resize');handle.setAttribute('aria-valuenow',String(currentDescriptionWidth()));handle.setAttribute('aria-valuetext',currentDescriptionWidth()+' พิกเซล')}
function rememberDescriptionWidth(){try{if(descriptionColumnWidth===null)localStorage.removeItem(descriptionWidthKey);else localStorage.setItem(descriptionWidthKey,String(descriptionColumnWidth))}catch{}}
function setDescriptionWidth(value,remember=false){
 const width=value===null?null:Math.max(DESCRIPTION_WIDTH_MIN,Math.min(DESCRIPTION_WIDTH_MAX,Math.round(value)));
 if(width!==null&&!Number.isFinite(width))return;
 const column=document.querySelector('#cols .col-name'),previous=column?parseFloat(column.style.width):currentDescriptionWidth();descriptionColumnWidth=width;const next=currentDescriptionWidth();
 if(column){column.style.width=next+'px';const table=$('schedule'),total=parseFloat(table.style.width);if(Number.isFinite(total)&&Number.isFinite(previous))table.style.width=total+next-previous+'px'}
 syncDescriptionResizeHandle();if(remember)rememberDescriptionWidth();
}
function endDescriptionResize(cancel=false){
 const drag=descriptionResize;if(!drag)return;descriptionResize=null;document.body.classList.remove('resizing-description');
 if(cancel)setDescriptionWidth(drag.previous);else rememberDescriptionWidth();
 const handle=$('description-resize');if(handle.hasPointerCapture?.(drag.pointerId))handle.releasePointerCapture(drag.pointerId);
}
$('description-resize').addEventListener('pointerdown',event=>{
 if(event.button!==0)return;event.preventDefault();const handle=$('description-resize');handle.focus({preventScroll:true});descriptionResize={pointerId:event.pointerId,x:event.clientX,width:currentDescriptionWidth(),previous:descriptionColumnWidth};handle.setPointerCapture(event.pointerId);document.body.classList.add('resizing-description');
});
$('description-resize').addEventListener('pointermove',event=>{const drag=descriptionResize;if(!drag||event.pointerId!==drag.pointerId)return;event.preventDefault();setDescriptionWidth(drag.width+event.clientX-drag.x)});
$('description-resize').addEventListener('pointerup',event=>{if(event.pointerId===descriptionResize?.pointerId)endDescriptionResize()});
$('description-resize').addEventListener('pointercancel',()=>endDescriptionResize(true));
$('description-resize').addEventListener('lostpointercapture',()=>{if(descriptionResize)endDescriptionResize(true)});
$('description-resize').addEventListener('dblclick',event=>{event.preventDefault();endDescriptionResize(true);setDescriptionWidth(null,true)});
$('description-resize').addEventListener('keydown',event=>{
 if(event.key==='Escape'&&descriptionResize){event.preventDefault();event.stopPropagation();endDescriptionResize(true);return}
 const step=event.shiftKey?50:20;let width;
 if(event.key==='ArrowLeft')width=currentDescriptionWidth()-step;else if(event.key==='ArrowRight')width=currentDescriptionWidth()+step;else if(event.key==='Home')width=DESCRIPTION_WIDTH_MIN;else if(event.key==='End')width=DESCRIPTION_WIDTH_MAX;else return;
 event.preventDefault();event.stopPropagation();setDescriptionWidth(width,true);
});

const DRAWING_COLUMNS=[["wbs","WBS",96],["pjCode","PJ",110],["projectWorks","Project Works",180],["drawingGroup","Group Drawing",150],["product","Product",150],["name","Description / Activity / รายการงาน",360],["currentInfo","ข้อมูลปัจจุบัน",180,1],["owner","Man / ผู้รับผิดชอบ",130],["unit","Unit",70,1],["quantity","Quantity",85,1],["workStatus","Status / สถานะที่ระบุ",120,1],["action","Action",180,1],["startDates","Start / วันเริ่ม",160],["endDates","End / วันจบ",135],["approvedDate","Dwg. Approved",115,1],["remark","Remark",180,1],["duration","Duration",75],["progress","ผลงาน",92],["status","สถานะตามแผน",95],["actions","จัดการ",100],["timeline","",1120]];
const rev02Drafts={fActual:null,gPlan:null,gActual:null};
function validRecordDate(value){return !value||(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(dateNumber(value))&&dateISO(dateNumber(value))===value)}
function datePairInput(prefix,first,last,label){let start=$(prefix+'-'+first).value.trim()||null,end=$(prefix+'-'+last).value.trim()||null;if(!validRecordDate(start)||!validRecordDate(end)||(start&&end&&end<start))throw new Error(label+': วันที่ไม่ถูกต้องหรือวันจบอยู่ก่อนวันเริ่ม');start=nextWorkingDay(start);end=nextWorkingDay(end);if(start&&end&&dateNumber(end)-dateNumber(start)>DAY*366*10)throw new Error(label+': ช่วงวันต้องไม่เกิน 10 ปี');return {start,end}}
function fillDrawingFields(prefix,record){for(const key of DRAWING_FIELD_KEYS)$(prefix+'-'+key).value=record[key]??''}
function readDrawingFields(prefix){const values={};for(const key of DRAWING_FIELD_KEYS){const text=$(prefix+'-'+key).value.trim();if(key==='quantity'){if(text!==''&&(!Number.isFinite(Number(text))||Number(text)<0))throw new Error('Quantity ต้องเป็นจำนวนตั้งแต่ 0 ขึ้นไป');values[key]=text===''?null:Number(text)}else if(key==='approvedDate'){if(!validRecordDate(text))throw new Error('วันที่อนุมัติไม่ถูกต้อง');values[key]=text||null}else values[key]=text}return values}
function availableChildDates(leaves,startKey,endKey){const starts=leaves.map(t=>t[startKey]).filter(v=>v&&validRecordDate(v)).sort(),ends=leaves.map(t=>t[endKey]).filter(v=>v&&validRecordDate(v)).sort();return {start:starts[0]||null,end:ends.at(-1)||null}}
function usesAvailableLV4Dates(record){return databaseLevel(record)===3&&lv4Activities(record).length>0}
function actualDatesOf(record,leaves){const manual=record.actualDateMode==='manual'||(!record.actualDateMode&&(record.actualStart||record.actualEnd));if(manual)return {actualStart:record.actualStart||null,actualEnd:record.actualEnd||null};if(usesAvailableLV4Dates(record)||taskProgressModeSupported(record)){const sources=usesAvailableLV4Dates(record)?leaves:taskChildren(record.id).map(summarizeTask),dates=availableChildDates(sources,'actualStart','actualEnd');return {actualStart:dates.start,actualEnd:dates.end}}const starts=leaves.length&&leaves.every(t=>validRecordDate(t.actualStart)&&t.actualStart),ends=leaves.length&&leaves.every(t=>validRecordDate(t.actualEnd)&&t.actualEnd);return {actualStart:starts?leaves.reduce((v,t)=>t.actualStart<v?t.actualStart:v,leaves[0].actualStart):null,actualEnd:ends?leaves.reduce((v,t)=>t.actualEnd>v?t.actualEnd:v,leaves[0].actualEnd):null}}
function dateModeDescription(mode){return mode==='manual'?'กำหนดวันที่เอง':'สรุปวันที่จากงานย่อย'}
function refreshRev03Dates(prefix){const summary=prefix==='f'?Boolean(editingSummaryTask()):Boolean(editingGroupId),draft=rev02Drafts[prefix+'Actual'];$(prefix+'-actual-controls').hidden=!summary;$(prefix+'-actual-status').textContent=dateModeDescription(draft?.mode||'auto');for(const kind of ['plan','actual']){const start=$(prefix+'-'+(kind==='plan'?'start':'actualStart')).value,end=$(prefix+'-'+(kind==='plan'?'end':'actualEnd')).value;$(prefix+'-'+kind+'-duration').textContent=start&&end&&validRecordDate(start)&&validRecordDate(end)&&end>=start?workingDays(start,end)+' วันทำงาน':!start&&!end?'ยังไม่ระบุวันที่ '+(kind==='actual'?'Actual':'Plan'):!start?'ยังไม่ระบุวันเริ่ม'+(kind==='actual'?'จริง':''):!end?'ยังไม่ระบุวันจบ'+(kind==='actual'?'จริง':''):'ช่วงวันที่ไม่ถูกต้อง'}if(prefix==='g'){$('g-plan-controls').hidden=!editingGroupId;$('g-plan-status').textContent=dateModeDescription(rev02Drafts.gPlan?.mode||'auto')}}
function initRev03Task(raw,view){fillDrawingFields('f',raw);$('f-actualStart').value=view.actualStart||'';$('f-actualEnd').value=view.actualEnd||'';rev02Drafts.fActual={mode:raw.actualDateMode||((raw.actualStart||raw.actualEnd)?'manual':'auto'),start:view.actualStart||null,end:view.actualEnd||null};refreshRev03Dates('f')}
function initRev03Group(raw){const view=summarizeGroup(raw);fillDrawingFields('g',raw);for(const key of ['start','end','actualStart','actualEnd'])$('g-'+key).value=view[key]||'';rev02Drafts.gPlan={mode:raw.dateMode||'auto',start:view.start||null,end:view.end||null};rev02Drafts.gActual={mode:raw.actualDateMode||((raw.actualStart||raw.actualEnd)?'manual':'auto'),start:view.actualStart||null,end:view.actualEnd||null};refreshRev03Dates('g')}
function readActualFields(prefix){const dates=datePairInput(prefix,'actualStart','actualEnd','Actual'),draft=rev02Drafts[prefix+'Actual'],manual=draft?.mode==='manual'||dates.start!==(draft?.start||null)||dates.end!==(draft?.end||null);return {actualStart:dates.start,actualEnd:dates.end,actualDateMode:manual?'manual':'auto'}}
function useActualChildren(prefix){if(!requireEditor())return;const raw=prefix==='f'?editingSummaryTask():state.groups.find(g=>g.id===editingGroupId);if(!raw)return;const leaves=prefix==='f'?taskLeaves(raw):leafTasks(state.tasks.filter(t=>t.groupId===raw.id)),dates=actualDatesOf({...raw,actualDateMode:'auto'},leaves);$(''+prefix+'-actualStart').value=dates.actualStart||'';$(prefix+'-actualEnd').value=dates.actualEnd||'';rev02Drafts[prefix+'Actual']={mode:'auto',start:dates.actualStart,end:dates.actualEnd};refreshRev03Dates(prefix)}
function useGroupPlanChildren(){if(!requireEditor())return;const raw=state.groups.find(g=>g.id===editingGroupId);if(!raw)return;const view=summarizeGroup({...raw,dateMode:'auto'});$('g-start').value=view.start||'';$('g-end').value=view.end||'';rev02Drafts.gPlan={mode:'auto',start:view.start||null,end:view.end||null};refreshRev03Dates('g')}
function rowDateStack(record,edge){const start=edge==='start';return '<div class="date-stack">'+[['plan',record[start?'start':'end']],['actual',record[start?'actualStart':'actualEnd']]].map(([kind,value])=>{const label=kind==='plan'?'Plan':'Actual',date=dayFormat(value,true);return '<div class="date-line date-line-'+kind+'" data-date-row="'+kind+'" aria-label="'+label+' '+(start?'Start':'End')+': '+escapeHTML(date)+'" title="'+label+' '+(start?'Start':'End')+'">'+(start?'<span class="date-kind">'+label+'</span>':'')+'<span class="date-value">'+escapeHTML(date)+'</span></div>'}).join('')+'</div>'}
function rowDuration(record){return '<div class="duration-pair"><span title="Plan">P '+(hasPlan(record)?duration(record):'—')+'</span><span title="Actual">A '+(record.actualStart&&record.actualEnd&&record.actualEnd>=record.actualStart?workingDays(record.actualStart,record.actualEnd):'—')+'</span></div>'}

function availablePlanChildDates(record,leaves){if(usesAvailableLV4Dates(record))return availableChildDates(leaves,'start','end');if(taskProgressModeSupported(record))return availableChildDates(taskChildren(record.id).map(summarizeTask),'start','end');return null}
function summarizeRecord(record,leaves){const owners=[...new Set(leaves.map(t=>t.owner).filter(Boolean))],allPlanned=leaves.length>0&&leaves.every(hasPlan),available=availablePlanChildDates(record,leaves),ownDates=record.dateMode==='manual',autoStart=available?available.start:allPlanned?leaves.reduce((v,t)=>t.start<v?t.start:v,leaves[0].start):null,autoEnd=available?available.end:allPlanned?leaves.reduce((v,t)=>t.end>v?t.end:v,leaves[0].end):null;return {...record,...actualDatesOf(record,leaves),owner:record.owner||(owners.length===1?owners[0]:owners.length?'หลายผู้รับผิดชอบ':'—'),start:ownDates?record.planStart||null:autoStart,end:ownDates?record.planEnd||null:autoEnd,progress:progressOf(leaves),summaryStatus:leaves.length&&leaves.every(t=>t.progress===100)?'complete':leaves.some(t=>status(t)==='late')?'late':leaves.some(t=>status(t)==='active')?'active':!leaves.length||leaves.some(t=>status(t)==='unscheduled')?'unscheduled':'pending'}}
function lv4Activities(task){return databaseLevel(task)===3?taskChildren(task.id).filter(child=>databaseLevel(child)===4):[]}
function lv3ActivityProgress(task){const activities=lv4Activities(task);if(!activities.length)return task.progress??null;if(activities.every(hasProgress)&&activities.every(t=>t.progress===100))return 100;return Math.min(99,Math.round(activities.reduce((sum,t)=>sum+(hasProgress(t)?t.progress:0),0)/activities.length))}
function taskProgressModeSupported(task){return databaseLevel(task)===2||(!isDatabaseGroup(databaseGroup(task))&&(task.nodeType==='section'||taskChildren(task.id).length>0))}
function manualHeadingProgress(record){return record.progressMode==='manual'&&(state.groups.some(g=>g.id===record.id)||taskProgressModeSupported(record))}
function meanChildProgress(children){if(!children.length)return null;if(children.every(child=>child.progress===100))return 100;return Math.min(99,Math.round(children.reduce((sum,child)=>sum+(hasProgress(child)?child.progress:0),0)/children.length))}
function lv2ChildProgress(task){return meanChildProgress(taskChildren(task.id).map(summarizeTask))}
function summarizeTask(task){if(taskChildren(task.id).length||task.nodeType==='section'){const view=summarizeRecord(task,taskLeaves(task));if(lv4Activities(task).length)view.progress=lv3ActivityProgress(task);if(taskProgressModeSupported(task)){view.progress=manualHeadingProgress(task)?task.progress??null:lv2ChildProgress(task);view.summaryStatus=status({...view,summaryStatus:null})}return view}return databaseLevel(task)===3&&task.dateMode==='manual'?{...task,start:task.planStart||null,end:task.planEnd||null}:task}
function summarizeGroup(group){const view=summarizeRecord({...group,category:'งานหลัก'},leafTasks(state.tasks.filter(t=>t.groupId===group.id)));if(manualHeadingProgress(group)){view.progress=group.progress??null;view.summaryStatus=status({...view,summaryStatus:null})}else if(!isDatabaseGroup(group)){view.progress=meanChildProgress(state.tasks.filter(t=>t.groupId===group.id&&!t.parentId).map(summarizeTask));view.summaryStatus=status({...view,summaryStatus:null})}return view}
function taskPaths(){const paths=new Map();function visit(task,code){if(paths.has(task.id))return;paths.set(task.id,code);taskChildren(task.id).forEach((child,i)=>visit(child,code+'.'+(i+1)))}state.groups.forEach((group,i)=>state.tasks.filter(t=>t.groupId===group.id&&!t.parentId).forEach((task,j)=>visit(task,(i+1)+'.'+(j+1))));return paths}
function treeGuides(depth,ancestors=[],isLast=false,stem=false,anchor=25){const joint=anchor+1,line=(kind,x1,y1,x2,y2)=>'<line class="'+kind+'" x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" vector-effect="non-scaling-stroke"/>';let lines='<span class="tree-lines" aria-hidden="true"><svg class="tree-svg" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="butt" shape-rendering="crispEdges" focusable="false">';ancestors.forEach((continues,i)=>{if(continues){const x=i*22+8;lines+=line('tree-vertical',x,0,x,'100%')}});if(depth>0){const x=(depth-1)*22+8;lines+=line('tree-elbow-vertical'+(isLast?' last':''),x,0,x,isLast?joint:'100%');lines+=line('tree-elbow-horizontal',x,joint,x+22,joint)}if(stem){const x=depth*22+8;lines+=line('tree-stem',x,joint,x,'100%')}return lines+'</svg></span>'}
function fillParentChoices(groupId,selected=''){const excluded=editingId?descendantIds(editingId):new Set();if(editingId)excluded.add(editingId);const paths=taskPaths();$('f-parent').innerHTML='<option value="">ใต้หัวข้องานหลักโดยตรง</option>'+state.tasks.filter(t=>t.groupId===groupId&&!excluded.has(t.id)).map(t=>'<option value="'+escapeHTML(t.id)+'">'+escapeHTML(paths.get(t.id)||'')+' · '+escapeHTML(t.name)+'</option>').join('');$('f-parent').value=selected&&!excluded.has(selected)&&state.tasks.some(t=>t.id===selected&&t.groupId===groupId)?selected:'';syncParentTrigger();if(!$('parent-picker').hidden)renderParentPicker()}
function editingSummaryTask(){const current=editingId?state.tasks.find(t=>t.id===editingId):null;return current&&(taskChildren(current.id).length||current.nodeType==='section')?current:null}
function updateDatePlanStatus(){const summary=editingSummaryTask();$('date-plan-controls').hidden=!summary;const manual=Boolean(summary&&datePlanDraft?.mode==='manual');$('date-plan-controls').classList.toggle('manual',manual);$('date-plan-status').textContent=manual?'วันแผนของหัวข้อนี้: กำหนดเอง':'วันแผนของหัวข้อนี้: สรุปจากงานย่อย'}
function markManualDates(){if(!isEditor||!editingSummaryTask()||!datePlanDraft)return;datePlanDraft.mode='manual';updateDatePlanStatus()}
function useChildDates(){if(!requireEditor())return;const current=editingSummaryTask();if(!current)return;const auto=summarizeRecord({...current,dateMode:'auto'},taskLeaves(current));$('f-start').value=auto.start||'';$('f-end').value=auto.end||'';datePlanDraft={mode:'auto',start:auto.start||null,end:auto.end||null};updateDatePlanStatus();updateDurationPreview()}
function updateTaskSummaryNote(){updateTaskOutline();const current=editingSummaryTask(),parent=state.tasks.find(t=>t.id===$('f-parent').value);$('f-start').readOnly=false;$('f-end').readOnly=false;$('f-progress').readOnly=Boolean(current);$('f-summary-note').hidden=!current&&!parent;$('f-summary-note').textContent=current?'แก้ไขวันเริ่ม–จบเป็นแผนของหัวข้อนี้ได้ หรือกด “ใช้วันที่จากงานย่อย” เพื่อสรุปวันอัตโนมัติ ความก้าวหน้ายังคำนวณจากงานระดับสุดท้าย':parent?'กำลังเพิ่มหรือย้ายงานไว้ใต้ “'+parent.name+'” หัวข้อแม่สรุปความก้าวหน้าจากงานย่อย และกำหนดวันแผนแยกได้':'';if(current&&lv4Activities(current).length){const count=lv4Activities(current).length;$('f-summary-note').textContent='LV3 นี้มี LV4 '+count+' รายการ · ผลงานเฉลี่ยจาก % ของแต่ละรายการโดยให้น้ำหนักเท่ากัน · รายการที่ยังไม่กรอกคิดเป็น 0% · วันที่ Plan/Actual กำหนดเองได้'}updateDatePlanStatus();refreshRev03Dates('f');refreshLV2ProgressMode()}

function orderPeers(kind,record){return kind==='group'?state.groups:state.tasks.filter(t=>t.groupId===record.groupId&&(t.parentId||null)===(record.parentId||null))}

let orderSelection=null,orderTarget=null;
function orderRecord(kind,id){return (kind==='group'?state.groups:kind==='task'?state.tasks:[]).find(t=>t.id===id)}
function orderLabel(kind,record){return (kind==='group'?String(state.groups.findIndex(g=>g.id===record.id)+1):taskPaths().get(record.id)||'')+' · '+record.name}
function orderCompatible(kind,source,target){return Boolean(source&&target&&source.id!==target.id&&(kind==='group'||(source.groupId===target.groupId&&(source.parentId||null)===(target.parentId||null))))}
function wbsMarkup(kind,record,code){return '<span class="wbs-code wbs-reorder" data-reorder-kind="'+kind+'" data-reorder-id="'+escapeHTML(record.id)+'" role="button" tabindex="'+(isEditor?'0':'-1')+'" aria-disabled="'+(!isEditor)+'" aria-pressed="false" title="'+escapeHTML(code)+' · คลิกเพื่อเลือกย้ายลำดับ" aria-label="เลือกย้ายลำดับ '+escapeHTML(code+' '+record.name)+'">'+escapeHTML(code)+'</span>'}
function refreshOrderUI(){
 if(!isEditor||!orderRecord(orderSelection?.kind,orderSelection?.id)){orderSelection=null;orderTarget=null}
 const source=orderSelection?orderRecord(orderSelection.kind,orderSelection.id):null;
 document.querySelectorAll('[data-reorder-id]').forEach(el=>{const selected=Boolean(source&&el.dataset.reorderKind===orderSelection.kind&&el.dataset.reorderId===source.id),peer=Boolean(source&&el.dataset.reorderKind===orderSelection.kind&&orderCompatible(orderSelection.kind,source,orderRecord(el.dataset.reorderKind,el.dataset.reorderId)));el.setAttribute('tabindex',isEditor?'0':'-1');el.setAttribute('aria-disabled',String(!isEditor));el.setAttribute('aria-pressed',String(selected));el.classList.toggle('is-order-picked',selected);el.classList.toggle('is-order-peer',peer)});
 $('reorder-hint').hidden=!source;if(source)$('reorder-message').textContent='กำลังย้าย '+orderLabel(orderSelection.kind,source)+' · คลิกเลข WBS ปลายทางใต้หัวข้อแม่เดียวกัน แล้วเลือกวางก่อนหรือหลัง';
}
function cancelOrderMove(){const active=Boolean(orderSelection);orderSelection=null;orderTarget=null;if($('order-dialog').open)$('order-dialog').close();if(active)render()}
function pickOrderNode(kind,id){
 if(!requireEditor())return false;const record=orderRecord(kind,id);if(!record)return false;
 if(!orderSelection){if(orderPeers(kind,record).length<2){toast('รายการนี้ไม่มีรายการอื่นภายใต้หัวข้อเดียวกันให้ย้ายลำดับ');return false}orderSelection={kind,id};refreshOrderUI();return true}
 if(orderSelection.kind===kind&&orderSelection.id===id){cancelOrderMove();return true}
 const source=orderRecord(orderSelection.kind,orderSelection.id);if(kind!==orderSelection.kind||!orderCompatible(kind,source,record)){toast('กรุณาคลิกปลายทางที่อยู่ภายใต้หัวข้อแม่เดียวกัน');return false}
 orderTarget={kind,id};$('order-source-label').textContent=orderLabel(kind,source);$('order-target-label').textContent=orderLabel(kind,record);$('order-before').checked=true;$('order-after').checked=false;$('order-error').textContent='';$('order-dialog').showModal();return true;
}
function placeOrder(kind,id,targetId,position){
 if(!requireEditor()||!['before','after'].includes(position))return false;
 const record=orderRecord(kind,id),target=orderRecord(kind,targetId);if(!orderCompatible(kind,record,target))return false;
 const peers=orderPeers(kind,record),ordered=peers.filter(t=>t!==record),targetIndex=ordered.indexOf(target);if(targetIndex<0)return false;ordered.splice(targetIndex+(position==='after'?1:0),0,record);
 if(ordered.every((t,i)=>t===peers[i])){cancelOrderMove();toast('รายการอยู่ในตำแหน่งนี้แล้ว');return false}
 const peerSet=new Set(peers);let index=0;const list=(kind==='group'?state.groups:state.tasks).map(t=>peerSet.has(t)?ordered[index++]:t);if(kind==='group')state.groups=list;else state.tasks=list;arrangeTaskTree();
 orderSelection=null;orderTarget=null;if($('order-dialog').open)$('order-dialog').close();changed();toast('ย้าย '+record.name+' เป็นลำดับ '+orderLabel(kind,record).split(' · ')[0]+' แล้ว');document.querySelector('[data-reorder-kind="'+kind+'"][data-reorder-id="'+CSS.escape(id)+'"]')?.focus({preventScroll:true});return true;
}

function arrangeTaskTree(){
 const children=new Map(),roots=new Map(),ordered=[],seen=new Set();
 for(const task of state.tasks){const map=task.parentId?children:roots,key=task.parentId||task.groupId;if(!map.has(key))map.set(key,[]);map.get(key).push(task)}
 function visit(task){if(seen.has(task))return;seen.add(task);ordered.push(task);for(const child of children.get(task.id)||[])visit(child)}
 for(const group of state.groups)for(const root of roots.get(group.id)||[])visit(root);
 // Preserve any unattached records rather than dropping data while arranging the tree.
 for(const task of state.tasks)visit(task);state.tasks=ordered;
}

const DATABASE_MODEL='project-product-work-v1';


function databaseGroup(record){return state.groups.find(g=>g.id===(record.groupId||record.id))||null}
function isDatabaseGroup(group){return group?.databaseModel===DATABASE_MODEL}
function databaseProduct(record){if(!isDatabaseGroup(databaseGroup(record))||state.groups.some(g=>g.id===record.id))return null;let task=state.tasks.find(t=>t.id===record.id)||record,seen=new Set();while(task.parentId){if(seen.has(task.id))return null;seen.add(task.id);task=state.tasks.find(t=>t.id===task.parentId);if(!task)return null}return task.nodeType==='section'?task:null}
function drawingFieldsFor(record){const group=databaseGroup(record),keys=['pjCode','projectWorks','drawingGroup','product'];if(isDatabaseGroup(group)){const product=databaseProduct(record);return{pjCode:group.pjCode||'',projectWorks:group.projectWorks||'',drawingGroup:product?.drawingGroup||'',product:product?.product||''}}
 const core={},chain=[],seen=new Set();let item=record;while(item&&!seen.has(item.id)){seen.add(item.id);chain.unshift(item);item=item.parentId?state.tasks.find(t=>t.id===item.parentId):null}if(group)chain.unshift(group);for(const r of chain){for(const k of keys)if(r[k])core[k]=r[k];if(!core.pjCode&&/^PJ\d{2}-\d+$/i.test(r.name||''))core.pjCode=r.name}return core;
}




function excelExportRecords(groupId='all',level='leaf'){
 if(!['leaf','3','4'].includes(level))throw Error('ระดับข้อมูล Excel ไม่ถูกต้อง');
 const all=scheduleTreeRecords(groupId),database=state.groups.some(isDatabaseGroup);
 const rows=level==='leaf'?(database?all.filter(r=>!r.section):all):all.filter(r=>(databaseLevel(r.raw)||r.depth+1)===Number(level));
 for(const r of rows)if(database&&databaseIdentity(r.raw).slice(0,5).some(v=>!v))throw Error('งาน '+r.raw.name+' ยังมีข้อมูล PJ / Project Works / Group Drawing / Product / Description ไม่ครบ');return rows;
}










function configureDatabaseGroupForm(raw){const db=!editingGroupId||isDatabaseGroup(raw);$('group-parent-field').hidden=db;for(const key of ['drawingGroup','product'])$('g-'+key).closest('label').hidden=db;$('g-name').closest('label').hidden=db;$('g-area').closest('label').hidden=db;for(const key of ['pjCode','projectWorks']){$('g-'+key).readOnly=false;$('g-'+key).required=db}if(db){$('g-parent-target').value='';$('g-name').value=$('g-pjCode').value;$('group-dialog-title').textContent=editingGroupId?'แก้ไข LV1 · PJ / Project Works':'เพิ่ม LV1 · PJ / Project Works'}}
function prepareDatabaseGroupValues(values){const old=state.groups.find(g=>g.id===editingGroupId);if(old&&!isDatabaseGroup(old))return;if($('g-parent-target').value)throw Error('โครงการ LV1 ต้องอยู่ระดับบนสุด');if(!values.pjCode||!values.projectWorks)throw Error('LV1 ต้องมี PJ และ Project Works');if(state.groups.some(g=>g.id!==editingGroupId&&isDatabaseGroup(g)&&g.pjCode===values.pjCode))throw Error('รหัส PJ นี้มีอยู่แล้ว');values.name=values.pjCode;values.databaseModel=DATABASE_MODEL;delete values.drawingGroup;delete values.product}

// Levels are derived from parent links; existing IDs and task records stay intact.
function databaseLevel(record){
 if(!record||!isDatabaseGroup(databaseGroup(record)))return 0;
 if(state.groups.some(g=>g.id===record.id))return 1;
 let depth=2,item=record,seen=new Set();
 while(item.parentId){if(seen.has(item.id))return 0;seen.add(item.id);item=state.tasks.find(t=>t.id===item.parentId);if(!item||item.groupId!==record.groupId)return 0;depth++}
 return depth;
}
// Universal visual hierarchy. Database models only change field semantics, never LV order.
function treeLevel(record){
 if(!record)return 0;
 if(state.groups.some(g=>g.id===record.id))return 1;
 let depth=2,item=state.tasks.find(t=>t.id===record.id)||record,seen=new Set();
 if(!state.tasks.some(t=>t.id===item.id))return 0;
 while(item.parentId){if(seen.has(item.id))return 0;seen.add(item.id);const parent=state.tasks.find(t=>t.id===item.parentId);if(!parent||parent.groupId!==item.groupId)return 0;item=parent;depth++}
 return depth;
}
function treeParent(record){if(!record)return null;if(record.parentId)return state.tasks.find(t=>t.id===record.parentId)||null;return state.groups.find(g=>g.id===(record.groupId||record.id))||null}
function hiddenByTreeLock(record){let parent=treeParent(record),seen=new Set();while(parent&&!seen.has(parent.id)){seen.add(parent.id);if(parent.treeLocked===true)return true;parent=treeParent(parent)}return false}
function treeLevelName(record){return({1:'LV1 · โครงการ',2:'LV2',3:'LV3',4:'LV4'})[treeLevel(record)]||''}
function databaseDescription(record){const level=databaseLevel(record);return level===3?record:level===4?state.tasks.find(t=>t.id===record.parentId)||null:null}
function databaseActivityName(record){return databaseLevel(record)===4?record.name||'':''}
function databaseLevelName(record){return({1:'LV1 · PJ / Project Works',2:'LV2 · Product / Group Drawing',3:'LV3 · Description',4:'LV4 · Activity'})[databaseLevel(record)]||''}
function databaseWork(record){return [3,4].includes(databaseLevel(record))&&!taskChildren(record.id).length}
function databaseIdentity(record){const core=drawingFieldsFor(record),description=databaseDescription(record);return[core.pjCode,core.projectWorks,core.drawingGroup,core.product,description?.name||record.name,databaseActivityName(record)].map(v=>String(v||'').normalize('NFC').trim())}
function databaseHeaders(){return [...EXCEL_HEADERS,'Node Type','Task ID','Project ID','Product ID','Activity','Description ID']}
function databaseCaption(record,main){if(main)return drawingFieldsFor(record).projectWorks;const level=databaseLevel(record);if(level===2)return 'LV2 · Product / Group Drawing';if(level===3){const count=taskChildren(record.id).length;return 'LV3 · Description'+(count?' · '+count+' Activity':'')}return level===4?'LV4 · Activity':''}
function preserveDescriptionDates(record){
 if(!record||databaseLevel(record)!==3||taskChildren(record.id).length)return;
 if(record.dateMode!=='manual'&&(record.start||record.end)){record.dateMode='manual';record.planStart=record.start||null;record.planEnd=record.end||null}
 if(record.actualDateMode!=='manual'&&(record.actualStart||record.actualEnd))record.actualDateMode='manual';
}
function databaseParentOptions(groupId,level){return state.tasks.filter(t=>t.groupId===groupId&&databaseLevel(t)===(level==='activity'?3:2))}
function setDatabaseFieldState(prefix,raw,group,level){
 const db=isDatabaseGroup(group);
 for(const key of ['pjCode','projectWorks','drawingGroup','product']){const input=$(prefix+'-'+key);input.readOnly=false;input.required=false;input.closest('label').hidden=false}
 $(prefix+'-name').closest('label').hidden=false;$(prefix+'-area').closest('label').hidden=false;
 if(prefix!=='f')return;
 $('f-area').required=!db;$('f-name').required=true;$('f-description-field').hidden=true;$('f-name-label').textContent='Description / ชื่องานย่อย';$('parent-field-label').textContent='อยู่ใต้งาน (เลือกได้หลายระดับ)';
 if(!db)return;
 for(const key of ['pjCode','projectWorks']){$('f-'+key).value=group[key]||'';$('f-'+key).readOnly=true}
 const parent=state.tasks.find(t=>t.id===$('f-parent').value),product=level==='product'?raw:databaseProduct(parent||{});
 for(const key of ['drawingGroup','product']){const input=$('f-'+key);input.readOnly=level!=='product';input.required=level==='product';if(level!=='product')input.value=product?.[key]||''}
 $('f-name').closest('label').hidden=level==='product';$('f-name').required=level!=='product';$('f-area').closest('label').hidden=true;
 $('f-name-label').textContent=level==='activity'?'Activity / ชื่อขั้นตอน':'Description / รายการงาน';
 $('parent-field-label').textContent=level==='activity'?'อยู่ใต้ Description':'อยู่ใต้ Product';
 if(level==='product'){$('f-name').value=$('f-product').value.trim();$('f-area').value=$('f-product').value.trim()}
 else $('f-area').value=product?.product||'';
 $('f-description-field').hidden=level!=='activity';$('f-description').value=level==='activity'?parent?.name||'':'';
}
function setFollowToggleUI(active){const button=$('f-follow-toggle');button.dataset.active=String(Boolean(active));button.setAttribute('aria-pressed',String(Boolean(active)));$('f-follow-star').textContent=active?'★':'☆';$('f-follow-label').textContent=active?'กำลังติดตามสถานการณ์':'เพิ่มดาวติดตาม'}
function followFormMode(){return $('f-follow-toggle').dataset.active==='true'?$('f-follow-mode').value:''}
function refreshFollowField(raw=null){
 const group=state.groups.find(g=>g.id===$('f-group').value),record=raw||state.tasks.find(t=>t.id===editingId),level=record?treeLevel(record):isDatabaseGroup(group)?({product:2,work:3,activity:4})[$('f-db-level').value]||0:($('f-parent').value?treeLevel(state.tasks.find(t=>t.id===$('f-parent').value))+1:2),enabled=level>=2&&level<=4,subtree=document.querySelector?.('#f-follow-mode option[value="subtree"]');$('f-follow-field').hidden=!enabled;$('f-follow-field').dataset.excluded=String(record?.followMode==='exclude');if(!enabled){$('f-follow-mode').value='self';setFollowToggleUI(false);return}if(subtree){subtree.hidden=level===4;subtree.disabled=level===4}$('f-follow-scope-field').hidden=level===4;const own=ownFollowMode(record);$('f-follow-mode').value=level===4?'self':own||'self';setFollowToggleUI(Boolean(own));const parent=record?subtreeFollowAncestor(record):subtreeFollowAncestor({parentId:$('f-parent').value});$('f-follow-note').textContent=record?.followMode==='exclude'&&parent?'ถอนดาวเฉพาะรายการนี้แล้ว · กดดาวอีกครั้งเพื่อกลับมาติดตามตามหัวข้อแม่ “'+parent.name+'”':parent?'กำลังติดตามจากหัวข้อแม่ “'+parent.name+'” อยู่แล้ว · LV4 กดดาวเพื่อถอนเฉพาะตัวเองได้':'กดดาวเพื่อให้รายการนี้แสดงในสรุปปัจจุบัน'+(level<4?' และเลือกว่าจะรวมงานย่อยทั้งหมดหรือไม่':'');
}
function configureDatabaseTaskForm(raw=null){
 const group=state.groups.find(g=>g.id===$('f-group').value),db=isDatabaseGroup(group);$('f-db-level-field').hidden=!db;
 if(!db){setDatabaseFieldState('f',raw||{},group,null);$('parent-field').hidden=false;refreshFollowField(raw);return}
 const existing=editingId?state.tasks.find(t=>t.id===editingId):null,record=existing||raw;
 const inferred=record?({2:'product',3:'work',4:'activity'})[databaseLevel(record)]:null,level=inferred||$('f-db-level').value||'product';
 $('f-db-level').value=level;$('f-db-level').disabled=Boolean(existing);
 if(level==='product'){$('f-parent').value='';$('parent-field').hidden=true;if(raw){$('f-product').value=raw.product||raw.name||'';$('f-drawingGroup').value=raw.drawingGroup||'กลุ่มงานฝ้า'}}
 else{const choices=databaseParentOptions(group.id,level);if(!choices.some(t=>t.id===$('f-parent').value))$('f-parent').value=choices[0]?.id||'';$('parent-field').hidden=false}
 setDatabaseFieldState('f',record||{},group,level);
 const labels={product:'LV2 · Product / Group Drawing',work:'LV3 · Description',activity:'LV4 · Activity'};
 $('dialog-title').textContent=(existing?'แก้ไข ':'เพิ่ม ')+labels[level]+(existing?' · '+(taskPaths().get(existing.id)||''):'');
 syncParentTrigger();updateTaskSummaryNote();updateTaskOutline();refreshFollowField(record);if(!$('parent-picker').hidden)renderDatabaseParentPicker();
}
function renderDatabaseParentPicker(){
 const group=state.groups.find(g=>g.id===$('f-group').value),level=$('f-db-level').value,query=$('parent-search').value.toLowerCase().trim(),paths=taskPaths(),excluded=editingId?descendantIds(editingId):new Set();if(editingId)excluded.add(editingId);
 const eligible=new Set(databaseParentOptions(group.id,level).filter(t=>!excluded.has(t.id)).map(t=>t.id));
 const matches=t=>!query||[t.name,t.product,t.drawingGroup,paths.get(t.id)].some(v=>String(v||'').toLowerCase().includes(query));
 const products=state.tasks.filter(t=>t.groupId===group.id&&databaseLevel(t)===2).map(t=>({record:t,children:level==='activity'?taskChildren(t.id).filter(c=>eligible.has(c.id)&&(matches(c)||matches(t))):[]})).filter(n=>level==='activity'?n.children.length:eligible.has(n.record.id)&&matches(n.record));
 let html='';
 function option(task,depth,ancestors,last,selectable,stem){const code=paths.get(task.id)||'',text=depth===1?task.product+' / '+task.drawingGroup:task.name,tag=selectable?'button':'div';html+='<'+tag+(selectable?' type="button" data-parent-pick="'+escapeHTML(task.id)+'" tabindex="-1"':' aria-disabled="true"')+' class="parent-option'+(selectable?'':' parent-option-context')+'" role="treeitem" aria-level="'+(depth+1)+'" aria-selected="'+($('f-parent').value===task.id)+'" style="--tree-depth:'+depth+'">'+treeGuides(depth,ancestors,last,stem,21)+'<span class="picker-code">'+escapeHTML(code)+'</span><span class="picker-name">'+escapeHTML(text)+'</span></'+tag+'>'}
 products.forEach((n,i)=>{const last=i===products.length-1;option(n.record,1,[],last,level!=='activity',n.children.length>0);n.children.forEach((t,j)=>option(t,2,[!last],j===n.children.length-1,true,false))});
 $('parent-options').innerHTML=html||'<p class="parent-picker-empty">'+(level==='activity'?'เพิ่ม Description ระดับ LV3 ก่อนเพิ่ม Activity':'เพิ่ม Product ระดับ LV2 ก่อนเพิ่ม Description')+'</p>';
}
function prepareDatabaseTaskValues(values){
 const group=state.groups.find(g=>g.id===values.groupId),current=editingId?state.tasks.find(t=>t.id===editingId):null;
 const visualLevel=current?treeLevel(current):(values.parentId?treeLevel(state.tasks.find(t=>t.id===values.parentId))+1:2),follow=followFormMode(),excluded=!follow&&editingId&&$('f-follow-field').dataset.excluded==='true';if(follow&&!['self','subtree'].includes(follow))throw Error('รูปแบบติดตามสถานการณ์ไม่ถูกต้อง');if(visualLevel===4&&follow==='subtree')throw Error('LV4 ติดตามได้เฉพาะรายการนี้');values.followMode=follow||(excluded?'exclude':null);
 if(!isDatabaseGroup(group)){if(current&&isDatabaseGroup(databaseGroup(current)))throw Error('เลือกโครงการแบบ LV1–LV4 สำหรับงานนี้');if(visualLevel>4)throw Error('รองรับโครงสร้างสูงสุดถึง LV4');return}
 if(current&&!isDatabaseGroup(databaseGroup(current)))throw Error('ย้ายงานเอกสารเดิมเข้าโครงการฐานข้อมูลไม่ได้ ให้เพิ่มหัวข้อใหม่');
 const level=current?({2:'product',3:'work',4:'activity'})[databaseLevel(current)]:$('f-db-level').value;
 if(!['product','work','activity'].includes(level))throw Error('ระดับงานไม่ถูกต้อง รองรับถึง LV4 · Activity');
 if(!group.pjCode||!group.projectWorks)throw Error('กรอก PJ และ Project Works ที่ LV1 ให้ครบก่อน');
 if(level==='product'){
  values.parentId=null;values.nodeType='section';values.drawingGroup=values.drawingGroup.trim();values.product=values.product.trim();
  if(!values.drawingGroup||!values.product)throw Error('LV2 ต้องมี Group Drawing และ Product');
  if(state.tasks.some(t=>t.id!==editingId&&t.groupId===group.id&&!t.parentId&&t.drawingGroup===values.drawingGroup&&t.product===values.product))throw Error('Product และ Group Drawing คู่นี้มีอยู่แล้ว');
  values.name=values.product;values.area=values.product;values.progressMode=$('f-progress-mode').value==='manual'?'manual':'auto';if(values.progressMode!=='manual')values.progress=current?summarizeTask({...current,progressMode:'auto'}).progress:null;
  if(!current){values.dateMode=values.start||values.end?'manual':'auto';values.planStart=nextWorkingDay(values.start)||null;values.planEnd=nextWorkingDay(values.end)||null}
 }else{
  const parent=state.tasks.find(t=>t.id===values.parentId&&t.groupId===group.id),expected=level==='activity'?3:2,product=databaseProduct(parent||{});
  if(!parent||databaseLevel(parent)!==expected||!product?.product||!product?.drawingGroup)throw Error(level==='activity'?'เลือก Description ระดับ LV3 ที่มีข้อมูลครบ':'เลือก Product ระดับ LV2 ที่มีข้อมูลครบ');
  if(!values.name)throw Error(level==='activity'?'LV4 ต้องมีชื่อ Activity':'LV3 ต้องมี Description');
  values.nodeType='task';values.area=product.product;delete values.product;delete values.drawingGroup;
 }
 delete values.pjCode;delete values.projectWorks;
}

function drawingCoreCells(record){record=drawingFieldsFor(record);return ['pjCode','projectWorks','drawingGroup','product'].map(key=>'<td class="drawing-core-col col-'+key+'">'+escapeHTML(record[key]||'—')+'</td>').join('')}
function taskRow(t,code,origin,totalDays,todayLeft,options={}){const group=options.group||null,main=Boolean(group),hasChildren=main||options.childCount>0||t.nodeType==='section',depth=options.depth||0,expanded=options.expanded!==false,s=status(t),key=(main?'group:':'task:')+t.id,name=hasChildren?'<button class="group-toggle" data-toggle-node="'+escapeHTML(key)+'" aria-expanded="'+expanded+'" aria-label="'+(expanded?'ยุบ ':'ขยาย ')+escapeHTML(code+' '+t.name)+'"><span class="group-arrow" aria-hidden="true">'+(expanded?'▾':'▸')+'</span><span>'+escapeHTML(t.name)+'</span></button>':'<div class="taskname leaf-name"><span class="tree-leaf-icon" aria-hidden="true"></span><span>'+escapeHTML(t.name)+'</span></div>',sub=(t.area||'ทั้งหมด')+' / '+(t.category||'งานหลัก')+(hasChildren?' · '+options.childCount+' งานย่อยโดยตรง':''),actions='<div class="group-actions"><button class="edit" '+(main?'data-add-child':'data-add-task-child')+'="'+escapeHTML(t.id)+'" title="เพิ่มงานย่อยภายใต้ '+escapeHTML(code)+'" aria-label="เพิ่มงานย่อยภายใต้ '+escapeHTML(code+' '+t.name)+'">+ ย่อย</button><button class="edit" '+(main?'data-edit-group':'data-edit')+'="'+escapeHTML(t.id)+'" aria-label="แก้ไข '+escapeHTML(code+' '+t.name)+'">แก้ไข</button></div>';const db=isDatabaseGroup(databaseGroup(t)),caption=db?databaseCaption(t,main):sub,displayName=db&&main?t.pjCode+' / '+t.projectWorks:db&&t.nodeType==='section'?t.product+' / '+t.drawingGroup:t.name;const heading=db?name.replace(escapeHTML(t.name)+'</span>',escapeHTML(displayName)+'</span>'):name,headingWithFollow=!main&&isFollowed(t)?heading.replace(/(?=<\/(?:button|div)>$)/,followStar(t)):heading;const headingBlock='<div class="db-title-line">'+headingWithFollow+(!main?taskFilesBadge(t):'')+'</div>'+(!main?taskFilesBody(t):'');const dbActions=db&&databaseLevel(t)===4?actions.replace(/<button class="edit" [^>]*data-add-task-child[^>]*>[\s\S]*?<\/button>/,''):actions;return inlineRowMarkup('<tr class="'+(main?'main-row':hasChildren?'nested-summary-row':'child-row')+(db?' db-node'+(!hasChildren?' db-work':''):'')+'" data-level="'+(depth+1)+'" data-'+(main?'group':'task')+'="'+escapeHTML(t.id)+'"><td class="code col-wbs">'+wbsMarkup(main?'group':'task',t,code)+'</td>'+drawingCoreCells(t)+'<td class="tree-cell col-name">'+treeGuides(depth,options.ancestorLines||[],Boolean(options.isLast),expanded&&options.visibleChildren>0)+'<div class="tree-content" style="--tree-depth:'+depth+'">'+headingBlock+'<div class="tasksub" title="'+escapeHTML(caption)+'">'+escapeHTML(caption)+'</div>'+((main?group.note:t.note)?'<div class="group-note">'+escapeHTML(main?group.note:t.note)+'</div>':'')+'</div></td>'+['currentInfo'].map(k=>'<td class="drawing-detail-col col-'+k+'">'+escapeHTML(t[k]||'—')+'</td>').join('')+'<td class="col-owner">'+escapeHTML(t.owner||'—')+'</td>'+['unit','quantity','workStatus','action'].map(k=>'<td class="drawing-detail-col col-'+k+'">'+escapeHTML(t[k]??'—')+'</td>').join('')+'<td class="num date-stack-cell col-startDates">'+rowDateStack(t,'start')+'</td><td class="num date-stack-cell col-endDates">'+rowDateStack(t,'end')+'</td><td class="drawing-detail-col col-approvedDate">'+escapeHTML(dayFormat(t.approvedDate))+'</td><td class="drawing-detail-col col-remark">'+escapeHTML(t.remark||'—')+'</td><td class="num col-duration">'+rowDuration(t)+'</td><td class="col-progress"><div class="pct"><span class="pct-line"><i style="width:'+(hasProgress(t)?t.progress:0)+'%"></i></span>'+(hasProgress(t)?t.progress+'%':'—')+'</div></td><td class="col-status"><span class="pill '+s+'">'+(!options.childCount&&(main||t.nodeType==='section')&&!manualHeadingProgress(t)?'รอเพิ่มงานย่อย':statusNames[s])+'</span></td><td class="col-actions">'+dbActions+'</td><td class="timeline-cell col-timeline"><span class="today-line" style="left:'+todayLeft+'%"></span>'+timelineBars(t,origin,totalDays)+'</td></tr>',t,main)}
function applyTreeLevel(level){
 const paths=taskPaths();collapsedGroups.clear();
 if(level===1)state.groups.forEach(g=>collapsedGroups.add('group:'+g.id));
 for(const task of state.tasks){const depth=(paths.get(task.id)||'').split('.').length;if(depth>=level)collapsedGroups.add('task:'+task.id)}
}
function syncTreeLevelControls(){for(let level=1;level<=4;level++)$('tree-level-'+level).setAttribute('aria-pressed',String(activeTreeLevel===level))}
function initFollowViewControl(){const button=$('show-followed-only'),controls=document.querySelector('.tree-level-controls');if(controls)controls.append(button);button.hidden=false}
function syncFollowViewToggle(){const button=$('show-followed-only');button.setAttribute('aria-pressed',String(followedOnly));button.setAttribute('aria-label',followedOnly?'ยกเลิกแสดงเฉพาะรายการที่ติดดาว':'แสดงเฉพาะรายการที่ติดดาว');button.title=followedOnly?'กำลังแสดงเฉพาะรายการติดดาว · กดเพื่อแสดงทั้งหมด':'แสดงเฉพาะรายการที่ติดดาว · คงหัวข้อแม่ของ Tree'}
function showTreeLevel(level){level=Number(level);if(!Number.isInteger(level)||level<1||level>4)return;activeTreeLevel=level;applyTreeLevel(level);render()}

function render(){
 cancelInlineEdit(false);
 $('project-title').textContent=state.project.name;$('project-subtitle').textContent=state.project.description;document.title=state.project.name+' · Master Schedule · Rev03';
 const leaves=leafTasks(),total=leaves.length,pct=progressOf(leaves);
 $('overall').textContent=pct===null?'รอข้อมูล':pct+'%';$('overall-bar').style.width=(pct??0)+'%';$('completed').textContent=leaves.filter(t=>t.progress===100).length+' / '+total;$('active-count').textContent=leaves.filter(t=>status(t)==='active').length+' งานกำลังดำเนินการ';$('late-count').textContent=leaves.filter(t=>status(t)==='late').length;$('handover').textContent=dayFormat(state.project.handover,true);$('report-label').textContent='วันรายงาน '+dayFormat(state.project.reportDate,true);
 const areas=[...new Set([...state.tasks.map(t=>t.area),...state.groups.map(g=>g.area)].filter(Boolean))].sort(),selected=$('area-filter').value||'all';$('area-filter').innerHTML='<option value="all">ทุกพื้นที่</option>'+areas.map(a=>'<option value="'+escapeHTML(a)+'">'+escapeHTML(a)+'</option>').join('');$('area-filter').value=areas.includes(selected)?selected:'all';$('area-list').innerHTML=areas.map(a=>'<option value="'+escapeHTML(a)+'">').join('');
 const calendarDates=[dateNumber(state.project.reportDate),dateNumber(state.project.handover),...[...state.tasks.map(summarizeTask),...state.groups.map(summarizeGroup)].flatMap(t=>[dateNumber(t.start),dateNumber(t.end),dateNumber(t.actualStart),dateNumber(t.actualEnd)])].filter(Number.isFinite);if(!calendarDates.length)calendarDates.push(dateNumber(dateISO(Date.now())));const min=Math.min(...calendarDates),max=Math.max(...calendarDates);
 const {start,numberOfWeeks,totalDays}=calendarWindow(min,max),timelineWidth=totalDays*28;refreshCalendarRange(min,max,start,totalDays);
 $('range').textContent='ปฏิทิน '+dayFormat(dateISO(min),true)+' · '+state.groups.length+' งานหลัก / '+state.tasks.length+' งานย่อย';
 const maxDepth=Math.max(0,...[...taskPaths().values()].map(code=>code.split('.').length-1)),nameWidth=descriptionColumnWidth??Math.max(360,240+(maxDepth+1)*22);const details=$('show-drawing-details').checked;document.body.classList.toggle('drawing-details-visible',details);document.body.classList.toggle('hide-drawing-core',drawingCoreHidden);$('toggle-drawing-core').textContent=drawingCoreHidden?'Unhide 4 ช่อง':'Hide 4 ช่อง';$('toggle-drawing-core').setAttribute('aria-pressed',String(drawingCoreHidden));const widths=DRAWING_COLUMNS.map(([key,label,width,extra])=>(extra&&!details)||(drawingCoreHidden&&['pjCode','projectWorks','drawingGroup','product'].includes(key))?0:key==='name'?nameWidth:key==='timeline'?timelineWidth:width);$('cols').innerHTML=DRAWING_COLUMNS.map(([key,label,width,extra],i)=>'<col class="col-'+key+(extra?' drawing-detail-col':'')+(['pjCode','projectWorks','drawingGroup','product'].includes(key)?' drawing-core-col':'')+'" style="width:'+widths[i]+'px">').join('');$('schedule').style.width=widths.reduce((a,b)=>a+b,0)+'px';$('schedule').style.setProperty('--total-days',totalDays);$('schedule').style.setProperty('--week-count',numberOfWeeks);syncDescriptionResizeHandle();
 const weekdayLabels=['จ','อ','พ','พฤ','ศ','ส','อา'];
 $('weeks').innerHTML=Array.from({length:numberOfWeeks},(_,i)=>{const monday=start+i*7*DAY;return '<div class="week" style="width:'+(100/numberOfWeeks)+'%"><div class="week-label">สัปดาห์ '+String(i+1).padStart(2,'0')+' · '+dayFormat(dateISO(monday))+' – '+dayFormat(dateISO(monday+6*DAY))+'</div><div class="week-days">'+weekdayLabels.map((label,d)=>{const date=monday+d*DAY;return '<div class="day-head '+(d===5?'saturday':d===6?'sunday':'')+'" title="'+label+' '+dayFormat(dateISO(date),true)+'"><span>'+label+'</span><b>'+new Date(date).getUTCDate()+'</b></div>'}).join('')+'</div></div>'}).join('');
 refreshScheduleFilterOptions();
 const criteria=scheduleFilterCriteria(),query=criteria.query,area=criteria.area,filter=criteria.status;
 const hasFilters=scheduleFiltersActive(criteria)||followedOnly,filterKey=JSON.stringify({...criteria,followedOnly});if(filterKey!==lastFilterKey){if(hasFilters){collapsedGroups.clear();activeTreeLevel=null}lastFilterKey=filterKey}if(activeTreeLevel!==null)applyTreeLevel(activeTreeLevel);syncTreeLevelControls();syncFollowViewToggle();
 let matchedCount=0;const matches=(t,terms,code)=>{const matched=matchesScheduleFilter(t,terms,code,criteria)&&(!followedOnly||isFollowed(t));if(matched)matchedCount++;return matched};
 function buildNode(task,code,depth,terms){const view=summarizeTask(task),nextTerms=[...terms,task.name,task.owner||'',task.note||''],locked=task.treeLocked===true,children=locked?[]:taskChildren(task.id).map((child,i)=>buildNode(child,code+'.'+(i+1),depth+1,nextTerms));return {task,view,code,depth,children,locked,childCount:taskChildren(task.id).length,match:matches(view,terms,code)||children.some(c=>c.match)}}
 const todayLeft=((dateNumber(state.project.reportDate)-start)/DAY+0.5)/totalDays*100;let rows='',shownChildren=0,shownGroups=0;
 function appendNode(node,ancestorLines=[],isLast=false){if(!node.match)return;const expanded=!node.locked&&!collapsedGroups.has('task:'+node.task.id),visibleChildren=node.children.filter(child=>child.match);shownChildren++;rows+=taskRow(node.view,node.code,start,totalDays,todayLeft,{depth:node.depth,childCount:node.childCount,expanded,locked:node.locked,ancestorLines,isLast,visibleChildren:visibleChildren.length});if(expanded)visibleChildren.forEach((child,i)=>appendNode(child,[...ancestorLines,!isLast],i===visibleChildren.length-1))}
 state.groups.forEach((group,gi)=>{const roots=state.tasks.filter(t=>t.groupId===group.id&&!t.parentId),view=summarizeGroup(group),terms=[group.name,group.note||'',group.owner||''],locked=group.treeLocked===true,nodes=locked?[]:roots.map((t,i)=>buildNode(t,(gi+1)+'.'+(i+1),1,terms));const groupMatches=matches(view,[group.note||''],String(gi+1));if(hasFilters&&!groupMatches&&!nodes.some(n=>n.match))return;const expanded=!locked&&!collapsedGroups.has('group:'+group.id),visibleNodes=nodes.filter(n=>n.match);shownGroups++;rows+=taskRow(view,String(gi+1),start,totalDays,todayLeft,{group,childCount:roots.length,expanded,locked,visibleChildren:visibleNodes.length});if(expanded)visibleNodes.forEach((node,i)=>appendNode(node,[],i===visibleNodes.length-1))});
 $('tasks').innerHTML=rows||'<tr><td colspan="21" class="empty">ไม่พบรายการงานตามเงื่อนไข · เพิ่มหัวข้องานหลักก่อนเพิ่มงานย่อย</td></tr>';
 renderQuickFollowButtons();
 applyRole();
 $('filter-count').textContent='พบ '+matchedCount+' / '+(state.groups.length+state.tasks.length)+' รายการ'+(hasFilters?' · รวมแถวแม่ที่แสดง '+(shownGroups+shownChildren)+' แถว':'');
 refreshRibbonContext();
 if(typeof activeRibbonTab!=='undefined'&&activeRibbonTab==='summary')renderCurrentSummary();
 $('row-count').textContent='แสดง '+shownGroups+' งานหลัก / '+shownChildren+' งานย่อย จากทั้งหมด '+state.groups.length+' / '+state.tasks.length+' · ใช้คำนวณ '+total+' งานระดับสุดท้าย · สถานะ ณ '+dayFormat(state.project.reportDate,true)+(hasFilters?' · หัวข้อแม่สรุปจากงานระดับสุดท้ายทั้งหมด':'');
}
function openTask(id,groupId,parentId=null){if(!requireEditor())return;if(parentId&&databaseLevel(state.tasks.find(t=>t.id===parentId))>=4){toast('Activity เป็นระดับสุดท้าย เพิ่มต่อจาก LV4 ไม่ได้');return}cancelOrderMove();if(!state.groups.length){toast('เพิ่มหัวข้องานหลักก่อนเพิ่มงานย่อย');openGroup();return}editingId=id||null;resetPlanPaste();closeParentPicker();const parent=parentId?state.tasks.find(t=>t.id===parentId):null,group=state.groups.find(g=>g.id===(parent?.groupId||groupId))||state.groups[0],raw=id?state.tasks.find(x=>x.id===id):{name:'',groupId:group.id,parentId:parent?.id||null,area:parent?.area||group.area||'ทั้งหมด',owner:databaseLevel(parent)===3?'':parent?.owner||group.owner||'',start:null,end:null,progress:null,category:parent?.category||'งานติดตั้ง'},t=id?summarizeTask(raw):raw;$('f-group').innerHTML=state.groups.map(g=>'<option value="'+escapeHTML(g.id)+'">'+escapeHTML(g.name)+' / '+escapeHTML(g.area)+'</option>').join('');$('f-group').value=raw.groupId;fillParentChoices(raw.groupId,raw.parentId||'');['name','area','owner','start','end','progress','category','note'].forEach(k=>$('f-'+k).value=(k==='owner'?raw.owner:t[k])??'');$('f-progress-mode').value=raw.progressMode==='manual'?'manual':'auto';datePlanDraft={mode:raw.dateMode==='manual'?'manual':'auto',start:t.start||null,end:t.end||null};$('dialog-title').textContent=id?'แก้ไขงาน '+(taskPaths().get(id)||''):'เพิ่มงานย่อย';$('delete').hidden=!id;const hasChildren=id&&taskChildren(id).length>0;$('delete').disabled=Boolean(hasChildren);$('delete').title=hasChildren?'ย้ายหรือลบงานย่อยก่อนลบหัวข้อนี้':'';$('task-error').textContent='';initBarColorEditor('task',raw,taskChildren(raw.id).length||raw.nodeType==='section'?'summary':'task');initRev03Task(raw,t);updateTaskSummaryNote();updateDurationPreview();initTaskFiles(raw);configureDatabaseTaskForm(raw);refreshPlanClipboard();$('task-dialog').showModal()}

function groupParentDestination(key,sourceId=null){
 if(!key)return null;const match=/^(group|task):(.+)$/.exec(key);if(!match)throw new Error('ตำแหน่งหัวข้อไม่ถูกต้อง');
 const kind=match[1],id=match[2],record=kind==='group'?state.groups.find(g=>g.id===id):state.tasks.find(t=>t.id===id);
 if(!record)throw new Error('ไม่พบหัวข้อปลายทาง กรุณาเลือกใหม่');
 const groupId=kind==='group'?record.id:record.groupId;if(groupId===sourceId||id===sourceId)throw new Error('ไม่สามารถย้ายหัวข้อไว้ใต้ตัวเองหรืองานลูกของตัวเอง');
 const group=state.groups.find(g=>g.id===groupId);if(!group)throw new Error('ไม่พบหมวดหลักของปลายทาง');
 if(kind==='task'){const seen=new Set();let current=record;while(current){if(seen.has(current.id)||current.id===sourceId||current.groupId!==groupId)throw new Error('โครงสร้างปลายทางไม่ถูกต้องหรือมีวงจร');seen.add(current.id);if(!current.parentId)break;current=state.tasks.find(t=>t.id===current.parentId);if(!current)throw new Error('หัวข้อแม่ของปลายทางไม่พร้อมใช้งาน')}}
 return {kind,id,record,group,groupId,parentId:kind==='task'?id:null};
}
function closeGroupParentPicker(focus=false){$('group-parent-picker').hidden=true;$('group-parent-trigger').setAttribute('aria-expanded','false');if(focus)$('group-parent-trigger').focus({preventScroll:true})}
function renderGroupParentPicker(){
 const query=$('group-parent-search').value.trim().toLowerCase(),paths=taskPaths(),selected=$('g-parent-target').value;
 let html='<button type="button" class="parent-option" role="treeitem" aria-level="1" aria-selected="'+(!selected)+'" data-group-parent="" style="--tree-depth:0">'+treeGuides(0,[],true,false,21)+'<span class="picker-code">—</span><span class="picker-name">เป็นหัวข้อหลัก (ระดับบนสุด)</span></button>';
 function build(task,depth,inherited){const code=paths.get(task.id)||'',own=inherited||!query||[task.name,code].some(v=>v.toLowerCase().includes(query)),children=taskChildren(task.id).map(child=>build(child,depth+1,own));return{record:task,key:'task:'+task.id,code,depth,children,match:own||children.some(n=>n.match)}}
 const roots=state.groups.filter(g=>g.id!==editingGroupId).map(group=>{const code=String(state.groups.indexOf(group)+1),own=!query||[group.name,code].some(v=>v.toLowerCase().includes(query)),children=state.tasks.filter(t=>t.groupId===group.id&&!t.parentId).map(t=>build(t,1,own));return{record:group,key:'group:'+group.id,code,depth:0,children,match:own||children.some(n=>n.match)}}).filter(n=>n.match);
 function append(node,ancestors,last){const children=node.children.filter(n=>n.match);html+='<button type="button" class="parent-option" role="treeitem" aria-level="'+(node.depth+1)+'" aria-selected="'+(selected===node.key)+'" '+(children.length?'aria-expanded="true" ':'')+'data-group-parent="'+escapeHTML(node.key)+'" style="--tree-depth:'+node.depth+'">'+treeGuides(node.depth,ancestors,last,children.length>0,21)+'<span class="picker-code">'+escapeHTML(node.code)+'</span><span class="picker-name">'+escapeHTML(node.record.name)+'</span></button>';children.forEach((child,i)=>append(child,node.depth?[...ancestors,!last]:[],i===children.length-1))}
 roots.forEach((node,i)=>append(node,[],i===roots.length-1));if(query&&!roots.length)html+='<div class="parent-picker-empty">ไม่พบหัวข้อที่ตรงกับคำค้น</div>';$('group-parent-options').innerHTML=html;
}
function syncGroupPlacement(){
 const key=$('g-parent-target').value;let target=null;
 try{target=groupParentDestination(key,editingGroupId);$('group-parent-label').textContent=target?(target.kind==='group'?String(state.groups.indexOf(target.record)+1):taskPaths().get(target.id))+' · '+target.record.name:'เป็นหัวข้อหลัก (ระดับบนสุด)'}catch(error){$('group-parent-label').textContent='กรุณาเลือกตำแหน่งใหม่'}
 const count=editingGroupId?state.tasks.filter(t=>t.groupId===editingGroupId).length:0;
 $('group-placement-note').textContent=target?'เมื่อบันทึก หัวข้อนี้จะเป็นหัวข้อย่อยใต้ “'+target.record.name+'”'+(count?' และพางานลูก '+count+' รายการไปด้วย':''):'หัวข้อนี้อยู่ระดับบนสุด';updateGroupOutline();
}
function chooseGroupParent(key){if(!requireEditor())return;try{groupParentDestination(key,editingGroupId)}catch(error){toast(error.message);return}$('g-parent-target').value=key;syncGroupPlacement();closeGroupParentPicker(true)}
function openGroupParentPicker(){if(!requireEditor())return;$('group-parent-search').value='';renderGroupParentPicker();$('group-parent-picker').hidden=false;$('group-parent-trigger').setAttribute('aria-expanded','true');$('group-parent-search').focus()}
function saveGroupPlacement(sourceId,values,targetKey=''){
 if(!requireEditor())return null;const source=sourceId?state.groups.find(g=>g.id===sourceId):null;if(sourceId&&!source)throw new Error('หัวข้อเดิมเปลี่ยนไป กรุณาเปิดแก้ไขใหม่');
 const target=groupParentDestination(targetKey,sourceId);if(target&&(isDatabaseGroup(source)||isDatabaseGroup(values)||isDatabaseGroup(target.group)))throw Error('โครงการฐานข้อมูลใช้ LV1 / LV2 / LV3 / LV4 เท่านั้น');if(!String(values.name||'').trim())throw new Error('กรุณากรอกชื่อหัวข้อ');
 let id=source?.id;if(!id){do{id='g'+Date.now().toString(36)+Math.random().toString(36).slice(2,8)}while(state.groups.some(g=>g.id===id)||state.tasks.some(t=>t.id===id))}
 const record={...source,...values,id};
 if(!target){if(source)Object.assign(source,record);else state.groups.push(record);return {kind:'group',record}}
 if(state.tasks.some(t=>t.id===id))throw new Error('รหัสหัวข้อซ้ำ ไม่สามารถย้ายได้');
 const nested={...record,groupId:target.groupId,parentId:target.parentId,nodeType:'section',category:record.category||'งานแบบและเอกสาร',start:record.start??null,end:record.end??null,progress:record.progress??null};
 if(nested.dateMode==='manual'){nested.start=nested.planStart??null;nested.end=nested.planEnd??null}
 const moved=source?state.tasks.filter(t=>t.groupId===sourceId).map(task=>({...task,groupId:target.groupId,parentId:task.parentId||id})):[];
 const kept=source?state.tasks.filter(t=>t.groupId!==sourceId):state.tasks.slice();
 const groups=source?state.groups.filter(g=>g.id!==sourceId):state.groups.slice();
 // Commit after all validation; no source or child records are changed while choosing a parent.
 state.groups=groups;state.tasks=[...kept,nested,...moved];arrangeTaskTree();
 const collapsed=sourceId&&collapsedGroups.has('group:'+sourceId);if(sourceId)collapsedGroups.delete('group:'+sourceId);if(collapsed)collapsedGroups.add('task:'+id);else collapsedGroups.delete('task:'+id);
 collapsedGroups.delete('group:'+target.groupId);let ancestor=target.parentId?state.tasks.find(t=>t.id===target.parentId):null;const seen=new Set();while(ancestor&&!seen.has(ancestor.id)){seen.add(ancestor.id);collapsedGroups.delete('task:'+ancestor.id);ancestor=ancestor.parentId?state.tasks.find(t=>t.id===ancestor.parentId):null}
 return {kind:'task',record:nested};
}

function openGroup(id){if(!requireEditor())return;cancelOrderMove();editingGroupId=id||null;closeGroupParentPicker();$('g-parent-target').value='';const g=id?state.groups.find(x=>x.id===id):{name:'',area:'ทั้งหมด',owner:'',note:''};['name','area','owner','note'].forEach(k=>$('g-'+k).value=g[k]||'');$('group-dialog-title').textContent=id?'แก้ไขหัวข้องานหลัก':'เพิ่มหัวข้องานหลัก';$('group-error').textContent='';$('delete-group').hidden=!id;const hasChildren=id&&state.tasks.some(t=>t.groupId===id);$('delete-group').disabled=Boolean(hasChildren);$('delete-group').title=hasChildren?'ย้ายหรือลบงานย่อยก่อนลบหัวข้องานหลัก':'';initBarColorEditor('group',g,'group');initRev03Group(g);$('g-progress-mode').value=g.progressMode==='manual'?'manual':'auto';$('g-progress').value=summarizeGroup(g).progress??'';refreshGroupProgressMode();syncGroupPlacement();configureDatabaseGroupForm(g);$('group-dialog').showModal()}
const EXCEL_TEMPLATE={"files":{"xl/workbook.xml":"\u003c?xml version=\"1.0\" encoding=\"utf-8\"?>\u003cworkbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\">\u003csheets>\u003csheet name=\"Programm Database\" sheetId=\"1\" r:id=\"R9ba5ef87334e4122\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\" />\u003c/sheets>\u003c/workbook>","xl/styles.xml":"\u003c?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\u003cstyleSheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\">\u003cnumFmts count=\"3\">\u003cnumFmt numFmtId=\"164\" formatCode=\"dd/mm/yyyy\"/>\u003cnumFmt numFmtId=\"165\" formatCode=\"#,##0\"/>\u003cnumFmt numFmtId=\"166\" formatCode=\"dd/mmm\"/>\u003c/numFmts>\u003cfonts count=\"9\">\u003cfont>\u003csz val=\"11\"/>\u003ccolor rgb=\"FF000000\"/>\u003cname val=\"Tahoma\"/>\u003cfamily val=\"2\"/>\u003ccharset val=\"222\"/>\u003c/font>\u003cfont>\u003cb/>\u003csz val=\"36\"/>\u003ccolor rgb=\"FF000000\"/>\u003cname val=\"CordiaUPC\"/>\u003cfamily val=\"2\"/>\u003ccharset val=\"222\"/>\u003c/font>\u003cfont>\u003cb/>\u003csz val=\"36\"/>\u003ccolor rgb=\"FFFFC000\"/>\u003cname val=\"CordiaUPC\"/>\u003cfamily val=\"2\"/>\u003ccharset val=\"222\"/>\u003c/font>\u003cfont>\u003cb/>\u003csz val=\"28\"/>\u003ccolor rgb=\"FFFFC000\"/>\u003cname val=\"CordiaUPC\"/>\u003cfamily val=\"2\"/>\u003ccharset val=\"222\"/>\u003c/font>\u003cfont>\u003cb/>\u003csz val=\"24\"/>\u003ccolor rgb=\"FFFFC000\"/>\u003cname val=\"CordiaUPC\"/>\u003cfamily val=\"2\"/>\u003ccharset val=\"222\"/>\u003c/font>\u003cfont>\u003cb/>\u003csz val=\"20\"/>\u003ccolor rgb=\"FFFFC000\"/>\u003cname val=\"Cordia New\"/>\u003cfamily val=\"2\"/>\u003ccharset val=\"222\"/>\u003c/font>\u003cfont>\u003csz val=\"20\"/>\u003ccolor rgb=\"FFFFC000\"/>\u003cname val=\"Cordia New\"/>\u003cfamily val=\"2\"/>\u003ccharset val=\"222\"/>\u003c/font>\u003cfont>\u003cb/>\u003csz val=\"24\"/>\u003ccolor rgb=\"FFFFC000\"/>\u003cname val=\"Cordia New\"/>\u003cfamily val=\"2\"/>\u003ccharset val=\"222\"/>\u003c/font>\u003cfont>\u003cb/>\u003csz val=\"20\"/>\u003ccolor rgb=\"FFFFC000\"/>\u003cname val=\"Cordia New\"/>\u003cfamily val=\"2\"/>\u003ccharset val=\"222\"/>\u003c/font>\u003c/fonts>\u003cfills count=\"8\">\u003cfill>\u003cpatternFill patternType=\"none\"/>\u003c/fill>\u003cfill>\u003cpatternFill patternType=\"gray125\"/>\u003c/fill>\u003cfill>\u003cpatternFill patternType=\"solid\">\u003cfgColor rgb=\"FF262626\"/>\u003cbgColor indexed=\"64\"/>\u003c/patternFill>\u003c/fill>\u003cfill>\u003cpatternFill patternType=\"solid\">\u003cfgColor rgb=\"FF404040\"/>\u003cbgColor indexed=\"64\"/>\u003c/patternFill>\u003c/fill>\u003cfill>\u003cpatternFill patternType=\"solid\">\u003cfgColor rgb=\"FF3A3838\"/>\u003cbgColor indexed=\"64\"/>\u003c/patternFill>\u003c/fill>\u003cfill>\u003cpatternFill patternType=\"solid\">\u003cfgColor rgb=\"FF55452E\"/>\u003cbgColor indexed=\"64\"/>\u003c/patternFill>\u003c/fill>\u003cfill>\u003cpatternFill patternType=\"solid\">\u003cfgColor rgb=\"FF54353B\"/>\u003cbgColor indexed=\"64\"/>\u003c/patternFill>\u003c/fill>\u003cfill>\u003cpatternFill patternType=\"solid\">\u003cfgColor rgb=\"FFFFFFFF\"/>\u003cbgColor indexed=\"64\"/>\u003c/patternFill>\u003c/fill>\u003c/fills>\u003cborders count=\"8\">\u003cborder>\u003cleft/>\u003cright/>\u003ctop/>\u003cbottom/>\u003cdiagonal/>\u003c/border>\u003cborder>\u003cleft style=\"thin\">\u003ccolor rgb=\"FF833C0C\"/>\u003c/left>\u003cright style=\"thin\">\u003ccolor rgb=\"FF833C0C\"/>\u003c/right>\u003ctop style=\"thin\">\u003ccolor rgb=\"FF833C0C\"/>\u003c/top>\u003cbottom style=\"thin\">\u003ccolor rgb=\"FF833C0C\"/>\u003c/bottom>\u003cdiagonal/>\u003c/border>\u003cborder>\u003cleft style=\"medium\">\u003ccolor rgb=\"FF000000\"/>\u003c/left>\u003cright style=\"thin\">\u003ccolor rgb=\"FF833C0C\"/>\u003c/right>\u003ctop style=\"thin\">\u003ccolor rgb=\"FF833C0C\"/>\u003c/top>\u003cbottom style=\"thin\">\u003ccolor rgb=\"FF833C0C\"/>\u003c/bottom>\u003cdiagonal/>\u003c/border>\u003cborder>\u003cleft style=\"thin\">\u003ccolor rgb=\"FF833C0C\"/>\u003c/left>\u003cright style=\"thin\">\u003ccolor rgb=\"FF833C0C\"/>\u003c/right>\u003ctop style=\"thick\">\u003ccolor rgb=\"FF1F4E78\"/>\u003c/top>\u003cbottom style=\"thick\">\u003ccolor rgb=\"FF1F4E78\"/>\u003c/bottom>\u003cdiagonal/>\u003c/border>\u003cborder>\u003cleft style=\"medium\">\u003ccolor rgb=\"FF000000\"/>\u003c/left>\u003cright style=\"thin\">\u003ccolor rgb=\"FF833C0C\"/>\u003c/right>\u003ctop style=\"thick\">\u003ccolor rgb=\"FF1F4E78\"/>\u003c/top>\u003cbottom style=\"thick\">\u003ccolor rgb=\"FF1F4E78\"/>\u003c/bottom>\u003cdiagonal/>\u003c/border>\u003cborder>\u003cleft/>\u003cright/>\u003ctop/>\u003cbottom style=\"thick\">\u003ccolor rgb=\"FF1F4E78\"/>\u003c/bottom>\u003cdiagonal/>\u003c/border>\u003cborder>\u003cleft style=\"thin\">\u003ccolor rgb=\"FF833C0C\"/>\u003c/left>\u003cright style=\"thin\">\u003ccolor rgb=\"FF833C0C\"/>\u003c/right>\u003ctop style=\"thick\">\u003ccolor rgb=\"FF1F4E78\"/>\u003c/top>\u003cbottom style=\"thin\">\u003ccolor rgb=\"FF833C0C\"/>\u003c/bottom>\u003cdiagonal/>\u003c/border>\u003cborder>\u003cleft style=\"medium\">\u003ccolor rgb=\"FF000000\"/>\u003c/left>\u003cright style=\"thin\">\u003ccolor rgb=\"FF833C0C\"/>\u003c/right>\u003ctop style=\"thick\">\u003ccolor rgb=\"FF1F4E78\"/>\u003c/top>\u003cbottom style=\"thin\">\u003ccolor rgb=\"FF833C0C\"/>\u003c/bottom>\u003cdiagonal/>\u003c/border>\u003c/borders>\u003ccellStyleXfs count=\"1\">\u003cxf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\"/>\u003c/cellStyleXfs>\u003ccellXfs count=\"32\">\u003cxf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"left\" vertical=\"bottom\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"1\" fillId=\"7\" borderId=\"0\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"left\" vertical=\"center\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"2\" fillId=\"2\" borderId=\"5\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"left\" vertical=\"center\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"8\" fillId=\"7\" borderId=\"0\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"center\" vertical=\"bottom\"/>\u003c/xf>\u003cxf numFmtId=\"164\" fontId=\"3\" fillId=\"2\" borderId=\"5\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"center\" vertical=\"center\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"4\" fillId=\"2\" borderId=\"4\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"center\" vertical=\"center\" wrapText=\"1\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"4\" fillId=\"2\" borderId=\"3\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"center\" vertical=\"center\" wrapText=\"1\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"4\" fillId=\"2\" borderId=\"3\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"left\" vertical=\"center\" wrapText=\"1\" indent=\"1\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"7\" fillId=\"2\" borderId=\"3\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"left\" vertical=\"top\" wrapText=\"1\" textRotation=\"90\"/>\u003c/xf>\u003cxf numFmtId=\"166\" fontId=\"8\" fillId=\"2\" borderId=\"5\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"left\" vertical=\"bottom\" wrapText=\"1\" textRotation=\"90\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"5\" fillId=\"3\" borderId=\"2\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"left\" vertical=\"bottom\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"5\" fillId=\"3\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"left\" vertical=\"bottom\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"5\" fillId=\"3\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"center\" vertical=\"bottom\"/>\u003c/xf>\u003cxf numFmtId=\"164\" fontId=\"5\" fillId=\"3\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"center\" vertical=\"bottom\"/>\u003c/xf>\u003cxf numFmtId=\"165\" fontId=\"6\" fillId=\"3\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"right\" vertical=\"center\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"6\" fillId=\"3\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"left\" vertical=\"center\" wrapText=\"1\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"5\" fillId=\"4\" borderId=\"2\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"left\" vertical=\"bottom\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"5\" fillId=\"4\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"left\" vertical=\"bottom\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"5\" fillId=\"4\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"center\" vertical=\"bottom\"/>\u003c/xf>\u003cxf numFmtId=\"164\" fontId=\"5\" fillId=\"4\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"center\" vertical=\"bottom\"/>\u003c/xf>\u003cxf numFmtId=\"165\" fontId=\"6\" fillId=\"4\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"right\" vertical=\"center\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"6\" fillId=\"4\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"left\" vertical=\"center\" wrapText=\"1\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"5\" fillId=\"3\" borderId=\"7\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"left\" vertical=\"bottom\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"5\" fillId=\"3\" borderId=\"6\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"left\" vertical=\"bottom\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"5\" fillId=\"3\" borderId=\"6\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"center\" vertical=\"bottom\"/>\u003c/xf>\u003cxf numFmtId=\"164\" fontId=\"5\" fillId=\"3\" borderId=\"6\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"center\" vertical=\"bottom\"/>\u003c/xf>\u003cxf numFmtId=\"165\" fontId=\"6\" fillId=\"3\" borderId=\"6\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"right\" vertical=\"center\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"5\" fillId=\"3\" borderId=\"6\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"left\" vertical=\"center\" wrapText=\"1\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"6\" fillId=\"5\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"left\" vertical=\"center\" wrapText=\"1\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"6\" fillId=\"6\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"left\" vertical=\"center\" wrapText=\"1\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"5\" fillId=\"5\" borderId=\"6\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"left\" vertical=\"center\" wrapText=\"1\"/>\u003c/xf>\u003cxf numFmtId=\"0\" fontId=\"5\" fillId=\"6\" borderId=\"6\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyNumberFormat=\"1\" applyAlignment=\"1\">\u003calignment horizontal=\"left\" vertical=\"center\" wrapText=\"1\"/>\u003c/xf>\u003c/cellXfs>\u003ccellStyles count=\"1\">\u003ccellStyle name=\"Normal\" xfId=\"0\" builtinId=\"0\"/>\u003c/cellStyles>\u003cdxfs count=\"0\"/>\u003c/styleSheet>","xl/theme/theme1.xml":"\u003c?xml version=\"1.0\" encoding=\"utf-8\"?>\u003ca:theme name=\"ChatGPT\" xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\">\u003ca:themeElements>\u003ca:clrScheme name=\"ChatGPT\">\u003ca:dk1>\u003ca:sysClr val=\"windowText\" lastClr=\"000000\" />\u003c/a:dk1>\u003ca:lt1>\u003ca:sysClr val=\"window\" lastClr=\"FFFFFF\" />\u003c/a:lt1>\u003ca:dk2>\u003ca:srgbClr val=\"0E2841\" />\u003c/a:dk2>\u003ca:lt2>\u003ca:srgbClr val=\"E8E8E8\" />\u003c/a:lt2>\u003ca:accent1>\u003ca:srgbClr val=\"156082\" />\u003c/a:accent1>\u003ca:accent2>\u003ca:srgbClr val=\"E97132\" />\u003c/a:accent2>\u003ca:accent3>\u003ca:srgbClr val=\"196B24\" />\u003c/a:accent3>\u003ca:accent4>\u003ca:srgbClr val=\"0F9ED5\" />\u003c/a:accent4>\u003ca:accent5>\u003ca:srgbClr val=\"A02B93\" />\u003c/a:accent5>\u003ca:accent6>\u003ca:srgbClr val=\"4EA72E\" />\u003c/a:accent6>\u003ca:hlink>\u003ca:srgbClr val=\"467886\" />\u003c/a:hlink>\u003ca:folHlink>\u003ca:srgbClr val=\"96607D\" />\u003c/a:folHlink>\u003c/a:clrScheme>\u003ca:fontScheme name=\"Office\">\u003ca:majorFont>\u003ca:latin typeface=\"Calibri Light\" />\u003ca:ea typeface=\"Calibri Light\" />\u003ca:cs typeface=\"Calibri Light\" />\u003c/a:majorFont>\u003ca:minorFont>\u003ca:latin typeface=\"Calibri\" />\u003ca:ea typeface=\"Calibri\" />\u003ca:cs typeface=\"Calibri\" />\u003c/a:minorFont>\u003c/a:fontScheme>\u003ca:fmtScheme name=\"ChatGPT\">\u003ca:fillStyleLst>\u003ca:solidFill>\u003ca:schemeClr val=\"phClr\" />\u003c/a:solidFill>\u003ca:gradFill>\u003ca:gsLst>\u003ca:gs pos=\"0\">\u003ca:schemeClr val=\"phClr\">\u003ca:tint val=\"67000\" />\u003ca:lumMod val=\"110000\" />\u003ca:satMod val=\"105000\" />\u003c/a:schemeClr>\u003c/a:gs>\u003ca:gs pos=\"50000\">\u003ca:schemeClr val=\"phClr\">\u003ca:tint val=\"73000\" />\u003ca:lumMod val=\"105000\" />\u003ca:satMod val=\"103000\" />\u003c/a:schemeClr>\u003c/a:gs>\u003ca:gs pos=\"100000\">\u003ca:schemeClr val=\"phClr\">\u003ca:tint val=\"81000\" />\u003ca:lumMod val=\"105000\" />\u003ca:satMod val=\"109000\" />\u003c/a:schemeClr>\u003c/a:gs>\u003c/a:gsLst>\u003ca:lin ang=\"5400000\" scaled=\"0\" />\u003c/a:gradFill>\u003ca:gradFill>\u003ca:gsLst>\u003ca:gs pos=\"0\">\u003ca:schemeClr val=\"phClr\">\u003ca:tint val=\"94000\" />\u003ca:lumMod val=\"102000\" />\u003ca:satMod val=\"103000\" />\u003c/a:schemeClr>\u003c/a:gs>\u003ca:gs pos=\"50000\">\u003ca:schemeClr val=\"phClr\">\u003ca:shade val=\"100000\" />\u003ca:lumMod val=\"100000\" />\u003ca:satMod val=\"110000\" />\u003c/a:schemeClr>\u003c/a:gs>\u003ca:gs pos=\"100000\">\u003ca:schemeClr val=\"phClr\">\u003ca:shade val=\"78000\" />\u003ca:lumMod val=\"99000\" />\u003ca:satMod val=\"120000\" />\u003c/a:schemeClr>\u003c/a:gs>\u003c/a:gsLst>\u003ca:lin ang=\"5400000\" scaled=\"0\" />\u003c/a:gradFill>\u003c/a:fillStyleLst>\u003ca:lnStyleLst>\u003ca:ln w=\"12700\">\u003ca:solidFill>\u003ca:schemeClr val=\"phClr\" />\u003c/a:solidFill>\u003ca:prstDash val=\"solid\" />\u003c/a:ln>\u003ca:ln w=\"19050\">\u003ca:solidFill>\u003ca:schemeClr val=\"phClr\" />\u003c/a:solidFill>\u003ca:prstDash val=\"solid\" />\u003c/a:ln>\u003ca:ln w=\"25400\">\u003ca:solidFill>\u003ca:schemeClr val=\"phClr\" />\u003c/a:solidFill>\u003ca:prstDash val=\"solid\" />\u003c/a:ln>\u003c/a:lnStyleLst>\u003ca:effectStyleLst>\u003ca:effectStyle>\u003ca:effectLst />\u003c/a:effectStyle>\u003ca:effectStyle>\u003ca:effectLst />\u003c/a:effectStyle>\u003ca:effectStyle>\u003ca:effectLst>\u003ca:outerShdw blurRad=\"57150\" dist=\"19050\" dir=\"5400000\">\u003ca:srgbClr val=\"000000\">\u003ca:alpha val=\"63000\" />\u003c/a:srgbClr>\u003c/a:outerShdw>\u003c/a:effectLst>\u003c/a:effectStyle>\u003c/a:effectStyleLst>\u003ca:bgFillStyleLst>\u003ca:solidFill>\u003ca:schemeClr val=\"phClr\" />\u003c/a:solidFill>\u003ca:solidFill>\u003ca:schemeClr val=\"phClr\">\u003ca:tint val=\"95000\" />\u003ca:satMod val=\"170000\" />\u003c/a:schemeClr>\u003c/a:solidFill>\u003ca:gradFill>\u003ca:gsLst>\u003ca:gs pos=\"0\">\u003ca:schemeClr val=\"phClr\">\u003ca:tint val=\"93000\" />\u003ca:shade val=\"98000\" />\u003ca:lumMod val=\"102000\" />\u003ca:satMod val=\"150000\" />\u003c/a:schemeClr>\u003c/a:gs>\u003ca:gs pos=\"50000\">\u003ca:schemeClr val=\"phClr\">\u003ca:tint val=\"98000\" />\u003ca:shade val=\"90000\" />\u003ca:lumMod val=\"103000\" />\u003ca:satMod val=\"130000\" />\u003c/a:schemeClr>\u003c/a:gs>\u003ca:gs pos=\"100000\">\u003ca:schemeClr val=\"phClr\">\u003ca:shade val=\"63000\" />\u003ca:satMod val=\"120000\" />\u003c/a:schemeClr>\u003c/a:gs>\u003c/a:gsLst>\u003ca:lin ang=\"5400000\" scaled=\"0\" />\u003c/a:gradFill>\u003c/a:bgFillStyleLst>\u003c/a:fmtScheme>\u003c/a:themeElements>\u003c/a:theme>","xl/sharedStrings.xml":"\u003c?xml version=\"1.0\" encoding=\"utf-8\"?>\u003csst xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" />","_rels/.rels":"\u003c?xml version=\"1.0\" encoding=\"utf-8\"?>\u003cRelationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">\u003cRelationship Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"/xl/workbook.xml\" Id=\"R1bbbe6d90b224390\" />\u003c/Relationships>","xl/_rels/workbook.xml.rels":"\u003c?xml version=\"1.0\" encoding=\"utf-8\"?>\u003cRelationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">\u003cRelationship Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles\" Target=\"/xl/styles.xml\" Id=\"R92ac219bbc684d1f\" />\u003cRelationship Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme\" Target=\"/xl/theme/theme1.xml\" Id=\"R10b78c6445cf4aa3\" />\u003cRelationship Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings\" Target=\"/xl/sharedStrings.xml\" Id=\"Rf4f6d39e50d049d4\" />\u003cRelationship Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"/xl/worksheets/sheet1.xml\" Id=\"R9ba5ef87334e4122\" />\u003c/Relationships>","[Content_Types].xml":"\u003c?xml version=\"1.0\" encoding=\"utf-8\"?>\u003cTypes xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">\u003cDefault Extension=\"xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\" />\u003cDefault Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\" />\u003cOverride PartName=\"/xl/styles.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml\" />\u003cOverride PartName=\"/xl/theme/theme1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.theme+xml\" />\u003cOverride PartName=\"/xl/sharedStrings.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml\" />\u003cOverride PartName=\"/xl/worksheets/sheet1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\" />\u003c/Types>"},"styles":{"title":1,"subtitle":2,"month":3,"report":4,"headerColumns":[5,6,6,6,6,6,6,6,6,6,7,6,6,6,6,6,6,6],"header":5,"dayHeader":8,"dayDate":9,"bodyColumns":[[10,11,11,11,11,11,12,12,12,12,11,13,13,13,11,14,11,15],[16,17,17,17,17,17,18,18,18,18,17,19,19,19,17,20,17,21],[22,23,23,23,23,23,24,24,24,24,23,25,25,25,23,26,23,27]],"day":15,"saturday":28,"sunday":29,"dayEven":21,"saturdayEven":28,"sundayEven":29,"dayFirst":27,"saturdayFirst":30,"sundayFirst":31,"text":10,"section":23,"date":13,"number":12,"integer":14,"sectionDate":25,"plan":27,"actual":21},"format":{"source":"Program & Actual Drawing Schedul By Tawan 09-11-26.xlsx","headerFill":"#262626","fontColor":"#FFC000","bodyFills":["#404040","#3A3838"],"widths":[14.25,19.75,13.875,23.625,88.875,21.375,23.125,13.5,13.5,13.5,10.5,31.5,31,27.5,28.875,13,15,18],"hiddenColumns":[2,3],"rowHeights":{"title":35.45,"month":28.9,"subtitle":82.15,"header":63.6,"first":31.5,"body":30.75},"zoom":55,"dayWidth":9}};
// Native XLSX export. The style/package scaffold is embedded, so file:// works offline.
const EXCEL_HEADERS=['PJ','Project Works','Group Drawing','Product','Description','ข้อมูลปัจจุบัน','Man','Unit','Quantity','Status','Action','Shop Drawing\nStart Date','Shop Drawing\nEnd Date','Shop Dwg. Approved','Remark','Duration','WBS','Plan / Actual'];
function excelColumn(index){let text='';for(let n=index+1;n;n=Math.floor((n-1)/26))text=String.fromCharCode(65+(n-1)%26)+text;return text}
function excelXML(value){return String(value??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;')}
function excelSerial(value){return value&&validRecordDate(value)?Math.round(dateNumber(value)/DAY)+25569:null}
function scheduleTreeRecords(groupId='all'){
 const groups=groupId==='all'?state.groups:state.groups.filter(g=>g.id===groupId);if(groupId!=='all'&&!groups.length)throw Error('ไม่พบหัวข้อที่จะส่งออก กรุณาเลือกใหม่');
 const children=new Map(),seen=new Set(),rows=[];for(const t of state.tasks){const key=t.parentId||'group:'+t.groupId;if(!children.has(key))children.set(key,[]);children.get(key).push(t)}
 function add(raw,code,depth,inherited,main=false){if(seen.has(raw.id))throw Error('รหัสงานซ้ำหรือโครงสร้างวนกลับ กรุณาตรวจรายการ');seen.add(raw.id);const core={...inherited};for(const key of ['pjCode','projectWorks','drawingGroup','product'])if(raw[key])core[key]=raw[key];if(!core.pjCode&&/^PJ\d{2}-\d+$/i.test(raw.name||''))core.pjCode=raw.name;
  rows.push({raw,view:main?summarizeGroup(raw):summarizeTask(raw),code,depth,core,section:main||raw.nodeType==='section'||Boolean(children.get(raw.id)?.length)});(children.get(main?'group:'+raw.id:raw.id)||[]).forEach((child,i)=>add(child,code+'.'+(i+1),depth+1,core));
 }
 for(const group of groups)add(group,String(state.groups.indexOf(group)+1),0,{},true);return rows.map(r=>({...r,core:drawingFieldsFor(r.raw)}));
}
function excelCalendarBounds(rows){const values=[state.project.reportDate,...rows.flatMap(r=>[r.view.start,r.view.end,r.view.actualStart,r.view.actualEnd])].filter(value=>value&&validRecordDate(value)).map(dateNumber);if(!values.length)values.push(dateNumber(dateISO(Date.now())));let first=Math.min(...values),last=Math.max(...values);first-=((new Date(first).getUTCDay()+6)%7)*DAY;last=Math.max(last,first+27*DAY);last+=((7-new Date(last).getUTCDay())%7)*DAY;return {start:dateISO(first),end:dateISO(last)}}
function refreshExcelExport(resetDates=false){try{const level=$('excel-level').value||'leaf',rows=excelExportRecords($('excel-group').value||'all',level);if(resetDates){const bounds=excelCalendarBounds(rows);$('excel-start').value=bounds.start;$('excel-end').value=bounds.end}const calendar=$('excel-calendar').checked;$('excel-start').disabled=!calendar;$('excel-end').disabled=!calendar;$('excel-summary').textContent=rows.length+' รายการ · '+(level==='leaf'?'งานระดับสุดท้าย (แบบเดิม)':'LV'+level+' เท่านั้น')+' · '+rows.length*2+' แถว PLAN / ACTUAL'+(level==='3'?' · รวม LV3 ที่มี LV4 โดยใช้วันที่สรุปของ LV3':'');$('excel-error').textContent=rows.length?'':'ไม่พบรายการในระดับที่เลือก กรุณาเปลี่ยนระดับหรือหมวดงาน';$('excel-submit').disabled=!rows.length}catch(error){$('excel-summary').textContent='';$('excel-submit').disabled=true;$('excel-error').textContent=error.message}}

function openExcelExport(){$('excel-group').innerHTML='<option value="all">ทั้งโครงการ / ทุกหมวดหลัก</option>'+state.groups.map(g=>'<option value="'+escapeHTML(g.id)+'">'+escapeHTML(g.name)+'</option>').join('');$('excel-group').value='all';$('excel-level').value='leaf';$('excel-calendar').checked=true;refreshExcelExport(true);$('excel-dialog').showModal()}
function excelZip(entries){
 const encoder=new TextEncoder(),parts=[],central=[];let offset=0;const table=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;table[n]=c>>>0}
 const crc=bytes=>{let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0};
 for(const [name,text] of Object.entries(entries)){const key=encoder.encode(name),bytes=encoder.encode(text),checksum=crc(bytes);const local=new Uint8Array(30+key.length),v=new DataView(local.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);v.setUint32(14,checksum,true);v.setUint32(18,bytes.length,true);v.setUint32(22,bytes.length,true);v.setUint16(26,key.length,true);local.set(key,30);parts.push(local,bytes);
  const header=new Uint8Array(46+key.length),d=new DataView(header.buffer);d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint16(14,33,true);d.setUint32(16,checksum,true);d.setUint32(20,bytes.length,true);d.setUint32(24,bytes.length,true);d.setUint16(28,key.length,true);d.setUint32(42,offset,true);header.set(key,46);central.push(header);offset+=local.length+bytes.length;
 }
 const size=central.reduce((n,p)=>n+p.length,0),end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,central.length,true);v.setUint16(10,central.length,true);v.setUint32(12,size,true);v.setUint32(16,offset,true);const output=new Uint8Array(offset+size+22);let cursor=0;for(const p of [...parts,...central,end]){output.set(p,cursor);cursor+=p.length}return output;
}
function buildExcelWorkbook({groupId='all',level='leaf',calendar=true,start,end}={}){
 const excelOrder=[0,1,2,3,4,22,...Array.from({length:11},(_,i)=>i+5),'progress',...Array.from({length:6},(_,i)=>i+16),23];
 const records=excelExportRecords(groupId,level);if(!records.length)throw Error('ยังไม่มีรายการงานสำหรับส่งออก');if(records.length*2+4>1048576)throw Error('จำนวนรายการเกินขอบเขตของ Excel กรุณาส่งออกแยกหมวด');
 const bounds=excelCalendarBounds(records);start=start||bounds.start;end=end||bounds.end;if(calendar&&(!start||!end||!validRecordDate(start)||!validRecordDate(end)||end<start))throw Error('กรุณาเลือกช่วงปฏิทิน โดยวันจบต้องไม่ก่อนวันเริ่ม');
 const days=calendar?Math.round((dateNumber(end)-dateNumber(start))/DAY)+1:0;if(days>16359||(records.length*2+4)*(25+days)>1000000)throw Error('ช่วงปฏิทินยาวเกินไป กรุณาลดช่วงวัน หรือเอาเครื่องหมายรวมปฏิทินรายวันออก');
 const files={...EXCEL_TEMPLATE.files},s=EXCEL_TEMPLATE.styles,layout=EXCEL_TEMPLATE.format,styleXML=files['xl/styles.xml'];const styleBlock=styleXML.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/),borderBlock=styleXML.match(/<borders\b[^>]*>([\s\S]*?)<\/borders>/);if(!styleBlock||!borderBlock)throw Error('รูปแบบ Excel ไม่พร้อมใช้งาน');const xfs=styleBlock[1].match(/<xf\b[^>]*\/>|<xf\b[^>]*>[\s\S]*?<\/xf>/g)||[],borders=borderBlock[1].match(/<border\b[^>]*\/>|<border\b[^>]*>[\s\S]*?<\/border>/g)||[],styleCache=new Map(),calendarStyleCache=new Map(),dxfs=[];
 function indented(base,depth){const indent=Math.min(15,depth),key=base+':'+indent;if(!indent)return base;if(styleCache.has(key))return styleCache.get(key);let xf=xfs[base];if(/<alignment\b/.test(xf))xf=xf.replace(/<alignment\b([^>]*?)(\/?)>/,(_,attrs,close)=>'<alignment'+attrs.replace(/\sindent="[^"]*"/,'')+' indent="'+indent+'"'+close+'>');else if(/\/>$/.test(xf))xf=xf.replace(/\/>$/,'><alignment indent="'+indent+'"/></xf>');else xf=xf.replace(/<\/xf>$/,'<alignment indent="'+indent+'"/></xf>');const index=xfs.push(xf)-1;styleCache.set(key,index);return index}
 function calendarStyle(base){if(calendarStyleCache.has(base))return calendarStyleCache.get(base);const xf=xfs[base],match=xf.match(/\bborderId="(\d+)"/);if(!match){calendarStyleCache.set(base,base);return base}const source=borders[Number(match[1])];if(!source){calendarStyleCache.set(base,base);return base}const border=source.replace(/<left\b[^>]*\/>|<left\b[^>]*>[\s\S]*?<\/left>/,'<left/>').replace(/<right\b[^>]*\/>|<right\b[^>]*>[\s\S]*?<\/right>/,'<right/>'),borderId=borders.push(border)-1,index=xfs.push(xf.replace(/\bborderId="\d+"/,'borderId="'+borderId+'"'))-1;calendarStyleCache.set(base,index);return index}
 const cell=(r,c,value,style=s.text,formula=null)=>{const ref=excelColumn(c)+r;if(formula){const known=typeof value==='number'&&Number.isFinite(value);return '<c r="'+ref+'" s="'+style+'"'+(known?'':' t="str"')+'><f>'+excelXML(formula)+'</f><v>'+(known?value:'')+'</v></c>'}if(value===null||value===undefined||value==='')return '<c r="'+ref+'" s="'+style+'"/>';return typeof value==='number'&&Number.isFinite(value)?'<c r="'+ref+'" s="'+style+'"><v>'+value+'</v></c>':'<c r="'+ref+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+excelXML(value)+'</t></is></c>'};
 const progressStyle=xfs.push((xfs[s.number]||xfs[s.text]).replace(/\bnumFmtId="\d+"/,'numFmtId="9"').replace(/\bapplyNumberFormat="\d+"/,'applyNumberFormat="1"'))-1;
 const calendarLastCol=excelColumn(24+days),lastCol=days?calendarLastCol:'Y',lastRow=records.length*2+4,merges=['A1:T1','A2:T2','A3:L3'],rows=[],conditional=[];const label=groupId==='all'?state.project.name:state.groups.find(g=>g.id===groupId).name;
 if(days){
  const todayHeaderDxf=dxfs.push('<dxf><font><b/><color rgb="FFFFFFFF"/></font><fill><patternFill patternType="solid"><fgColor rgb="FFC00000"/><bgColor indexed="64"/></patternFill></fill></dxf>')-1;
  const planDxf=dxfs.push('<dxf><fill><patternFill patternType="solid"><fgColor rgb="FFC7E2DD"/><bgColor indexed="64"/></patternFill></fill></dxf>')-1;
  const actualDxf=dxfs.push('<dxf><fill><patternFill patternType="solid"><fgColor rgb="FF73B7A9"/><bgColor indexed="64"/></patternFill></fill></dxf>')-1;
  const progressDxf=dxfs.push('<dxf><fill><patternFill patternType="solid"><fgColor rgb="FFB9DBD4"/><bgColor indexed="64"/></patternFill></fill></dxf>')-1;
  const period='OR(AND(ISNUMBER($M5),ISNUMBER($N5),Z$3>=$M5,Z$3<=$N5),AND(ISNUMBER($M5),$N5="",Z$3=$M5),AND($M5="",ISNUMBER($N5),Z$3=$N5))';
  conditional.push('<conditionalFormatting sqref="Z3:'+calendarLastCol+'4"><cfRule type="expression" dxfId="'+todayHeaderDxf+'" priority="1"><formula>Z$3=TODAY()</formula></cfRule></conditionalFormatting>');
  conditional.push('<conditionalFormatting sqref="Z5:'+calendarLastCol+lastRow+'"><cfRule type="expression" dxfId="'+planDxf+'" priority="2"><formula>'+excelXML('AND($T5="Plan",'+period+')')+'</formula></cfRule></conditionalFormatting>');
  conditional.push('<conditionalFormatting sqref="Z5:'+calendarLastCol+lastRow+'"><cfRule type="expression" dxfId="'+progressDxf+'" priority="3"><formula>'+excelXML('AND($T5="Actual",ISNUMBER($M5),ISNUMBER($N5),ISNUMBER($R5),Z$3>=$M5,Z$3<=$M5+MAX(0,ROUNDDOWN(($N5-$M5+1)*$R5,0)-1))')+'</formula></cfRule></conditionalFormatting>');
  conditional.push('<conditionalFormatting sqref="Z5:'+calendarLastCol+lastRow+'"><cfRule type="expression" dxfId="'+actualDxf+'" priority="4"><formula>'+excelXML('AND($T5="Actual",'+period+')')+'</formula></cfRule></conditionalFormatting>');
 }
 rows.push('<row r="1" ht="'+layout.rowHeights.title+'" customHeight="1" hidden="1">'+cell(1,0,'Programm for Shop Drawing & Budget Works',s.title)+'</row>');rows.push('<row r="2" ht="'+layout.rowHeights.month+'" customHeight="1" hidden="1">'+cell(2,0,label+' · วันรายงาน '+(state.project.reportDate||'ยังไม่ระบุ')+' · Plan สีอ่อน / Actual สีเต็ม / ผลงานสีอ่อนทับ Actual / หัวแดง วันนี้',s.month)+'</row>');
 const dateHeaders=[],weekdays=['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.'];let monthStart=25,monthKey='';const monthNames=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];let months='';
 for(let i=0;i<days;i++){const value=dateNumber(start)+i*DAY,date=new Date(value),key=date.getUTCFullYear()+'-'+date.getUTCMonth();if(key!==monthKey){if(i&&monthStart<25+i-1)merges.push(excelColumn(monthStart)+'2:'+excelColumn(25+i-1)+'2');monthStart=25+i;monthKey=key;months+=cell(2,25+i,monthNames[date.getUTCMonth()]+' '+date.getUTCFullYear(),s.month)}dateHeaders.push(cell(3,25+i,excelSerial(dateISO(value)),calendarStyle(s.dayDate)));}
 if(days){if(monthStart<24+days)merges.push(excelColumn(monthStart)+'2:'+calendarLastCol+'2');rows[1]=rows[1].replace('</row>',months+'</row>')}
 rows.push('<row r="3" ht="'+layout.rowHeights.subtitle+'" customHeight="1">'+excelOrder.map((source,c)=>cell(3,c,source===0?'Program & Actual Drawing Schedul By Tawan':source===11?'วันรายงาน':source===12?excelSerial(state.project.reportDate):null,source===11||source===12?s.report:s.subtitle)).join('')+dateHeaders.join('')+'</row>');
 let header=excelOrder.map((source,c)=>cell(4,c,source==='progress'?'ผลงาน':databaseHeaders()[source],source==='progress'?s.header:(s.headerColumns[source===22?4:source]??s.header))).join('');for(let i=0;i<days;i++)header+=cell(4,25+i,weekdays[new Date(dateNumber(start)+i*DAY).getUTCDay()],calendarStyle(s.dayHeader));rows.push('<row r="4" ht="'+layout.rowHeights.header+'" customHeight="1">'+header+'</row>');
 for(const [index,item] of records.entries())for(let track=0;track<2;track++){const r=index*2+5+track,plan=track===0,t=item.view,a=plan?t.start:t.actualStart,b=plan?t.end:t.actualEnd,complete=a&&b&&validRecordDate(a)&&validRecordDate(b)&&b>=a,stripe=r===5?2:(r-5)%2,columnStyles=s.bodyColumns[stripe];
  // Duration has an Excel formula and a working-day cache; blank inputs remain blank.
  const values=[item.core.pjCode,item.core.projectWorks,item.core.drawingGroup,item.core.product,databaseDescription(item.raw)?.name||t.name,t.currentInfo,t.owner==='—'?'':t.owner,t.unit,t.quantity,t.workStatus,t.action,excelSerial(a),excelSerial(b),excelSerial(t.approvedDate),t.remark,complete?workingDays(a,b):null,item.code,plan?'Plan':'Actual',databaseLevel(item.raw)===4?'Activity':'Task',t.id,t.groupId,databaseProduct(item.raw)?.id||'',databaseActivityName(item.raw),databaseLevel(item.raw)===4?databaseDescription(item.raw)?.id||'':''];let cells=excelOrder.map((source,c)=>source==='progress'?cell(r,c,!plan&&hasProgress(t)?Number(t.progress)/100:null,progressStyle):cell(r,c,values[source],[4,22].includes(source)?indented(columnStyles[4],0):(columnStyles[source]??columnStyles[17]),source===15?'IF(COUNT(M'+r+':N'+r+')<2,"",IF(N'+r+'<M'+r+',"",_xlfn.NETWORKDAYS.INTL(M'+r+',N'+r+',"0000001")))':null)).join('');
  const suffix=stripe===2?'First':stripe===1?'Even':'';for(let i=0;i<days;i++){const day=new Date(dateNumber(start)+i*DAY).getUTCDay(),style=day===0?s['sunday'+suffix]:day===6?s['saturday'+suffix]:s['day'+suffix];cells+=cell(r,25+i,null,calendarStyle(style))}
  const height=Math.max(r===5?layout.rowHeights.first:layout.rowHeights.body,Math.min(90,Math.ceil(((t.name||'').length+item.depth*3)/80)*25));rows.push('<row r="'+r+'" ht="'+height+'" customHeight="1" outlineLevel="'+0+'">'+cells+'</row>');
 }
 const widths=[...layout.widths,14,30,28,28,34,30];let cols=excelOrder.map((source,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+(source==='progress'?11:widths[source])+'" customWidth="1"'+(source!=='progress'&&(layout.hiddenColumns.includes(source)||[18,19,20,21,23].includes(source))?' hidden="1"':'')+'/>').join('');if(days)cols+='<col min="26" max="'+(25+days)+'" width="'+layout.dayWidth+'" customWidth="1"/>';
 files['xl/worksheets/sheet1.xml']='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><outlinePr summaryBelow="0"/><pageSetUpPr fitToPage="0"/></sheetPr><dimension ref="A1:'+lastCol+lastRow+'"/><sheetViews><sheetView workbookViewId="0" showGridLines="0" zoomScale="'+layout.zoom+'"><pane xSplit="6" ySplit="4" topLeftCell="G5" activePane="bottomRight" state="frozen"/><selection pane="bottomRight" activeCell="G5" sqref="G5"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="'+layout.rowHeights.body+'" outlineLevelRow="7"/><cols>'+cols+'</cols><sheetData>'+rows.join('')+'</sheetData><autoFilter ref="A4:Y'+lastRow+'"/><mergeCells count="'+merges.length+'">'+merges.map(ref=>'<mergeCell ref="'+ref+'"/>').join('')+'</mergeCells>'+conditional.join('')+'<printOptions/><pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup paperSize="8" orientation="landscape" scale="70"/></worksheet>';
 for(let i=0;i<borders.length;i++)borders[i]=borders[i].replace(/<left\b[^>]*\/>|<left\b[^>]*>[\s\S]*?<\/left>/,'<left/>').replace(/<right\b[^>]*\/>|<right\b[^>]*>[\s\S]*?<\/right>/,'<right/>');
 let styles=styleXML.replace(styleBlock[0],'<cellXfs count="'+xfs.length+'">'+xfs.join('')+'</cellXfs>').replace(borderBlock[0],'<borders count="'+borders.length+'">'+borders.join('')+'</borders>');const differentialXML='<dxfs count="'+dxfs.length+'">'+dxfs.join('')+'</dxfs>';styles=/<dxfs\b[^>]*\/>|<dxfs\b[^>]*>[\s\S]*?<\/dxfs>/.test(styles)?styles.replace(/<dxfs\b[^>]*\/>|<dxfs\b[^>]*>[\s\S]*?<\/dxfs>/,differentialXML):styles.replace(/<\/styleSheet>/,differentialXML+'</styleSheet>');files['xl/styles.xml']=styles;
 const calc='<calcPr calcId="191029" fullCalcOnLoad="1" forceFullCalc="1"/>';files['xl/workbook.xml']=/<calcPr\b/.test(files['xl/workbook.xml'])?files['xl/workbook.xml'].replace(/<calcPr\b[^>]*\/>/,calc):files['xl/workbook.xml'].replace('</workbook>',calc+'</workbook>');
 return {bytes:excelZip(files),filename:('Master_Schedule_Rev04_'+label+(level==='leaf'?'':'_LV'+level)+'_'+(state.project.reportDate||'export')).replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_')+'.xlsx',recordCount:records.length,days};
}
function downloadExcelExport(event){event?.preventDefault();const button=$('excel-submit');button.disabled=true;$('excel-error').textContent='';try{const result=buildExcelWorkbook({groupId:$('excel-group').value||'all',level:$('excel-level').value||'leaf',calendar:$('excel-calendar').checked,start:$('excel-start').value,end:$('excel-end').value}),blob=new Blob([result.bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=result.filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);$('excel-dialog').close();toast('ส่ง Excel '+result.recordCount+' รายการให้เบราว์เซอร์แล้ว ตรวจดูที่รายการดาวน์โหลด')}catch(error){$('excel-error').textContent=error.message||'ส่งออกไม่สำเร็จ กรุณาลองอีกครั้ง'}finally{button.disabled=false}}
$('export-excel').onclick=openExcelExport;
$('excel-group').onchange=()=>refreshExcelExport(true);
$('excel-level').onchange=()=>refreshExcelExport(true);
$('excel-calendar').onchange=()=>refreshExcelExport(false);
$('excel-form').onsubmit=downloadExcelExport;


const CSV_VBA_TEXT="Attribute VB_Name = \"MasterScheduleCSV\"\nOption Explicit\n\n' Export only. Does not change cells or save the source workbook.\nPublic Sub ExportMasterScheduleCSV()\n    On Error GoTo Failed\n    Dim wb As Object, ws As Object, headers As Variant\n    Dim rows As Collection, planCodes As Object, parents As Object\n    Dim output As String, destination As Variant, stream As Object\n    Dim csvLines() As String, lineNumber As Long\n    Dim lastRow As Long, r As Long, c As Long, level As Long\n    Dim rootNumber As Long, counts(0 To 15) As Long, i As Long\n    Dim projectCode As String, newProject As String, description As String\n    Dim code As String, track As String, parentCode As String, hasWBS As Boolean, databaseRow As Boolean, dbCounter As Long\n    Dim values As Variant, item As Variant, key As Variant, pieces As Variant\n\n    Set wb = ActiveWorkbook\n    If wb Is Nothing Then Err.Raise vbObjectError + 101, , \"Open the source workbook first.\"\n    Set ws = wb.Worksheets(\"Programm Database\")\n    headers = Array(\"PJ\", \"Project Works\", \"Group Drawing\", \"Product\", \"Description\", MSCInfoHeader(), \"Man\", \"Unit\", \"Quantity\", \"Status\", \"Action\", \"Shop Drawing Start Date\", \"Shop Drawing End Date\", \"Shop Dwg. Approved\", \"Remark\", \"Duration\", \"WBS\", \"Plan / Actual\", \"Node Type\", \"Task ID\", \"Project ID\", \"Product ID\")\n    For c = 1 To 16\n        If MSCHeader(CStr(ws.Cells(4, c).Value2)) \u003c> MSCHeader(CStr(headers(c - 1))) Then\n            Err.Raise vbObjectError + 102, , \"Header mismatch at \" & ws.Cells(4, c).Address(False, False) & \". Keep the reference columns A:P and header row 4.\"\n        End If\n    Next c\n    hasWBS = (MSCHeader(CStr(ws.Cells(4, 17).Value2)) = \"wbs\" And MSCHeader(CStr(ws.Cells(4, 18).Value2)) = \"plan/actual\")\n    If (MSCHeader(CStr(ws.Cells(4, 17).Value2)) = \"wbs\") Xor (MSCHeader(CStr(ws.Cells(4, 18).Value2)) = \"plan/actual\") Then Err.Raise vbObjectError + 116, , \"Both Q=WBS and R=Plan / Actual are required together.\"\n    lastRow = ws.Cells(ws.Rows.Count, 5).End(-4162).Row\n    If lastRow \u003c 5 Then Err.Raise vbObjectError + 103, , \"No Description rows found.\"\n    If lastRow > 40004 Then Err.Raise vbObjectError + 104, , \"Too many rows. Export no more than 40,000 data rows.\"\n    Set rows = New Collection\n    Set planCodes = CreateObject(\"Scripting.Dictionary\")\n    Set parents = CreateObject(\"Scripting.Dictionary\")\n\n    For r = 5 To lastRow\n        description = Trim$(CStr(ws.Cells(r, 5).Value2))\n        If Len(description) > 0 Then\n            ReDim values(0 To 21)\n            For c = 1 To 15\n                If IsError(ws.Cells(r, c).Value2) Then Err.Raise vbObjectError + 105, , \"Excel error at \" & ws.Cells(r, c).Address(False, False)\n                If c = 12 Or c = 13 Or c = 14 Then\n                    values(c - 1) = MSCDate(ws.Cells(r, c).Value2, CBool(wb.Date1904), ws.Cells(r, c).Address(False, False))\n                ElseIf c = 9 Then\n                    If Len(CStr(ws.Cells(r, c).Value2)) > 0 Then\n                        If Not IsNumeric(ws.Cells(r, c).Value2) Then Err.Raise vbObjectError + 106, , \"Quantity must be numeric at I\" & r\n                        If CDbl(ws.Cells(r, c).Value2) \u003c 0 Then Err.Raise vbObjectError + 107, , \"Quantity cannot be negative at I\" & r\n                        values(c - 1) = Replace(CStr(CDbl(ws.Cells(r, c).Value2)), Application.DecimalSeparator, \".\")\n                    End If\n                Else\n                    values(c - 1) = CStr(ws.Cells(r, c).Value2)\n                End If\n            Next c\n            databaseRow = True\n            For c = 0 To 4\n                If Len(Trim$(CStr(values(c)))) = 0 Then databaseRow = False\n            Next c\n            For c = 19 To 22\n                If MSCHeader(CStr(ws.Cells(4, c).Value2)) = MSCHeader(CStr(headers(c - 1))) Then\n                    If IsError(ws.Cells(r, c).Value2) Then Err.Raise vbObjectError + 118, , \"Invalid metadata at row \" & r\n                    values(c - 1) = CStr(ws.Cells(r, c).Value2)\n                End If\n            Next c\n            values(4) = description\n            ' P Duration is derived by Master Schedule, so leave it blank.\n            values(15) = \"\"\n            If hasWBS Then\n                code = Trim$(CStr(ws.Cells(r, 17).Value2))\n                Do While Left$(code, 1) = \"'\": code = Mid$(code, 2): Loop\n                track = Trim$(CStr(ws.Cells(r, 18).Value2))\n                If LCase$(track) \u003c> \"plan\" And LCase$(track) \u003c> \"actual\" Then Err.Raise vbObjectError + 108, , \"R\" & r & \" must be Plan or Actual.\"\n                If Len(code) = 0 Then Err.Raise vbObjectError + 109, , \"Missing WBS at Q\" & r\n            ElseIf databaseRow Then\n                dbCounter = dbCounter + 1\n                code = CStr(1000000 + dbCounter)\n                track = \"Plan\"\n                values(18) = \"Task\"\n            Else\n                newProject = Trim$(CStr(values(0)))\n                If Len(newProject) > 0 And newProject \u003c> projectCode Then\n                    If Len(projectCode) = 0 And counts(0) > rootNumber Then rootNumber = counts(0)\n                    rootNumber = rootNumber + 1\n                    projectCode = newProject\n                    For i = 0 To 15: counts(i) = 0: Next i\n                    Dim projectValues As Variant\n                    ReDim projectValues(0 To 21)\n                    projectValues(0) = projectCode\n                    projectValues(4) = projectCode\n                    projectValues(16) = CStr(rootNumber)\n                    projectValues(17) = \"Plan\"\n                    rows.Add projectValues\n                    planCodes.Add CStr(rootNumber), True\n                End If\n                level = CLng(ws.Cells(r, 5).IndentLevel)\n                If level \u003c 0 Or level > 15 Then Err.Raise vbObjectError + 110, , \"Unsupported Description indent at E\" & r\n                counts(level) = counts(level) + 1\n                For i = level + 1 To 15: counts(i) = 0: Next i\n                code = \"\"\n                If Len(projectCode) > 0 Then code = CStr(rootNumber)\n                For i = 0 To level\n                    If counts(i) = 0 Then Err.Raise vbObjectError + 111, , \"Missing parent indent before E\" & r\n                    If Len(code) > 0 Then code = code & \".\"\n                    code = code & CStr(counts(i))\n                Next i\n                If Len(projectCode) > 0 Then values(0) = projectCode\n                track = \"Plan\"\n            End If\n            values(16) = code\n            values(17) = track\n            If LCase$(track) = \"plan\" Then\n                If planCodes.Exists(code) Then Err.Raise vbObjectError + 112, , \"Duplicate Plan WBS: \" & code\n                planCodes.Add code, True\n            End If\n            rows.Add values\n        End If\n    Next r\n    If rows.Count = 0 Then Err.Raise vbObjectError + 113, , \"No rows to export.\"\n    For Each key In planCodes.Keys\n        pieces = Split(CStr(key), \".\")\n        If UBound(pieces) > 0 Then\n            parentCode = Left$(CStr(key), InStrRev(CStr(key), \".\") - 1)\n            parents(parentCode) = True\n        End If\n    Next key\n    ReDim csvLines(0 To rows.Count)\n    csvLines(0) = MSCLine(headers)\n    lineNumber = 0\n    For Each item In rows\n        code = CStr(item(16))\n        If Not planCodes.Exists(code) Then Err.Raise vbObjectError + 114, , \"Actual WBS has no Plan: \" & code\n        If Len(CStr(item(18))) > 0 Then\n            If LCase$(CStr(item(18))) \u003c> \"group\" And LCase$(CStr(item(18))) \u003c> \"section\" And LCase$(CStr(item(18))) \u003c> \"task\" Then Err.Raise vbObjectError + 119, , \"Invalid Node Type for \" & code\n        ElseIf Len(CStr(item(0))) > 0 And Len(CStr(item(1))) > 0 And Len(CStr(item(2))) > 0 And Len(CStr(item(3))) > 0 Then\n            item(18) = \"Task\"\n        ElseIf InStr(code, \".\") = 0 Then\n            item(18) = \"Group\"\n        ElseIf parents.Exists(code) Then\n            item(18) = \"Section\"\n        Else\n            item(18) = \"Task\"\n        End If\n        lineNumber = lineNumber + 1\n        csvLines(lineNumber) = MSCLine(item)\n    Next item\n    output = Join(csvLines, vbCrLf) & vbCrLf\n    destination = Application.GetSaveAsFilename(\"Master_Schedule_\" & Format$(Date, \"yyyy-mm-dd\") & \".csv\", \"CSV UTF-8 (*.csv),*.csv\")\n    If VarType(destination) = vbBoolean Then Exit Sub\n    If LCase$(Right$(CStr(destination), 4)) \u003c> \".csv\" Then destination = CStr(destination) & \".csv\"\n    If Len(Dir$(CStr(destination))) > 0 Then\n        If MsgBox(\"Replace the existing CSV file?\", vbYesNo + vbQuestion, \"Master Schedule\") \u003c> vbYes Then Exit Sub\n    End If\n    Set stream = CreateObject(\"ADODB.Stream\")\n    stream.Type = 2\n    stream.Charset = \"utf-8\"\n    stream.Open\n    stream.WriteText output\n    If stream.Size > 10 * 1024 * 1024 Then Err.Raise vbObjectError + 117, , \"CSV exceeds the 10 MB import limit. Export a smaller work list.\"\n    stream.SaveToFile CStr(destination), 2\n    stream.Close\n    MsgBox \"Exported \" & rows.Count & \" rows to UTF-8 CSV. Import this file in Master Schedule.\", vbInformation, \"Master Schedule\"\n    Exit Sub\nFailed:\n    Dim failureMessage As String\n    failureMessage = Err.Description\n    On Error Resume Next\n    If Not stream Is Nothing Then stream.Close\n    MsgBox failureMessage, vbExclamation, \"Master Schedule CSV\"\nEnd Sub\n\nPrivate Function MSCLine(ByVal values As Variant) As String\n    Dim c As Long, text As String, output As String\n    For c = LBound(values) To UBound(values)\n        If IsEmpty(values(c)) Or IsNull(values(c)) Then text = \"\" Else text = CStr(values(c))\n        ' Reversible text escape: also protect literal leading apostrophes.\n        If c = 16 And Len(text) > 0 And IsNumeric(Left$(text, 1)) Then\n            text = \"'\" & text\n        ElseIf Len(text) > 0 Then\n            If InStr(1, \"=+-@'\", Left$(text, 1), vbBinaryCompare) > 0 Then text = \"'\" & text\n        End If\n        If c > LBound(values) Then output = output & \",\"\n        output = output & Chr$(34) & Replace(text, Chr$(34), Chr$(34) & Chr$(34)) & Chr$(34)\n    Next c\n    MSCLine = output\nEnd Function\n\nPrivate Function MSCHeader(ByVal value As String) As String\n    MSCHeader = LCase$(Replace(Replace(Replace(Replace(value, \" \", \"\"), vbCr, \"\"), vbLf, \"\"), ChrW(160), \"\"))\nEnd Function\n\nPrivate Function MSCDate(ByVal value As Variant, ByVal date1904 As Boolean, ByVal address As String) As String\n    Dim number As Double, dayValue As Date, parts As Variant\n    Dim y As Long, m As Long, d As Long, text As String\n    If IsEmpty(value) Or Len(CStr(value)) = 0 Then Exit Function\n    If IsNumeric(value) Then\n        number = CDbl(value)\n        If (Not date1904 And number \u003c 1) Or number \u003c 0 Then GoTo InvalidDate\n        If Not date1904 And Fix(number) = 60 Then GoTo InvalidDate\n        If date1904 Then\n            dayValue = DateAdd(\"d\", Fix(number), DateSerial(1904, 1, 1))\n        ElseIf number \u003c 60 Then\n            dayValue = DateAdd(\"d\", Fix(number), DateSerial(1899, 12, 31))\n        Else\n            dayValue = DateAdd(\"d\", Fix(number), DateSerial(1899, 12, 30))\n        End If\n    Else\n        text = Trim$(CStr(value))\n        parts = Split(Replace(text, \"/\", \"-\"), \"-\")\n        If UBound(parts) \u003c> 2 Then GoTo InvalidDate\n        If Len(parts(0)) = 4 Then\n            y = CLng(parts(0)): m = CLng(parts(1)): d = CLng(parts(2))\n        ElseIf Len(parts(2)) = 4 Then\n            d = CLng(parts(0)): m = CLng(parts(1)): y = CLng(parts(2))\n        Else\n            GoTo InvalidDate\n        End If\n        dayValue = DateSerial(y, m, d)\n        If Year(dayValue) \u003c> y Or Month(dayValue) \u003c> m Or Day(dayValue) \u003c> d Then GoTo InvalidDate\n    End If\n    MSCDate = Format$(dayValue, \"yyyy-mm-dd\")\n    Exit Function\nInvalidDate:\n    Err.Raise vbObjectError + 115, , \"Invalid date at \" & address & \". Use an Excel date or yyyy-mm-dd / dd/mm/yyyy (Gregorian).\"\nEnd Function\n\nPrivate Function MSCInfoHeader() As String\n    MSCInfoHeader = ChrW(&HE02) & ChrW(&HE49) & ChrW(&HE2D) & ChrW(&HE21) & ChrW(&HE39) & ChrW(&HE25) & ChrW(&HE1B) & ChrW(&HE31) & ChrW(&HE08) & ChrW(&HE08) & ChrW(&HE38) & ChrW(&HE1A) & ChrW(&HE31) & ChrW(&HE19)\nEnd Function\n";
// CSV contract: A:P reference fields, Q WBS, R Plan/Actual, optional S Node Type.
let csvImportGeneration=0,csvImportSource=null,csvImportPreview=null;
const CSV_FIELDS=['pjCode','projectWorks','drawingGroup','product','name','currentInfo','owner','unit','quantity','workStatus','action','start','end','approvedDate','remark','duration'];
const csvName=value=>String(value??'').normalize('NFC').trim();
const csvHeader=value=>csvName(value).replace(/[\s\u00a0]/g,'').toLowerCase();
const csvUnescape=value=>/^'[=+\-@'0-9]/.test(value)?value.slice(1):value;
const CSV_LABELS={name:'Description',pjCode:'PJ',projectWorks:'Project Works',drawingGroup:'Group Drawing',product:'Product',currentInfo:'ข้อมูลปัจจุบัน',owner:'ผู้รับผิดชอบ',unit:'หน่วย',quantity:'จำนวน',workStatus:'สถานะที่ระบุ',action:'Action',approvedDate:'วันที่อนุมัติ',remark:'หมายเหตุ',start:'Plan เริ่ม',end:'Plan จบ',planStart:'Plan เริ่มหัวข้อ',planEnd:'Plan จบหัวข้อ',actualStart:'Actual เริ่ม',actualEnd:'Actual จบ',dateMode:'วันที่ Plan ของหัวข้อ',actualDateMode:'วันที่ Actual ของหัวข้อ'};
const csvDisplay=value=>value===null||value===undefined||value===''?'ว่าง':value==='manual'?'กำหนดเอง':String(value);
function parseCSVRecords(text,delimiter=','){
 const rows=[];let row=[],field='',quoted=false,closed=false,start=true;
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else{quoted=false;closed=true}}else field+=c;continue}
  if(c==='"'){if(!start||closed)throw Error('CSV มีเครื่องหมายคำพูดผิดตำแหน่ง');quoted=true;start=false;continue}
  if(c===delimiter){row.push(field);field='';closed=false;start=true;continue}
  if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);rows.push(row);if(rows.length>40004)throw Error('CSV มีแถวมากเกิน 40,000 แถว');row=[];field='';closed=false;start=true;continue}
  if(closed){if(c===' '||c==='\t')continue;throw Error('CSV มีข้อความหลังเครื่องหมายคำพูดปิด')}field+=c;start=false;
 }
 if(quoted)throw Error('CSV มีข้อความที่ยังไม่ปิดเครื่องหมายคำพูด');if(field||row.length||closed){row.push(field);rows.push(row)}return rows;
}
function readLegacyScheduleCSV(text){
 text=String(text).replace(/^\ufeff/,'');if(text.includes('\0'))throw Error('CSV ต้องเป็น UTF-8 ไม่ใช่ UTF-16');let rows,header=-1,lastError,validSyntax=false;
 for(const delimiter of [',',';']){try{const candidate=parseCSVRecords(text,delimiter);validSyntax=true;const at=[0,3].find(i=>candidate[i]&&EXCEL_HEADERS.every((label,c)=>csvHeader(candidate[i][c])===csvHeader(label)));if(at!==undefined){rows=candidate;header=at;break}}catch(error){lastError=error}}
 if(!rows)throw Error(!validSyntax&&lastError?lastError.message:'ตำแหน่งหัวตารางไม่ตรง: ต้องใช้ A–P ตามตัวอย่าง, Q = WBS, R = Plan / Actual และหัวตารางอยู่แถว 1 หรือ 4');
 const hasType=csvHeader(rows[header][18])==='nodetype',records=new Map(),warnings=[];
 rows.slice(header+1).forEach((row,index)=>{const line=header+index+2,v=Array.from({length:24},(_,c)=>csvUnescape(String(row[c]??''))),name=csvName(v[4]),code=csvName(v[16]),track=csvName(v[17]).toLowerCase();
  if(!name&&!code&&!v.slice(0,15).some(x=>csvName(x)))return;
  if(!name)throw Error('แถว '+line+': Description (E) ว่าง');if(!/^[1-9]\d*(\.[1-9]\d*)*$/.test(code)||code.split('.').length>64||code.split('.').some(n=>!Number.isSafeInteger(Number(n))))throw Error('แถว '+line+': WBS (Q) ไม่ถูกต้อง');if(!['plan','actual'].includes(track))throw Error('แถว '+line+': R ต้องเป็น Plan หรือ Actual');
  const record=records.get(code)||{code,name:null,plan:null,actual:null,type:null,line};if(record[track])throw Error('แถว '+line+': WBS '+code+' มี '+track+' ซ้ำ');record[track]=v;if(track==='plan'){record.name=name;record.line=line;const type=hasType?csvName(v[18]).toLowerCase():'';if(type&&!['group','section','task','activity'].includes(type))throw Error('แถว '+line+': Node Type (S) ต้องเป็น Group, Section, Task หรือ Activity');record.type=type||null}records.set(code,record);
 });
 if(!records.size)throw Error('CSV ไม่มีรายการงาน');if(records.size>20000)throw Error('นำเข้าได้ไม่เกิน 20,000 รายการต่อครั้ง');
 const list=[...records.values()],parentCodes=new Set();for(const record of list){let code=record.code;while(code.includes('.')){code=code.slice(0,code.lastIndexOf('.'));parentCodes.add(code)}}for(const record of list){if(!record.plan)throw Error('WBS '+record.code+' ไม่มีแถว Plan');if(record.actual&&csvName(record.actual[4])!==record.name)throw Error('WBS '+record.code+': Description ของ Plan และ Actual ไม่ตรงกัน');record.parent=record.code.includes('.')?record.code.slice(0,record.code.lastIndexOf('.')):null;record.hasChildren=parentCodes.has(record.code);if(['task','activity'].includes(record.type)&&record.hasChildren)throw Error('WBS '+record.code+': Task มีงานลูก ให้เปลี่ยนชนิดเป็น Section');}
 return {records:list,byCode:records,warnings};
}
function csvDate(text,label,warnings){
 const value=csvName(text);if(!value)return null;let iso=value;if(/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(value)){const [d,m,y]=value.split('/');iso=y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0')}if(!/^\d{4}-\d{2}-\d{2}$/.test(iso)||!validRecordDate(iso))throw Error(label+': วันที่ต้องเป็น yyyy-mm-dd หรือ dd/mm/yyyy (ค.ศ.)');
 if(label.includes('Approved'))return iso;const next=nextWorkingDay(iso);if(next!==iso)warnings.push(label+': เลื่อนวันอาทิตย์ '+iso+' เป็น '+next);return next;
}
function csvValues(record,warnings){const values={};for(let c=0;c<15;c++){const key=CSV_FIELDS[c],text=record.plan[c];if(key==='name')continue;if(['start','end','approvedDate'].includes(key))values[key]=csvDate(text,'WBS '+record.code+' '+(key==='approvedDate'?'Approved':key),warnings);else if(key==='quantity'){const t=csvName(text),n=t.replace(/,/g,'');if(t&&(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(t)||!Number.isFinite(Number(n))))throw Error('WBS '+record.code+': Quantity ต้องเป็นจำนวนตั้งแต่ 0 ขึ้นไป');values[key]=t?Number(n):null}else values[key]=csvName(text)}
 if(record.actual){values.actualStart=csvDate(record.actual[11],'WBS '+record.code+' Actual Start',warnings);values.actualEnd=csvDate(record.actual[12],'WBS '+record.code+' Actual End',warnings)}return values;
}
function csvInputPath(record,source){const parts=[record.name],seen=new Set([record.code]);let code=record.parent;while(code){const parent=source.byCode.get(code);if(!parent)return null;if(seen.has(code))throw Error('WBS วนกลับ');seen.add(code);parts.unshift(parent.name);code=parent.parent}return parts}
function csvCurrentPaths(){const items=scheduleTreeRecords(),byCode=new Map(items.map(x=>[x.code,x])),byPath=new Map();for(const item of items){const parts=[item.raw.name];let code=item.code.includes('.')?item.code.slice(0,item.code.lastIndexOf('.')):null;while(code){const p=byCode.get(code);if(!p)throw Error('ต้นไม้งานปัจจุบันไม่สมบูรณ์');parts.unshift(p.raw.name);code=code.includes('.')?code.slice(0,code.lastIndexOf('.')):null}const key=JSON.stringify(parts.map(csvName));if(!byPath.has(key))byPath.set(key,[]);byPath.get(key).push(item)}return{items,byCode,byPath}}
function buildLegacyCSVImportPlan(source,mode='update',clearBlanks=false,title=''){
 const warnings=[...source.warnings],next=structuredClone(state),preview=[],issues=[],current=csvCurrentPaths();let changedCount=0,createdCount=0;
 const typed=new Map();for(const record of source.records)try{typed.set(record.code,csvValues(record,warnings))}catch(error){issues.push(error.message)}
 const checkDates=(raw,summary)=>{const a=summary?(raw.planStart||null):raw.start,b=summary?(raw.planEnd||null):raw.end;if(a&&b&&b<a)throw Error('วันจบ Plan ก่อนวันเริ่ม');if(raw.actualStart&&raw.actualEnd&&raw.actualEnd<raw.actualStart)throw Error('วันจบ Actual ก่อนวันเริ่ม')};
 if(mode==='update'){
  const used=new Set();for(const record of source.records){try{if(!typed.has(record.code))continue;const inputPath=csvInputPath(record,source);let candidates=[];if(inputPath)candidates=current.byPath.get(JSON.stringify(inputPath.map(csvName)))||[];
   else{const candidate=current.byCode.get(record.code),pj=csvName(record.plan[0]);if(candidate&&csvName(candidate.raw.name)===record.name&&(!pj||csvName(candidate.core.pjCode)===pj)&&current.items.filter(x=>csvName(x.raw.name)===record.name&&(!pj||csvName(x.core.pjCode)===pj)).length===1)candidates=[candidate]}
   if(candidates.length!==1)throw Error(candidates.length?'ชื่อและเส้นทางซ้ำ จับคู่งานไม่ได้':'ไม่พบชื่อ/เส้นทางตรงกับงานปัจจุบัน');const item=candidates[0];if(used.has(item.raw.id))throw Error('หลายแถวจับคู่กับงานเดียวกัน');used.add(item.raw.id);const target=[...next.groups,...next.tasks].find(x=>x.id===item.raw.id),summary=item.depth===0||item.section,values=typed.get(record.code),fields=[],changes=[];
   const assign=(key,value)=>{if((target[key]??null)!==(value??null)){changes.push((CSV_LABELS[key]||key)+': '+csvDisplay(target[key])+' → '+csvDisplay(value));target[key]=value;fields.push(key)}};
   for(const key of ['pjCode','projectWorks','drawingGroup','product','currentInfo','owner','unit','quantity','workStatus','action','approvedDate','remark']){const value=values[key],blank=value===null||value==='';if(blank&&!clearBlanks)continue;const effective=['pjCode','projectWorks','drawingGroup','product'].includes(key)?item.core[key]||'':item.view[key]==='—'?'':item.view[key];if(!blank&&(effective??'')===value)continue;assign(key,value)}
   for(const [startKey,endKey,kind] of [['start','end','plan'],['actualStart','actualEnd','actual']]){if(!(startKey in values))continue;let a=item.view[startKey]||null,b=item.view[endKey]||null;const aNew=values[startKey],bNew=values[endKey];if(aNew!==null||clearBlanks)a=aNew;if(bNew!==null||clearBlanks)b=bNew;if(a===(item.view[startKey]||null)&&b===(item.view[endKey]||null))continue;
    if(kind==='plan'&&summary){assign('dateMode','manual');assign('planStart',a);assign('planEnd',b)}else{assign(startKey,a);assign(endKey,b);if(kind==='actual')assign('actualDateMode','manual')}
   }
   checkDates(target,summary);const count=new Set(fields).size;if(count)changedCount++;preview.push({code:item.code,name:item.raw.name,action:count?'อัปเดต '+count+' ช่อง':'ไม่เปลี่ยน',changes});
  }catch(error){issues.push('WBS '+record.code+' · '+record.name+': '+error.message)}}
 }else if(mode==='append'){
  title=csvName(title);if(!title)issues.push('กรุณาระบุชื่อหมวดใหม่');if(title.length>120)issues.push('ชื่อหมวดใหม่ยาวเกิน 120 ตัวอักษร');const ids=new Set([...next.groups,...next.tasks].map(x=>x.id));let counter=0;const uid=prefix=>{let id;do{id=prefix+'-'+Date.now().toString(36)+'-'+(++counter).toString(36)}while(ids.has(id));ids.add(id);return id};const groupId=uid('csv-group'),mapped=new Map();
  next.groups.push({id:groupId,name:title,area:'',owner:'',note:''});const order=(a,b)=>{const x=a.code.split('.').map(Number),y=b.code.split('.').map(Number);for(let i=0;i<Math.min(x.length,y.length);i++)if(x[i]!==y[i])return x[i]-y[i];return x.length-y.length};
  for(const record of [...source.records].sort(order)){try{if(!typed.has(record.code))continue;if(record.parent&&!mapped.has(record.parent))throw Error('ขาดหัวข้อแม่ WBS '+record.parent);const values=typed.get(record.code),section=record.hasChildren||record.type==='group'||record.type==='section',task={id:uid('csv-task'),name:record.name,groupId,parentId:record.parent?mapped.get(record.parent):null,area:'',owner:'',start:null,end:null,progress:null,category:'งานแบบและเอกสาร',nodeType:section?'section':'task',barColor:null};
   for(const key of ['pjCode','projectWorks','drawingGroup','product','currentInfo','owner','unit','quantity','workStatus','action','approvedDate','remark'])task[key]=values[key];if(section){task.dateMode=values.start||values.end?'manual':'auto';task.planStart=values.start;task.planEnd=values.end}else{task.start=values.start;task.end=values.end}task.actualStart=values.actualStart??null;task.actualEnd=values.actualEnd??null;task.actualDateMode=task.actualStart||task.actualEnd?'manual':'auto';checkDates(task,section);next.tasks.push(task);mapped.set(record.code,task.id);createdCount++;preview.push({code:record.code,name:record.name,action:section?'เพิ่มหัวข้อ':'เพิ่มงาน',changes:Object.entries(values).filter(([k,v])=>v!==null&&v!=='').map(([k,v])=>(CSV_LABELS[k]||k)+': '+csvDisplay(v))});
  }catch(error){issues.push('WBS '+record.code+' · '+record.name+': '+error.message)}}
 }else issues.push('วิธีนำเข้าไม่ถูกต้อง');
 return{next,preview,issues,warnings:[...new Set(warnings)],changedCount,createdCount,revision,mode};
}
function refreshCSVImport(){csvImportPreview=null;$('csv-import-confirm').disabled=true;$('csv-import-errors').textContent='';$('csv-import-preview').innerHTML='';$('csv-import-summary').textContent='เลือกไฟล์ CSV UTF-8 เพื่อดูข้อมูลก่อนนำเข้า';$('csv-new-title-field').hidden=$('csv-import-mode').value!=='append'||Boolean(csvImportSource?.database);$('csv-clear-field').hidden=$('csv-import-mode').value!=='update';if(!csvImportSource)return;
 try{const plan=buildCSVImportPlan(csvImportSource,$('csv-import-mode').value,$('csv-clear-blanks').checked,$('csv-new-title').value);csvImportPreview=plan;const count=plan.changedCount+plan.createdCount;$('csv-import-summary').textContent=csvImportSource.records.length+' รายการ · '+(plan.database?'อัปเดต '+plan.changedCount+' / เพิ่ม '+plan.createdCount+' งาน':plan.mode==='update'?'อัปเดต '+count+' รายการ':'เพิ่ม '+count+' รายการในหมวดใหม่')+' · '+plan.issues.length+' ข้อผิดพลาด';$('csv-import-errors').textContent=[...plan.issues.slice(0,12),...plan.warnings.slice(0,8)].join('\n');$('csv-import-preview').innerHTML=plan.preview.slice(0,200).map(r=>'<tr><td>'+escapeHTML(r.code)+'</td><td>'+escapeHTML(r.name)+(r.changes?.length?'<details><summary>ดูข้อมูลที่จะเปลี่ยน</summary><div class="csv-change-details">'+r.changes.map(escapeHTML).join('<br>')+'</div></details>':'')+'</td><td>'+escapeHTML(r.action)+'</td></tr>').join('');$('csv-import-confirm').disabled=!isEditor||Boolean(plan.issues.length)||!count;
 }catch(error){$('csv-import-errors').textContent=error.message}}
async function readCSVImportFile(file){if(!requireEditor())return;const token=++csvImportGeneration;csvImportSource=null;csvImportPreview=null;refreshCSVImport();if(!file)return;$('csv-import-summary').textContent='กำลังอ่าน '+file.name+'…';try{if(!/\.csv$/i.test(file.name))throw Error('กรุณาเลือกไฟล์ .csv UTF-8');if(file.size>10*1024*1024)throw Error('CSV ต้องมีขนาดไม่เกิน 10 MB');const bytes=await file.arrayBuffer();if(token!==csvImportGeneration||!isEditor)return;let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{throw Error('ไฟล์นี้ไม่ใช่ UTF-8 ให้บันทึกเป็น CSV UTF-8 ใน Excel')}
 csvImportSource=readScheduleCSV(text);$('csv-new-title').value='นำเข้า · '+file.name.replace(/\.csv$/i,'');refreshCSVImport();}catch(error){if(token!==csvImportGeneration||!isEditor)return;$('csv-import-summary').textContent='ยังไม่นำเข้าข้อมูล';$('csv-import-errors').textContent=error.message}}
function openCSVImport(){if(!requireEditor())return;csvImportGeneration++;csvImportSource=null;csvImportPreview=null;$('csv-import-file').value='';$('csv-import-mode').value='update';$('csv-clear-blanks').checked=false;$('csv-template-group').innerHTML='<option value="all">ทุกหมวดหลัก</option>'+state.groups.map(g=>'<option value="'+escapeHTML(g.id)+'">'+escapeHTML(g.name)+'</option>').join('');$('csv-template-group').value=state.groups[0]?.id||'all';refreshCSVImport();$('csv-import-dialog').showModal()}
function clearCSVImport(){csvImportGeneration++;csvImportSource=null;csvImportPreview=null}
function confirmCSVImport(){if(!requireEditor())return;const plan=csvImportPreview;if(!plan||plan.issues.length||!(plan.changedCount||plan.createdCount))return;if(plan.revision!==revision){csvImportPreview=null;$('csv-import-confirm').disabled=true;$('csv-import-errors').textContent='ตารางเปลี่ยนหลังตรวจ CSV กรุณากดตรวจข้อมูลอีกครั้ง';return}state=plan.next;changed();$('csv-import-dialog').close();toast('นำเข้า CSV แล้ว '+(plan.changedCount+plan.createdCount)+' รายการ กรุณาบันทึก HTML เพื่อเก็บลงไฟล์')}
function makeLegacyScheduleCSV(groupId='all'){const escape=(value,column)=>{let text=String(value??'');if(/^[=+\-@']/.test(text)||column===16&&/^[1-9]\d*(\.[1-9]\d*)*$/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"'},lines=[[...EXCEL_HEADERS,'Node Type']];for(const r of excelExportRecords(groupId)){for(const actual of [false,true]){const t=r.view;lines.push([r.core.pjCode,r.core.projectWorks,r.core.drawingGroup,r.core.product,t.name,t.currentInfo,t.owner==='—'?'':t.owner,t.unit,t.quantity,t.workStatus,t.action,actual?t.actualStart:t.start,actual?t.actualEnd:t.end,t.approvedDate,t.remark,null,r.code,actual?'Actual':'Plan',r.depth===0?'Group':r.section?'Section':'Task'])}}return '\ufeff'+lines.map(row=>row.map(escape).join(',')).join('\r\n')+'\r\n'}
function csvDownload(text,name,type){const url=URL.createObjectURL(new Blob([text],{type})),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
$('import-csv').onclick=openCSVImport;
$('csv-import-file').onchange=()=>readCSVImportFile($('csv-import-file').files?.[0]);
for(const id of ['csv-import-mode','csv-clear-blanks'])$(id).onchange=refreshCSVImport;
$('csv-new-title').addEventListener('input',refreshCSVImport);
$('csv-import-recheck').onclick=refreshCSVImport;
$('csv-import-confirm').onclick=confirmCSVImport;
$('csv-template-download').onclick=()=>{try{csvDownload(makeScheduleCSV($('csv-template-group').value||'all'),'Master_Schedule_'+(state.project.reportDate||'template')+'.csv','text/csv;charset=utf-8')}catch(error){$('csv-import-errors').textContent=error.message}};
// Legacy VBA source is retained for historical files; CSV UTF-8 is the supported workflow.
$('csv-import-dialog').addEventListener('close',clearCSVImport);

function readScheduleCSV(text){
 let normalized=text,header=[],transientCodes=new Set();
 for(const delimiter of [',',';']){
  let rows;try{rows=parseCSVRecords(String(text).replace(/^\ufeff/,''),delimiter)}catch{continue}
  const at=[0,3].find(i=>rows[i]&&EXCEL_HEADERS.every((h,c)=>csvHeader(rows[i][c])===csvHeader(h)));if(at===undefined)continue;
  header=rows[at];if(csvHeader(header[16])!=='wbs'||csvHeader(header[17])!=='plan/actual')throw Error('หัวคอลัมน์ Q ต้องเป็น WBS และ R ต้องเป็น Plan / Actual');
  const dataRows=rows.slice(at+1).filter(r=>r.slice(0,15).some(v=>csvName(v))),flat=dataRows.length&&dataRows.every(r=>r.slice(0,5).length===5&&r.slice(0,5).every(v=>csvName(csvUnescape(String(v)))));
  if(flat){const aliases=new Map(),used=new Set(dataRows.map(r=>csvName(csvUnescape(String(r[16]||'')))));let counter=1000000;
   for(const row of dataRows){if(csvName(row[16]))continue;const activity=csvHeader(header[22])==='activity'?csvName(csvUnescape(String(row[22]||''))):'',key=csvHeader(header[19])==='taskid'&&csvName(row[19])?'id:'+csvUnescape(row[19]):JSON.stringify([...row.slice(0,5).map(v=>csvName(csvUnescape(v))),activity]);
    if(!aliases.has(key)){while(used.has(String(++counter))){}aliases.set(key,String(counter));used.add(String(counter));transientCodes.add(String(counter))}row[16]=aliases.get(key)}
   normalized=rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
  }break;
 }
 const source=readLegacyScheduleCSV(normalized);
 for(const r of source.records){
  r.taskId=csvHeader(header[19])==='taskid'?csvName(r.plan[19]):'';r.projectId=csvHeader(header[20])==='projectid'?csvName(r.plan[20]):'';r.productId=csvHeader(header[21])==='productid'?csvName(r.plan[21]):'';
  r.activity=csvHeader(header[22])==='activity'?csvName(r.plan[22]):'';r.descriptionId=csvHeader(header[23])==='descriptionid'?csvName(r.plan[23]):'';r.isActivity=Boolean(r.activity)||r.type==='activity';r.transientCode=transientCodes.has(r.code);
  if(r.isActivity&&!r.activity)throw Error('WBS '+r.code+': Activity ว่าง');if(!r.isActivity&&r.descriptionId)throw Error('WBS '+r.code+': Description ID ใช้กับ Activity เท่านั้น');
  if(r.actual)for(const c of [0,1,2,3,19,20,21,22,23])if(csvName(r.actual[c])!==csvName(r.plan[c]))throw Error('WBS '+r.code+': ข้อมูลโครงการ / Product / Activity / รหัสงานของ Plan และ Actual ไม่ตรงกัน');
 }
 source.database=source.records.every(r=>r.plan.slice(0,5).every(v=>csvName(v))&&!r.hasChildren&&(!r.type||['task','activity'].includes(r.type)));return source;
}

function buildCSVImportPlan(source,mode='update',clearBlanks=false,title=''){
 if(source.database)return buildDatabaseCSVPlan(source,mode,clearBlanks);
 if(mode==='update'&&source.records.some(r=>state.groups.some((g,i)=>isDatabaseGroup(g)&&(g.pjCode===csvName(r.plan[0])||String(i+1)===r.code.split('.')[0]))))return{next:structuredClone(state),preview:[],issues:['โครงการแบบฐานข้อมูลต้องมี PJ, Project Works, Group Drawing, Product และ Description ครบทุกแถว ใช้ CSV ที่ดาวน์โหลดจากหน้าปัจจุบัน'],warnings:[],changedCount:0,createdCount:0,revision,mode};
 return buildLegacyCSVImportPlan(source,mode,clearBlanks,title);
}
function buildDatabaseCSVPlan(source,mode='update',clearBlanks=false){
 const next=structuredClone(state),preview=[],issues=[],warnings=[...source.warnings],current=scheduleTreeRecords().filter(r=>[3,4].includes(databaseLevel(r.raw))),used=new Set(),ids=new Set([...state.groups,...state.tasks].map(r=>r.id));let sequence=0,changedCount=0,createdCount=0;
 const uid=kind=>{let id;do{id='db-'+kind+'-'+Date.now().toString(36)+'-'+(++sequence).toString(36)}while(ids.has(id));ids.add(id);return id},norm=v=>csvName(v),key=values=>JSON.stringify(values.map(norm));
 const validateDates=task=>{const a=task.dateMode==='manual'?task.planStart:task.start,b=task.dateMode==='manual'?task.planEnd:task.end;if(a&&b&&b<a)throw Error('วันจบ Plan ก่อนวันเริ่ม');if(task.actualStart&&task.actualEnd&&task.actualEnd<task.actualStart)throw Error('วันจบ Actual ก่อนวันเริ่ม')};
 const preserve=task=>{if(next.tasks.some(t=>t.parentId===task.id))return;if(task.dateMode!=='manual'&&(task.start||task.end)){task.dateMode='manual';task.planStart=task.start||null;task.planEnd=task.end||null}if(task.actualDateMode!=='manual'&&(task.actualStart||task.actualEnd))task.actualDateMode='manual'};
 for(const row of source.records){try{
  const business=[...row.plan.slice(0,5).map(norm),row.activity||''];if(business.slice(0,5).some(v=>!v))throw Error('ข้อมูล 5 ช่องแรกต้องครบ');const values=csvValues(row,warnings),idMatch=row.taskId?current.find(r=>r.raw.id===row.taskId):null,tupleMatches=current.filter(r=>key(databaseIdentity(r.raw))===key(business));let item=null;
  if(mode==='update'&&row.taskId){if(!idMatch)throw Error('ไม่พบ Task ID นี้ในโครงการปัจจุบัน');item=idMatch}else if(tupleMatches.length>1)throw Error('มีหลายงานที่ข้อมูลซ้ำกัน ให้ใช้ Task ID');else if(tupleMatches.length===1){if(mode!=='update')throw Error('งานนี้มีอยู่แล้ว ให้ใช้โหมดอัปเดต');item=tupleMatches[0]}
  if(item){
   if(used.has(item.raw.id))throw Error('Task ID เดียวกันปรากฏหลายรายการ');used.add(item.raw.id);const core=drawingFieldsFor(item.raw),product=databaseProduct(item.raw),description=databaseDescription(item.raw),isActivity=databaseLevel(item.raw)===4;
   if(row.isActivity!==isActivity)throw Error('ระดับ Description / Activity ไม่ตรงกับ Task ID');
   if(key(business.slice(0,4))!==key([core.pjCode,core.projectWorks,core.drawingGroup,core.product]))throw Error('ข้อมูลโครงการหรือ Product ไม่ตรงกับ Task ID ให้แก้หัวข้อใน HTML หรือดาวน์โหลด CSV ล่าสุด');
   if(row.projectId&&row.projectId!==item.raw.groupId)throw Error('Project ID ไม่ตรง');if(row.productId&&row.productId!==product?.id)throw Error('Product ID ไม่ตรง งานอาจถูกย้ายหลังส่งออก');
   if(isActivity&&(business[4]!==norm(description?.name)||row.descriptionId&&row.descriptionId!==description?.id))throw Error('Description / Description ID ไม่ตรงกับหัวข้อแม่ของ Activity');
   const target=next.tasks.find(t=>t.id===item.raw.id),changes=[],summary=next.tasks.some(t=>t.parentId===target.id);const assign=(k,v)=>{if((target[k]??null)!==(v??null)){changes.push((CSV_LABELS[k]||k)+': '+csvDisplay(target[k])+' → '+csvDisplay(v));target[k]=v}};
   if(row.taskId)assign('name',isActivity?row.activity:row.name);
   for(const k of ['currentInfo','owner','unit','quantity','workStatus','action','approvedDate','remark']){if((values[k]===null||values[k]==='')&&!clearBlanks)continue;assign(k,values[k])}
   let planChanged=false,actualChanged=false;
   for(const k of ['start','end','actualStart','actualEnd']){if(!(k in values)||values[k]===null&&!clearBlanks)continue;const actual=k.startsWith('actual'),field=summary&&!actual?(k==='start'?'planStart':'planEnd'):k,before=changes.length;assign(field,values[k]);if(changes.length!==before){if(actual)actualChanged=true;else planChanged=true}}
   if(summary&&planChanged)target.dateMode='manual';if(actualChanged)target.actualDateMode='manual';validateDates(target);if(changes.length)changedCount++;preview.push({code:item.code,name:isActivity?description.name+' / '+target.name:target.name,action:changes.length?'อัปเดต '+changes.length+' ช่อง':'ไม่เปลี่ยน',changes});continue;
  }
  const [pjCode,projectWorks,drawingGroup,productName,descriptionName]=business;let group=null;
  if(row.projectId){group=next.groups.find(g=>g.id===row.projectId);if(!group||!isDatabaseGroup(group)||group.pjCode!==pjCode||group.projectWorks!==projectWorks)throw Error('Project ID ไม่ตรงกับ PJ / Project Works')}
  else{const matches=next.groups.filter(g=>isDatabaseGroup(g)&&g.pjCode===pjCode);if(matches.length>1)throw Error('PJ ซ้ำในระบบ');group=matches[0];if(group&&group.projectWorks!==projectWorks)throw Error('PJ เดิมมี Project Works ต่างกัน')}
  if(!group){group={id:uid('project'),name:pjCode,pjCode,projectWorks,databaseModel:DATABASE_MODEL,area:'',owner:'',note:''};next.groups.push(group)}
  let product=null;if(row.productId){product=next.tasks.find(t=>t.id===row.productId);if(!product||product.groupId!==group.id||product.parentId||product.nodeType!=='section'||product.product!==productName||product.drawingGroup!==drawingGroup)throw Error('Product ID ไม่ตรงกับ Group Drawing / Product')}
  else product=next.tasks.find(t=>t.groupId===group.id&&!t.parentId&&t.nodeType==='section'&&t.product===productName&&t.drawingGroup===drawingGroup);
  if(!product){product={id:uid('product'),name:productName,groupId:group.id,parentId:null,nodeType:'section',product:productName,drawingGroup,area:productName,owner:'',start:null,end:null,progress:null,dateMode:'auto',planStart:null,planEnd:null,category:'งานแบบและเอกสาร'};next.tasks.push(product)}
  let parent=product;
  if(row.isActivity){
   let description;if(row.descriptionId){description=next.tasks.find(t=>t.id===row.descriptionId);if(!description||description.parentId!==product.id||norm(description.name)!==descriptionName)throw Error('Description ID ไม่ตรงกับ Description / Product')}
   else{const matches=next.tasks.filter(t=>t.parentId===product.id&&norm(t.name)===descriptionName);if(matches.length>1)throw Error('Description ซ้ำ ให้ใช้ Description ID');description=matches[0]}
   if(!description){description={id:uid('description'),name:descriptionName,groupId:group.id,parentId:product.id,nodeType:'task',area:productName,owner:'',start:null,end:null,actualStart:null,actualEnd:null,progress:null,barColor:null,category:'งานแบบและเอกสาร'};next.tasks.push(description)}
   preserve(description);parent=description;
  }
  const name=row.isActivity?row.activity:descriptionName;if(next.tasks.some(t=>t.parentId===parent.id&&norm(t.name)===name))throw Error(row.isActivity?'มี Activity นี้อยู่ใน Description เดียวกันแล้ว':'มี Description นี้อยู่ใน Product เดียวกันแล้ว');
  const task={id:uid(row.isActivity?'activity':'work'),name,groupId:group.id,parentId:parent.id,nodeType:'task',area:productName,owner:values.owner||'',start:values.start,end:values.end,actualStart:values.actualStart??null,actualEnd:values.actualEnd??null,progress:null,category:'งานแบบและเอกสาร',barColor:null};
  for(const k of ['currentInfo','unit','quantity','workStatus','action','approvedDate','remark'])task[k]=values[k];task.actualDateMode=task.actualStart||task.actualEnd?'manual':'auto';validateDates(task);next.tasks.push(task);createdCount++;preview.push({code:row.transientCode?'ใหม่':row.code,name:row.isActivity?descriptionName+' / '+name:name,action:row.isActivity?'เพิ่ม LV4 · Activity':'เพิ่ม LV3 · Description',changes:business.filter(Boolean)});
 }catch(error){issues.push('WBS '+(row.transientCode?'ใหม่':row.code)+' · '+row.name+(row.activity?' / '+row.activity:'')+': '+error.message)}}
 return{next,preview,issues,warnings:[...new Set(warnings)],changedCount,createdCount,revision,mode,database:true};
}

function makeScheduleCSV(groupId='all'){
 if(!state.groups.some(isDatabaseGroup))return makeLegacyScheduleCSV(groupId);
 const escape=(value,c)=>{let s=String(value??'');if(/^[=+\-@']/.test(s)||[16,19,20,21,23].includes(c)&&/^\d[\d.]*$/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'},lines=[databaseHeaders()];
 for(const r of excelExportRecords(groupId))for(const actual of [false,true]){const t=r.view,c=r.core,description=databaseDescription(r.raw),activity=databaseActivityName(r.raw);lines.push([c.pjCode,c.projectWorks,c.drawingGroup,c.product,description?.name||t.name,t.currentInfo,t.owner==='—'?'':t.owner,t.unit,t.quantity,t.workStatus,t.action,actual?t.actualStart:t.start,actual?t.actualEnd:t.end,t.approvedDate,t.remark,null,r.code,actual?'Actual':'Plan',activity?'Activity':'Task',t.id,t.groupId,databaseProduct(r.raw)?.id||'',activity,activity?description.id:''])}
 return '\ufeff'+lines.map(r=>r.map(escape).join(',')).join('\r\n')+'\r\n';
}


function snapshot(){const copy=JSON.parse(JSON.stringify(state));copy.savedAt=new Date().toISOString();const doc=new DOMParser().parseFromString(initialHTML,'text/html');doc.getElementById('schedule-data').textContent=JSON.stringify(copy).replace(/</g,'\\u003c');doc.title=copy.project.name+' · Master Schedule · Rev04';return {html:'<!doctype html>\n'+doc.documentElement.outerHTML,data:copy}}
function filename(){return 'Master_Schedule_Rev04_'+new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z').replace('T','_')+'.html'}
async function permission(handle,ask){const options={mode:'readwrite'};if(await handle.queryPermission(options)==='granted')return true;return ask&&await handle.requestPermission(options)==='granted'}
async function saveFile(interactive=true){
 if(!isEditor){if(interactive)requireEditor();return}
 if(saving){if(interactive)toast('กำลังบันทึก กรุณารอสักครู่');return}clearTimeout(saveTimer);
 if(!window.showSaveFilePicker||!window.isSecureContext){if(interactive){downloadHTML();toast('เบราว์เซอร์นี้ใช้การดาวน์โหลดสำเนา เปิด Chrome หรือ Edge เพื่อบันทึกทับไฟล์')}return}
 saving=true;saveStatus();applyRole();
 try{
  if(!fileHandle){if(!interactive)return;fileHandle=await window.showSaveFilePicker({suggestedName:filename(),types:[{description:'Master Schedule HTML',accept:{'text/html':['.html']}}]});dirty=true;}
  if(!await permission(fileHandle,interactive)){ $('autosave').checked=false;throw new Error('ต้องอนุญาตให้บันทึกไฟล์ก่อน กรุณากดบันทึก HTML อีกครั้ง') }
  await checkHTMLSaveTarget(fileHandle);
  const version=revision,snap=snapshot(),stream=await fileHandle.createWritable();try{await stream.write(snap.html);await stream.close()}catch(err){try{await stream.abort()}catch(_){}throw err}
  htmlSaveExpectedData=JSON.stringify(snap.data);savedRevision=version;dirty=revision!==savedRevision;state.savedAt=snap.data.savedAt;draft();if(interactive)toast('บันทึกข้อมูลใน '+fileHandle.name+' แล้ว');
 }catch(err){if(err.name!=='AbortError'){ $('autosave').checked=false;toast('บันทึกไม่สำเร็จ: '+err.message) }}finally{saving=false;applyRole();saveStatus();if(dirty&&$('autosave').checked&&fileHandle)saveTimer=setTimeout(()=>saveFile(false),1500)}
}
function downloadHTML(){const snap=snapshot(),blob=new Blob([snap.html],{type:'text/html;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=filename();link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);toast('ส่งไฟล์สำเนาให้เบราว์เซอร์แล้ว ตรวจดูที่รายการดาวน์โหลด');}
async function connect(){if(!requireEditor()||saving)return;if(!window.showOpenFilePicker||!window.isSecureContext){toast('เบราว์เซอร์นี้เชื่อมไฟล์ไม่ได้ ใช้บันทึกสำเนา HTML ได้');return}try{const [handle]=await window.showOpenFilePicker({multiple:false,types:[{description:'Master Schedule HTML',accept:{'text/html':['.html']}}]}),file=await handle.getFile(),data=JSON.parse(htmlDataBlock(await file.text()));if(!data||data.app!==state.app||data.projectId!==state.projectId){toast('กรุณาเลือกไฟล์ Master Schedule ของโครงการนี้');return}if(!isEditor)return;if(!await permission(handle,true)){toast('ยังไม่ได้รับสิทธิ์บันทึกไฟล์');return}if(!isEditor)return;await checkHTMLSaveTarget(handle);fileHandle=handle;dirty=true;saveStatus();toast('เชื่อม '+handle.name+' แล้ว กดบันทึก HTML เพื่อเก็บข้อมูลปัจจุบัน')}catch(err){if(err.name!=='AbortError')toast('เชื่อมไฟล์ไม่ได้: '+err.message)}}
$('task-form').addEventListener('submit',e=>{e.preventDefault();if(!requireEditor())return;const values={};let savedPlanTask=null;try{validatePlanPaste();Object.assign(values,readDrawingFields('f'),readActualFields('f'))}catch(error){$('task-error').textContent=error.message;return}['name','area','owner','start','end','category','note'].forEach(k=>values[k]=$('f-'+k).value.trim());values.progress=$('f-progress').value.trim()===''?null:Number($('f-progress').value);values.barColor=normalizeBarColor(colorDrafts.task?.value);if(colorDrafts.task?.changed){values.planBarColor=null;values.actualBarColor=null}values.groupId=$('f-group').value;if(!state.groups.some(g=>g.id===values.groupId)){$('task-error').textContent='กรุณาเลือกหัวข้องานหลัก';return}values.parentId=$('f-parent').value||null;const descendants=editingId?descendantIds(editingId):new Set();if(values.parentId&&(values.parentId===editingId||descendants.has(values.parentId)||!state.tasks.some(t=>t.id===values.parentId&&t.groupId===values.groupId))){$('task-error').textContent='เลือกหัวข้อแม่ไม่ได้ งานไม่สามารถอยู่ใต้ตัวเองหรืองานย่อยของตัวเอง';return}try{prepareDatabaseTaskValues(values);const current=state.tasks.find(t=>t.id===editingId);if(current&&taskProgressModeSupported(current)){values.progressMode=$('f-progress-mode').value==='manual'?'manual':'auto';if(values.progressMode==='auto')values.progress=summarizeTask({...current,progressMode:'auto'}).progress}if(pendingPlanPaste)values.progress=$('f-progress').value.trim()===''?null:Number($('f-progress').value)}catch(error){$('task-error').textContent=error.message;return}if(!values.name||!values.area){$('task-error').textContent='กรุณากรอกชื่อรายการและพื้นที่';return}if(!pendingPlanPaste&&values.progressMode!=='manual'&&editingId&&(taskChildren(editingId).length||state.tasks.find(t=>t.id===editingId).nodeType==='section')){const summary=summarizeTask(state.tasks.find(t=>t.id===editingId));values.progress=summary.progress}values.start=values.start||null;values.end=values.end||null;if((values.start&&!Number.isFinite(dateNumber(values.start)))||(values.end&&!Number.isFinite(dateNumber(values.end)))||(values.start&&values.end&&values.end<values.start)){$('task-error').textContent='วันที่ไม่ถูกต้อง หรือวันจบอยู่ก่อนวันเริ่ม';return}values.start=nextWorkingDay(values.start);values.end=nextWorkingDay(values.end);if(dateNumber(values.end)-dateNumber(values.start)>DAY*366*10){$('task-error').textContent='ระยะเวลารายการงานต้องไม่เกิน 10 ปี';return}if(values.progress!==null&&(!Number.isInteger(values.progress)||values.progress<0||values.progress>100)){$('task-error').textContent='ผลงานต้องเป็นจำนวนเต็มระหว่าง 0–100';return}if(taskFileDraft&&taskFileDraft.address!==$('task-file-address').value.trim()){taskFileDraft.address=$('task-file-address').value.trim();taskFileDirty=true}if(taskFileDirty)values.fileCatalog=cleanFileCatalog(taskFileDraft);if(!editingId||state.tasks.find(t=>t.id===editingId)?.parentId!==values.parentId)preserveDescriptionDates(state.tasks.find(t=>t.id===values.parentId));if(editingId){const current=state.tasks.find(t=>t.id===editingId),summary=Boolean(taskChildren(editingId).length||current.nodeType==='section');if(summary){const changedDates=values.start!==(datePlanDraft?.start||null)||values.end!==(datePlanDraft?.end||null),manual=datePlanDraft?.mode==='manual'||changedDates;values.dateMode=manual?'manual':'auto';values.planStart=manual?values.start:null;values.planEnd=manual?values.end:null}else if(current.dateMode){values.dateMode='auto';values.planStart=null;values.planEnd=null}Object.assign(current,values);savedPlanTask=current;commitTaskFileHandle(current.id);for(const task of state.tasks)if(descendants.has(task.id)){task.groupId=values.groupId;if(isDatabaseGroup(state.groups.find(g=>g.id===values.groupId)))task.area=values.area}}else{const created={id:'t'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),...values};state.tasks.push(created);savedPlanTask=created;commitTaskFileHandle(created.id)}commitPlanPaste(savedPlanTask);$('task-dialog').close();changed()});
$('delete').onclick=()=>openDeleteDialog('task',editingId);
$('tasks').addEventListener('toggle',e=>{const details=e.target;if(details.tagName!=='DETAILS'||!details.classList.contains('task-files-disclosure'))return;syncTaskFilesDisclosure(details)},true);
$('tasks').onclick=e=>{const copyRoot=e.target.closest('[data-quick-copy-root]');if(copyRoot){copyTaskPlanFromRowId(copyRoot.dataset.quickCopyRoot,false);return}const copyTree=e.target.closest('[data-quick-copy-subtree]');if(copyTree){copyTaskPlanFromRowId(copyTree.dataset.quickCopySubtree,true);return}const paste=e.target.closest('[data-quick-paste]');if(paste){quickPasteTaskPlan(paste.dataset.quickPaste);return}const lock=e.target.closest('[data-quick-lock]');if(lock){toggleTreeLock(lock.dataset.quickLockKind,lock.dataset.quickLock);return}const quick=e.target.closest('[data-quick-follow]');if(quick){openQuickFollow(quick.dataset.quickFollow);return}const order=e.target.closest('[data-reorder-id]');if(order){pickOrderNode(order.dataset.reorderKind,order.dataset.reorderId);return}const files=e.target.closest('[data-task-files]');if(files){openTaskFileList(files.dataset.taskFiles,files.dataset.selectedOnly==='true');return}const toggle=e.target.closest('[data-toggle-node]');if(toggle){const target=toggle.closest('tr'),record=target?.dataset.group?state.groups.find(g=>g.id===target.dataset.group):state.tasks.find(t=>t.id===target?.dataset.task);if(record?.treeLocked){toast('รายการนี้ถูกล็อก จึงไม่เปิดรายการย่อย');return}activeTreeLevel=null;const key=toggle.dataset.toggleNode;if(collapsedGroups.has(key))collapsedGroups.delete(key);else collapsedGroups.add(key);render();const replacement=document.querySelector('[data-toggle-node="'+CSS.escape(key)+'"]');if(replacement)replacement.focus({preventScroll:true});return}const nested=e.target.closest('[data-add-task-child]');if(nested){openTask(null,null,nested.dataset.addTaskChild);return}const add=e.target.closest('[data-add-child]');if(add){openTask(null,add.dataset.addChild);return}const group=e.target.closest('[data-edit-group]');if(group){openGroup(group.dataset.editGroup);return}const button=e.target.closest('[data-edit]');if(button)openTask(button.dataset.edit)};
$('tasks').addEventListener('keydown',e=>{if(!['Enter',' '].includes(e.key))return;const target=e.target.closest('[data-reorder-id]');if(target){e.preventDefault();pickOrderNode(target.dataset.reorderKind,target.dataset.reorderId)}});
$('cancel-reorder').onclick=cancelOrderMove;
$('order-dialog').addEventListener('close',cancelOrderMove);
$('order-dialog').addEventListener('cancel',e=>{e.preventDefault();cancelOrderMove()});
$('order-form').addEventListener('submit',e=>{e.preventDefault();if(!requireEditor())return;const source=orderSelection,target=orderTarget;if(!source||!target||source.kind!==target.kind||!orderCompatible(source.kind,orderRecord(source.kind,source.id),orderRecord(target.kind,target.id))){$('order-error').textContent='ตำแหน่งงานเปลี่ยนไป กรุณายกเลิกแล้วเลือกใหม่';return}if($('order-before').checked===$('order-after').checked){$('order-error').textContent='กรุณาเลือกวางก่อนหรือหลัง';return}placeOrder(source.kind,source.id,target.id,$('order-after').checked?'after':'before')});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&orderSelection&&!e.defaultPrevented){e.preventDefault();cancelOrderMove()}});
$('add').onclick=()=>openTask();$('add-group').onclick=()=>openGroup();

$('f-db-level').onchange=()=>{if(!isEditor)return;if(!editingId&&['work','activity'].includes($('f-db-level').value))$('f-name').value='';configureDatabaseTaskForm()};
for(const key of ['product','drawingGroup'])$('f-'+key).addEventListener('input',()=>{if(isDatabaseGroup(state.groups.find(g=>g.id===$('f-group').value)))configureDatabaseTaskForm()});
$('f-group').addEventListener('change',()=>configureDatabaseTaskForm());
$('g-pjCode').addEventListener('input',()=>{const raw=state.groups.find(g=>g.id===editingGroupId);if(!raw||isDatabaseGroup(raw)){$('g-name').value=$('g-pjCode').value;updateGroupOutline()}});
$('f-group').onchange=()=>{if(!isEditor)return;const group=state.groups.find(g=>g.id===$('f-group').value);fillParentChoices($('f-group').value);if(!editingId&&group){$('f-area').value=group.area||'ทั้งหมด';$('f-owner').value=group.owner||''}updateTaskSummaryNote()};
$('f-parent').onchange=()=>{if(!isEditor)return;const parent=state.tasks.find(t=>t.id===$('f-parent').value);if(!editingId&&parent){$('f-area').value=parent.area;$('f-owner').value=parent.owner||'';$('f-category').value=parent.category||'งานติดตั้ง'}updateTaskSummaryNote();syncParentTrigger()};
$('group-form').onsubmit=e=>{e.preventDefault();if(!requireEditor())return;const values={};['name','area','owner','note'].forEach(k=>values[k]=$('g-'+k).value.trim());values.barColor=normalizeBarColor(colorDrafts.group?.value);if(colorDrafts.group?.changed){values.planBarColor=null;values.actualBarColor=null}try{values.progressMode=$('g-progress-mode').value==='manual'?'manual':'auto';const progress=$('g-progress').value.trim();values.progress=progress===''?null:Number(progress);if(values.progress!==null&&(!Number.isInteger(values.progress)||values.progress<0||values.progress>100))throw Error('ผลงานต้องเป็นจำนวนเต็มระหว่าง 0–100');Object.assign(values,readDrawingFields('g'),readActualFields('g'));const dates=datePairInput('g','start','end','Plan'),draft=rev02Drafts.gPlan,manual=draft?.mode==='manual'||dates.start!==(draft?.start||null)||dates.end!==(draft?.end||null);Object.assign(values,{dateMode:manual?'manual':'auto',planStart:manual?dates.start:null,planEnd:manual?dates.end:null})}catch(error){$('group-error').textContent=error.message;return}try{prepareDatabaseGroupValues(values)}catch(error){$('group-error').textContent=error.message;return}if(!values.name){$('group-error').textContent='กรุณากรอกหัวข้องานหลัก';return}try{const saved=saveGroupPlacement(editingGroupId,values,$('g-parent-target').value);if(!saved)return;if(isDatabaseGroup(saved.record)&&saved.record.id===state.primaryProjectId)state.project.name=saved.record.projectWorks;$('group-dialog').close();changed();if(saved.kind==='task')toast('ย้ายหัวข้อพร้อมงานลูกแล้ว · WBS '+(taskPaths().get(saved.record.id)||''))}catch(error){$('group-error').textContent=error.message}};
$('delete-group').onclick=()=>openDeleteDialog('group',editingGroupId);
for(let level=1;level<=4;level++)$('tree-level-'+level).onclick=()=>showTreeLevel(level);
$('show-followed-only').onclick=()=>{followedOnly=!followedOnly;activeTreeLevel=null;collapsedGroups.clear();render()};
$('expand-groups').onclick=()=>{activeTreeLevel=null;collapsedGroups.clear();render()};$('collapse-groups').onclick=()=>showTreeLevel(1);
document.querySelectorAll('[data-close]').forEach(button=>button.onclick=()=>$(button.dataset.close).close());
$('project-edit').onclick=()=>{if(!requireEditor())return;const p=state.project;$('p-name').value=p.name;$('p-desc').value=p.description;$('p-report').value=p.reportDate;$('p-handover').value=p.handover||'';$('project-dialog').showModal()};
$('project-form').onsubmit=e=>{e.preventDefault();if(!requireEditor())return;if(!$('p-name').value.trim())return;state.project={...state.project,name:$('p-name').value.trim(),description:$('p-desc').value.trim(),reportDate:$('p-report').value,handover:nextWorkingDay($('p-handover').value)||null};const primary=state.groups.find(g=>g.id===state.primaryProjectId);if(isDatabaseGroup(primary))primary.projectWorks=state.project.name;$('project-dialog').close();changed()};
['f-start','f-end','f-actualStart','f-actualEnd','g-start','g-end','g-actualStart','g-actualEnd','p-handover'].forEach(id=>$(id).addEventListener('change',()=>normalizeDateInput(id)));
['f-start','f-end'].forEach(id=>$(id).addEventListener('input',()=>{markManualDates();updateDurationPreview()}));
$('use-child-dates').onclick=()=>{useChildDates();refreshRev03Dates('f')};
$('show-drawing-details').onchange=render;
$('toggle-drawing-core').onclick=()=>{drawingCoreHidden=!drawingCoreHidden;render()};
for(const prefix of ['f','g']){
 $(prefix+'-use-actual-children').onclick=()=>useActualChildren(prefix);
 for(const key of ['actualStart','actualEnd'])$(prefix+'-'+key).addEventListener('input',()=>{if(!isEditor)return;if(rev02Drafts[prefix+'Actual'])rev02Drafts[prefix+'Actual'].mode='manual';refreshRev03Dates(prefix)});
 for(const key of ['start','end','actualStart','actualEnd'])$(prefix+'-'+key).addEventListener('change',()=>refreshRev03Dates(prefix));
}
$('g-use-plan-children').onclick=useGroupPlanChildren;
for(const key of ['start','end'])$('g-'+key).addEventListener('input',()=>{if(!isEditor)return;if(rev02Drafts.gPlan)rev02Drafts.gPlan.mode='manual';refreshRev03Dates('g')});
['search','area-filter','status-filter'].forEach(id=>$(id).addEventListener(id==='search'?'input':'change',render));
$('save').onclick=()=>saveFile(true);$('download').onclick=downloadHTML;$('connect').onclick=connect;$('print').onclick=()=>window.print();
$('autosave').onchange=()=>{if(!isEditor){$('autosave').checked=false;requireEditor();return}if($('autosave').checked&&!fileHandle){$('autosave').checked=false;toast('กดบันทึก HTML หรือเชื่อมไฟล์เดิมก่อนเปิด Auto-save');return}clearTimeout(saveTimer);if($('autosave').checked&&dirty)saveTimer=setTimeout(()=>saveFile(false),1500)};
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
let recoverable=null;try{const raw=localStorage.getItem(draftKey);if(raw){const data=JSON.parse(raw);if(data.app===state.app&&data.projectId===state.projectId&&data.updatedAt>state.updatedAt){recoverable=data;$('restore').hidden=false}}}catch(e){$('draft-status').textContent='ฉบับร่างในเบราว์เซอร์: ไม่พร้อมใช้งาน'}
$('restore-draft').onclick=()=>{if(!requireEditor())return;if(recoverable){state=ensureGroups(recoverable);cancelOrderMove();loadSavedFileCatalog();activeTreeLevel=null;collapsedGroups.clear();revision++;dirty=true;render();saveStatus();$('restore').hidden=true;toast('กู้คืนฉบับร่างแล้ว กรุณาบันทึก HTML เพื่อเก็บลงไฟล์')}};
$('discard-draft').onclick=()=>{if(!requireEditor())return;$('restore').hidden=true;recoverable=null;draft()};
$('unlock-editor').onclick=()=>{$('unlock-password').value='';$('unlock-error').textContent='';$('unlock-dialog').showModal();$('unlock-password').focus()};
$('unlock-password').addEventListener('input',event=>{$('unlock-error').textContent='';if(!event.isComposing&&$('unlock-dialog').open&&$('unlock-password').value==='123123')$('unlock-form').requestSubmit()});
$('unlock-form').onsubmit=e=>{e.preventDefault();if($('unlock-password').value!=='123123'){$('unlock-error').textContent='รหัสไม่ถูกต้อง กรุณาลองอีกครั้ง';$('unlock-password').value='';$('unlock-password').focus();return}isEditor=true;$('unlock-password').value='';$('unlock-error').textContent='';$('unlock-dialog').close();applyRole();toast('ปลดล็อก Editor แล้ว สามารถแก้ไขแผนงานได้')};
$('unlock-dialog').addEventListener('close',()=>{$('unlock-password').value='';$('unlock-error').textContent=''});
$('lock-viewer').onclick=lockViewer;
['task','group'].forEach(prefix=>{$(prefix+'-bar-color').addEventListener('input',()=>pickBarColor(prefix,$(prefix+'-bar-color').value));$(prefix+'-color-reset').onclick=()=>resetBarColor(prefix);$(prefix+'-color-presets').onclick=e=>{const preset=e.target.closest('[data-bar-color]');if(preset)pickBarColor(prefix,preset.dataset.barColor)}});

let pendingDeletion=null;
function outlinePath(groupId,taskId=null){const group=state.groups.find(g=>g.id===groupId);if(!group)return[];const result=[{id:group.id,code:String(state.groups.indexOf(group)+1),name:group.name}],paths=taskPaths(),seen=new Set(),branch=[];let task=taskId?state.tasks.find(t=>t.id===taskId):null;while(task&&!seen.has(task.id)){seen.add(task.id);branch.unshift({id:task.id,code:paths.get(task.id)||'…',name:task.name});task=task.parentId?state.tasks.find(t=>t.id===task.parentId):null}return result.concat(branch)}
function outlineMarkup(nodes){return nodes.map((node,i)=>'<div class="outline-row'+(i===nodes.length-1?' is-target':'')+'" role="listitem" style="--tree-depth:'+i+'">'+treeGuides(i,Array.from({length:Math.max(0,i-1)},()=>false),true,i<nodes.length-1,21)+'<span class="outline-code">'+escapeHTML(node.code)+'</span><span class="outline-label">'+escapeHTML(node.name)+'</span></div>').join('')}
function updateTaskOutline(){const groupId=$('f-group').value,parentId=$('f-parent').value||null,nodes=outlinePath(groupId,parentId),current=editingId?state.tasks.find(t=>t.id===editingId):null,unchanged=current&&current.groupId===groupId&&(current.parentId||null)===parentId;nodes.push({code:unchanged?(taskPaths().get(current.id)||'…'):'…',name:$('f-name').value.trim()||'งานย่อยใหม่'});$('task-outline').innerHTML=outlineMarkup(nodes)}
function updateGroupOutline(){
 const group=editingGroupId?state.groups.find(g=>g.id===editingGroupId):null;let target=null;try{target=groupParentDestination($('g-parent-target').value,editingGroupId)}catch(error){}
 let nodes=[];if(target){nodes=outlinePath(target.groupId,target.parentId);const index=state.groups.indexOf(target.group),removed=group&&state.groups.indexOf(group)<index?1:0;nodes=nodes.map(node=>({...node,code:[String(index+1-removed),...node.code.split('.').slice(1)].join('.')}));const siblings=state.tasks.filter(t=>t.groupId===target.groupId&&(t.parentId||null)===target.parentId).length;nodes.push({code:nodes.at(-1).code+'.'+(siblings+1),name:$('g-name').value.trim()||'หัวข้อใหม่'})}else nodes=[{code:String(group?state.groups.indexOf(group)+1:state.groups.length+1),name:$('g-name').value.trim()||'หัวข้องานหลักใหม่'}];$('group-outline').innerHTML=outlineMarkup(nodes);
}
function openDeleteDialog(kind,id){if(!requireEditor()||!id)return;const record=kind==='task'?state.tasks.find(t=>t.id===id):state.groups.find(g=>g.id===id);if(!record)return;const hasChildren=kind==='task'?taskChildren(id).length>0:state.tasks.some(t=>t.groupId===id);if(hasChildren){$(kind==='task'?'task-error':'group-error').textContent='ย้ายหรือลบงานย่อยก่อนลบหัวข้อนี้';return}closeParentPicker();pendingDeletion={kind,id};$('delete-title').textContent=kind==='task'?'ยืนยันลบงานย่อย':'ยืนยันลบหัวข้องานหลัก';$('delete-description').textContent='ตรวจชื่อและตำแหน่งรายการที่ต้องการลบ';$('delete-error').textContent='';$('delete-outline').innerHTML=outlineMarkup(outlinePath(kind==='task'?record.groupId:id,kind==='task'?id:null));$('delete-dialog').showModal()}
$('confirm-delete').onclick=()=>{if(!requireEditor()||!pendingDeletion)return;const {kind,id}=pendingDeletion,record=kind==='task'?state.tasks.find(t=>t.id===id):state.groups.find(g=>g.id===id);if(!record){$('delete-error').textContent='ไม่พบรายการนี้แล้ว กรุณาปิดหน้าต่างและตรวจรายการอีกครั้ง';return}if(kind==='task'?taskChildren(id).length>0:state.tasks.some(t=>t.groupId===id)){$('delete-error').textContent='หัวข้อนี้มีงานย่อย กรุณาย้ายหรือลบงานย่อยก่อน';return}if(kind==='task'){state.tasks=state.tasks.filter(t=>t.id!==id);collapsedGroups.delete('task:'+id)}else{state.groups=state.groups.filter(g=>g.id!==id);collapsedGroups.delete('group:'+id)}$('delete-dialog').close();$(kind==='task'?'task-dialog':'group-dialog').close();changed();toast('ลบรายการแล้ว')};
$('delete-dialog').addEventListener('close',()=>{pendingDeletion=null;$('delete-error').textContent=''});
$('f-name').addEventListener('input',updateTaskOutline);$('g-name').addEventListener('input',updateGroupOutline);
$('group-parent-trigger').onclick=()=>{$('group-parent-picker').hidden?openGroupParentPicker():closeGroupParentPicker(true)};
$('group-parent-search').addEventListener('input',renderGroupParentPicker);
$('group-parent-options').onclick=e=>{const button=e.target.closest('[data-group-parent]');if(button)chooseGroupParent(button.dataset.groupParent)};
$('group-parent-trigger').addEventListener('keydown',e=>{if(e.key==='ArrowDown'){e.preventDefault();openGroupParentPicker()}});
$('group-parent-picker').addEventListener('keydown',e=>{if(e.target===$('group-parent-search')&&!['ArrowDown','ArrowUp'].includes(e.key))return;const buttons=[...$('group-parent-options').querySelectorAll('[data-group-parent]')],index=buttons.indexOf(e.target.closest('[data-group-parent]'));let next=null;if(e.key==='ArrowDown')next=buttons[Math.min(buttons.length-1,index+1)];else if(e.key==='ArrowUp')next=buttons[Math.max(0,index-1)];else if(e.key==='Home')next=buttons[0];else if(e.key==='End')next=buttons.at(-1);if(next){e.preventDefault();next.focus()}});
$('group-dialog').addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('group-parent-picker').hidden){e.preventDefault();e.stopPropagation();closeGroupParentPicker(true)}});
$('group-dialog').addEventListener('close',()=>closeGroupParentPicker());
document.addEventListener('click',e=>{if(!$('group-parent-field').contains(e.target))closeGroupParentPicker()});
document.addEventListener('focusin',e=>{if(!$('group-parent-field').contains(e.target))closeGroupParentPicker()});

function syncParentTrigger(){const parent=state.tasks.find(t=>t.id===$('f-parent').value),group=state.groups.find(g=>g.id===$('f-group').value),paths=taskPaths(),label=parent?(paths.get(parent.id)||'')+' · '+parent.name:group?(state.groups.indexOf(group)+1)+' '+group.name+' · ใต้หมวดหลักโดยตรง':'ใต้หัวข้องานหลักโดยตรง';$('parent-trigger-label').textContent=label;$('parent-trigger').title=label}
function closeParentPicker(restoreFocus=false){$('parent-picker').hidden=true;$('parent-trigger').setAttribute('aria-expanded','false');if(restoreFocus)$('parent-trigger').focus({preventScroll:true})}
function renderParentPicker(){if(isDatabaseGroup(state.groups.find(g=>g.id===$('f-group').value))){renderDatabaseParentPicker();return}const group=state.groups.find(g=>g.id===$('f-group').value);if(!group){$('parent-options').innerHTML='';return}const paths=taskPaths(),excluded=editingId?descendantIds(editingId):new Set();if(editingId)excluded.add(editingId);const query=$('parent-search').value.toLowerCase().trim(),selected=$('f-parent').value,rootCode=String(state.groups.indexOf(group)+1),rootMatch=!query||group.name.toLowerCase().includes(query);
 function build(task,depth,inheritedMatch){const own=inheritedMatch||[task.name,paths.get(task.id)||''].some(s=>s.toLowerCase().includes(query)),children=taskChildren(task.id).filter(t=>!excluded.has(t.id)).map(t=>build(t,depth+1,own));return{task,depth,children,match:own||children.some(n=>n.match)}}
 const roots=state.tasks.filter(t=>t.groupId===group.id&&!t.parentId&&!excluded.has(t.id)).map(t=>build(t,1,rootMatch)),visibleRoots=roots.filter(n=>n.match);let options='<button type="button" class="parent-option" role="treeitem" aria-level="1" aria-selected="'+(!selected)+'" tabindex="-1" data-parent-pick="" style="--tree-depth:0">'+treeGuides(0,[],false,visibleRoots.length>0,21)+'<span class="picker-code">'+rootCode+'</span><span class="picker-name">'+escapeHTML(group.name)+' · ใต้หมวดหลักโดยตรง</span></button>';
 function append(node,ancestors,isLast){const children=node.children.filter(n=>n.match),code=paths.get(node.task.id)||'',title=code+' · '+node.task.name;options+='<button type="button" class="parent-option" role="treeitem" aria-level="'+(node.depth+1)+'" aria-selected="'+(selected===node.task.id)+'" '+(children.length?'aria-expanded="true" ':'')+'tabindex="-1" data-parent-pick="'+escapeHTML(node.task.id)+'" title="'+escapeHTML(title)+'" style="--tree-depth:'+node.depth+'">'+treeGuides(node.depth,ancestors,isLast,children.length>0,21)+'<span class="picker-code">'+escapeHTML(code)+'</span><span class="picker-name">'+escapeHTML(node.task.name)+'</span></button>';children.forEach((child,i)=>append(child,[...ancestors,!isLast],i===children.length-1))}
 visibleRoots.forEach((node,i)=>append(node,[],i===visibleRoots.length-1));if(query&&!visibleRoots.length&&!rootMatch)options+='<div class="parent-picker-empty">ไม่พบหัวข้อที่ตรงกับคำค้น</div>';$('parent-options').innerHTML=options;
}
function openParentPicker(){if(!requireEditor())return;$('parent-search').value='';renderParentPicker();$('parent-picker').hidden=false;$('parent-trigger').setAttribute('aria-expanded','true');$('parent-search').focus()}
function chooseParent(value){if(!requireEditor())return;const forbidden=editingId?descendantIds(editingId):new Set();if(editingId)forbidden.add(editingId);if(value&&(!state.tasks.some(t=>t.id===value&&t.groupId===$('f-group').value)||forbidden.has(value))){toast('ไม่สามารถเลือกหัวข้อนี้เป็นหัวข้อแม่ได้');return}$('f-parent').value=value;$('f-parent').onchange();configureDatabaseTaskForm();syncParentTrigger();closeParentPicker(true)}
$('parent-trigger').onclick=()=>{$('parent-picker').hidden?openParentPicker():closeParentPicker(true)};
$('parent-search').addEventListener('input',renderParentPicker);
$('parent-options').onclick=e=>{const button=e.target.closest('[data-parent-pick]');if(button)chooseParent(button.dataset.parentPick)};
$('parent-picker').addEventListener('keydown',e=>{if(e.target===$('parent-search')&&!['ArrowDown','ArrowUp'].includes(e.key))return;const buttons=[...$('parent-options').querySelectorAll('[data-parent-pick]')],target=e.target.closest('[data-parent-pick]'),index=buttons.indexOf(target);let next=null;if(e.key==='ArrowDown')next=buttons[Math.min(buttons.length-1,index+1)];else if(e.key==='ArrowUp')next=buttons[Math.max(0,index-1)];else if(e.key==='Home')next=buttons[0];else if(e.key==='End')next=buttons.at(-1);if(next){e.preventDefault();next.focus()}});
$('parent-trigger').addEventListener('keydown',e=>{if(e.key==='ArrowDown'){e.preventDefault();openParentPicker()}});
$('task-dialog').addEventListener('close',()=>closeParentPicker());
document.addEventListener('click',e=>{if(!$('parent-field').contains(e.target))closeParentPicker()});
document.addEventListener('focusin',e=>{if(!$('parent-field').contains(e.target))closeParentPicker()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('parent-picker').hidden){e.preventDefault();e.stopPropagation();closeParentPicker(true)}});


// FILE_CATALOG_START

const FILE_LIMIT=20000,FILE_PAGE_SIZE=100;
let localFileSession=null,localPathTimer=null,localPathController=null;
function localFileMode(){return typeof location!=='undefined'&&location.protocol==='http:'&&location.hostname==='127.0.0.1'&&location.port==='48731'}
async function localFileRequest(route,body,signal){
 if(!localFileMode())throw new Error('LOCAL_HELPER_REQUIRED');
 if(!localFileSession)localFileSession=fetch('/api/session',{cache:'no-store'}).then(async response=>{if(!response.ok)throw new Error('LOCAL_HELPER_OFFLINE');return (await response.json()).token}).catch(error=>{localFileSession=null;throw error});
 const token=await localFileSession,response=await fetch(route,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Schedule-Token':token},body:JSON.stringify(body),signal});
 const data=await response.json();if(!response.ok){if(data.error==='AUTH_REQUIRED')localFileSession=null;throw new Error(data.error||'LOCAL_REQUEST_FAILED')}return data;
}
function documentFileURL(root,path){
 if(typeof root!=='string'||typeof path!=='string'||!root.trim()||/^[\\/]|:/.test(path)||path.split(/[\\/]/).some(p=>!p||p==='.'||p==='..'))return null;
 let base=root.trim().replace(/^"|"$/g,'').replace(/\\/g,'/');
 if(/^file:/i.test(base)){try{const url=new URL(base);if(url.protocol!=='file:')return null;base=decodeURIComponent(url.pathname);if(url.hostname)base='//'+url.hostname+base;else base=base.replace(/^\/([a-z]:\/)/i,'$1')}catch{return null}}
 if(!/^[a-z]:\//i.test(base)&&!/^\/\/[^/]+\/[^/]+/.test(base))return null;
 const pieces=(base.replace(/\/+$/,'')+'/'+path.replace(/\\/g,'/')).split('/');return (base.startsWith('//')?'file:':'file:///')+pieces.map((p,i)=>/^[a-z]:$/i.test(p)?p:encodeURIComponent(p)).join('/');
}
function fileLinkMarkup(catalog,file){const href=documentFileURL(catalog?.address,file.path);return href?'<a class="document-file-link" href="'+escapeHTML(href)+'" data-file-root="'+escapeHTML(catalog.address)+'" data-file-path="'+escapeHTML(file.path)+'" target="_blank" rel="noopener" title="เปิด '+escapeHTML(file.path)+'">'+escapeHTML(file.name)+'</a>':escapeHTML(file.name)}
async function openDocumentLink(event){const link=event.target.closest('a[data-file-path]');if(!link||!localFileMode())return;event.preventDefault();if(link.dataset.opening==='true')return;link.dataset.opening='true';try{await localFileRequest('/api/open',{root:link.dataset.fileRoot,path:link.dataset.filePath})}catch(error){toast(error.message==='EXECUTABLE_NOT_ALLOWED'?'ไฟล์ชนิดนี้ไม่รองรับการเปิดจากตาราง':'เปิดไฟล์ไม่ได้ ตรวจสอบว่าไฟล์ยังอยู่และมีโปรแกรมสำหรับเปิดไฟล์นี้')}finally{link.dataset.opening='false'}}
async function readLocalFolder(){
 if(!localFileMode()||!canEditFileContext())return;const context=fileContext,path=$('file-address').value.trim();if(!path)return;
 localPathController?.abort();const controller=new AbortController();localPathController=controller;const token=++fileScanToken;setFileScanning(true);fileMessage('กำลังอ่านไฟล์จากที่อยู่ที่วาง…');
 try{const data=await localFileRequest('/api/list',{path},controller.signal);if(context!==fileContext||token!==fileScanToken||!canEditFileContext())return;if(data.truncated)data.warning='แสดงได้สูงสุด '+FILE_LIMIT+' ไฟล์ กรุณาเลือกโฟลเดอร์ย่อย';if(data.skipped)data.warning+=(data.warning?' · ':'')+'มีรายการที่อ่านไม่ได้หรือเป็นทางลัด '+data.skipped+' รายการ';acceptFileCatalog(data,null,true);$('file-address').value=data.address;}
 catch(error){if(error.name!=='AbortError'&&token===fileScanToken)fileMessage('อ่านโฟลเดอร์ไม่ได้ ตรวจสอบที่อยู่และการเข้าถึง · รายการเดิมยังอยู่')}
 finally{if(context===fileContext&&token===fileScanToken)setFileScanning(false)}
}
function scheduleLocalFolderRead(){if(!canEditFileContext())return;clearTimeout(localPathTimer);localPathController?.abort();fileScanToken++;setFileScanning(false);if(!localFileMode()){fileMessage('หากต้องการวางที่อยู่แล้วอ่านทันที ให้เปิดผ่าน Open_Master_Schedule.cmd · เปิด HTML โดยตรงยังใช้เลือกโฟลเดอร์แบบเดิมได้');return}localPathTimer=setTimeout(readLocalFolder,500)}
function applyFileDialogDraft(){if(!canEditFileContext()||!fileCatalog)return;if(fileCatalog.source!=='local'&&!localFileMode())fileCatalog.address=$('file-address').value.trim();taskFileDraft=cleanFileCatalog(fileCatalog);taskFileHandle=fileDirectoryHandle;taskFileDirty=true;$('task-file-address').value=taskFileDraft.address;renderTaskFiles()}

let fileCatalog=null,fileDirectoryHandle=null,fileScanToken=0,fileScanning=false,filePage=0,fileContext=null,fileInputContext=null,fileInputKeepSelection=false,fileFallbackKeepSelection=false;
let taskFileDraft=null,taskFileDirty=false,taskFileHandle=null;
const taskFileHandles=new Map();let fileFallbackNeeded=false;

function selectedCatalogFiles(catalog){return Array.isArray(catalog?.files)?catalog.files.filter(f=>f?.selected===true):[]}
function taskFilesBadge(task){
 const catalog=task.fileCatalog,count=Array.isArray(catalog?.files)?Math.min(catalog.files.length,FILE_LIMIT):0,selected=selectedCatalogFiles(catalog),open=expandedFileLists.has(task.id),id=escapeHTML(task.id);
 return '<details class="task-files-disclosure" data-files-task="'+id+'" '+(open?'open':'')+'><summary id="file-toggle-'+id+'" aria-controls="file-body-'+id+'" aria-expanded="'+open+'" title="ยุบหรือขยายไฟล์ประกอบงาน '+escapeHTML(task.name)+'"><span class="file-disclosure-arrow" aria-hidden="true"></span><span class="file-disclosure-label">ไฟล์ที่เลือก '+selected.length.toLocaleString('th-TH')+' / '+count.toLocaleString('th-TH')+'</span></summary></details>';
}
function taskFilesBody(task){
 const selected=selectedCatalogFiles(task.fileCatalog),id=escapeHTML(task.id);
 return '<div class="task-files-body" id="file-body-'+id+'" data-files-body="'+id+'" role="region" aria-labelledby="file-toggle-'+id+'"'+(expandedFileLists.has(task.id)?'':' hidden')+'>'+(selected.length?'<ul class="task-file-preview">'+selected.slice(0,5).map(f=>'<li title="'+escapeHTML(f.path)+'">'+fileLinkMarkup(task.fileCatalog,f)+(fileParent(f.path)?'<small>'+escapeHTML(fileParent(f.path))+'</small>':'')+'</li>').join('')+'</ul>':'<p class="task-files-empty">ยังไม่มีไฟล์ที่เลือก</p>')+'<button type="button" class="task-selected-more" data-task-files="'+id+'" data-selected-only="'+(selected.length>5)+'">'+(selected.length>5?'ดูที่เลือกทั้งหมด ('+selected.length.toLocaleString('th-TH')+')':'ดูรายการไฟล์ทั้งหมด')+'</button></div>';
}
function syncTaskFilesDisclosure(details){
 const id=details.dataset.filesTask;if(!state.tasks.some(t=>t.id===id))return;
 if(details.open)expandedFileLists.add(id);else expandedFileLists.delete(id);
 const body=details.parentElement?.nextElementSibling;
 if(body?.dataset.filesBody===id)body.hidden=!details.open;
 details.querySelector('summary')?.setAttribute('aria-expanded',String(details.open));
}

function initTaskFiles(task){taskFileDraft=cleanFileCatalog(task.fileCatalog);taskFileDirty=false;taskFileHandle=taskFileHandles.get(task.id)||null;$('task-file-address').value=taskFileDraft?.address||'';$('task-file-address').readOnly=localFileMode();renderTaskFiles()}
function renderTaskFiles(){const count=taskFileDraft?.files.length||0,selected=selectedCatalogFiles(taskFileDraft).length;$('task-file-summary').textContent=taskFileDraft?taskFileDraft.rootName:'ยังไม่ได้เลือกโฟลเดอร์';$('task-file-count').textContent='เลือก '+selected.toLocaleString('th-TH')+' / '+count.toLocaleString('th-TH')+' ไฟล์';$('task-file-view').textContent='เลือกไฟล์ / ดูรายการ ('+count.toLocaleString('th-TH')+')';$('task-file-clear').disabled=!taskFileDraft;$('task-file-legacy').hidden=!cleanFileCatalog(state.fileCatalog)}
function commitTaskFileHandle(id){if(!taskFileDirty)return;if(taskFileHandle&&taskFileDraft)taskFileHandles.set(id,taskFileHandle);else taskFileHandles.delete(id)}
function canEditFileContext(){return isEditor&&fileContext?.kind==='draft'&&$('task-dialog').open&&fileContext.taskId===editingId}
function resetFileFilters(){filePage=0;$('file-selected-only').checked=false;$('file-search').value='';$('file-sort').value='name';$('file-recursive').checked=true;fileFilterOptions()}
function showTaskFileDialog(context,catalog,handle,address,title,path){fileScanToken++;fileContext=context;fileCatalog=cleanFileCatalog(catalog);fileDirectoryHandle=handle;$('file-address').value=address||'';$('file-dialog-title').textContent=title;$('file-dialog-path').textContent=path;resetFileFilters();setFileScanning(false);renderFileCatalog();if(fileCatalog)fileCatalogNote(true);else fileMessage(context.kind==='draft'?'ยังไม่ได้เลือกโฟลเดอร์ · ใส่ที่อยู่เพื่ออ้างอิง แล้วกดเลือกโฟลเดอร์เพื่ออนุญาตให้อ่านไฟล์':'งานนี้ยังไม่ได้ผูกโฟลเดอร์ · เลือกโฟลเดอร์ได้ในหน้าแก้ไขงาน');$('file-dialog').showModal();$('file-path-help').textContent=localFileMode()?'วางที่อยู่แล้วรอสักครู่ รายการจะขึ้นเอง · ติ๊กแล้วปิดรายการได้เลย':'เปิดผ่าน Open_Master_Schedule.cmd เพื่อวางที่อยู่แล้วอ่านทันที';if(localFileMode()&&context.kind==='draft'){if(address&&!catalog)readLocalFolder();else $('file-address').focus()}}
function openTaskDraftFiles(choose=false){if(!requireEditor()||!$('task-dialog').open)return;const path=outlinePath($('f-group').value,$('f-parent').value||null).map(n=>n.code+' '+n.name).join(' / ');showTaskFileDialog({kind:'draft',taskId:editingId},taskFileDraft,taskFileHandle,$('task-file-address').value.trim(),'ไฟล์ประกอบงาน · '+($('f-name').value.trim()||'งานใหม่'),path);if(choose){if(localFileMode())$('file-address').focus();else chooseFileDirectory()}}
function openTaskFileList(id,selectedOnly=false){const task=state.tasks.find(t=>t.id===id);if(!task)return;showTaskFileDialog({kind:'view',taskId:id},task.fileCatalog,null,task.fileCatalog?.address||'','ไฟล์ประกอบงาน · '+task.name,outlinePath(task.groupId,id).map(n=>n.code+' '+n.name).join(' / '));$('file-selected-only').checked=selectedOnly;renderFileCatalog()}
function stopFileSession(){clearTimeout(localPathTimer);localPathController?.abort();localPathController=null;fileScanToken++;fileContext=null;fileInputContext=null;fileCatalog=null;fileDirectoryHandle=null;setFileScanning(false)}

function cleanFileCatalog(raw){
 if(!raw||!Array.isArray(raw.files))return null;
 const files=raw.files.slice(0,FILE_LIMIT).filter(f=>f&&typeof f.name==='string'&&typeof f.path==='string').map(f=>({name:f.name.slice(0,1000),path:f.path.slice(0,8000),size:Number.isFinite(f.size)&&f.size>=0?f.size:0,modified:Number.isFinite(f.modified)&&f.modified>=0?f.modified:0,selected:f.selected===true}));
 return {rootName:String(raw.rootName||'โฟลเดอร์').slice(0,1000),address:String(raw.address||'').slice(0,2000),source:raw.source==='local'?'local':'picker',scannedAt:typeof raw.scannedAt==='string'?raw.scannedAt:'',warning:String(raw.warning||'').slice(0,2000),files};
}
function fileExtension(name){const i=name.lastIndexOf('.');return i>0&&i<name.length-1?name.slice(i+1).toLowerCase():'__none__'}
function fileParent(path){const i=path.lastIndexOf('/');return i<0?'':path.slice(0,i)}
function fileSizeLabel(size){if(size<1024)return size+' B';const units=['KB','MB','GB','TB'];let n=size/1024,i=0;while(n>=1024&&i<units.length-1){n/=1024;i++}return n.toLocaleString('th-TH',{maximumFractionDigits:1})+' '+units[i]}
function fileDateLabel(value){return value>0&&Number.isFinite(new Date(value).getTime())?new Date(value).toLocaleString('th-TH-u-ca-gregory'): '—'}
function fileMessage(message){$('file-message').textContent=message}
function fileCatalogNote(saved=false){if(!fileCatalog)return;fileMessage((saved?'รายการของงาน: ':'อ่านรายการแล้ว: ')+fileCatalog.rootName+' · '+fileCatalog.files.length.toLocaleString('th-TH')+' ไฟล์ · '+(fileCatalog.scannedAt?new Date(fileCatalog.scannedAt).toLocaleString('th-TH-u-ca-gregory'):'ไม่ระบุเวลา')+(fileCatalog.warning?' · '+fileCatalog.warning:'')+' · รายการเป็นข้อมูล ณ เวลาที่อ่าน'+(canEditFileContext()?' · ติ๊กไฟล์แล้วปิดรายการ จากนั้นบันทึกงานเพื่อเก็บไว้':' · คลิกชื่อไฟล์เพื่อเปิด หรือเปิดหน้าแก้ไขเพื่ออ่านรายการใหม่'));}
function setFileScanning(value){fileScanning=Boolean(value);const edit=canEditFileContext();for(const id of ['file-choose','file-fallback','file-refresh','file-stop','file-remember','file-select-filtered','file-clear-filtered'])$(id).hidden=!edit||(id==='file-stop'&&!value)||(id==='file-fallback'&&!fileFallbackNeeded);$('file-choose').disabled=Boolean(value);$('file-fallback').disabled=Boolean(value);$('file-refresh').disabled=Boolean(value)||!fileCatalog;$('file-remember').hidden=true;$('file-remember').disabled=true;if(localFileMode()){$('file-choose').hidden=true;$('file-fallback').hidden=true;$('file-refresh').disabled=Boolean(value)||!$('file-address').value.trim()}$('file-address').readOnly=!edit;renderFileCatalog()}
function fileFilterOptions(){
 const extensions=new Set(),folders=new Set();
 for(const f of fileCatalog?.files||[]){extensions.add(fileExtension(f.name));let p=fileParent(f.path);while(p){folders.add(p);p=fileParent(p)}}
 $('file-extension').innerHTML='<option value="">ทุกชนิด</option>'+[...extensions].sort().map(e=>'<option value="'+escapeHTML(e)+'">'+(e==='__none__'?'ไม่มีนามสกุล':'.'+escapeHTML(e))+'</option>').join('');
 $('file-folder').innerHTML='<option value="">โฟลเดอร์หลัก</option>'+[...folders].sort((a,b)=>a.localeCompare(b,'th',{numeric:true})).map(p=>'<option value="'+escapeHTML(p)+'">'+escapeHTML(p)+'</option>').join('');
 $('file-extension').value='';$('file-folder').value='';filePage=0;
}
function filteredLocalFiles(){
 const words=$('file-search').value.trim().toLowerCase().split(/\s+/).filter(Boolean),ext=$('file-extension').value,folder=$('file-folder').value,recursive=$('file-recursive').checked;
 return (fileCatalog?.files||[]).filter(f=>{const parent=fileParent(f.path);return (!$('file-selected-only').checked||f.selected===true)&&(!ext||fileExtension(f.name)===ext)&&(recursive?(!folder||parent===folder||parent.startsWith(folder+'/')):parent===folder)&&words.every(w=>(f.name+' '+f.path).toLowerCase().includes(w))}).sort((a,b)=>($('file-sort').value==='modified'?b.modified-a.modified:$('file-sort').value==='size'?b.size-a.size:0)||a.path.localeCompare(b.path,'th',{numeric:true}));
}

function renderFileCatalog(){
 const files=filteredLocalFiles(),pages=Math.max(1,Math.ceil(files.length/FILE_PAGE_SIZE));filePage=Math.max(0,Math.min(filePage,pages-1));const page=files.slice(filePage*FILE_PAGE_SIZE,(filePage+1)*FILE_PAGE_SIZE),editable=canEditFileContext()&&!fileScanning;
 $('file-rows').innerHTML=page.map(f=>'<tr class="'+(f.selected?'file-is-selected':'')+'"><td class="file-check-cell"><input type="checkbox" data-file-selected="'+escapeHTML(f.path)+'" aria-label="แสดง '+escapeHTML(f.path)+' บนตารางหลัก" '+(f.selected?'checked ':'')+(!editable?'disabled ':'')+'></td><td>'+fileLinkMarkup(fileCatalog,f)+'</td><td>'+escapeHTML(fileParent(f.path)||'—')+'</td><td>'+escapeHTML(fileExtension(f.name)==='__none__'?'—':'.'+fileExtension(f.name))+'</td><td>'+fileSizeLabel(f.size)+'</td><td>'+escapeHTML(fileDateLabel(f.modified))+'</td></tr>').join('')||'<tr><td colspan="6" class="file-empty">'+(fileCatalog?'ไม่พบไฟล์ที่ตรงกับตัวกรอง':'เลือกโฟลเดอร์เพื่อแสดงรายการ')+'</td></tr>';
 $('file-count').textContent='แสดง '+files.length.toLocaleString('th-TH')+' / '+(fileCatalog?.files.length||0).toLocaleString('th-TH')+' ไฟล์';$('file-page').textContent='หน้า '+(filePage+1)+' / '+pages;$('file-prev').disabled=filePage===0;$('file-next').disabled=filePage>=pages-1;
 const selected=page.filter(f=>f.selected).length;$('file-select-page').checked=page.length>0&&selected===page.length;$('file-select-page').indeterminate=selected>0&&selected<page.length;$('file-select-page').disabled=!editable||!page.length;
 $('file-selection-count').textContent='เลือกขึ้นตารางหลัก '+selectedCatalogFiles(fileCatalog).length.toLocaleString('th-TH')+' ไฟล์';$('file-select-filtered').disabled=!editable||!files.length;$('file-clear-filtered').disabled=!editable||!files.some(f=>f.selected);
}
function setCatalogFileSelected(path,selected){if(!canEditFileContext()||fileScanning||typeof selected!=='boolean')return false;const file=fileCatalog?.files.find(f=>f.path===path);if(!file)return false;file.selected=selected;renderFileCatalog();const replacement=[...$('file-rows').querySelectorAll('[data-file-selected]')].find(el=>el.dataset.fileSelected===path);replacement?.focus({preventScroll:true});return true}
function selectCatalogScope(selected,scope='page'){if(!canEditFileContext()||fileScanning||typeof selected!=='boolean')return false;const filtered=filteredLocalFiles(),files=scope==='filtered'?filtered:filtered.slice(filePage*FILE_PAGE_SIZE,(filePage+1)*FILE_PAGE_SIZE);for(const file of files)file.selected=selected;renderFileCatalog();return true}

function loadSavedFileCatalog(){if($('file-dialog').open)$('file-dialog').close();stopFileSession();taskFileDraft=null;taskFileDirty=false;taskFileHandle=null;taskFileHandles.clear();}

function acceptFileCatalog(catalog,handle,keepSelection=false){
 const next=cleanFileCatalog(catalog),sameFolder=fileCatalog&&next&&fileCatalog.rootName===next.rootName&&((handle&&handle===fileDirectoryHandle)||fileCatalog.address===next.address);
 if(keepSelection&&sameFolder){const paths=new Set(selectedCatalogFiles(fileCatalog).map(f=>f.path));for(const file of next.files)file.selected=paths.has(file.path);const missing=paths.size-selectedCatalogFiles(next).length;if(missing>0)next.warning+=(next.warning?' · ':'')+'ไฟล์ที่เคยเลือกไม่พบ '+missing+' ไฟล์';}
 fileCatalog=next;fileDirectoryHandle=handle;$('file-search').value='';$('file-selected-only').checked=false;fileFilterOptions();renderFileCatalog();fileCatalogNote();
}

async function scanFileDirectory(handle,keepSelection=false){
 if(!canEditFileContext())return;const token=++fileScanToken,address=$('file-address').value.trim(),files=[],warnings=[];let reachedLimit=false,visited=0;setFileScanning(true);fileMessage('กำลังอ่านโฟลเดอร์ '+handle.name+'…');
 async function walk(directory,prefix){
  try{for await(const entry of directory.values()){
   if(token!==fileScanToken||!canEditFileContext()||reachedLimit)return;
   if(++visited%200===0){fileMessage('กำลังอ่าน '+handle.name+' · พบ '+files.length+' ไฟล์…');await new Promise(resolve=>setTimeout(resolve,0));if(token!==fileScanToken)return;}
   const path=prefix+entry.name;
   if(entry.kind==='directory')await walk(entry,path+'/');
   else if(entry.kind==='file'){
    if(files.length>=FILE_LIMIT){reachedLimit=true;return}
    try{const f=await entry.getFile();if(token!==fileScanToken)return;files.push({name:entry.name,path,size:f.size,modified:f.lastModified})}catch(e){if(warnings.length<5)warnings.push('อ่านไม่ได้: '+path)}
   }
  }}catch(e){if(prefix==='')throw e;if(warnings.length<5)warnings.push('อ่านโฟลเดอร์ไม่ได้: '+prefix)}
 }
 try{await walk(handle,'');if(token!==fileScanToken||!canEditFileContext())return;if(reachedLimit)warnings.push('แสดงได้สูงสุด '+FILE_LIMIT.toLocaleString('th-TH')+' ไฟล์ กรุณาเลือกโฟลเดอร์ที่เล็กลงเพื่ออ่านให้ครบ');acceptFileCatalog({rootName:handle.name,address,scannedAt:new Date().toISOString(),warning:warnings.join(' · '),files},handle,keepSelection)}
 catch(e){if(token===fileScanToken)fileMessage('อ่านโฟลเดอร์ไม่สำเร็จ กรุณาเลือกโฟลเดอร์อีกครั้ง · รายการเดิมยังอยู่')}
 finally{if(token===fileScanToken)setFileScanning(false)}
}
async function chooseFileDirectory(keepSelection=false){
 if(fileScanning||!canEditFileContext())return;const context=fileContext;
 if(!window.showDirectoryPicker){openFallbackDirectoryInput(keepSelection);return}
 try{const handle=await window.showDirectoryPicker({mode:'read'});if(context!==fileContext||!canEditFileContext())return;await scanFileDirectory(handle,keepSelection)}catch(e){if(context===fileContext&&canEditFileContext()&&e.name!=='AbortError'){fileFallbackNeeded=true;fileFallbackKeepSelection=keepSelection;setFileScanning(false);fileMessage('เปิดตัวเลือกโฟลเดอร์หลักไม่ได้ กด “เลือกโฟลเดอร์แบบสำรอง” เพื่ออ่านรายการ')}}
}
function importDirectoryFiles(list,keepSelection=false){
 if(fileScanning||!canEditFileContext()||!list?.length)return;
 const first=list[0].webkitRelativePath||list[0].name,rootName=first.includes('/')?first.split('/')[0]:'โฟลเดอร์ที่เลือก',files=Array.from(list).slice(0,FILE_LIMIT).map(f=>{const p=f.webkitRelativePath||f.name;return {name:f.name,path:p.includes('/')?p.slice(p.indexOf('/')+1):p,size:f.size,modified:f.lastModified}});
 acceptFileCatalog({rootName,address:$('file-address').value.trim(),scannedAt:new Date().toISOString(),warning:list.length>FILE_LIMIT?'แสดงได้สูงสุด '+FILE_LIMIT+' ไฟล์ กรุณาเลือกโฟลเดอร์ที่เล็กลงเพื่ออ่านให้ครบ':'',files},null,keepSelection);setFileScanning(false);
}
function rememberFileCatalog(){if(!requireEditor()||!canEditFileContext())return;$('file-dialog').close()}
$('file-choose').onclick=()=>chooseFileDirectory(false);
function openFallbackDirectoryInput(keepSelection=false){if(!canEditFileContext()||fileScanning)return;fileInputContext=fileContext;fileInputKeepSelection=keepSelection;$('file-directory-input').value='';$('file-directory-input').click()}
$('file-fallback').onclick=()=>openFallbackDirectoryInput(fileFallbackKeepSelection);
$('file-directory-input').onchange=e=>{if(fileInputContext===fileContext&&fileContext)importDirectoryFiles(e.target.files,fileInputKeepSelection);fileInputContext=null;e.target.value=''};
$('file-refresh').onclick=async()=>{if(fileScanning||!canEditFileContext())return;if(localFileMode()){await readLocalFolder();return}if(fileDirectoryHandle)await scanFileDirectory(fileDirectoryHandle,true);else await chooseFileDirectory(true)};
$('file-stop').onclick=()=>{if(!fileScanning)return;clearTimeout(localPathTimer);localPathController?.abort();fileScanToken++;setFileScanning(false);fileMessage('หยุดอ่านแล้ว · รายการเดิมยังอยู่')};
$('file-remember').onclick=rememberFileCatalog;
$('file-address').addEventListener('input',scheduleLocalFolderRead);
$('file-address').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(localPathTimer);readLocalFolder()}});
document.addEventListener('click',openDocumentLink);
$('file-rows').onchange=e=>{const input=e.target.closest('[data-file-selected]');if(input)setCatalogFileSelected(input.dataset.fileSelected,input.checked)};
$('file-select-page').onchange=e=>selectCatalogScope(e.target.checked,'page');
$('file-select-filtered').onclick=()=>selectCatalogScope(true,'filtered');
$('file-clear-filtered').onclick=()=>selectCatalogScope(false,'filtered');
for(const id of ['file-search','file-extension','file-folder','file-recursive','file-sort','file-selected-only'])$(id).addEventListener(id==='file-search'?'input':'change',()=>{filePage=0;renderFileCatalog()});
$('file-prev').onclick=()=>{filePage--;renderFileCatalog()};$('file-next').onclick=()=>{filePage++;renderFileCatalog()};

$('task-file-choose').onclick=()=>openTaskDraftFiles(true);
$('task-file-view').onclick=()=>openTaskDraftFiles();
$('task-file-clear').onclick=()=>{if(!requireEditor()||!$('task-dialog').open)return;taskFileDraft=null;taskFileHandle=null;taskFileDirty=true;$('task-file-address').value='';renderTaskFiles()};
$('task-file-legacy').onclick=()=>{if(!requireEditor()||!$('task-dialog').open)return;const catalog=cleanFileCatalog(state.fileCatalog);if(!catalog)return;taskFileDraft=catalog;taskFileHandle=null;taskFileDirty=true;$('task-file-address').value=catalog.address;renderTaskFiles()};
$('task-file-address').addEventListener('input',()=>{if(isEditor&&taskFileDraft)taskFileDirty=true});
$('file-dialog').addEventListener('close',()=>{applyFileDialogDraft();stopFileSession()});
$('task-dialog').addEventListener('close',()=>{if($('file-dialog').open)$('file-dialog').close();stopFileSession();taskFileDraft=null;taskFileHandle=null;taskFileDirty=false});
loadSavedFileCatalog();
// FILE_CATALOG_END

let tableExpanded=false;
function setTableExpanded(value){tableExpanded=Boolean(value);$('table-section').classList.toggle('table-expanded',tableExpanded);document.body.classList.toggle('table-expanded',tableExpanded);const button=$('table-fullsize');button.setAttribute('aria-expanded',String(tableExpanded));button.textContent=tableExpanded?'↙ กลับมุมมองปกติ':'⛶ ดูตารางเต็มจอ';button.title=tableExpanded?'กลับมุมมองปกติ':'ขยายตารางให้เต็มพื้นที่หน้าต่าง';document.querySelectorAll('.top, main > :not(#table-section)').forEach(el=>el.inert=tableExpanded&&el.tagName!=='DIALOG');if(!tableExpanded)button.focus({preventScroll:true})}
$('table-fullsize').onclick=()=>setTableExpanded(!tableExpanded);
// Inline editing uses the same state, draft, summary and save pipeline as forms.
const INLINE_FIELDS={currentInfo:['ข้อมูลปัจจุบัน','text'],owner:['ผู้รับผิดชอบ','text'],unit:['Unit','text'],quantity:['Quantity','number'],workStatus:['สถานะที่ระบุ','text'],action:['Action','text'],approvedDate:['วันที่อนุมัติ','date'],remark:['Remark','text'],progress:['ผลงาน (%)','number'],start:['Plan · วันเริ่ม','date'],end:['Plan · วันจบ','date'],actualStart:['Actual · วันเริ่ม','date'],actualEnd:['Actual · วันจบ','date']};
let inlineEditor=null;
function inlineRecord(kind,id){return(kind==='group'?state.groups:state.tasks).find(t=>t.id===id)}
function inlineSummary(kind,record){return kind==='group'||record.nodeType==='section'||taskChildren(record.id).length>0}
function inlineAttributes(kind,id,field){return ' data-inline-kind="'+kind+'" data-inline-id="'+escapeHTML(id)+'" data-inline-field="'+field+'" tabindex="-1" title="แตะเพื่อแก้ไข '+INLINE_FIELDS[field][0]+'"'}
function inlineRowMarkup(html,record,main){
 if(isCompletedTextRow(record))html=html.replace('class="','class="completed-text-row ');
 if(isOverdueTextRow(record))html=html.replace('class="','class="overdue-text-row ');
 const rowColor=normalizeBarColor(record.rowColor);
 if(rowColor)html=html.replace('<tr class="','<tr style="--row-custom-bg:'+rowColor+';--row-bg:'+rowColor+';--row-custom-ink:'+rowColorInk(rowColor)+'" class="row-custom-color ');

 const kind=main?'group':'task';
 for(const field of ['currentInfo','owner','unit','quantity','workStatus','action','approvedDate','remark','progress']){
  if(field==='progress'&&inlineSummary(kind,record)&&!manualHeadingProgress(record))continue;
  html=html.replace(new RegExp('<td class="([^"]*\\bcol-'+field+'\\b[^"]*)">'),(_,classes)=>'<td class="'+classes+' inline-cell"'+inlineAttributes(kind,record.id,field)+'>');
 }
 for(const [column,fields]of [['startDates',['start','actualStart']],['endDates',['end','actualEnd']]]){
  const pattern=new RegExp('(<td class="[^"]*col-'+column+'[^>]*>)([\\s\\S]*?)(</td>)');
  html=html.replace(pattern,(_,open,body,close)=>open+body.replace(/<div class="date-line date-line-(plan|actual)"/g,(_,type)=>'<div class="date-line date-line-'+type+' inline-cell"'+inlineAttributes(kind,record.id,fields[type==='plan'?0:1]))+close);
 }
 return html;
}
function refreshInlineRole(){document.querySelectorAll('[data-inline-field]').forEach(cell=>{cell.tabIndex=isEditor?0:-1;cell.setAttribute('role',isEditor?'button':'cell')})}
function cancelInlineEdit(restore=true){const active=inlineEditor;inlineEditor=null;if(active)active.cell.closest('.date-stack')?.classList.remove('inline-date-stack');if(active&&restore){active.cell.innerHTML=active.html;active.cell.classList.remove('inline-editing');active.cell.focus({preventScroll:true})}}
function inlineUpdate(kind,id,field,text){
 if(!isEditor)throw Error('กรุณาปลดล็อก Editor ก่อนแก้ไข');
 const record=inlineRecord(kind,id);if(!record||!INLINE_FIELDS[field])throw Error('ไม่พบช่องข้อมูล');
 const summary=inlineSummary(kind,record),view=kind==='group'?summarizeGroup(record):summarizeTask(record),next={};
 text=String(text).trim();
 if(field==='progress'){
  if(summary&&!manualHeadingProgress(record))throw Error('ผลงานหัวข้อแม่คำนวณจากงานย่อย');
  if(text!==''&&(!Number.isInteger(Number(text))||Number(text)<0||Number(text)>100))throw Error('ผลงานต้องเป็นจำนวนเต็มระหว่าง 0–100');
  next.progress=text===''?null:Number(text);
 }else if(field==='quantity'){
  if(text!==''&&(!Number.isFinite(Number(text))||Number(text)<0))throw Error('Quantity ต้องเป็นจำนวนตั้งแต่ 0 ขึ้นไป');
  next.quantity=text===''?null:Number(text);
 }else if(INLINE_FIELDS[field][1]==='date'){
  let value=text||null;if(!validRecordDate(value))throw Error('วันที่ไม่ถูกต้อง');
  if(field==='approvedDate')next[field]=value;
  else{
   value=nextWorkingDay(value);const actual=field.startsWith('actual'),first=actual?'actualStart':'start',last=actual?'actualEnd':'end';
   const start=field===first?value:view[first]||null,end=field===last?value:view[last]||null;
   if(start&&end&&end<start)throw Error('วันจบต้องไม่อยู่ก่อนวันเริ่ม');
   if(start&&end&&dateNumber(end)-dateNumber(start)>DAY*366*10)throw Error('ช่วงวันต้องไม่เกิน 10 ปี');
   if(summary&&!actual)Object.assign(next,{dateMode:'manual',planStart:start,planEnd:end});
   else if(summary&&actual)Object.assign(next,{actualDateMode:'manual',actualStart:start,actualEnd:end});
   else next[field]=value;
  }
 }else{
  if(text.length>(field==='owner'?80:2000))throw Error('ข้อความยาวเกินกำหนด');next[field]=text;
 }
 Object.assign(record,next);return next;
}
function commitInlineEdit(){
 const active=inlineEditor;if(!active)return true;
 try{inlineUpdate(active.kind,active.id,active.field,active.input.value)}catch(error){active.error.textContent=error.message;active.input.setAttribute('aria-invalid','true');active.input.focus();return false}
 cancelInlineEdit(false);changed();toast('บันทึกช่องข้อมูลแล้ว · กดบันทึก HTML เพื่อเก็บลงไฟล์');return true;
}
function openInlineEdit(cell){
 if(!isEditor)return;if(inlineEditor?.cell===cell)return;
 // Keep the current draft visible until saved or explicitly cancelled.
 if(inlineEditor){inlineEditor.error.textContent='บันทึกหรือยกเลิกช่องนี้ก่อนแก้ช่องอื่น';inlineEditor.input.focus();return}
 const {inlineKind:kind,inlineId:id,inlineField:field}=cell.dataset,record=inlineRecord(kind,id);if(!record||!INLINE_FIELDS[field])return;
 const view=kind==='group'?summarizeGroup(record):summarizeTask(record),[label,type]=INLINE_FIELDS[field],value=type==='date'?view[field]:record[field];
 const html=cell.innerHTML;cell.classList.add('inline-editing');cell.closest('.date-stack')?.classList.add('inline-date-stack');
 cell.innerHTML='<div class="inline-editor"><input aria-label="'+label+'" type="'+type+'" '+(field==='progress'?'min="0" max="100" step="1"':field==='quantity'?'min="0" step="any"':'')+'><div class="inline-editor-actions"><button type="button" data-inline-save aria-label="บันทึก '+label+'">✓</button><button type="button" data-inline-cancel aria-label="ยกเลิกแก้ไข">×</button></div><small class="inline-error" role="alert"></small></div>';
 const input=cell.querySelector('input');input.value=value??'';inlineEditor={cell,html,kind,id,field,input,initialValue:input.value,error:cell.querySelector('.inline-error')};input.focus({preventScroll:true});if(type==='text')input.select();
}
$('tasks').addEventListener('click',event=>{
 const cell=event.target.closest('[data-inline-field]');if(!cell)return;
 if(event.target.closest('[data-inline-save]')){commitInlineEdit();return}
 if(event.target.closest('[data-inline-cancel]')){cancelInlineEdit();return}
 openInlineEdit(cell);
});
$('tasks').addEventListener('keydown',event=>{
 if(inlineEditor&&inlineEditor.cell.contains(event.target)){
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();cancelInlineEdit()}
  else if(event.key==='Enter'&&event.target===inlineEditor.input){event.preventDefault();commitInlineEdit()}return;
 }
 if((event.key==='Enter'||event.key===' ')&&event.target.matches('[data-inline-field]')){event.preventDefault();openInlineEdit(event.target)}
});

// Import reads JSON only; source markup and JavaScript are never attached or executed.
const HTML_IMPORT_LIMIT=20*1024*1024,HTML_IMPORT_NODES=20000;
let htmlImportSource=null,htmlImportPlan=null,htmlImportGeneration=0,htmlImportPage=0;
let htmlSaveExpectedData=JSON.stringify(JSON.parse($('schedule-data').textContent));
function htmlDataBlock(text){
 const blocks=[];
 for(const match of text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
  const attrs={};for(const a of match[1].matchAll(/([^\s=<>"']+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))attrs[a[1].toLowerCase()]=a[2]??a[3]??a[4];
  if(attrs.id==='schedule-data'&&String(attrs.type).toLowerCase()==='application/json')blocks.push(match[2]);
 }
 if(blocks.length!==1)throw Error('ต้องมี schedule-data ชนิด application/json เพียงหนึ่งชุด');
 return blocks[0];
}
function htmlProgramSignature(text){
 const parts=[];for(const m of text.matchAll(/<(script|style)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi)){
  if(m[1].toLowerCase()==='script'&&/\bid\s*=\s*["']schedule-data["']/i.test(m[2]))continue;
  parts.push(m[1].toLowerCase()+m[3].replace(/\r\n/g,'\n'));
 }return parts.join('\n');
}
async function checkHTMLSaveTarget(handle){
 const file=await handle.getFile();if(!file.size)return;
 if(file.size>HTML_IMPORT_LIMIT)throw Error('ปลายทางมีขนาดเกินกำหนด กรุณา Export HTML เป็นไฟล์ใหม่');
 const text=await file.text();let target;try{target=JSON.parse(htmlDataBlock(text));if(target.app!==state.app||target.projectId!==state.projectId)throw Error()}catch{throw Error('ปลายทางไม่ใช่ Master Schedule ของชุดนี้ กรุณา Export HTML เป็นไฟล์ใหม่')}
 if(htmlProgramSignature(text)!==htmlProgramSignature(initialHTML))throw Error('ปลายทางใช้โปรแกรมคนละรุ่น หยุดการเซฟทับแล้ว: ให้ Export HTML แยกชื่อ แล้ว Import ข้อมูลเข้าไฟล์รุ่นล่าสุด');
 if(JSON.stringify(target)!==htmlSaveExpectedData)throw Error('ข้อมูลปลายทางเปลี่ยนจากตอนเปิดหน้า หยุดการเซฟทับแล้ว: ให้ Export HTML แยกชื่อ แล้ว Import เพื่อผสานข้อมูล');
}
function htmlJSONClone(value){return JSON.parse(JSON.stringify(value))}
function validateHTMLSchedule(data){
 const fail=message=>{throw Error(message)},object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 if(!object(data)||data.app!=='ppline-master-schedule-v1')fail('ไม่ใช่ข้อมูล Master Schedule ที่รองรับ');
 if(data.schemaVersion!==undefined&&(!Number.isInteger(data.schemaVersion)||data.schemaVersion<1||data.schemaVersion>3))fail('รุ่นโครงสร้างข้อมูลยังไม่รองรับ');
 // Refuse unsafe keys even in optional metadata before using object spreads.
 const stack=[data];while(stack.length){const value=stack.pop();if(!value||typeof value!=='object')continue;for(const key of Object.keys(value)){if(['__proto__','prototype','constructor','sessionToken','accessToken','helperToken','fileHandle','fileDirectoryHandle'].includes(key))fail('พบชื่อช่องข้อมูลที่ไม่อนุญาต');if(value[key]&&typeof value[key]==='object')stack.push(value[key])}}
 if(!object(data.project)||typeof data.project.name!=='string'||!data.project.name.trim())fail('ชื่อโครงการส่วนหัวไม่ครบ');
 const date=(v,label)=>{if(v!==undefined&&v!==null&&v!==''&&(typeof v!=='string'||!v||!validRecordDate(v)))fail(label+' วันที่ไม่ถูกต้อง')};
 date(data.project.reportDate,'วันรายงาน');if(!data.project.reportDate)fail('ต้องระบุวันรายงาน');date(data.project.handover,'วันส่งมอบ');
 if(data.project.completedTextRule!==undefined){const rule=data.project.completedTextRule;if(!object(rule)||typeof rule.enabled!=='boolean'||!normalizeBarColor(rule.color))fail('การตั้งค่าสีตัวอักษรงานครบ 100% ไม่ถูกต้อง')}
 if(data.project.overdueTextRule!==undefined){const rule=data.project.overdueTextRule;if(!object(rule)||typeof rule.enabled!=='boolean'||!normalizeBarColor(rule.color)||!['report','today'].includes(rule.reference))fail('การตั้งค่าสีตัวอักษรงานเลยกำหนดไม่ถูกต้อง')}
 for(const key of ['name','description'])if(data.project[key]!==undefined&&typeof data.project[key]!=='string')fail('ส่วนหัว '+key+' ต้องเป็นข้อความ');
 if(!Array.isArray(data.groups)||!Array.isArray(data.tasks)||!data.groups.length)fail('ไม่พบรายการหมวดหลัก/งาน');
 if(data.groups.length+data.tasks.length>HTML_IMPORT_NODES)fail('จำนวนหัวข้อและงานรวมต้องไม่เกิน 20,000 รายการ');
 const ids=new Set(),groups=new Map(),tasks=new Map();let files=0;
 const record=(r,label)=>{
  if(!object(r)||typeof r.id!=='string'||!r.id.trim()||r.id.length>200||ids.has(r.id))fail(label+' รหัสว่าง/ซ้ำ/ยาวเกินกำหนด');ids.add(r.id);
  if(typeof r.name!=='string'||!r.name.trim()||r.name.length>2000)fail(label+' ชื่อว่างหรือยาวเกินกำหนด');
  for(const key of ['area','owner','note','pjCode','projectWorks','drawingGroup','product','category','currentInfo','unit','workStatus','action','remark'])if(r[key]!==undefined&&typeof r[key]!=='string')fail(label+' '+key+' ต้องเป็นข้อความ');
  for(const key of ['start','end','planStart','planEnd','actualStart','actualEnd','approvedDate'])date(r[key],label+' '+key);
  for(const [start,end]of [['start','end'],['planStart','planEnd'],['actualStart','actualEnd']])if(r[start]&&r[end]&&(r[end]<r[start]||dateNumber(r[end])-dateNumber(r[start])>DAY*366*10))fail(label+' '+start+'/'+end+' ช่วงวันผิดหรือเกิน 10 ปี');
  if(r.progress!==undefined&&r.progress!==null&&(!Number.isInteger(r.progress)||r.progress<0||r.progress>100))fail(label+' ผลงานต้องเป็นจำนวนเต็ม 0–100 หรือ null');
  if(r.quantity!==undefined&&r.quantity!==null&&(typeof r.quantity!=='number'||!Number.isFinite(r.quantity)||r.quantity<0))fail(label+' Quantity ไม่ถูกต้อง');
  for(const colorKey of ['barColor','planBarColor','actualBarColor','rowColor'])if(r[colorKey]!==undefined&&r[colorKey]!==null&&(typeof r[colorKey]!=='string'||!/^#[0-9a-f]{6}$/i.test(r[colorKey])))fail(label+' สีไม่ถูกต้อง');
  for(const key of ['dateMode','actualDateMode','progressMode'])if(r[key]!==undefined&&!['auto','manual'].includes(r[key]))fail(label+' '+key+' ไม่ถูกต้อง');
  if(r.followMode!==undefined&&r.followMode!==null&&!['self','subtree','exclude'].includes(r.followMode))fail(label+' รูปแบบติดตามสถานการณ์ไม่ถูกต้อง');
  if(r.fileCatalog!==undefined&&r.fileCatalog!==null){
   const c=r.fileCatalog;if(!object(c)||!Array.isArray(c.files))fail(label+' รายการไฟล์ไม่ถูกต้อง');
   for(const key of ['rootName','address','scannedAt','warning'])if(c[key]!==undefined&&typeof c[key]!=='string')fail(label+' ข้อมูลโฟลเดอร์ไม่ถูกต้อง');
   if(c.source!==undefined&&!['local','picker'].includes(c.source))fail(label+' ที่มาของโฟลเดอร์ไม่ถูกต้อง');
   const paths=new Set();for(const f of c.files){files++;if(files>20000)fail('รายการไฟล์แนบรวมเกิน 20,000 ไฟล์');
    if(!object(f)||typeof f.name!=='string'||!f.name||typeof f.path!=='string'||!f.path||f.path.length>8000||/^(?:[\\/]|[a-z]:)/i.test(f.path)||/[\x00-\x1f]/.test(f.path)||f.path.split(/[\\/]/).some(p=>p==='..'||p==='.')||paths.has(f.path))fail(label+' ชื่อ/ที่อยู่ไฟล์ไม่ถูกต้องหรือซ้ำ');paths.add(f.path);
    if(f.selected!==undefined&&typeof f.selected!=='boolean')fail(label+' การเลือกไฟล์ต้องเป็น true/false');
    for(const key of ['size','modified'])if(f[key]!==undefined&&(typeof f[key]!=='number'||!Number.isFinite(f[key])||f[key]<0))fail(label+' '+key+' ของไฟล์ไม่ถูกต้อง');
   }
  }
 };
 data.groups.forEach((g,i)=>{record(g,'หมวด '+(i+1));if(g.databaseModel!==undefined&&g.databaseModel!=='project-product-work-v1')fail('รูปแบบหมวดหลักยังไม่รองรับ');if(g.databaseModel&&(!g.pjCode?.trim()||!g.projectWorks?.trim()))fail('หมวด '+g.id+' ต้องมี PJ และ Project Works');groups.set(g.id,g)});
 data.tasks.forEach((t,i)=>{record(t,'งาน '+(i+1));if(typeof t.groupId!=='string'||!groups.has(t.groupId))fail('งาน '+t.id+' ไม่พบหมวดหลัก');if(t.parentId!==null&&t.parentId!==undefined&&typeof t.parentId!=='string')fail('รหัสแม่ไม่ถูกต้อง: '+t.id);if(t.nodeType!==undefined&&!['task','section'].includes(t.nodeType))fail('ชนิดงานไม่ถูกต้อง: '+t.id);tasks.set(t.id,t)});
 // Iterative depth resolution catches cycles without recursion on untrusted trees.
 const depths=new Map();for(const t of data.tasks){let cursor=t;const chain=[],seen=new Set();while(cursor&&!depths.has(cursor.id)){
   if(seen.has(cursor.id))fail('หัวข้อวนกลับหาตัวเอง: '+t.id);seen.add(cursor.id);chain.push(cursor);
   if(!cursor.parentId){cursor=null;break}const parent=tasks.get(cursor.parentId);if(!parent||parent.groupId!==cursor.groupId)fail('ไม่พบหัวข้อแม่หรืออยู่คนละหมวด: '+cursor.id);cursor=parent;
  }let depth=cursor?depths.get(cursor.id):1;while(chain.length){if(++depth>128)fail('โครงสร้างลึกเกิน 128 ระดับ');depths.set(chain.pop().id,depth)}
 }
 for(const t of data.tasks)if(groups.get(t.groupId).databaseModel==='project-product-work-v1'){
  const level=depths.get(t.id);if(level>4||(level===2?t.nodeType!=='section':t.nodeType!=='task'))fail('โครงสร้าง LV2 Product / LV3 Description / LV4 Activity ไม่ถูกต้อง: '+t.id);
  if(level===2&&(!t.product?.trim()||!t.drawingGroup?.trim()))fail('หัวข้อ '+t.id+' ต้องมี Product และ Group Drawing');
 }
 if(data.primaryProjectId!==undefined&&data.primaryProjectId!==null&&!groups.has(data.primaryProjectId))fail('ไม่พบโครงการหลักที่อ้างอิง');
 return data;
}
function readHTMLSchedule(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>HTML_IMPORT_LIMIT)throw Error('HTML ต้องมีขนาดไม่เกิน 20 MB');
 let data;try{data=JSON.parse(htmlDataBlock(text))}catch(error){throw Error('อ่านข้อมูล HTML ไม่สำเร็จ: '+error.message)}return validateHTMLSchedule(data);
}
const HTML_ROOT_KEYS=['project','groups','tasks','primaryProjectId','schemaVersion'];
function buildHTMLImportPlan(source,mode='merge'){
 if(!['merge','replace'].includes(mode))throw Error('วิธีนำเข้าไม่ถูกต้อง');validateHTMLSchedule(source);
 const next=htmlJSONClone(state),incoming=htmlJSONClone(source),changes=[];
 for(const key of HTML_ROOT_KEYS)if(Object.hasOwn(incoming,key)){
  if(mode==='merge'&&(key==='groups'||key==='tasks')){
   const byId=new Map(incoming[key].map(r=>[r.id,r]));next[key]=next[key].map(r=>byId.has(r.id)?{...r,...byId.get(r.id)}:r);
   const existing=new Set(next[key].map(r=>r.id));next[key].push(...incoming[key].filter(r=>!existing.has(r.id)));
  }else if(key==='project'&&mode==='merge')next.project={...next.project,...incoming.project};else next[key]=incoming[key];
 }
 // Preserve this app's container identity and draft key; only business data crosses files.
 next.app=state.app;next.projectId=state.projectId;validateHTMLSchedule(next);
 for(const [key,label]of [['project','ส่วนหัว'],['primaryProjectId','โครงการหลัก'],['schemaVersion','รุ่นข้อมูล']])if(JSON.stringify(state[key])!==JSON.stringify(next[key]))changes.push({kind:'แก้ไข',label,before:state[key],after:next[key]});
 for(const key of ['groups','tasks']){
  const before=new Map(state[key].map(r=>[r.id,r])),after=new Map(next[key].map(r=>[r.id,r]));
  for(const r of next[key])if(!before.has(r.id))changes.push({kind:'เพิ่ม',label:r.name+' · '+r.id,before:null,after:r});else{
   const a=before.get(r.id),fields=Object.keys({...a,...r}).filter(k=>JSON.stringify(a[k])!==JSON.stringify(r[k]));
   if(fields.length)changes.push({kind:'แก้ไข',label:r.name+' · '+r.id,before:Object.fromEntries(fields.map(k=>[k,a[k]??null])),after:Object.fromEntries(fields.map(k=>[k,r[k]??null]))});
  }
  for(const r of state[key])if(!after.has(r.id))changes.push({kind:'ลบ',label:r.name+' · '+r.id,before:r,after:null});
  const commonBefore=state[key].filter(r=>after.has(r.id)).map(r=>r.id),commonAfter=next[key].filter(r=>before.has(r.id)).map(r=>r.id);
  if(JSON.stringify(commonBefore)!==JSON.stringify(commonAfter))changes.push({kind:'ลำดับ',label:key==='groups'?'ลำดับหมวดหลัก':'ลำดับงาน',before:commonBefore,after:commonAfter});
 }
 return {next,changes,mode,revision,source:htmlJSONClone(source)};
}
function clearHTMLImport(){htmlImportGeneration++;htmlImportSource=null;htmlImportPlan=null;htmlImportPage=0}
function htmlImportCanConfirm(){return isEditor&&!saving&&htmlImportPlan&&htmlImportPlan.revision===revision&&htmlImportPlan.changes.length>0&&(htmlImportPlan.mode!=='replace'||$('html-import-replace-ok').checked)}
function renderHTMLImportPage(){
 const plan=htmlImportPlan,rows=plan?.changes||[],pages=Math.max(1,Math.ceil(rows.length/30));htmlImportPage=Math.max(0,Math.min(htmlImportPage,pages-1));
 const value=v=>escapeHTML(JSON.stringify(v,null,2)??'ไม่มี');
 $('html-import-preview').innerHTML=rows.slice(htmlImportPage*30,(htmlImportPage+1)*30).map(r=>'<tr><td>'+escapeHTML(r.kind)+'</td><td>'+escapeHTML(r.label)+'</td><td><details><summary>ดูค่าก่อน → หลัง</summary><pre>'+value(r.before)+'\n→\n'+value(r.after)+'</pre></details></td></tr>').join('');
 $('html-import-page').textContent='หน้า '+(htmlImportPage+1)+' / '+pages+' · '+rows.length+' การเปลี่ยนแปลง';$('html-import-prev').disabled=htmlImportPage===0;$('html-import-next').disabled=htmlImportPage>=pages-1;$('html-import-confirm').disabled=!htmlImportCanConfirm();
}
function refreshHTMLImport(){
 htmlImportPlan=null;htmlImportPage=0;$('html-import-errors').textContent='';const replace=$('html-import-mode').value==='replace';$('html-import-replace-field').hidden=!replace;
 if(!htmlImportSource){$('html-import-summary').textContent='เลือกไฟล์ HTML ที่บันทึกข้อมูลไว้ โปรแกรมรุ่นปัจจุบันจะคงอยู่';renderHTMLImportPage();return}
 try{
  htmlImportPlan=buildHTMLImportPlan(htmlImportSource.data,$('html-import-mode').value);
  const p=htmlImportPlan,source=htmlImportSource.data,older=Number(source.updatedAt)<Number(state.updatedAt);
  $('html-import-summary').textContent=htmlImportSource.name+' · '+state.groups.length+'/'+state.tasks.length+' → '+p.next.groups.length+'/'+p.next.tasks.length+' หมวด/งาน · '+p.changes.length+' การเปลี่ยนแปลง'+(source.savedAt?' · ต้นทางบันทึก '+source.savedAt:'')+(older?' · ต้นทางเก่ากว่าข้อมูลปัจจุบัน โปรดตรวจค่าที่จะทับ':'')+(replace?' · แทนที่และใช้ลำดับจากไฟล์':' · ผสานตาม ID เก็บรายการ/ลำดับเดิม เพิ่มรายการใหม่ต่อท้าย; ค่าว่างที่มีในต้นทางจะทับค่าปัจจุบัน');
 }catch(error){$('html-import-errors').textContent=error.message}
 renderHTMLImportPage();
}
function openHTMLImport(){
 if(!requireEditor()||saving)return;clearHTMLImport();$('html-import-file').value='';$('html-import-mode').value='merge';$('html-import-replace-ok').checked=false;refreshHTMLImport();$('html-import-dialog').showModal();
}
async function readHTMLImportFile(file){
 if(!requireEditor())return;clearHTMLImport();const token=htmlImportGeneration;refreshHTMLImport();if(!file)return;$('html-import-summary').textContent='กำลังอ่าน '+file.name+'…';
 try{
  if(!/\.html?$/i.test(file.name))throw Error('กรุณาเลือกไฟล์ .html หรือ .htm');if(file.size>HTML_IMPORT_LIMIT)throw Error('HTML ต้องมีขนาดไม่เกิน 20 MB');
  const bytes=await file.arrayBuffer();if(token!==htmlImportGeneration||!isEditor)return;
  let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{throw Error('ไฟล์ HTML ต้องเป็น UTF-8')}
  const data=readHTMLSchedule(text);if(token!==htmlImportGeneration||!isEditor)return;htmlImportSource={name:file.name,data};$('html-import-replace-ok').checked=false;refreshHTMLImport();
 }catch(error){if(token!==htmlImportGeneration||!isEditor)return;htmlImportPlan=null;$('html-import-errors').textContent=error.message;renderHTMLImportPage()}
}
function confirmHTMLImport(){
 if(!requireEditor()||saving)return;const plan=htmlImportPlan;if(!plan)return;
 if(plan.revision!==revision){htmlImportPlan=null;$('html-import-errors').textContent='ข้อมูลเปลี่ยนหลังตรวจ กรุณากดตรวจข้อมูลอีกครั้ง';renderHTMLImportPage();return}
 if(!htmlImportCanConfirm())return;
 // Revalidate against live data, including cross-file ID collisions and parent moves.
 let checked;try{checked=buildHTMLImportPlan(plan.source,plan.mode)}catch(error){$('html-import-errors').textContent=error.message;return}
 clearTimeout(saveTimer);$('autosave').checked=false;fileHandle=null;clearCSVImport();cancelInlineEdit();cancelOrderMove();loadSavedFileCatalog();
 state=checked.next;arrangeTaskTree();activeTreeLevel=null;collapsedGroups.clear();expandedFileLists.clear();lastFilterKey=null;changed();$('html-import-dialog').close();toast('นำเข้าเฉพาะข้อมูลแล้ว โปรแกรมปัจจุบันยังอยู่ · กด Export HTML เพื่อเก็บไฟล์ใหม่');
}
$('import-html').onclick=openHTMLImport;
$('html-import-file').addEventListener('change',()=>readHTMLImportFile($('html-import-file').files?.[0]));
$('html-import-mode').addEventListener('change',()=>{$('html-import-replace-ok').checked=false;refreshHTMLImport()});
$('html-import-replace-ok').addEventListener('change',renderHTMLImportPage);
$('html-import-recheck').onclick=refreshHTMLImport;
$('html-import-confirm').onclick=confirmHTMLImport;
$('html-import-backup').onclick=downloadHTML;
$('html-import-prev').onclick=()=>{htmlImportPage--;renderHTMLImportPage()};$('html-import-next').onclick=()=>{htmlImportPage++;renderHTMLImportPage()};
$('html-import-dialog').addEventListener('close',clearHTMLImport);
$('html-import-dialog').addEventListener('cancel',clearHTMLImport);

// View settings only: selecting a calendar window never changes task dates.
let calendarRange=null;
function calendarWindow(autoMin,autoMax){
 const min=calendarRange?dateNumber(calendarRange.start):autoMin,max=calendarRange?dateNumber(calendarRange.end):autoMax;
 const weekday=new Date(min).getUTCDay(),start=min-((weekday+6)%7)*DAY;
 const numberOfWeeks=Math.max(calendarRange?1:4,Math.ceil((max-start+DAY)/(7*DAY)));
 return {min,max,start,numberOfWeeks,totalDays:numberOfWeeks*7};
}
function refreshCalendarRange(min,max,start,totalDays){
 $('calendar-from').value=calendarRange?.start||dateISO(min);$('calendar-to').value=calendarRange?.end||dateISO(max);
 const last=start+(totalDays-1)*DAY;
 $('calendar-range-note').classList.remove('is-error');$('calendar-range-note').textContent=(calendarRange?'ช่วงที่เลือก':'แสดงตามข้อมูลทั้งหมด')+' · ปฏิทิน '+dayFormat(dateISO(start),true)+' – '+dayFormat(dateISO(last),true)+' · จัดสัปดาห์จันทร์–อาทิตย์';
}
function applyCalendarRange(){
 const first=$('calendar-from').value,last=$('calendar-to').value;
 let error='';
 if(!first||!last||!validRecordDate(first)||!validRecordDate(last))error='กรุณาเลือกวันเริ่มและวันสิ้นสุดให้ครบ';
 else if(last<first)error='วันสิ้นสุดต้องไม่อยู่ก่อนวันเริ่ม';
 else if(dateNumber(last)-dateNumber(first)>DAY*366*10)error='เลือกช่วงวันที่ได้ไม่เกิน 10 ปี';
 if(error){$('calendar-range-note').classList.add('is-error');$('calendar-range-note').textContent=error;return false}
 calendarRange={start:first,end:last};render();return true;
}
function resetCalendarRange(){calendarRange=null;render()}
$('calendar-apply').onclick=applyCalendarRange;
$('calendar-auto').onclick=resetCalendarRange;
for(const id of ['calendar-from','calendar-to'])$(id).addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();applyCalendarRange()}});

function initCurrentSummaryDOM(){
 const tabs=document.querySelector('.ribbon-tabs'),summaryStack=$('summary-tab-stack'),summaryTab=$('ribbon-tab-summary'),formatTab=$('ribbon-tab-format');if(tabs?.insertBefore){tabs.insertBefore(summaryStack,formatTab);summaryTab.hidden=false}
 const ribbon=$('schedule-ribbon'),summaryPanel=$('ribbon-panel-summary');if(ribbon?.after)ribbon.after(summaryPanel);
 const owner=$('f-owner'),followField=$('f-follow-field'),ownerLabel=owner?.closest?.('label');if(ownerLabel?.after)ownerLabel.after(followField);
}
initCurrentSummaryDOM();

let currentSummaryView='projects',summaryProjectId=null,summaryWeekShowTree=false,summaryMenuOpen=false;
function ownFollowMode(record){return record&&['self','subtree'].includes(record.followMode)?record.followMode:''}
function followExcluded(record){return Boolean(record&&record.followMode==='exclude')}
function subtreeFollowAncestor(record){let parent=treeParent(record),seen=new Set(record?[record.id]:[]);while(parent&&!seen.has(parent.id)){seen.add(parent.id);if(ownFollowMode(parent)==='subtree')return parent;parent=treeParent(parent)}return null}
function followSource(record){
 if(!record||followExcluded(record))return null;if(ownFollowMode(record))return {record,mode:ownFollowMode(record),inherited:false};const parent=subtreeFollowAncestor(record);return parent?{record:parent,mode:'subtree',inherited:true}:null;
}
const isFollowed=record=>Boolean(followSource(record));
function clearFollowExclusions(id){const descendants=state.groups.some(g=>g.id===id)?new Set(state.tasks.filter(t=>t.groupId===id).map(t=>t.id)):descendantIds(id);for(const task of state.tasks)if(descendants.has(task.id)&&followExcluded(task))task.followMode=null}
const followStar=record=>isFollowed(record)?'<span class="follow-star" aria-label="ติดตามสถานการณ์" title="ติดตามสถานการณ์">★</span>':'';
let quickFollowId=null;
function renderQuickFollowButtons(){
 document.querySelectorAll('#tasks tr[data-task],#tasks tr[data-group]').forEach(row=>{
  const record=row.dataset.group?state.groups.find(g=>g.id===row.dataset.group):state.tasks.find(t=>t.id===row.dataset.task),level=treeLevel(record);if(!record||level<1||level>4)return;
  const caption=row.querySelector('.tasksub'),heading=row.querySelector('.db-title-line>.group-toggle,.db-title-line>.taskname,.db-title-line>.db-title-main');if(!caption||!heading||row.querySelector('[data-quick-follow]'))return;
  const addChild=row.querySelector('[data-add-task-child]');if(addChild&&level>=4)addChild.hidden=true;
  const titleMain=heading.classList.contains('db-title-main')?heading:document.createElement('div'),followButton=document.createElement('button'),lockButton=document.createElement('button'),source=followSource(record);if(titleMain!==heading){titleMain.className='db-title-main';heading.before(titleMain);titleMain.append(heading)}
  const excluded=followExcluded(record),inheritedParent=subtreeFollowAncestor(record),restoreInherited=excluded&&inheritedParent;followButton.type='button';followButton.className='quick-follow-button'+(source?' is-followed':'');followButton.dataset.quickFollow=record.id;followButton.setAttribute('data-editor-only','');followButton.setAttribute('aria-pressed',String(Boolean(source)));followButton.setAttribute('aria-label',((level===4&&source)?'ถอนดาวติดตามเฉพาะรายการนี้ ':restoreInherited?'คืนดาวติดตาม ':'เพิ่มดาวติดตาม ')+record.name);followButton.title=level===4&&source?'ถอนดาวเฉพาะ LV4 รายการนี้':restoreInherited?'กลับมาติดตามตามหัวข้อแม่':source?.inherited?'เลือกรูปแบบติดตามของรายการนี้ · ขณะนี้ติดตามจาก '+source.record.name:'ติดตามสถานการณ์โดยไม่ต้องเปิดหน้าแก้ไข';followButton.textContent=source?'★':'☆';titleMain.append(followButton);
  if(level<=3){lockButton.type='button';lockButton.className='quick-lock-button'+(record.treeLocked===true?' is-locked':'');lockButton.dataset.quickLock=record.id;lockButton.dataset.quickLockKind=row.dataset.group?'group':'task';lockButton.setAttribute('aria-pressed',String(record.treeLocked===true));lockButton.setAttribute('aria-label',(record.treeLocked===true?'ปลดล็อก ':'ล็อก ')+record.name);lockButton.title=record.treeLocked===true?'รายการย่อยถูกซ่อน · Editor กดเพื่อปลดล็อก':'ล็อกไม่ให้เปิดดูรายการย่อย';lockButton.textContent='';if(record.treeLocked!==true)lockButton.setAttribute('data-editor-only','');titleMain.append(lockButton)}
  if(level>=2&&!row.dataset.group){const label=document.createElement('span'),controls=document.createElement('span');label.className='tasksub-text';label.textContent=caption.textContent;caption.textContent='';caption.classList.add('tasksub-follow');caption.append(label);controls.className='quick-plan-controls';controls.setAttribute('data-editor-only','');const add=(text,action,title,disabled=false)=>{const button=document.createElement('button');button.type='button';button.className='quick-copy-button';button.dataset[action]=record.id;button.textContent=text;button.title=title;button.disabled=disabled;controls.append(button)};add('คัดลอกแผน','quickCopyRoot','คัดลอกเฉพาะรายการนี้');if(level<=3)add('คัดลอกแผนทั้งหมด','quickCopySubtree','คัดลอกรายการนี้พร้อมงานย่อยทั้งหมด');add('วางแผน','quickPaste','วางข้อมูลที่คัดลอกลงรายการระดับเดียวกัน',!taskPlanClipboard||taskPlanClipboard.level!==level||taskPlanClipboard.sourceId===record.id);caption.append(controls)}
 });
}
function toggleTreeLock(kind,id){
 if(!requireEditor())return;const record=kind==='group'?state.groups.find(g=>g.id===id):state.tasks.find(t=>t.id===id),level=treeLevel(record);if(!record||level<1||level>3){toast('ล็อกได้เฉพาะ LV1–LV3 ที่มีรายการย่อย');return}record.treeLocked=record.treeLocked===true?null:true;const key=(kind==='group'?'group:':'task:')+id;if(record.treeLocked)collapsedGroups.add(key);else collapsedGroups.delete(key);changed();toast((record.treeLocked?'ล็อก':'ปลดล็อก')+' “'+record.name+'” แล้ว');
}
function openQuickFollow(id){
 if(!requireEditor())return;const record=state.groups.find(g=>g.id===id)||state.tasks.find(t=>t.id===id),level=treeLevel(record);if(!record||level<1||level>4){toast('รายการนี้ไม่รองรับการติดตามแบบด่วน');return}
 if(level===4){const inherited=subtreeFollowAncestor(record);if(followExcluded(record)){record.followMode=inherited?null:'self';changed();toast(inherited?'กลับมาติดตาม “'+record.name+'” ตามหัวข้อแม่แล้ว':'ติดตาม “'+record.name+'” แล้ว');return}if(isFollowed(record)){record.followMode=inherited?'exclude':null;changed();toast('ถอนดาวเฉพาะ “'+record.name+'” แล้ว');return}record.followMode='self';changed();toast('ติดตาม “'+record.name+'” แล้ว');return}
 if(ownFollowMode(record)){record.followMode=null;changed();toast('ยกเลิกติดตาม “'+record.name+'” แล้ว');return}
 quickFollowId=record.id;$('quick-follow-name').textContent=(taskPaths().get(record.id)||'')+' · '+record.name;$('quick-follow-dialog').showModal();
}
function applyQuickFollow(mode){
 if(!requireEditor()||!quickFollowId||!['self','subtree'].includes(mode))return;const record=state.groups.find(g=>g.id===quickFollowId)||state.tasks.find(t=>t.id===quickFollowId),level=treeLevel(record);if(!record||level<1||level>4||(level===4&&mode==='subtree')){toast('รายการเปลี่ยนไป กรุณาเลือกใหม่');$('quick-follow-dialog').close();return}record.followMode=mode;if(mode==='subtree')clearFollowExclusions(record.id);$('quick-follow-dialog').close();changed();toast('ติดตาม “'+record.name+'” '+(mode==='subtree'?'พร้อมงานย่อยทั้งหมด':'เฉพาะรายการนี้')+' แล้ว');
}
function lv2Ancestor(record){let node=record,seen=new Set();while(node&&treeLevel(node)>2&&!seen.has(node.id)){seen.add(node.id);node=treeParent(node)}return node&&treeLevel(node)===2?node:null}
function followedLV2(groupId='all'){return state.tasks.filter(t=>treeLevel(t)===2&&!hiddenByTreeLock(t)&&(groupId==='all'||t.groupId===groupId)).filter(lv2=>isFollowed(lv2)||Array.from(descendantIds(lv2.id)).some(id=>{const item=state.tasks.find(t=>t.id===id);return item&&!hiddenByTreeLock(item)&&isFollowed(item)}))}
function summaryWeekWindow(){const ref=validRecordDate(state.project.reportDate)?dateNumber(state.project.reportDate):dateNumber(dateISO(Date.now())),day=new Date(ref).getUTCDay();const start=ref-((day+6)%7)*DAY;return {start,end:start+6*DAY}}
function weeklyFollowReason(record){const {start,end}=summaryWeekWindow(),view=summarizeTask(record),text=[view.workStatus,view.action,view.currentInfo].join(' ');if(status(view)==='late')return 'เลยกำหนดและยังไม่ครบ 100%';if(/รอข้อมูล/i.test(text))return 'รอข้อมูล';const dates=[view.start,view.end,view.actualStart,view.actualEnd].map(dateNumber).filter(Number.isFinite);if(dates.some(n=>n>=start&&n<=end))return 'มีวันเริ่มหรือวันจบในอาทิตย์นี้';if(Number.isFinite(dateNumber(view.start))&&Number.isFinite(dateNumber(view.end))&&dateNumber(view.start)<=end&&dateNumber(view.end)>=start)return 'ช่วง Plan อยู่ในอาทิตย์นี้';if(Number.isFinite(dateNumber(view.actualStart))&&Number.isFinite(dateNumber(view.actualEnd))&&dateNumber(view.actualStart)<=end&&dateNumber(view.actualEnd)>=start)return 'ช่วง Actual อยู่ในอาทิตย์นี้';return ownFollowMode(record)?'ติดตามต่อเนื่อง':'ได้รับการติดตามจากหัวข้อแม่'}
function weeklyFollowItems(){return state.tasks.filter(record=>!hiddenByTreeLock(record)&&isFollowed(record)).map(record=>({record,reason:weeklyFollowReason(record)})).filter(item=>item.reason).sort((a,b)=>{const rank=x=>x.reason.startsWith('เลยกำหนด')?0:x.reason==='รอข้อมูล'?1:2;return rank(a)-rank(b)||(taskPaths().get(a.record.id)||'').localeCompare(taskPaths().get(b.record.id)||'','th')})}
const SUMMARY_WEEK_WIDTH_KEY='master-schedule-summary-week-widths-v1',SUMMARY_WEEK_WIDTH_DEFAULTS={name:360,owner:110,start:140,end:140,reason:190,timeline:300},SUMMARY_WEEK_WIDTH_LIMITS={name:[240,620],owner:[80,240],start:[110,220],end:[110,220],reason:[130,360],timeline:[210,560]};
let summaryWeekColumnWidths={...SUMMARY_WEEK_WIDTH_DEFAULTS};
try{const saved=JSON.parse(localStorage.getItem(SUMMARY_WEEK_WIDTH_KEY)||'null');if(saved&&typeof saved==='object')for(const key of Object.keys(SUMMARY_WEEK_WIDTH_DEFAULTS)){const value=Number(saved[key]),limits=SUMMARY_WEEK_WIDTH_LIMITS[key];if(Number.isFinite(value))summaryWeekColumnWidths[key]=Math.min(limits[1],Math.max(limits[0],Math.round(value)))}}catch{}
function summaryWeekTableWidth(){return 378+Object.values(summaryWeekColumnWidths).reduce((total,width)=>total+width,0)}
function summaryWeekColgroup(){const width=summaryWeekColumnWidths;return '<colgroup><col style="width:72px"><col data-summary-col="name" style="width:'+width.name+'px"><col data-summary-col="owner" style="width:'+width.owner+'px"><col data-summary-col="start" style="width:'+width.start+'px"><col data-summary-col="end" style="width:'+width.end+'px"><col style="width:82px"><col style="width:112px"><col style="width:112px"><col data-summary-col="reason" style="width:'+width.reason+'px"><col data-summary-col="timeline" style="width:'+width.timeline+'px"></colgroup>'}
function summaryWeekResizeHandle(key,label){const limits=SUMMARY_WEEK_WIDTH_LIMITS[key],value=summaryWeekColumnWidths[key];return '<span class="summary-week-resize" role="separator" aria-orientation="vertical" aria-label="ปรับความกว้าง '+escapeHTML(label)+'" aria-valuemin="'+limits[0]+'" aria-valuemax="'+limits[1]+'" aria-valuenow="'+value+'" tabindex="0" data-summary-resize="'+key+'" title="ลากเพื่อปรับความกว้าง · ลูกศรซ้าย/ขวา · ดับเบิลคลิกคืนค่า"></span>'}
function saveSummaryWeekWidths(){try{localStorage.setItem(SUMMARY_WEEK_WIDTH_KEY,JSON.stringify(summaryWeekColumnWidths))}catch{}}
function updateSummaryWeekColumn(key,value,save=false){const limits=SUMMARY_WEEK_WIDTH_LIMITS[key];if(!limits)return;const width=Math.min(limits[1],Math.max(limits[0],Math.round(value)));summaryWeekColumnWidths[key]=width;const col=document.querySelector('col[data-summary-col="'+key+'"]'),handle=document.querySelector('[data-summary-resize="'+key+'"]'),table=document.querySelector('.summary-week-table');if(col)col.style.width=width+'px';if(handle)handle.setAttribute('aria-valuenow',String(width));if(table){const tableWidth=summaryWeekTableWidth();table.style.width=tableWidth+'px';table.style.setProperty('--summary-week-table-width',tableWidth+'px')}if(save)saveSummaryWeekWidths()}
function resetSummaryWeekWidths(key=null){if(key)summaryWeekColumnWidths[key]=SUMMARY_WEEK_WIDTH_DEFAULTS[key];else summaryWeekColumnWidths={...SUMMARY_WEEK_WIDTH_DEFAULTS};saveSummaryWeekWidths();renderSummaryWeek()}
function initSummaryWeekResizeHandles(){document.querySelectorAll('[data-summary-resize]').forEach(handle=>{const key=handle.dataset.summaryResize;handle.addEventListener('pointerdown',event=>{if(event.button!==undefined&&event.button!==0)return;event.preventDefault();const startX=event.clientX,startWidth=summaryWeekColumnWidths[key];handle.classList.add('is-resizing');const move=moveEvent=>updateSummaryWeekColumn(key,startWidth+moveEvent.clientX-startX),up=()=>{handle.classList.remove('is-resizing');document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',up);saveSummaryWeekWidths()};document.addEventListener('pointermove',move);document.addEventListener('pointerup',up)});handle.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();updateSummaryWeekColumn(key,summaryWeekColumnWidths[key]+(event.key==='ArrowRight'?10:-10),true)});handle.addEventListener('dblclick',()=>resetSummaryWeekWidths(key))})}
function renderSummaryProjects(){
 const cards=state.groups.map(group=>{const leaves=leafTasks(state.tasks.filter(t=>t.groupId===group.id)),progress=progressOf(leaves),tracked=state.tasks.filter(t=>t.groupId===group.id&&isFollowed(t)).length,late=leaves.filter(t=>status(t)==='late').length,active=leaves.filter(t=>status(t)==='active').length;return '<button type="button" class="summary-card" data-summary-project="'+escapeHTML(group.id)+'"><span class="summary-card-code">'+escapeHTML(group.pjCode||group.name)+'</span><span class="summary-card-name">'+escapeHTML(group.projectWorks||group.name)+'</span><span class="summary-card-meta">'+state.tasks.filter(t=>t.groupId===group.id).length+' รายการ · '+(progress===null?'รอข้อมูล':progress+'%')+'</span><span class="summary-card-stats"><span class="summary-stat"><b>'+tracked+'</b><span>ติดตาม</span></span><span class="summary-stat"><b>'+active+'</b><span>กำลังทำ</span></span><span class="summary-stat"><b>'+late+'</b><span>เลยกำหนด</span></span></span></button>'}).join('');$('current-summary-view').innerHTML='<div class="summary-project-grid">'+cards+'</div>';
}
function renderSummarySituations(){
 const group=summaryProjectId?state.groups.find(g=>g.id===summaryProjectId):null,branches=followedLV2(summaryProjectId||'all');let head='';if(group)head='<div class="summary-project-context"><span>'+escapeHTML(group.pjCode||group.name)+' · '+escapeHTML(group.projectWorks||group.name)+'</span><button type="button" data-summary-all-projects>ดูทุกโครงการ</button></div>';
 const rows=branches.map(lv2=>{const view=summarizeTask(lv2),count=[lv2,...state.tasks.filter(t=>descendantIds(lv2.id).has(t.id))].filter(isFollowed).length,s=status(view);return '<div class="situation-item"><button type="button" data-summary-lv2="'+escapeHTML(lv2.id)+'"><span class="situation-name">'+escapeHTML(lv2.product||lv2.name)+' / '+escapeHTML(lv2.drawingGroup||'')+followStar(lv2)+'</span><span class="situation-meta">'+escapeHTML(databaseGroup(lv2)?.pjCode||'')+' · ติดตาม '+count+' รายการ · ผลงาน '+(hasProgress(view)?view.progress+'%':'รอข้อมูล')+'</span></button><span class="summary-pill '+(s==='late'?'late':s==='unscheduled'?'wait':'')+'">'+escapeHTML(statusNames[s])+'</span></div>'}).join('');$('current-summary-view').innerHTML=head+(rows?'<div class="situation-list">'+rows+'</div>':'<div class="summary-empty">ยังไม่มี LV2 หรือรายการย่อยที่เลือกติดตามสถานการณ์</div>');
}
function summaryWeekRows(items,window){
 const itemMap=new Map(items.map(item=>[item.record.id,item])),paths=taskPaths();
 function row(record,code,depth=0,ancestorLines=[],isLast=true,group=null){const view=group?summarizeGroup(group):summarizeTask(record),tracked=!group&&itemMap.has(record.id),s=status(view),label=group?(record.pjCode&&record.projectWorks?record.pjCode+' / '+record.projectWorks:record.name):(databaseLevel(record)===2?(record.product||record.name)+' / '+(record.drawingGroup||''):record.name),caption=group?(record.projectWorks||record.name):databaseCaption(record,false),reason=tracked?itemMap.get(record.id).reason:'โครงสร้าง Tree';return '<tr class="'+(group?'main-row':taskChildren(record.id).length||record.nodeType==='section'?'nested-summary-row':'child-row')+(tracked?'':' summary-week-context')+'"><td class="code col-wbs"><span class="wbs-code">'+escapeHTML(code)+'</span></td><td class="tree-cell col-name">'+treeGuides(depth,ancestorLines,isLast,false)+'<div class="tree-content" style="--tree-depth:'+depth+'"><div class="db-title-line"><div class="taskname"><span>'+escapeHTML(label)+'</span>'+(tracked?followStar(record):'')+'</div></div><div class="tasksub" title="'+escapeHTML(caption)+'">'+escapeHTML(caption)+'</div></div></td><td class="col-owner">'+escapeHTML(view.owner||'—')+'</td><td class="num date-stack-cell col-startDates">'+rowDateStack(view,'start')+'</td><td class="num date-stack-cell col-endDates">'+rowDateStack(view,'end')+'</td><td class="num col-duration">'+rowDuration(view)+'</td><td class="col-progress"><div class="pct"><span class="pct-line"><i style="width:'+(hasProgress(view)?view.progress:0)+'%"></i></span>'+(hasProgress(view)?view.progress+'%':'—')+'</div></td><td class="col-status"><span class="pill '+s+'">'+escapeHTML(statusNames[s])+'</span></td><td class="summary-week-reason-col">'+escapeHTML(reason)+'</td><td class="timeline-cell col-timeline">'+timelineBars(view,window.start,7)+'</td></tr>'}
 if(!summaryWeekShowTree)return items.map((item,i)=>row(item.record,paths.get(item.record.id)||'',0,[],i===items.length-1)).join('');
 const included=new Set(itemMap.keys());for(const item of items){let parent=state.tasks.find(t=>t.id===item.record.parentId),seen=new Set();while(parent&&!seen.has(parent.id)){seen.add(parent.id);included.add(parent.id);parent=state.tasks.find(t=>t.id===parent.parentId)}}let html='';
 state.groups.forEach((group,groupIndex)=>{const roots=state.tasks.filter(t=>t.groupId===group.id&&!t.parentId&&included.has(t.id));if(!roots.length)return;const groupView=summarizeGroup(group);html+=row(groupView,String(groupIndex+1),0,[],true,group);function append(record,ancestorLines,isLast){const children=taskChildren(record.id).filter(child=>included.has(child.id)),code=paths.get(record.id)||'';html+=row(record,code,code.split('.').length-1,ancestorLines,isLast);children.forEach((child,i)=>append(child,[...ancestorLines,!isLast],i===children.length-1))}roots.forEach((root,i)=>append(root,[],i===roots.length-1))});return html;
}
function renderSummaryWeek(){const items=weeklyFollowItems(),window=summaryWeekWindow(),weekdayLabels=['จ','อ','พ','พฤ','ศ','ส','อา'],days=weekdayLabels.map((label,index)=>{const date=window.start+index*DAY;return '<span class="summary-week-day '+(index===5?'saturday':index===6?'sunday':'')+'"><span>'+label+'</span><b>'+new Date(date).getUTCDate()+'</b></span>'}).join(''),toolbar='<div class="summary-week-toolbar"><p class="summary-week-note">'+dayFormat(dateISO(window.start),true)+' – '+dayFormat(dateISO(window.end),true)+' · แสดงเฉพาะรายการที่มีดาว</p><div class="summary-week-toolbar-actions"><label class="summary-week-tree-toggle"><input type="checkbox" data-summary-week-tree '+(summaryWeekShowTree?'checked':'')+'> แสดง Tree และหัวข้อแม่</label><button type="button" class="summary-week-reset-widths" data-summary-reset-widths>คืนค่าความกว้าง</button></div></div>';if(!items.length){$('current-summary-view').innerHTML=toolbar+'<div class="summary-empty">ไม่มีเรื่องที่ติดตามในอาทิตย์นี้</div>';return}const tableWidth=summaryWeekTableWidth();$('current-summary-view').innerHTML=toolbar+'<div class="summary-week-scroll"><table class="schedule summary-week-table" style="--summary-week-table-width:'+tableWidth+'px;width:'+tableWidth+'px">'+summaryWeekColgroup()+'<thead><tr><th>WBS</th><th>Description / Activity'+summaryWeekResizeHandle('name','Description / Activity')+'</th><th>Man / ผู้รับผิดชอบ'+summaryWeekResizeHandle('owner','ผู้รับผิดชอบ')+'</th><th>Start / วันเริ่ม'+summaryWeekResizeHandle('start','วันเริ่ม')+'</th><th>End / วันจบ'+summaryWeekResizeHandle('end','วันจบ')+'</th><th>Duration</th><th>ผลงาน</th><th>สถานะตามแผน</th><th>เหตุผลที่ติดตาม'+summaryWeekResizeHandle('reason','เหตุผลที่ติดตาม')+'</th><th>อาทิตย์นี้'+summaryWeekResizeHandle('timeline','Gantt อาทิตย์นี้')+'<div class="summary-week-days">'+days+'</div></th></tr></thead><tbody>'+summaryWeekRows(items,window)+'</tbody></table></div>';initSummaryWeekResizeHandles()}
function renderCurrentSummary(){const items=weeklyFollowItems();$('summary-week-count').textContent=items.length;document.querySelectorAll('[data-summary-view]').forEach(button=>button.setAttribute('aria-selected',String(button.dataset.summaryView===currentSummaryView)));if(currentSummaryView==='situations')renderSummarySituations();else if(currentSummaryView==='week')renderSummaryWeek();else renderSummaryProjects()}
function setSummaryMenu(open,focus=false){summaryMenuOpen=Boolean(open)&&activeRibbonTab==='summary';$('summary-submenu').hidden=!summaryMenuOpen;$('ribbon-tab-summary').setAttribute('aria-expanded',String(summaryMenuOpen));if(focus&&summaryMenuOpen)(document.querySelector('[data-summary-view="'+currentSummaryView+'"]')||document.querySelector('[data-summary-view]'))?.focus({preventScroll:true})}
function selectSummaryView(view){if(!['projects','situations','week'].includes(view))return;currentSummaryView=view;renderCurrentSummary();setSummaryMenu(false)}
function showSummaryTree(lv2Id){const lv2=state.tasks.find(t=>t.id===lv2Id&&treeLevel(t)===2&&!hiddenByTreeLock(t));if(!lv2)return;const paths=taskPaths(),children=lv2.treeLocked?[]:taskChildren(lv2.id);let html='';function append(record,depth){const view=summarizeTask(record),source=followSource(record);html+='<div class="summary-tree-row" style="--summary-depth:'+depth+'"><div class="summary-tree-name">'+escapeHTML(paths.get(record.id)||'')+' · '+escapeHTML(record.name)+followStar(record)+'</div><div class="summary-tree-meta">'+escapeHTML(databaseLevelName(record)||treeLevelName(record))+' · '+escapeHTML(record.owner||'ยังไม่ระบุผู้รับผิดชอบ')+' · '+(hasProgress(view)?view.progress+'%':'รอข้อมูล')+(source?.inherited?' · ติดตามจาก '+escapeHTML(source.record.name):'')+'</div></div>';if(!record.treeLocked)taskChildren(record.id).forEach(child=>append(child,depth+1))}children.forEach(child=>append(child,0));$('summary-detail-title').textContent=(lv2.product||lv2.name)+' / '+(lv2.drawingGroup||'');$('summary-detail-sub').textContent=(databaseGroup(lv2)?.pjCode||'')+' · Tree เริ่มจาก LV3 และแสดง LV4';$('summary-detail-tree').innerHTML=html||'<div class="summary-empty">LV2 นี้ยังไม่มี LV3 ที่เปิดดูได้</div>';$('summary-detail-dialog').showModal()}
$('summary-submenu').onclick=event=>{const view=event.target.closest('[data-summary-view]');if(view)selectSummaryView(view.dataset.summaryView)};
$('ribbon-panel-summary').onclick=event=>{if(event.target.closest('[data-summary-reset-widths]')){resetSummaryWeekWidths();return}const project=event.target.closest('[data-summary-project]');if(project){summaryProjectId=project.dataset.summaryProject;currentSummaryView='situations';renderCurrentSummary();return}if(event.target.closest('[data-summary-all-projects]')){summaryProjectId=null;renderCurrentSummary();return}const branch=event.target.closest('[data-summary-lv2]');if(branch)showSummaryTree(branch.dataset.summaryLv2)};
$('ribbon-panel-summary').onchange=event=>{if(event.target?.dataset?.summaryWeekTree!==undefined){summaryWeekShowTree=Boolean(event.target.checked);renderSummaryWeek()}};
$('f-follow-toggle').onclick=()=>setFollowToggleUI($('f-follow-toggle').dataset.active!=='true');
$('quick-follow-self').onclick=()=>applyQuickFollow('self');
$('quick-follow-subtree').onclick=()=>applyQuickFollow('subtree');
$('quick-follow-dialog').addEventListener('close',()=>{quickFollowId=null});

// Ribbon tabs change tools only; the table, filters and data stay in place.
let activeRibbonTab='schedule',ribbonCollapsed=false;
const RIBBON_TABS=['overview','schedule','filter','view','calendar','summary','format','files'];
function selectRibbonTab(key,focus=false){
 if(!RIBBON_TABS.includes(key))return;
 activeRibbonTab=key;ribbonCollapsed=false;const summaryPage=key==='summary';document.body.classList.toggle('summary-page-active',summaryPage);if(!summaryPage)setSummaryMenu(false);
 for(const tab of RIBBON_TABS){const selected=tab===key;$('ribbon-tab-'+tab).setAttribute('aria-selected',String(selected));$('ribbon-tab-'+tab).setAttribute('tabindex',selected?'0':'-1');$('ribbon-panel-'+tab).hidden=!selected}
 $('ribbon-panels').hidden=summaryPage;$('ribbon-collapse').setAttribute('aria-expanded',String(!summaryPage));$('ribbon-collapse').textContent=summaryPage?'':'⌃';$('ribbon-collapse').setAttribute('aria-label',summaryPage?'':'ย่อแถบเครื่องมือ');
 if(focus)$('ribbon-tab-'+key).focus({preventScroll:true});
 if(summaryPage)renderCurrentSummary();
}
function refreshRibbonContext(){
 const parts=['วันรายงาน '+dayFormat(state.project.reportDate,true)],search=$('search').value.trim(),area=$('area-filter').value,status=$('status-filter').value;
 if(search)parts.push('ค้นหา: '+search);if(area&&area!=='all')parts.push('พื้นที่: '+area);if(status&&status!=='all')parts.push('สถานะ: '+statusNames[status]);
 if(scheduleFiltersActive(scheduleFilterCriteria()))parts.push($('filter-count').textContent||'กำลังกรองรายการ');
 if(calendarRange)parts.push(dayFormat(calendarRange.start,true)+' – '+dayFormat(calendarRange.end,true));
 $('ribbon-context').textContent=parts.join(' · ');
}
for(const key of RIBBON_TABS){
 $('ribbon-tab-'+key).onclick=()=>{if(key==='summary'){const alreadyActive=activeRibbonTab==='summary';if(!alreadyActive)selectRibbonTab(key);setSummaryMenu(alreadyActive?!summaryMenuOpen:true,true)}else if(key===activeRibbonTab&&!ribbonCollapsed)$('ribbon-collapse').onclick();else selectRibbonTab(key)};
 $('ribbon-tab-'+key).addEventListener('keydown',event=>{
  const index=RIBBON_TABS.indexOf(key);let next=null;
  if(key==='summary'&&event.key==='ArrowDown'){event.preventDefault();if(activeRibbonTab!=='summary')selectRibbonTab('summary');setSummaryMenu(true,true);return}
  if(event.key==='ArrowRight')next=(index+1)%RIBBON_TABS.length;else if(event.key==='ArrowLeft')next=(index+RIBBON_TABS.length-1)%RIBBON_TABS.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=RIBBON_TABS.length-1;
  if(next!==null){event.preventDefault();selectRibbonTab(RIBBON_TABS[next],true)}
 });
}
$('summary-submenu').addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();setSummaryMenu(false);$('ribbon-tab-summary').focus({preventScroll:true})}});
document.addEventListener('click',event=>{if(summaryMenuOpen&&!event.target.closest('#summary-tab-stack'))setSummaryMenu(false)});
$('ribbon-collapse').onclick=()=>{if(activeRibbonTab==='summary')return;ribbonCollapsed=!ribbonCollapsed;$('ribbon-panels').hidden=ribbonCollapsed;$('ribbon-collapse').setAttribute('aria-expanded',String(!ribbonCollapsed));$('ribbon-collapse').setAttribute('aria-label',ribbonCollapsed?'ขยายแถบเครื่องมือ':'ย่อแถบเครื่องมือ');$('ribbon-collapse').textContent=ribbonCollapsed?'⌄':'⌃'};
selectRibbonTab('schedule');

const BATCH_DATE_FIELDS=['start','end','actualStart','actualEnd'];
let batchDateSelection=new Map(),batchDateAnchor=null,batchDateKind=null;
function batchDateKey(kind,id){return kind+':'+id}
function batchDateLevel(item){const record=inlineRecord(item.kind,item.id);return item.kind==='group'?1:databaseLevel(record)||taskPaths().get(item.id)?.split('.').length||0}
function batchDateItems(){return Array.from(batchDateSelection.values()).filter(item=>inlineRecord(item.kind,item.id))}
function cancelBatchDates(){batchDateSelection.clear();batchDateAnchor=null;batchDateKind=null;$('batch-date-error').textContent='';refreshBatchDateUI()}
function refreshBatchDateUI(rebuildList=true){
 if(!isEditor){batchDateSelection.clear();batchDateAnchor=null;batchDateKind=null}
 for(const [key,item]of batchDateSelection)if(!inlineRecord(item.kind,item.id))batchDateSelection.delete(key);
 const items=batchDateItems(),keys=new Set(items.map(item=>batchDateKey(item.kind,item.id)));
 $('batch-date-panel').hidden=!items.length;setCalendarViewOptions(!items.length);
 document.querySelectorAll('[data-inline-field]').forEach(cell=>{
  const field=cell.dataset.inlineField,selected=keys.has(batchDateKey(cell.dataset.inlineKind,cell.dataset.inlineId))&&BATCH_DATE_FIELDS.includes(field)&&(field.startsWith('actual')?'actual':'plan')===batchDateKind;
  cell.classList.toggle('batch-date-selected',selected);
 });
 if(!items.length)return;
 $('batch-date-title').textContent='แก้วันที่ '+(batchDateKind==='actual'?'Actual':'Plan')+' พร้อมกัน · '+items.length+' รายการ';
 const paths=taskPaths();if(rebuildList)$('batch-date-list').innerHTML=items.map(item=>{const record=inlineRecord(item.kind,item.id),code=item.kind==='group'?String(state.groups.findIndex(g=>g.id===item.id)+1):paths.get(item.id)||'';return '<label><input type="checkbox" checked data-batch-key="'+escapeHTML(batchDateKey(item.kind,item.id))+'">'+escapeHTML(code+' · '+record.name)+'</label>'}).join('');
}
function selectBatchDateCell(cell){
 clearRowColorSelection();
 clearTimelineColorSelection();
 if(!requireEditor())return;
 const field=cell.dataset.inlineField;if(!BATCH_DATE_FIELDS.includes(field))return;
 const kind=field.startsWith('actual')?'actual':'plan',target={kind:cell.dataset.inlineKind,id:cell.dataset.inlineId};
 if(batchDateKind&&batchDateKind!==kind){toast('เลือก Plan หรือ Actual เป็นชุดเดียวกัน · ยกเลิกชุดเดิมก่อนเปลี่ยน');return}
 if(inlineEditor){if(inlineEditor.input.value!==inlineEditor.initialValue){toast('บันทึกหรือยกเลิกช่องที่กำลังแก้ก่อนเลือกหลายแถว');return}cancelInlineEdit()}
 const first=!batchDateSelection.size;
 if(first){batchDateKind=kind;$('batch-date-use-start').checked=field==='start'||field==='actualStart';$('batch-date-use-end').checked=!$('batch-date-use-start').checked;
  const record=inlineRecord(target.kind,target.id),view=target.kind==='group'?summarizeGroup(record):summarizeTask(record);$('batch-date-start').value=view[kind==='actual'?'actualStart':'start']||'';$('batch-date-end').value=view[kind==='actual'?'actualEnd':'end']||'';
 }
 const anchor=batchDateAnchor&&batchDateAnchor.dateKind===kind?batchDateAnchor:target,level=batchDateLevel(anchor),targetLevel=batchDateLevel(target);
 const visible=Array.from($('tasks').querySelectorAll('tr[data-task],tr[data-group]')).map(row=>({kind:row.dataset.group?'group':'task',id:row.dataset.group||row.dataset.task}));
 const a=visible.findIndex(item=>item.kind===anchor.kind&&item.id===anchor.id),b=visible.findIndex(item=>item.kind===target.kind&&item.id===target.id);
 if(a>=0&&b>=0&&level===targetLevel){for(const item of visible.slice(Math.min(a,b),Math.max(a,b)+1))if(batchDateLevel(item)===level)batchDateSelection.set(batchDateKey(item.kind,item.id),item)}
 else batchDateSelection.set(batchDateKey(target.kind,target.id),target);
 batchDateAnchor={...target,dateKind:kind};
 if(field==='start'||field==='actualStart')$('batch-date-use-start').checked=true;else $('batch-date-use-end').checked=true;
 $('batch-date-error').textContent='';refreshBatchDateUI();selectRibbonTab('calendar');cell.focus({preventScroll:true});
}
function prepareBatchDateUpdate(item,useStart,startText,useEnd,endText){
 const record=inlineRecord(item.kind,item.id);if(!record)throw Error('ไม่พบรายการที่เลือก');
 const actual=batchDateKind==='actual',view=item.kind==='group'?summarizeGroup(record):summarizeTask(record),first=actual?'actualStart':'start',last=actual?'actualEnd':'end';
 const start=useStart?nextWorkingDay(startText):view[first]||null,end=useEnd?nextWorkingDay(endText):view[last]||null;
 if(start&&end&&end<start)throw Error(record.name+': วันจบต้องไม่อยู่ก่อนวันเริ่ม');
 if(start&&end&&dateNumber(end)-dateNumber(start)>DAY*366*10)throw Error(record.name+': ช่วงวันต้องไม่เกิน 10 ปี');
 let values={};
 if(inlineSummary(item.kind,record))values=actual?{actualDateMode:'manual',actualStart:start,actualEnd:end}:{dateMode:'manual',planStart:start,planEnd:end};
 else{if(useStart)values[first]=start;if(useEnd)values[last]=end}
 return {record,values};
}
function applyBatchDates(){
 if(!requireEditor())return false;
 const useStart=$('batch-date-use-start').checked,useEnd=$('batch-date-use-end').checked,start=$('batch-date-start').value,end=$('batch-date-end').value,items=batchDateItems();
 try{
  if(inlineEditor)throw Error('บันทึกหรือยกเลิกช่องที่กำลังแก้ก่อน');
  if(!items.length)throw Error('กรุณาเลือกรายการก่อน');
  if(!useStart&&!useEnd)throw Error('เลือกวันเริ่มหรือวันจบที่ต้องการแก้');
  if((useStart&&(!start||!validRecordDate(start)))||(useEnd&&(!end||!validRecordDate(end))))throw Error('กรอกวันที่ที่เลือกให้ครบและถูกต้อง');
  // Validate the entire set before changing any record, including both dates at once.
  const updates=items.map(item=>prepareBatchDateUpdate(item,useStart,start,useEnd,end));
  for(const update of updates)Object.assign(update.record,update.values);
  const count=updates.length;cancelBatchDates();changed();toast('แก้วันที่แล้ว '+count+' รายการ · กดบันทึก HTML เพื่อเก็บลงไฟล์');return true;
 }catch(error){$('batch-date-error').textContent=error.message;return false}
}
$('tasks').addEventListener('mousedown',event=>{const cell=event.target.closest('[data-inline-field]');if((event.ctrlKey||event.metaKey)&&cell&&BATCH_DATE_FIELDS.includes(cell.dataset.inlineField)&&!event.target.closest('input,button'))event.preventDefault()},true);
$('tasks').addEventListener('click',event=>{
 const cell=event.target.closest('[data-inline-field]');if(!cell||!BATCH_DATE_FIELDS.includes(cell.dataset.inlineField)||event.target.closest('input,button'))return;
 if((event.ctrlKey||event.metaKey)){event.preventDefault();event.stopImmediatePropagation();window.getSelection?.()?.removeAllRanges();selectBatchDateCell(cell)}
 else if(isEditor&&!batchDateSelection.size)batchDateAnchor={kind:cell.dataset.inlineKind,id:cell.dataset.inlineId,dateKind:cell.dataset.inlineField.startsWith('actual')?'actual':'plan'};
},true);
$('tasks').addEventListener('keydown',event=>{const cell=event.target.closest('[data-inline-field]');if((event.ctrlKey||event.metaKey)&&['Enter',' '].includes(event.key)&&cell&&BATCH_DATE_FIELDS.includes(cell.dataset.inlineField)&&!event.target.matches('input,button')){event.preventDefault();event.stopImmediatePropagation();selectBatchDateCell(cell)}},true);
$('batch-date-list').addEventListener('change',event=>{const input=event.target.closest('[data-batch-key]');if(!input)return;const key=input.dataset.batchKey,separator=key.indexOf(':'),item={kind:key.slice(0,separator),id:key.slice(separator+1)};if(input.checked&&inlineRecord(item.kind,item.id))batchDateSelection.set(key,item);else batchDateSelection.delete(key);if(!batchDateSelection.size){cancelBatchDates();return}refreshBatchDateUI(false)});
$('batch-date-apply').onclick=applyBatchDates;$('batch-date-cancel').onclick=cancelBatchDates;
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&batchDateSelection.size&&!inlineEditor&&!document.querySelector('dialog[open]')){event.preventDefault();cancelBatchDates()}});

function clipboardDateValue(value){
 const text=String(value).trim();if(!text||text==='—'||text==='-')return null;
 let iso=text,match=text.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
 if(match){let year=Number(match[3]);if(year>=2400)year-=543;iso=String(year).padStart(4,'0')+'-'+match[2].padStart(2,'0')+'-'+match[1].padStart(2,'0')}
 if(!validRecordDate(iso))throw Error('วันที่ไม่ถูกต้อง: '+text+' · ใช้ YYYY-MM-DD หรือ DD/MM/YYYY');return iso;
}
function readDateClipboard(text){
 if(typeof text!=='string'||!text.trim())throw Error('ไม่มีวันที่ให้วาง');
 const lines=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'').split('\n');
 if(lines.length>2000)throw Error('วางวันที่ได้ครั้งละไม่เกิน 2,000 แถว');
 const rows=lines.map(line=>line.split('\t').map(clipboardDateValue)),columns=rows[0].length;
 if(columns>2||rows.some(row=>row.length!==columns))throw Error('วางได้ 1 คอลัมน์วันที่ หรือ 2 คอลัมน์ Start / End ที่มีจำนวนช่องเท่ากัน');
 return rows;
}
function orderedDateItems(items){const paths=taskPaths(),code=item=>item.kind==='group'?String(state.groups.findIndex(g=>g.id===item.id)+1):paths.get(item.id)||'';return [...items].sort((a,b)=>code(a).localeCompare(code(b),undefined,{numeric:true}))}
function dateClipboardSelection(target,field){
 const kind=field.startsWith('actual')?'actual':'plan';
 return batchDateKind===kind&&batchDateSelection.has(batchDateKey(target.kind,target.id))?orderedDateItems(batchDateItems()):[];
}
function visibleDateTargets(target,count){
 const rows=Array.from($('tasks').querySelectorAll('tr[data-task],tr[data-group]')).map(row=>({kind:row.dataset.group?'group':'task',id:row.dataset.group||row.dataset.task})),level=batchDateLevel(target),index=rows.findIndex(item=>item.kind===target.kind&&item.id===target.id);
 if(index<0)throw Error('ไม่พบแถวปลายทาง');return rows.slice(index).filter(item=>batchDateLevel(item)===level).slice(0,count);
}
function dateCopyText(target,field){
 if(!BATCH_DATE_FIELDS.includes(field))throw Error('เลือกช่อง Start หรือ End ก่อน');
 const selected=dateClipboardSelection(target,field),actual=field.startsWith('actual'),fields=selected.length?[$('batch-date-use-start').checked?(actual?'actualStart':'start'):null,$('batch-date-use-end').checked?(actual?'actualEnd':'end'):null].filter(Boolean):[field];
 if(!fields.length)throw Error('เลือกวันเริ่มหรือวันจบที่จะคัดลอก');
 return (selected.length?selected:[target]).map(item=>{const record=inlineRecord(item.kind,item.id);if(!record)throw Error('ไม่พบรายการที่เลือก');const view=item.kind==='group'?summarizeGroup(record):summarizeTask(record);return fields.map(key=>!selected.length&&inlineEditor?.cell.dataset.inlineField===key&&inlineEditor.id===item.id?inlineEditor.input.value:view[key]||'').join('\t')}).join('\n');
}
function datePastePlan(target,field,text,explicitTargets=null){
 if(!isEditor)throw Error('กรุณาปลดล็อก Editor ก่อนวางวันที่');
 if(!BATCH_DATE_FIELDS.includes(field))throw Error('เลือกช่อง Start หรือ End ก่อน');
 const rows=readDateClipboard(text),columns=rows[0].length,actual=field.startsWith('actual'),selected=explicitTargets||dateClipboardSelection(target,field);
 if(columns===2&&(field==='end'||field==='actualEnd')&&!(selected.length&&$('batch-date-use-start').checked&&$('batch-date-use-end').checked))throw Error('วางวันที่ 2 คอลัมน์ที่ช่อง Start เพื่อใช้ Start / End พร้อมกัน');
 const targets=selected.length?selected:rows.length===1?[target]:visibleDateTargets(target,rows.length);
 if(rows.length!==1&&rows.length!==targets.length)throw Error('จำนวนแถววันที่ไม่ตรงกับรายการปลายทาง ('+rows.length+' / '+targets.length+')');
 return targets.map((item,index)=>{
  const record=inlineRecord(item.kind,item.id);if(!record)throw Error('ไม่พบรายการปลายทาง');
  const view=item.kind==='group'?summarizeGroup(record):summarizeTask(record),row=rows[rows.length===1?0:index],useStart=columns===2||field==='start'||field==='actualStart',useEnd=columns===2||!useStart,first=actual?'actualStart':'start',last=actual?'actualEnd':'end';
  const start=useStart?nextWorkingDay(row[0]):view[first]||null,end=useEnd?nextWorkingDay(row[columns===2?1:0]):view[last]||null;
  if(start&&end&&end<start)throw Error(record.name+': วันจบต้องไม่อยู่ก่อนวันเริ่ม');
  if(start&&end&&dateNumber(end)-dateNumber(start)>DAY*366*10)throw Error(record.name+': ช่วงวันต้องไม่เกิน 10 ปี');
  let values={};if(inlineSummary(item.kind,record))values=actual?{actualDateMode:'manual',actualStart:start,actualEnd:end}:{dateMode:'manual',planStart:start,planEnd:end};else{if(useStart)values[first]=start;if(useEnd)values[last]=end}
  return {record,values};
 });
}
function pasteScheduleDates(target,field,text){
 try{
  if(inlineEditor&&inlineEditor.input.value!==inlineEditor.initialValue)throw Error('บันทึกหรือยกเลิกช่องที่กำลังแก้ก่อนวางวันที่');
  const updates=datePastePlan(target,field,text);
  cancelInlineEdit();for(const update of updates)Object.assign(update.record,update.values);
  cancelBatchDates();changed();toast('วางวันที่แล้ว '+updates.length+' รายการ · กดบันทึก HTML เพื่อเก็บลงไฟล์');return true;
 }catch(error){if(batchDateSelection.size)$('batch-date-error').textContent=error.message;else if(inlineEditor)inlineEditor.error.textContent=error.message;toast(error.message);return false}
}
for(const action of ['copy','paste'])$('tasks').addEventListener(action,event=>{
 const cell=event.target.closest('[data-inline-field]');if(!cell||!BATCH_DATE_FIELDS.includes(cell.dataset.inlineField)||!event.clipboardData)return;
 const target={kind:cell.dataset.inlineKind,id:cell.dataset.inlineId},field=cell.dataset.inlineField;
 event.preventDefault();event.stopPropagation();
 if(action==='copy'){try{event.clipboardData.setData('text/plain',dateCopyText(target,field));toast('คัดลอกวันที่แล้ว · เลือก Start/End ปลายทางแล้วกด Ctrl+V')}catch(error){toast(error.message)}}
 else pasteScheduleDates(target,field,event.clipboardData.getData('text/plain'));
},true);

let timelineColorSelection=new Map();
function timelineColorKey(item){return item.kind+':'+item.id+':'+item.phase}
function clearTimelineColorSelection(){timelineColorSelection.clear();refreshTimelineColors()}
function refreshTimelineColors(){
 if(!isEditor)timelineColorSelection.clear();
 for(const [key,item]of timelineColorSelection)if(!inlineRecord(item.kind,item.id))timelineColorSelection.delete(key);
 $('timeline-color-panel').hidden=!timelineColorSelection.size;
 $('timeline-color-title').textContent='เปลี่ยนสี '+timelineColorSelection.size+' แถบ Plan / Actual';
 document.querySelectorAll('[data-bar-color-id]').forEach(bar=>{const item={kind:bar.dataset.barColorKind,id:bar.dataset.barColorId,phase:bar.dataset.dateKind};bar.tabIndex=isEditor?0:-1;bar.setAttribute('aria-disabled',String(!isEditor));bar.setAttribute('aria-pressed',String(timelineColorSelection.has(timelineColorKey(item))));bar.classList.toggle('timeline-color-selected',timelineColorSelection.has(timelineColorKey(item)))});
}
function chooseTimelineColorBar(bar,multiple=false){
 clearRowColorSelection();
 if(!requireEditor())return;
 if(inlineEditor){if(inlineEditor.input.value!==inlineEditor.initialValue){toast('บันทึกหรือยกเลิกช่องที่กำลังแก้ก่อนเลือกสี');return}cancelInlineEdit()}
 const item={kind:bar.dataset.barColorKind,id:bar.dataset.barColorId,phase:bar.dataset.dateKind},record=inlineRecord(item.kind,item.id);if(!record)return;
 const had=timelineColorSelection.size>0;if(!multiple)timelineColorSelection.clear();
 const key=timelineColorKey(item);if(multiple&&timelineColorSelection.has(key))timelineColorSelection.delete(key);else timelineColorSelection.set(key,item);
 if(!had||!multiple){const paint=barColorPaint(record.barColor)||defaultBarPaint(item.kind==='group'?'group':inlineSummary(item.kind,record)?'summary':'task');$('timeline-color-value').value=normalizeBarColor(record[item.phase==='plan'?'planBarColor':'actualBarColor'])||(item.phase==='plan'?paint.plan:paint.done)}
 cancelBatchDates();$('timeline-color-error').textContent='';refreshTimelineColors();
}
function applyTimelineColor(reset=false){
 if(!requireEditor())return false;
 if(inlineEditor){$('timeline-color-error').textContent='บันทึกหรือยกเลิกช่องที่กำลังแก้ก่อนเปลี่ยนสี';return false}
 const color=reset?null:normalizeBarColor($('timeline-color-value').value);
 if(!reset&&!color){$('timeline-color-error').textContent='กรุณาเลือกสีให้ถูกต้อง';return false}
 const items=Array.from(timelineColorSelection.values());if(!items.length)return false;
 const records=items.map(item=>inlineRecord(item.kind,item.id));if(records.some(record=>!record)){$('timeline-color-error').textContent='รายการเปลี่ยนไป กรุณาเลือกแถบใหม่';return false}
 items.forEach((item,index)=>{const field=item.phase==='plan'?'planBarColor':'actualBarColor';if(reset)delete records[index][field];else records[index][field]=color});
 const count=items.length;clearTimelineColorSelection();changed();toast((reset?'คืนสีเริ่มต้นแล้ว ':'เปลี่ยนสีแล้ว ')+count+' แถบ · กดบันทึก HTML เพื่อเก็บลงไฟล์');return true;
}
$('tasks').addEventListener('click',event=>{const bar=event.target.closest('[data-bar-color-id]');if(!bar)return;event.preventDefault();event.stopImmediatePropagation();chooseTimelineColorBar(bar,event.ctrlKey||event.metaKey)},true);
$('tasks').addEventListener('keydown',event=>{const bar=event.target.closest('[data-bar-color-id]');if(bar&&['Enter',' '].includes(event.key)){event.preventDefault();event.stopImmediatePropagation();chooseTimelineColorBar(bar,event.ctrlKey||event.metaKey)}},true);
$('timeline-color-apply').onclick=()=>applyTimelineColor();$('timeline-color-reset').onclick=()=>applyTimelineColor(true);$('timeline-color-cancel').onclick=clearTimelineColorSelection;
$('timeline-color-presets').onclick=event=>{const button=event.target.closest('[data-timeline-color]');if(button)$('timeline-color-value').value=button.dataset.timelineColor};
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&timelineColorSelection.size&&!document.querySelector('dialog[open]')){event.preventDefault();clearTimelineColorSelection()}});

let rowColorSelection=new Map();
function rowColorInk(color){const c=normalizeBarColor(color);if(!c)return '#d7e5ec';const rgb=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));return rgb[0]*.299+rgb[1]*.587+rgb[2]*.114>155?'#15272d':'#e3edf2'}
function clearRowColorSelection(){rowColorSelection.clear();refreshRowColors()}
function refreshRowColors(){
 if(!isEditor)rowColorSelection.clear();for(const [key,item]of rowColorSelection)if(!inlineRecord(item.kind,item.id))rowColorSelection.delete(key);
 $('row-color-panel').hidden=!isEditor;for(const id of ['row-color-apply','row-color-reset','row-color-cancel'])$(id).disabled=!rowColorSelection.size;$('row-color-title').textContent='สีพื้นหลังแถวงาน · '+rowColorSelection.size+' รายการ';
 document.querySelectorAll('#tasks>tr[data-task],#tasks>tr[data-group]').forEach(row=>{const kind=row.dataset.group?'group':'task',id=row.dataset.group||row.dataset.task;row.classList.toggle('row-color-selected',rowColorSelection.has(kind+':'+id));row.tabIndex=isEditor?0:-1;row.setAttribute('aria-selected',String(rowColorSelection.has(kind+':'+id)))});
}
function chooseRowColor(kind,id,multiple=false){
 if(!requireEditor())return;
 if(inlineEditor){if(inlineEditor.input.value!==inlineEditor.initialValue){toast('บันทึกหรือยกเลิกช่องที่กำลังแก้ก่อนเลือกสีแถว');return}cancelInlineEdit()}
 const record=inlineRecord(kind,id);if(!record)return;const had=rowColorSelection.size>0;if(!multiple)rowColorSelection.clear();const key=kind+':'+id;
 if(multiple&&rowColorSelection.has(key))rowColorSelection.delete(key);else rowColorSelection.set(key,{kind,id});
 if(!had||!multiple)$('row-color-value').value=normalizeBarColor(record.rowColor)||'#24464c';
 cancelBatchDates();clearTimelineColorSelection();$('row-color-error').textContent='';refreshRowColors();
}
function applyRowColor(reset=false){
 if(!requireEditor())return false;if(inlineEditor){$('row-color-error').textContent='บันทึกหรือยกเลิกช่องที่กำลังแก้ก่อน';return false}
 const color=reset?null:normalizeBarColor($('row-color-value').value);if(!reset&&!color){$('row-color-error').textContent='กรุณาเลือกสีให้ถูกต้อง';return false}
 const items=[...rowColorSelection.values()],records=items.map(item=>inlineRecord(item.kind,item.id));if(!items.length)return false;if(records.some(record=>!record)){$('row-color-error').textContent='รายการเปลี่ยนไป กรุณาเลือกใหม่';return false}
 for(const record of records)if(reset)delete record.rowColor;else record.rowColor=color;
 const count=records.length;clearRowColorSelection();changed();toast((reset?'คืนสีพื้นหลังเดิมแล้ว ':'เปลี่ยนสีพื้นหลังแล้ว ')+count+' แถว · กดบันทึก HTML เพื่อเก็บลงไฟล์');return true;
}
$('tasks').addEventListener('click',event=>{
 const cell=event.target.closest('td');if(!cell||cell.matches('.timeline-cell')||event.target.closest('[data-inline-field]'))return;
 if(event.target.closest('[data-reorder-id],.group-arrow,.task-files-disclosure,.task-files-body,[data-task-files],a,input,select,textarea'))return;
 if(event.target.closest('button'))return;
 const row=cell.closest('tr[data-task],tr[data-group]');if(!row)return;event.preventDefault();event.stopImmediatePropagation();chooseRowColor(row.dataset.group?'group':'task',row.dataset.group||row.dataset.task,event.ctrlKey||event.metaKey);if(isEditor)row.focus({preventScroll:true});
},true);
$('tasks').addEventListener('keydown',event=>{const row=event.target;if(row.matches('tr[data-task],tr[data-group]')&&['Enter',' '].includes(event.key)){event.preventDefault();event.stopImmediatePropagation();chooseRowColor(row.dataset.group?'group':'task',row.dataset.group||row.dataset.task,event.ctrlKey||event.metaKey)}},true);
$('row-color-apply').onclick=()=>applyRowColor();$('row-color-reset').onclick=()=>applyRowColor(true);$('row-color-cancel').onclick=clearRowColorSelection;
$('row-color-presets').onclick=event=>{const button=event.target.closest('[data-row-preset]');if(button)$('row-color-value').value=button.dataset.rowPreset};
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&rowColorSelection.size&&!document.querySelector('dialog[open]')){event.preventDefault();clearRowColorSelection()}});

function setCalendarViewOptions(expanded){$('calendar-view-options').hidden=!expanded;$('calendar-view-toggle').setAttribute('aria-expanded',String(expanded));$('calendar-view-toggle').textContent=(expanded?'ซ่อน':'แสดง')+'ช่วงวันที่ที่แสดงและคำอธิบายสี'}
$('calendar-view-toggle').onclick=()=>setCalendarViewOptions($('calendar-view-options').hidden);
// Plan templates stay in this page; pasting stages changes until Save task.
let taskPlanClipboard=null,pendingPlanPaste=null,taskPlanClipboardHandles={root:null,children:[]},pendingPlanPasteHandles=[],quickCopyId=null;
const TASK_PLAN_KEYS=['progressMode','name','note','owner','category','start','end','barColor','dateMode','planStart','planEnd','actualStart','actualEnd','actualDateMode','progress','currentInfo','unit','quantity','workStatus','action','approvedDate','remark','fileCatalog','rowColor','planBarColor','actualBarColor'];
const TASK_COPY_DOCUMENT_KEYS=['currentInfo','unit','quantity','workStatus','action','approvedDate','remark'];
function planFormLevel(){const record=state.tasks.find(t=>t.id===editingId);if(record)return treeLevel(record);const group=state.groups.find(g=>g.id===$('f-group').value);return isDatabaseGroup(group)?({product:2,work:3,activity:4})[$('f-db-level').value]:($('f-parent').value?treeLevel(state.tasks.find(t=>t.id===$('f-parent').value))+1:2)}
function resetPlanPaste(){pendingPlanPaste=null;pendingPlanPasteHandles=[];$('plan-clipboard-note').hidden=true}
function refreshPlanClipboard(){
 $('copy-task-plan').disabled=!isEditor;
 $('paste-task-plan').disabled=!isEditor||!taskPlanClipboard;
 $('paste-task-plan').title=taskPlanClipboard?'วางจาก '+taskPlanClipboard.label+' · รวมงานย่อย '+taskPlanClipboard.children.length+' รายการ':'คัดลอกแผนงานต้นทางก่อน';
}
function pickTaskPlan(record){const result={};for(const key of TASK_PLAN_KEYS)if(record[key]!==undefined)result[key]=structuredClone(record[key]);return result}
function openQuickCopy(id){
 if(!requireEditor())return;const record=state.tasks.find(t=>t.id===id),level=databaseLevel(record);if(!record||!isDatabaseGroup(databaseGroup(record))||![2,3].includes(level)){toast('ปุ่มคัดลอกแบบด่วนใช้ได้เฉพาะ LV2 และ LV3');return}const childCount=descendantIds(record.id).size;quickCopyId=record.id;$('quick-copy-name').textContent=(taskPaths().get(record.id)||'')+' · '+record.name;$('quick-copy-summary').textContent=(level===2?'LV2 สามารถรวม LV3 และ LV4':'LV3 สามารถรวม LV4')+' · พบงานย่อยทั้งหมด '+childCount+' รายการ';$('quick-copy-subtree').disabled=childCount===0;$('quick-copy-dialog').showModal();
}
function quickCopyRootPlan(record){
 const view=summarizeTask(record),root=pickTaskPlan(record);Object.assign(root,{start:view.start||null,end:view.end||null,dateMode:'manual',planStart:view.start||null,planEnd:view.end||null,actualStart:view.actualStart||null,actualEnd:view.actualEnd||null,actualDateMode:'manual',progress:hasProgress(view)?view.progress:null});if(databaseLevel(record)===2&&!root.progressMode)root.progressMode='auto';root.fileCatalog=cleanFileCatalog(record.fileCatalog);return root;
}
function copyTaskPlanFromRow(includeChildren=false){
 if(!requireEditor()||!quickCopyId)return false;const record=state.tasks.find(t=>t.id===quickCopyId),level=treeLevel(record);if(!record||level<2||level>4||(includeChildren&&level>3)){toast('รายการต้นทางเปลี่ยนไป กรุณาเลือกใหม่');if($('quick-copy-dialog').open)$('quick-copy-dialog').close();return false}
 const root=quickCopyRootPlan(record),children=[],handles=[];if(includeChildren){function visit(id,parentIndex){for(const task of taskChildren(id)){const index=children.length;children.push({parentIndex,plan:pickTaskPlan(task),nodeType:task.nodeType});handles.push(taskFileHandles.get(task.id)||null);visit(task.id,index)}}visit(record.id,-1)}
 taskPlanClipboardHandles={root:taskFileHandles.get(record.id)||null,children:handles};taskPlanClipboard={root,children,level,sourceId:record.id,label:record.name};if($('quick-copy-dialog').open)$('quick-copy-dialog').close();refreshPlanClipboard();render();toast('คัดลอก “'+record.name+'” แล้ว'+(includeChildren?' พร้อมงานย่อย '+children.length+' รายการ':' เฉพาะแผนงานนี้')+' · กดวางแผนที่ LV'+level+' ปลายทาง');return true;
}
function copyTaskPlanFromRowId(id,includeChildren=false){quickCopyId=id;const result=copyTaskPlanFromRow(includeChildren);quickCopyId=null;return result}
function quickPasteTaskPlan(id){
 if(!requireEditor()||!taskPlanClipboard)return;const target=state.tasks.find(t=>t.id===id),level=treeLevel(target);if(!target||level!==taskPlanClipboard.level){toast('วางแผนได้เฉพาะรายการระดับเดียวกับต้นทาง');return}if(target.id===taskPlanClipboard.sourceId){toast('เลือกปลายทางอื่นก่อนวางแผน');return}const childText=taskPlanClipboard.children.length?' พร้อมงานย่อย '+taskPlanClipboard.children.length+' รายการ':'';if(!confirm('วางแผนจาก “'+taskPlanClipboard.label+'” ลง “'+target.name+'”'+childText+' ?\nข้อมูลจะถูกเตรียมในหน้าแก้ไข และยังต้องกด “บันทึกงาน” เพื่อยืนยัน'))return;openTask(target.id);pasteTaskPlan();
}
function copyTaskPlan(){
 if(!requireEditor()||!$('task-dialog').open)return false;
 try{
  const dates=datePairInput('f','start','end','Plan'),actual=readActualFields('f'),drawing=readDrawingFields('f'),raw=state.tasks.find(t=>t.id===editingId);
  const root=pickTaskPlan({...raw,...pendingPlanPaste?.root});for(const key of ['name','note','owner','category'])root[key]=$('f-'+key).value.trim();
  if(!root.name)throw Error('กรอกชื่อรายการก่อนคัดลอกแผนงาน');
  Object.assign(root,{start:dates.start,end:dates.end,dateMode:'manual',planStart:dates.start,planEnd:dates.end,barColor:normalizeBarColor(colorDrafts.task?.value)});
  Object.assign(root,actual,{actualDateMode:'manual'});
  for(const key of TASK_COPY_DOCUMENT_KEYS)root[key]=drawing[key];
  const progress=$('f-progress').value.trim();root.progress=progress===''?null:Number(progress);if(planFormLevel()===2||(raw&&taskProgressModeSupported(raw)))root.progressMode=$('f-progress-mode').value==='manual'?'manual':'auto';
  if(root.progress!==null&&(!Number.isInteger(root.progress)||root.progress<0||root.progress>100))throw Error('ผลงานต้องเป็นจำนวนเต็มระหว่าง 0–100');
  if(colorDrafts.task?.changed){root.planBarColor=null;root.actualBarColor=null}
  root.fileCatalog=cleanFileCatalog(taskFileDraft);
  if(root.fileCatalog)root.fileCatalog.address=$('task-file-address').value.trim();
  const children=[],handles=[];
  function visit(id,parentIndex){for(const task of taskChildren(id)){const index=children.length;children.push({parentIndex,plan:pickTaskPlan(task),nodeType:task.nodeType});handles.push(taskFileHandles.get(task.id)||null);visit(task.id,index)}}
  if(pendingPlanPaste){children.push(...structuredClone(pendingPlanPaste.children));handles.push(...pendingPlanPasteHandles)}
  if(raw)visit(raw.id,-1);
  taskPlanClipboardHandles={root:taskFileHandle,children:handles};taskPlanClipboard={root,children,level:planFormLevel(),sourceId:editingId,label:root.name};refreshPlanClipboard();
  $('task-error').textContent='';$('plan-clipboard-note').hidden=false;$('plan-clipboard-note').textContent='คัดลอก “'+root.name+'” แล้ว · รวมงานย่อย '+children.length+' รายการ · เปิดงานปลายทางแล้วกดวางแผนงาน';
  return true;
 }catch(error){$('task-error').textContent=error.message;return false}
}
function validatePlanPaste(){
 if(!pendingPlanPaste)return;
 if(planFormLevel()!==pendingPlanPaste.level)throw Error('วางแผนในระดับเดียวกับต้นทาง เช่น LV3 ไป LV3');
}
function pasteTaskPlan(){
 if(!requireEditor()||!$('task-dialog').open||!taskPlanClipboard)return false;
 try{
  if(planFormLevel()!==taskPlanClipboard.level)throw Error('วางแผนในระดับเดียวกับต้นทาง เช่น LV3 ไป LV3');
  if(editingId&&editingId===taskPlanClipboard.sourceId)throw Error('เลือกงานปลายทางอื่นก่อนวางแผนงาน');
  pendingPlanPaste=structuredClone(taskPlanClipboard);
  pendingPlanPasteHandles=[...taskPlanClipboardHandles.children];
  const root=pendingPlanPaste.root;
  $('f-progress-mode').value=root.progressMode==='manual'?'manual':'auto';
  for(const key of ['name','note','owner','category','start','end','actualStart','actualEnd','progress',...TASK_COPY_DOCUMENT_KEYS])if(key!=='name'||planFormLevel()!==2)$('f-'+key).value=root[key]??'';
  datePlanDraft={mode:'manual',start:root.start,end:root.end};
  rev02Drafts.fActual={mode:'manual',start:root.actualStart||null,end:root.actualEnd||null};
  taskFileDraft=cleanFileCatalog(root.fileCatalog);taskFileHandle=taskPlanClipboardHandles.root;taskFileDirty=true;$('task-file-address').value=taskFileDraft?.address||'';renderTaskFiles();
  colorDrafts.task.value=root.barColor;colorDrafts.task.changed=true;renderBarColorEditor('task');
  updateTaskSummaryNote();updateDurationPreview();$('task-error').textContent='';
  const count=pendingPlanPaste.children.length,existing=editingId?descendantIds(editingId).size:0;
  $('plan-clipboard-note').hidden=false;$('plan-clipboard-note').textContent='วางข้อมูลทุกช่องจาก “'+pendingPlanPaste.label+'” แล้ว รวม Actual, % ผลงาน และไฟล์อ้างอิง'+(count?' · จะเพิ่มงานย่อย '+count+' รายการ'+(existing?' ต่อจากงานย่อยเดิม '+existing+' รายการ':''):'')+' · กดบันทึกงานเพื่อยืนยัน หรือยกเลิกเพื่อทิ้ง · คงโครงการ/Product/ตำแหน่งของปลายทาง';
  return true;
 }catch(error){$('task-error').textContent=error.message;return false}
}
function commitPlanPaste(target){
 if(!pendingPlanPaste||!target)return;
 for(const key of ['rowColor','planBarColor','actualBarColor'])target[key]=pendingPlanPaste.root[key]??null;
 const existing=taskChildren(target.id).length;
 if(pendingPlanPaste.children.length&&!existing)preserveDescriptionDates(target);
 // The visible copied dates are an explicit plan for this heading.
 if(taskChildren(target.id).length||pendingPlanPaste.children.length||databaseLevel(target)===3||target.nodeType==='section')Object.assign(target,{dateMode:'manual',planStart:target.start||null,planEnd:target.end||null});
 const ids=[],used=new Set(state.tasks.map(t=>t.id));let sequence=0;
 for(const entry of pendingPlanPaste.children){
  let id;do{id='plan-'+Date.now().toString(36)+'-'+(++sequence).toString(36)}while(used.has(id));used.add(id);ids.push(id);
  state.tasks.push({...structuredClone(entry.plan),id,groupId:target.groupId,parentId:entry.parentIndex<0?target.id:ids[entry.parentIndex],nodeType:entry.nodeType||'task',area:target.area});
  const handle=pendingPlanPasteHandles[ids.length-1];if(handle&&entry.plan.fileCatalog)taskFileHandles.set(id,handle);
 }
}
$('copy-task-plan').onclick=copyTaskPlan;
$('paste-task-plan').onclick=pasteTaskPlan;
$('task-dialog').addEventListener('close',resetPlanPaste);
$('quick-copy-root').onclick=()=>copyTaskPlanFromRow(false);
$('quick-copy-subtree').onclick=()=>copyTaskPlanFromRow(true);
$('quick-copy-dialog').addEventListener('close',()=>{quickCopyId=null});
function overdueTextSettings(){const saved=state.project.overdueTextRule;return {enabled:saved?.enabled===true,color:normalizeBarColor(saved?.color)||'#ff8b7d',reference:saved?.reference==='today'?'today':'report'}}
function overdueTodayISO(){const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()),value=type=>parts.find(part=>part.type===type).value;return value('year')+'-'+value('month')+'-'+value('day')}
function overdueReferenceDate(){return overdueTextSettings().reference==='today'?overdueTodayISO():state.project.reportDate}
function isOverdueTextRow(record){const settings=overdueTextSettings(),reference=overdueReferenceDate();return Boolean(settings.enabled&&reference&&validRecordDate(reference)&&record.end&&validRecordDate(record.end)&&record.end<reference&&record.progress!==100)}
function refreshOverdueTextControls(){
 const settings=overdueTextSettings();$('overdue-text-enabled').checked=settings.enabled;$('overdue-text-color').value=settings.color;$('overdue-text-reference').value=settings.reference;
 for(const id of ['overdue-text-enabled','overdue-text-color','overdue-text-reference','overdue-text-apply'])$(id).disabled=!isEditor;
 $('schedule').style.setProperty('--overdue-text-color',settings.color);
 $('overdue-text-note').textContent=(settings.enabled?'เปิดใช้งาน':'ปิดใช้งาน')+' · อ้างอิง'+(settings.reference==='today'?'วันที่ปัจจุบัน':'วันรายงาน')+' '+dayFormat(overdueReferenceDate(),true)+' · End ก่อนวันอ้างอิง และผลงานยังไม่ครบ 100% (ยังไม่กรอก % ถือว่ายังไม่เสร็จ)';
}
function applyOverdueTextSettings(){
 if(!requireEditor())return false;
 const color=normalizeBarColor($('overdue-text-color').value),reference=$('overdue-text-reference').value;
 if(!color||!['report','today'].includes(reference)){toast('กรุณาเลือกสีและวันอ้างอิงให้ถูกต้อง');return false}
 if(inlineEditor){toast('บันทึกหรือยกเลิกช่องที่กำลังแก้ก่อน');return false}
 state.project.overdueTextRule={enabled:$('overdue-text-enabled').checked,color,reference};changed();toast('ปรับโหมดสีตัวอักษรแล้ว · กดบันทึก HTML เพื่อเก็บการตั้งค่า');return true;
}
$('overdue-text-apply').onclick=applyOverdueTextSettings;

function completedTextSettings(){const saved=state.project.completedTextRule;return{enabled:saved?.enabled===true,color:normalizeBarColor(saved?.color)||'#72cdae'}}
function isCompletedTextRow(record){return completedTextSettings().enabled&&record.progress===100}
function refreshCompletedTextControls(){const settings=completedTextSettings();$('completed-text-enabled').checked=settings.enabled;$('completed-text-color').value=settings.color;for(const id of ['completed-text-enabled','completed-text-color','completed-text-apply'])$(id).disabled=!isEditor;$('schedule').style.setProperty('--completed-text-color',settings.color);$('completed-text-note').textContent=(settings.enabled?'เปิดใช้งาน':'ปิดใช้งาน')+' · ใช้เฉพาะแถวที่ผลงานครบ 100% · เปิด–ปิดแยกจากสีงานเลยกำหนดได้'}
function applyCompletedTextSettings(){if(!requireEditor())return false;const color=normalizeBarColor($('completed-text-color').value);if(!color){toast('กรุณาเลือกสีให้ถูกต้อง');return false}if(inlineEditor){toast('บันทึกหรือยกเลิกช่องที่กำลังแก้ก่อน');return false}state.project.completedTextRule={enabled:$('completed-text-enabled').checked,color};changed();toast('ปรับตัวเลือกสีงานครบ 100% แล้ว · กดบันทึก HTML เพื่อเก็บการตั้งค่า');return true}
$('completed-text-apply').onclick=applyCompletedTextSettings;
// Filtering changes only the view; no task data, drafts or revisions are written.
let scheduleOwnerFilters=new Set();
function filterSelectOptions(id,items,allLabel){const el=$(id),previous=el.value||'all';el.innerHTML='<option value="all">'+allLabel+'</option>'+items.map(([value,label])=>'<option value="'+escapeHTML(value)+'">'+escapeHTML(label)+'</option>').join('');el.value=items.some(([value])=>value===previous)?previous:'all'}
function refreshScheduleFilterOptions(){
 filterSelectOptions('filter-project',state.groups.map(g=>[g.id,g.pjCode?g.pjCode+' / '+(g.projectWorks||g.name):g.name]),'ทุกโครงการ');
 const group=$('filter-project').value,paths=taskPaths();
 filterSelectOptions('filter-branch',state.tasks.filter(t=>!t.parentId&&(group==='all'||t.groupId===group)).map(t=>[t.id,(paths.get(t.id)||'')+' · '+(t.product||t.name)]),'ทุกหมวดงาน');
 const owners=[...new Set([...state.groups,...state.tasks].map(r=>r.owner).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'th'));scheduleOwnerFilters=new Set([...scheduleOwnerFilters].filter(owner=>owners.includes(owner)||owner==='__unassigned__'));
 $('filter-owner-options').innerHTML=[...owners.map(owner=>[owner,owner]),['__unassigned__','ยังไม่ระบุผู้รับผิดชอบ']].map(([value,label])=>'<label><input type="checkbox" data-filter-owner="'+escapeHTML(value)+'" '+(scheduleOwnerFilters.has(value)?'checked':'')+'>'+escapeHTML(label)+'</label>').join('');
 $('filter-owner-toggle').textContent=scheduleOwnerFilters.size?'เลือก '+scheduleOwnerFilters.size+' คน ▾':'ทุกคน ▾';
 const range=$('filter-deadline').value==='range';$('filter-error').textContent=range&&$('filter-from').value&&$('filter-to').value&&$('filter-from').value>$('filter-to').value?'วันเริ่มต้องไม่เกินวันสิ้นสุด':'';$('filter-from').disabled=!range;$('filter-to').disabled=!range;
}
function scheduleFilterCriteria(){return {query:$('search').value.toLowerCase().trim(),area:$('area-filter').value||'all',status:$('status-filter').value||'all',project:$('filter-project').value||'all',branch:$('filter-branch').value||'all',owners:[...scheduleOwnerFilters].sort(),progress:$('filter-progress').value||'all',deadline:$('filter-deadline').value||'all',from:$('filter-from').value,to:$('filter-to').value,level:$('filter-level').value||'all'}}
function scheduleFiltersActive(c){return Boolean(c.query||c.owners.length||['area','status','project','branch','progress','deadline','level'].some(k=>c[k]!=='all'))}
function matchesScheduleFilter(t,terms,code,c){
 const group=databaseGroup(t),level=String(code.split('.').length),root=c.branch&&(c.branch===t.id||descendantIds(c.branch).has(t.id));
 if(c.project!=='all'&&group?.id!==c.project||c.branch!=='all'&&!root||c.level!=='all'&&level!==c.level||c.area!=='all'&&t.area!==c.area||c.status!=='all'&&status(t)!==c.status)return false;
 if(c.owners.length&&!c.owners.includes(t.owner)&&!(c.owners.includes('__unassigned__')&&(!t.owner||t.owner==='—')))return false;
 const progress=t.progress??0;if(c.progress==='not-started'&&progress!==0||c.progress==='in-progress'&&!(progress>0&&progress<100)||c.progress==='complete'&&progress!==100||c.progress==='incomplete'&&progress===100)return false;
 const ref=state.project.reportDate,end=t.end,start=t.start;
 if(c.deadline==='late'&&(!end||!validRecordDate(end)||end>=ref||progress===100))return false;
 if(c.deadline==='soon'&&(!end||!validRecordDate(end)||end<ref||end>dateISO(dateNumber(ref)+7*DAY)||progress===100))return false;
 if(c.deadline==='range'){
  if(c.from&&c.to&&c.from>c.to)return false;
  if(!start||!end||!validRecordDate(start)||!validRecordDate(end)||(c.from&&end<c.from)||(c.to&&start>c.to))return false;
 }
 const core=drawingFieldsFor(t),text=[code,t.name,t.area,t.owner,t.category,t.note,t.currentInfo,t.remark,t.action,...Object.values(core),...terms].join(' ').toLowerCase();
 return !c.query||c.query.split(/\s+/).every(word=>text.includes(word));
}
function closeScheduleOwnerPicker(){$('filter-owner-options').hidden=true;$('filter-owner-toggle').setAttribute('aria-expanded','false')}
$('filter-owner-toggle').onclick=()=>{const el=$('filter-owner-options'),show=el.hidden;closeScheduleOwnerPicker();if(show){const rect=$('filter-owner-toggle').getBoundingClientRect();el.style.left=Math.max(8,Math.min(rect.left,window.innerWidth-260))+'px';el.style.top=Math.min(rect.bottom+4,Math.max(8,window.innerHeight-250))+'px';el.hidden=false;$('filter-owner-toggle').setAttribute('aria-expanded','true')}};
$('filter-owner-options').addEventListener('change',event=>{const el=event.target;if(!el.hasAttribute('data-filter-owner'))return;const value=el.getAttribute('data-filter-owner');if(el.checked)scheduleOwnerFilters.add(value);else scheduleOwnerFilters.delete(value);render()});
document.addEventListener('click',event=>{if(!event.target.closest('.filter-owner-field'))closeScheduleOwnerPicker()});
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeScheduleOwnerPicker()});
window.addEventListener('resize',closeScheduleOwnerPicker);
for(const id of ['filter-project','filter-branch','filter-progress','filter-deadline','filter-from','filter-to','filter-level'])$(id).addEventListener('change',()=>{if(id==='filter-project')$('filter-branch').value='all';render()});
$('filter-clear').onclick=()=>{scheduleOwnerFilters.clear();$('search').value='';for(const id of ['area-filter','status-filter','filter-project','filter-branch','filter-progress','filter-deadline','filter-level'])$(id).value='all';$('filter-from').value='';$('filter-to').value='';closeScheduleOwnerPicker();render()};


function refreshLV2ProgressMode(){
 const raw=state.tasks.find(t=>t.id===editingId),group=state.groups.find(g=>g.id===$('f-group').value),lv2=raw?taskProgressModeSupported(raw):isDatabaseGroup(group)&&$('f-db-level').value==='product';
 $('f-progress-mode-field').hidden=!lv2;
 if(!lv2)return;
 const manual=$('f-progress-mode').value==='manual';$('f-progress').readOnly=!manual;
 if(!manual)$('f-progress').value=raw?summarizeTask({...raw,progressMode:'auto'}).progress??'':'';
 $('f-summary-note').hidden=false;$('f-summary-note').textContent=manual?'ใส่ผลงานเอง 0–100% · แตะช่องผลงานในตารางเพื่อแก้ไขได้':'เฉลี่ย % จากงานย่อยโดยตรง เท่ากันทุกรายการ · ยังไม่กรอกคิดเป็น 0% · ไม่ต้องมีวันที่ครบ';
}
$('f-progress-mode').onchange=refreshLV2ProgressMode;

function refreshGroupProgressMode(){const manual=$('g-progress-mode').value==='manual';$('g-progress').readOnly=!manual;if(!manual){const raw=state.groups.find(g=>g.id===editingGroupId);$('g-progress').value=raw?summarizeGroup({...raw,progressMode:'auto'}).progress??'':''}}
$('g-progress-mode').onchange=refreshGroupProgressMode;
initFollowViewControl();render();saveStatus();setTableExpanded(true);
