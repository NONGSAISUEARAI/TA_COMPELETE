from pathlib import Path
import sys,json,shutil,datetime,hashlib
root=Path(__file__).resolve().parents[1];sys.path.insert(0,str(root/'skills/rfq-html/scripts'))
from create_rfq import read_model
master=root/'ฟอร์มกลาง/BU2-DE-26xxx-MASTER.html'
source=Path(json.loads((root/'outputs/rfq_26111_thin_focus_20261211/update_audit.json').read_text(encoding='utf-8'))['source'])
def patch(s):
 assert 'function rfqApplyHeaderFonts' not in s
 js='''function rfqApplyHeaderFonts(){
  for(const ink of pages.querySelectorAll('.ink[data-header]')){
    if(!ink.dataset.rfqBaseFontSize)ink.dataset.rfqBaseFontSize=String(parseFloat(ink.style.fontSize));
    const percent=Number(model.cellFontScales?.['header:'+ink.dataset.header]??100);
    ink.style.fontSize=(Number(ink.dataset.rfqBaseFontSize)*percent/100)+'px';
  }
}
pages.addEventListener('click',event=>{
  const ink=event.target.closest('.ink[data-header]');if(!ink)return;
  if(document.getElementById('select-cells').getAttribute('aria-pressed')==='true')document.getElementById('select-cells').click();
  pages.querySelectorAll('.font-target').forEach(el=>el.classList.remove('font-target'));
  ink.classList.add('font-target');rfqFontTargets=['header:'+ink.dataset.header];rfqRefreshFontTargets();
});
'''
 s=s.replace('function rfqSetFontScale(value,delta=false){',js+'\nfunction rfqSetFontScale(value,delta=false){',1)
 s=s.replace('calibrate();rfqRefreshFontTargets();','rfqApplyHeaderFonts();calibrate();rfqRefreshFontTargets();',1)
 s=s.replace('syncHeaders();resize();if(calibrated)calibrate();updateSummary();','syncHeaders();rfqApplyHeaderFonts();resize();if(calibrated)calibrate();updateSummary();',1)
 s=s.replace('.data-cell.font-target{outline:1px solid #178be8;outline-offset:-1px}', '.data-cell.font-target{outline:1px solid #178be8;outline-offset:-1px}.ink[data-header].font-target{outline:none;box-shadow:0 0 0 .35px #568edf}')
 # Remove a transient selection marker from the template in saved HTML.
 s=s.replace("saved.querySelector('#font-target-status').textContent=", "saved.querySelectorAll('.font-target').forEach(el=>el.classList.remove('font-target'));saved.querySelector('#font-target-status').textContent=")
 return s
stamp=datetime.datetime.now().strftime('%Y%m%d-%H%M%S')
text=master.read_text(encoding='utf-8');shutil.copy2(master,master.parent/'history'/(master.stem+'-before-header-font-'+stamp+'.html'));fixed=patch(text);assert read_model(text)==read_model(fixed);master.write_text(fixed,encoding='utf-8');shutil.copy2(master,root/'skills/rfq-html/assets/BU2-DE-26xxx-MASTER.html')
out=root/'outputs/rfq_26111_header_font_20261211';out.mkdir(exist_ok=True,parents=True)
text=source.read_text(encoding='utf-8');fixed=patch(text);assert read_model(text)==read_model(fixed);output=out/source.name;output.write_text(fixed,encoding='utf-8')
(out/'update_audit.json').write_text(json.dumps(dict(source=str(source),sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(),output=str(output)),ensure_ascii=False,indent=2),encoding='utf-8')
for p in [root/'skills/rfq-html/SKILL.md',root/'ฟอร์มกลาง/SKILL.md']:
 s=p.read_text(encoding='utf-8');s+='\nช่องหัวเอกสาร เช่น project/customer/documentNo/dueDay/requester ปรับฟอนต์ได้ด้วยการคลิกข้อความแล้วใช้ตัวปรับฟอนต์เดิม เก็บ key `header:<ชื่อช่อง>` ใน `model.cellFontScales` ใช้ขนาดเดียวกันของหัวข้อนั้นทุกหน้า โดยไม่เปลี่ยนขนาดช่องอื่น ต้องคง `rfqApplyHeaderFonts` และการเรียกหลัง renderPages เพื่อคืนค่าหลัง Save/เปิดใหม่\n';p.write_text(s,encoding='utf-8')
print('Prepared master and 26111 with editable header font sizes')
