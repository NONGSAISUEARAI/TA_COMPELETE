from pathlib import Path
import datetime,shutil
root=Path(__file__).resolve().parents[1]
p=root/'ฟอร์มกลาง/BU2-DE-26xxx-MASTER.html'
text=p.read_text(encoding='utf-8')
assert 'id="rfq-font-controls"' not in text
history=p.parent/'history';history.mkdir(exist_ok=True)
stamp=datetime.datetime.now().strftime('%Y%m%d-%H%M%S')
shutil.copy2(p,history/(p.stem+'-before-font-controls-'+stamp+'.html'))
controls='''<span id="rfq-font-controls" role="group" aria-label="ปรับขนาดฟอนต์ข้อมูลในตาราง" style="display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap">
<button type="button" id="font-smaller" aria-label="ลดขนาดฟอนต์ข้อมูล">A−</button>
<label>ฟอนต์ข้อมูล <input id="font-scale" type="number" min="50" max="150" step="5" value="100" style="width:54px;font:12px Tahoma,sans-serif;padding:6px;border:1px solid #a3b1be;border-radius:4px" aria-label="ขนาดฟอนต์ข้อมูลเป็นเปอร์เซ็นต์" title="50–150% ใช้กับข้อมูลในตาราง หน้าจอ พิมพ์ และ PDF">%</label>
<button type="button" id="font-larger" aria-label="เพิ่มขนาดฟอนต์ข้อมูล">A+</button>
<button type="button" id="font-reset" title="คืนขนาดฟอนต์ข้อมูลเป็น 100%">คืนค่า</button>
</span>
'''
needle='<button type="button" id="dark-mode"'
assert text.count(needle)==1
text=text.replace(needle,controls+needle)
needle="const fontSize=key==='description'?4.68:6.36;"
assert text.count(needle)==1
text=text.replace(needle,"const originalFontSize=key==='description'?4.68:6.36;\n      const fontSize=originalFontSize*rfqFontScale()/100;")
needle='top:${base}px;font-family:${family};font-size:${fontSize}px;'
assert text.count(needle)==1
text=text.replace(needle,'top:${base+(fontSize-originalFontSize)*0.65}px;font-family:${family};font-size:${fontSize}px;')
needle='function renderRows(paper,page,section){'
functions='''function rfqFontScale(){
  const value=Number(model.fontScale??100);
  return Number.isFinite(value)?Math.max(50,Math.min(150,value)):100;
}
function rfqSetFontScale(value){
  if(!Number.isFinite(value))value=rfqFontScale();
  model.fontScale=Math.round(Math.max(50,Math.min(150,value)));
  const input=document.getElementById('font-scale');
  input.value=String(model.fontScale);input.setAttribute('value',input.value);
  document.getElementById('font-smaller').disabled=model.fontScale<=50;
  document.getElementById('font-larger').disabled=model.fontScale>=150;
  for(const cell of pages.querySelectorAll('.data-cell .ink')){
    const original=cell.dataset.column==='description'?4.68:6.36;
    const key=cell.dataset.column;
    const base=key==='description'?5.46:key==='material'?5.82:['no','materialCode','thickness','special','height'].includes(key)?6.42:6.30;
    const size=original*model.fontScale/100;
    cell.style.fontSize=size+'px';cell.style.top=(base+(size-original)*0.65)+'px';
  }
  calibrate();
}
document.getElementById('font-scale').addEventListener('change',event=>rfqSetFontScale(event.target.value.trim()===''?rfqFontScale():Number(event.target.value)));
document.getElementById('font-smaller').addEventListener('click',()=>rfqSetFontScale(rfqFontScale()-5));
document.getElementById('font-larger').addEventListener('click',()=>rfqSetFontScale(rfqFontScale()+5));
document.getElementById('font-reset').addEventListener('click',()=>rfqSetFontScale(100));

'''
text=text.replace(needle,functions+needle)
needle='renderPages();resize();'
assert text.count(needle)==1
text=text.replace(needle,'renderPages();resize();rfqSetFontScale(rfqFontScale());')
# Match the existing dark toolbar controls without changing document/print colors.
text=text.replace('.toolbar button,.toolbar select,.file-settings input,','.toolbar button,.toolbar select,#font-scale,.file-settings input,')
p.write_text(text,encoding='utf-8')
portable=root/'skills/rfq-html/assets/BU2-DE-26xxx-MASTER.html'
shutil.copy2(portable,history/('portable-BU2-DE-before-font-controls-'+stamp+'.html'))
shutil.copy2(p,portable)
print(p)
