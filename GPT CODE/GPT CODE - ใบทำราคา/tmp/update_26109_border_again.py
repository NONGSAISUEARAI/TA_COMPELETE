from pathlib import Path
import sys,json,copy,hashlib
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'skills/rfq-html/scripts'))
from create_rfq import read_model,put_model
source=Path('C:/TA/PPLINE CKST/C1-C2_Finishes-Reflected Ceiling Plan/Generic/NEW SUM C1/C1 C10/CAD/C10 ทำราคา/BU2-DE-26109_โครงการ MRT PURPLE LINE 4 STATION (PP17 - PP20) PP19 C10 AL.BORDER+ACESSORIES.html')
text=source.read_text(encoding='utf-8-sig');before=read_model(text);m=copy.deepcopy(before)
groups=[('Upper','LC',[1155,1366,1381,2031],[12,1,1,10],['A1FD8D','A1FDA1','A1FDB5','A1FDC9']),
('Upper','RC',[1155,1366,1381,2031],[12,1,1,10],['91609C','9160A9','9160B6','9160C3']),
('Upper','C',[1149,1200,2400],[36,4,18],['9161DB','9161E8','9161F5']),
('Lower','RC',[1149,1460,1475,2125],[12,1,1,10],['A17F74','A17F88','A17F9C','A17FB0']),
('Lower','LC',[1149,1460,1475,2125],[12,1,1,10],['A17E70','A17E84','A17E98','A17EAC']),
('Lower','C',[1149,1200,2400],[36,4,18],['A17D80','A17D94','A17DA8'])]
rows=[];mapping=[];codes=[]
for kind,shape,lengths,quantities,handles in groups:
 for suffix,(length,qty,handle) in enumerate(zip(lengths,quantities,handles),1):
  lower=kind=='Lower';width=200 if lower else 671
  code=('PJ25-031-pp19-Al.' if lower else 'PJ25-031-PP19-al.')+f'{kind}-Border-{shape}-{suffix:02d}'
  row={k:'' for k in m['columns']};number=22+len(rows)
  row.update(no=str(number),description=f'AL.2.0mm.thk.Sheet {width}x{length}mm. ({code})',materialCode='1',material=m['materials']['1'],thickness='2.0',width=str(width),length=str(length),qty=qty,unit='ชิ้น',specialColor='NS-1S-E0114' if lower else 'SA-50611',paintType='PE or PC' if lower else 'WET-P or SP',brand='CORNEL' if lower else 'THAI PAINT',sides='1 ด้าน',remark='PP19 LOWER BORDER' if lower else 'PP19 UPPER BORDER')
  rows.append(row);codes.append(code.upper());mapping.append({'item':number,'handle':handle,'code':code,'qty':qty,'width':width,'length':length,'source':'user table, latest correction'})
assert len(rows)==22 and len(set(codes))==22 and sum(r['qty'] for r in rows)==212
slots=[i for i,r in enumerate(m['current']) if str(r.get('no','')).isdigit() and 22<=int(r['no'])<=43]
assert len(slots)==22
for slot,row in zip(slots,rows):m['current'][slot]=row
m['document']=copy.deepcopy(m['current'])
for i,(a,b) in enumerate(zip(before['current'],m['current'])):
 if i not in slots:assert a==b
assert m['headers']==before['headers'] and m['pageChecks']==before['pageChecks']
result=put_model(text,m)
out=root/'outputs/rfq_26109_border_updated_again_20261206';out.mkdir(parents=True,exist_ok=True)
target=out/source.name;target.write_text(result,encoding='utf-8')
audit={'source':str(source),'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'output':str(target),'mapping':mapping,'replacementQuantity':212,'upperQuantity':106,'lowerQuantity':106}
(out/'update_audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'output':str(target),'replacementItems':22,'quantity':212,'upper':106,'lower':106,'pages':m['pageCount']},ensure_ascii=False))
