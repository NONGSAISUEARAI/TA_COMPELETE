from pathlib import Path
import sys,copy,json,hashlib
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'skills/rfq-html/scripts'))
from create_rfq import read_model,put_model
source=Path('C:/TA/PPLINE CKST/C1-C2_Finishes-Reflected Ceiling Plan/Generic/NEW SUM C1/C1 C10/CAD/C10 ทำราคา/BU2-DE-26110_โครงการ MRT PURPLE LINE 4 STATION (PP17 - PP20) PP18 C10 AL.BORDER+ACESSORIES+HOOK ON.html')
text=source.read_text(encoding='utf-8-sig');before=read_model(text);m=copy.deepcopy(before)
assert max(int(r['no']) for r in m['current'] if str(r.get('no','')).isdigit())==146
assert len(m['current'])==146
specs=[('PJ25-031-Al-plate-13',331,1900,0,False,''),('PJ25-031-Al-plate-12',331,1900,0,False,''),('PJ25-031-Al-plate-11',312,1900,0,False,''),
('PJ25-031-PP18-Al.PANEL-SET-A-001',300,1900,0,True,''),('PJ25-031-PP18-Al.PANEL-SET-C-001',300,1900,0,True,''),('PJ25-031-PP18-Al.PANEL-SET-B-001',300,1900,'',True,''),
('PJ25-031-Al-plate-09',80,127,0,False,'PP18 UPPER BORDER'),('PJ25-031-Al-plate-08',80,143,0,False,'PP18 UPPER BORDER'),('PJ25-031-Al-plate-07',50,90,0,False,'PP18 UPPER BORDER'),('PJ25-031-Al-plate-06',90,90,0,False,'PP18 UPPER BORDER'),('PJ25-031-Al-plate-05',140,140,0,False,'PP18 UPPER BORDER')]
rows=[]
for number,(code,width,length,qty,wet,remark) in enumerate(specs,147):
 r={k:'' for k in m['columns']}
 r.update(no=str(number),description=f'AL.2.0mm.thk.Sheet {width}x{length}mm. ({code})',materialCode='1',material=m['materials']['1'],thickness='2.0',width=str(width),length=str(length),qty=qty,unit='ชิ้น',specialColor='SA-05611' if wet else 'S2300V',paintType='WET-P or SP' if wet else 'PE or PC',brand='THAI PAINT' if wet else 'AKZO NOBEL',sides='1 ด้าน',remark=remark)
 rows.append(r)
m['current']+=rows;m['document']=copy.deepcopy(m['current'])
assert len(m['current'])==157 and m['pageCount']==8
assert m['current'][:146]==before['current']
assert len([r for r in rows if r['qty']==0])==10 and rows[5]['qty']==''
out=root/'outputs/rfq_26110_plates_added_20261206';out.mkdir(parents=True,exist_ok=True)
target=out/source.name;target.write_text(put_model(text,m),encoding='utf-8')
assert read_model(target.read_text(encoding='utf-8'))==m
(out/'update_audit.json').write_text(json.dumps({'source':str(source),'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'output':str(target),'addedRows':rows},ensure_ascii=False,indent=2),encoding='utf-8')
print('Prepared items 147-157; 10 zero quantities and 1 blank retained. Existing 146 rows and headers preserved.')
