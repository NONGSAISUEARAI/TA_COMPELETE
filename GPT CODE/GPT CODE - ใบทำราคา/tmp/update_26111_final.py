from pathlib import Path
import sys,re,json,copy,hashlib,collections
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'skills/rfq-html/scripts'))
from create_rfq import read_model,put_model
source=Path('C:/TA/PPLINE CKST/C1&C2_0121-1 Update (29.01.26) PPedit/MRT ABOVE GROUND ขอราคา/BU2-DE-26111/BU2-DE-26111_MRT PURPLE LINE 4 STATION ABOVE GROUND_PERFORMANCE LOUVER PANEL.html')
raw=Path('C:/Users/popul/.codex/attachments/eb9e7fa4-d764-4574-8137-03208ed4721c/ข้อความที่วาง.txt')
text=source.read_text(encoding='utf-8');model=read_model(text);before=copy.deepcopy(model)
groups={};warnings=[]
pattern=r'(PL-\d+V)\s+SIZE"?\s*(\d+)x(\d+)mm\.\s*(CONNER-VAR|TYP-VAR|CONNER|TYP)\s+(RAL-\d+)\s+(PP\d+ ENT\d+|IV01|VS01)\s+(.+)'
for ln,line in enumerate(raw.read_text(encoding='utf-8-sig').splitlines(),1):
 if not line.strip():continue
 cells=line.split('\t');assert len(cells)==4
 for i in (0,2):
  if cells[i]=='0':continue
  match=re.fullmatch(pattern,cells[i]);assert match,cells[i]
  product,w,l,kind,color,loc,typ=match.groups();w=int(w);l=int(l);typ=typ.replace('TPYE','TYPE')
  try:q=int(cells[i+1])
  except ValueError:
   assert (w,l,loc)==(1550,1456,'PP18 ENT4')
   q=2;warnings.append('1550x1456 PP18 ENT4 quantity 2 retained provisionally from previous preview; malformed latest source quantity')
  key=(product,w,l,kind,color,loc,typ)
  if key not in groups:groups[key]=dict(product=product,w=w,l=l,kind=kind,color=color,loc=loc,type=typ,q=0,sources=[])
  groups[key]['q']+=q;groups[key]['sources'].append(dict(line=ln,side=i//2,qty=q,raw=cells[i]))
locs=['PP18 ENT2','PP18 ENT4','PP19 ENT1','IV01','VS01'];kinds=['CONNER','TYP','CONNER-VAR','TYP-VAR']
items=sorted(groups.values(),key=lambda a:(locs.index(a['loc']),kinds.index(a['kind']),a['w'],a['l'],a['type']))
assert len(items)==53 and sum(a['q'] for a in items)==166
merged=[]
for a in items:
 if merged and a['loc']=='IV01' and (a['w'],a['l']) in [(1300,1147),(1380,1147)] and all(a[k]==merged[-1][k] for k in ['product','w','l','kind','color','loc']):
  b=merged[-1];b['q']+=a['q'];b['sources']+=a['sources']
  b['type']={'TYPE 125 (CONNER)':'TYPE 125, 151 (CONNER)','TYPE 38':'TYPE 38, 39'}[b['type']]
 else:merged.append(copy.deepcopy(a))
rows=[]
for n,a in enumerate(merged,1):
 r={k:'' for k in model['columns']}
 r.update(no=str(n),description=f"{a['product']} SIZE {a['w']}x{a['l']}mm.",materialCode='6',material=model['materials']['6'],width=str(a['w']),length=str(a['l']),specialColor=a['color'],paintType='PE or PC',brand='SHERWIN',qty=a['q'],unit='ชิ้น',remark=a['loc']+' '+a['type'])
 rows.append(r)
assert len(rows)==51 and sum(r['qty'] for r in rows)==166
assert not any(before.get('secondary',[])), 'Unexpected secondary rows: preserve and review'
model.update(current=rows,document=copy.deepcopy(rows),original=[],new=[],pageCount=3,mode='document')
model['headers']['pageNumber']='1/3'
checks=before.get('pageChecks',[])
model['pageChecks']=[copy.deepcopy(checks[i] if i<len(checks) else before['defaultChecks']) for i in range(3)]
assert {k:v for k,v in model['headers'].items() if k!='pageNumber'}=={k:v for k,v in before['headers'].items() if k!='pageNumber'}
out=root/'outputs/rfq_26111_updated_20261211';out.mkdir(parents=True,exist_ok=True)
output=out/source.name;output.write_text(put_model(text,model),encoding='utf-8')
assert read_model(output.read_text(encoding='utf-8'))['current']==rows
audit=dict(source=str(source),sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(),output=str(output),rows=rows,groups=merged,warnings=warnings,oldRows=len(before['current']),items=51,quantity=166,pages=3)
(out/'update_audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({k:audit[k] for k in ['output','oldRows','items','quantity','pages','warnings']},ensure_ascii=False))
