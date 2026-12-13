from pathlib import Path
import re,shutil,datetime
root=Path(__file__).resolve().parents[1];p=root/'ฟอร์มกลาง/BU2-DE-26xxx-MASTER.html';s=p.read_text(encoding='utf-8')
shutil.copy2(p,p.parent/'history'/(p.stem+'-before-cell-font-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.html'))
s=s.replace('aria-label="ปรับขนาดฟอนต์ข้อมูลในตาราง"','aria-label="ปรับขนาดฟอนต์เฉพาะช่องที่เลือก"')
s=s.replace('<button type="button" id="font-smaller"','<button type="button" id="font-pick">เลือกช่องปรับฟอนต์</button><span id="font-target-status" aria-live="polite">ยังไม่ได้เลือกช่อง</span>\n<button type="button" id="font-smaller"')
s=s.replace('ฟอนต์ข้อมูล <input','ฟอนต์ช่องที่เลือก <input').replace('50–150% ใช้กับข้อมูลในตาราง หน้าจอ พิมพ์ และ PDF','เลือกช่องก่อน ปรับเฉพาะช่องที่เลือก 50–150% ใช้กับหน้าจอ พิมพ์ และ PDF').replace('คืนขนาดฟอนต์ข้อมูลเป็น 100%','คืนขนาดฟอนต์เฉพาะช่องที่เลือกเป็น 100%')
start=s.index('function rfqFontScale(){');end=s.index('function renderRows(paper,page,section){',start)
js='''let rfqFontTargets=[];
function rfqCellFontId(page,section,row,column){return [page,section,row,column].join(':');}
function rfqFontScale(page,section,row,column){
  const value=Number(model.cellFontScales?.[rfqCellFontId(page,section,row,column)]??100);
  return Number.isFinite(value)?Math.max(50,Math.min(150,value)):100;
}
function rfqRefreshFontTargets(){
  const input=document.getElementById('font-scale');
  const values=rfqFontTargets.map(id=>Number(model.cellFontScales?.[id]??100));
  const common=values.length&&values.every(v=>v===values[0])?values[0]:null;
  input.value=common===null?'':String(common);input.placeholder=values.length?'หลายขนาด':'เลือกช่อง';input.disabled=!values.length;
  document.getElementById('font-target-status').textContent=values.length?`เลือก ${values.length} ช่อง`:'ยังไม่ได้เลือกช่อง';
  for(const id of ['font-smaller','font-larger','font-reset'])document.getElementById(id).disabled=!values.length;
}
function rfqSetFontScale(value,delta=false){
  if(!rfqFontTargets.length||!Number.isFinite(value)){rfqRefreshFontTargets();return;}
  model.cellFontScales=model.cellFontScales||{};
  for(const id of rfqFontTargets){
    const original=Number(model.cellFontScales[id]??100);
    const next=Math.round(Math.max(50,Math.min(150,delta?original+value:value)));
    if(next===100)delete model.cellFontScales[id];else model.cellFontScales[id]=next;
  }
  for(const cell of pages.querySelectorAll('.data-cell .ink')){
    const {page,section,row,column:key}=cell.dataset;
    if(!rfqFontTargets.includes(rfqCellFontId(page,section,row,key)))continue;
    const original=key==='description'?4.68:6.36;
    const base=key==='description'?5.46:key==='material'?5.82:['no','materialCode','thickness','special','height'].includes(key)?6.42:6.30;
    const size=original*rfqFontScale(page,section,row,key)/100;
    cell.style.fontSize=size+'px';cell.style.top=(base+(size-original)*0.65)+'px';
  }
  calibrate();rfqRefreshFontTargets();
}
document.getElementById('font-pick').addEventListener('click',()=>{if(document.getElementById('select-cells').getAttribute('aria-pressed')!=='true')document.getElementById('select-cells').click();});
document.getElementById('font-scale').addEventListener('change',event=>rfqSetFontScale(event.target.value.trim()===''?NaN:Number(event.target.value)));
document.getElementById('font-smaller').addEventListener('click',()=>rfqSetFontScale(-5,true));
document.getElementById('font-larger').addEventListener('click',()=>rfqSetFontScale(5,true));
document.getElementById('font-reset').addEventListener('click',()=>rfqSetFontScale(100));
document.addEventListener('rfq-cell-selection-change',event=>{rfqFontTargets=event.detail;rfqRefreshFontTargets();});
pages.addEventListener('click',event=>{
  if(document.getElementById('select-cells').getAttribute('aria-pressed')==='true')return;
  const ink=event.target.closest('.data-cell')?.querySelector('[data-column]');if(!ink)return;
  pages.querySelectorAll('.font-target').forEach(el=>el.classList.remove('font-target'));
  ink.closest('.data-cell').classList.add('font-target');
  const {page,section,row,column}=ink.dataset;
  rfqFontTargets=[rfqCellFontId(page,section,row,column)];rfqRefreshFontTargets();
});
new MutationObserver(()=>{rfqFontTargets=[];rfqRefreshFontTargets();}).observe(pages,{childList:true});

'''
s=s[:start]+js+s[end:]
s=s.replace('originalFontSize*rfqFontScale()/100','originalFontSize*rfqFontScale(page,section,row,key)/100')
s=s.replace('renderPages();resize();rfqSetFontScale(rfqFontScale());','renderPages();resize();rfqRefreshFontTargets();')
needle="document.getElementById('selection-sum').textContent = format.format(Object.is(sum, -0) ? 0 : sum);"
assert s.count(needle)==1;s=s.replace(needle,needle+"\n    document.dispatchEvent(new CustomEvent('rfq-cell-selection-change',{detail:[...selected]}));")
needle="saved.querySelector('#pages').replaceChildren();"
s=s.replace(needle,"saved.querySelector('#font-target-status').textContent='ยังไม่ได้เลือกช่อง';saved.querySelector('#font-scale').value='';\n  "+needle)
s=s.replace('</head>','<style>@media screen{.data-cell.font-target{outline:1px solid #178be8;outline-offset:-1px}}</style>\n</head>')
p.write_text(s,encoding='utf-8');shutil.copy2(p,root/'skills/rfq-html/assets/BU2-DE-26xxx-MASTER.html')
for doc in [root/'skills/rfq-html/SKILL.md',root/'ฟอร์มกลาง/SKILL.md']:
 t=doc.read_text(encoding='utf-8');a=t.index('## ปรับขนาดฟอนต์ข้อมูล');b=t.index('## การแสดงตัวอย่างในแชต',a)
 t=t[:a]+'''## ปรับขนาดฟอนต์เฉพาะช่อง

ฟอร์มกลาง BU2-DE ปรับฟอนต์แยกแต่ละช่อง คลิกช่องปกติหรือกดเลือกช่องปรับฟอนต์แล้วใช้การเลือกเซลล์เดิม (ลาก / Ctrl / Shift) เพื่อเลือกหลายช่อง ปุ่ม A− / A+ ปรับครั้งละ 5% ของแต่ละช่อง ช่องตัวเลขกำหนด 50–150% และคืนค่ารีเซ็ตเฉพาะช่องที่เลือกเป็น 100% เมื่อเลือกหลายช่องต่างขนาดให้แสดงช่องตัวเลขว่างพร้อมข้อความหลายขนาด เก็บค่าต่างจาก 100% ใน `model.cellFontScales` โดย key เป็น page:section:row:column ไม่เปลี่ยนข้อมูลหรือฟอนต์ช่องอื่น การสร้าง/เพิ่มหน้าต้องอ่านขนาดต่อช่องผ่าน `rfqFontScale` และคง event `rfq-cell-selection-change` ค่ามีผลกับหน้าจอ พิมพ์ PDF และ Save/เปิดใหม่ ส่วน Excel คงฟอนต์ต้นแบบเดิม ไม่ใช้ตัวปรับขนาดทั้งตาราง

'''+t[b:];doc.write_text(t,encoding='utf-8')
print('Updated cell font controls and documentation')
