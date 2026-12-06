from pathlib import Path
import sys,json,copy,hashlib
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'skills/rfq-html/scripts'))
from create_rfq import read_model,put_model
source=Path('C:/TA/PPLINE CKST/C1-C2_Finishes-Reflected Ceiling Plan/Generic/NEW SUM C1/C1 C10/CAD/C10 ทำราคา/BU2-DE-26110_โครงการ MRT PURPLE LINE 4 STATION (PP17 - PP20) PP18 C10 AL.BORDER+ACESSORIES+HOOK ON.html')
text=source.read_text(encoding='utf-8-sig');before=read_model(text);m=copy.deepcopy(before)
groups=[('Upper','C',[1138,1162,1786,1882,2278],[4,12,32,20,8]),
('Upper','LC',[1088,1407,1443,1575],[4,1,1,2]),
('Lower','C',[1138,1162,1786,1882,2278],[4,12,32,20,2]),
('Lower','LC',[1162,1481,1517,1650],[4,1,1,2]),
('Lower','RC',[1162,1481,1517,1650],[4,1,1,2]),
('Upper','RC',[1088,1407,1443,1575],[4,1,1,2])]
rows=[];codes=[];mapping=[]
for kind,shape,lengths,quantities in groups:
 for suffix,(length,qty) in enumerate(zip(lengths,quantities),1):
  lower=kind=='Lower';width=200 if lower else 870;number=16+len(rows)
  code=('PJ25-031-PP18-Al.' if lower else 'PJ25-031-PP18-al.')+f'{kind}-Border-{shape}-{suffix:02d}'
  row={k:'' for k in m['columns']}
  row.update(no=str(number),description=f'AL.2.0mm.thk.Sheet {width}x{length}mm. ({code})',materialCode='1',material=m['materials']['1'],thickness='2.0',width=str(width),length=str(length),qty=qty,unit='ชิ้น',specialColor='SA-05611' if lower else 'S2300V',paintType='WET-P or SP' if lower else 'PE or PC',brand='THAI PAINT' if lower else 'AKZO NOBEL',sides='1 ด้าน',remark='PP18 LOWER BORDER' if lower else 'PP18 UPPER BORDER')
  rows.append(row);codes.append(code.upper());mapping.append({'item':number,'code':code,'length':length,'width':width,'qty':qty})
assert len(rows)==26 and len(set(codes))==26 and sum(r['qty'] for r in rows)==178
slots=[i for i,r in enumerate(m['current']) if str(r.get('no','')).isdigit() and 16<=int(r['no'])<=44]
assert len(slots)==29 and slots[-1]-slots[0]==28
prefix=copy.deepcopy(m['current'][:slots[0]]);suffix=copy.deepcopy(m['current'][slots[-1]+1:])
m['current']=prefix+rows+suffix
number=0
for r in m['current']:
 if any(str(r.get(k,'')).strip() for k in ['description','materialCode','qty']):number+=1;r['no']=str(number)
m['document']=copy.deepcopy(m['current'])
assert m['headers']==before['headers'] and m['pageChecks']==before['pageChecks']
assert m['current'][:slots[0]]==before['current'][:slots[0]]
for a,b in zip(m['current'][slots[0]+26:],before['current'][slots[-1]+1:]):
 assert {k:v for k,v in a.items() if k!='no'}=={k:v for k,v in b.items() if k!='no'}
result=put_model(text,m)
out=root/'outputs/rfq_26110_border_updated_20261206';out.mkdir(parents=True,exist_ok=True)
target=out/source.name;target.write_text(result,encoding='utf-8')
audit={'source':str(source),'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'output':str(target),'mapping':mapping,'replacementQuantity':178,'upperQuantity':92,'lowerQuantity':86,'specPending':'Upper first nine source rows contain 1091-1099 H14; retained as reference only, FL stays blank as confirmed.'}
(out/'update_audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'replacementItems':26,'quantity':178,'upper':92,'lower':86,'totalPrimaryItems':number,'pages':m['pageCount'],'file':str(target)},ensure_ascii=False))
