from pathlib import Path
import sys,json,copy,math
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'skills/rfq-html/scripts'))
from create_rfq import read_model,put_model
source=Path('C:/TA/PPLINE CKST/C1-C2_Finishes-Reflected Ceiling Plan/Generic/NEW SUM C1/C1 C10/CAD/C10 ทำราคา/BU2-DE-26109_โครงการ MRT PURPLE LINE 4 STATION (PP17 - PP20) PP19 C10 AL.BORDER+ACESSORIES.html')
text=source.read_text(encoding='utf-8-sig');m=read_model(text);old=copy.deepcopy(m)
records=[r for r in m['current'] if str(r.get('no','')).isdigit()]
assert len([r for r in records if 22<=int(r['no'])<=49])==28
rows=[]
groups=[('Lower','RC',[1,2,3,4],[1149,1460,1475,2125],[12,1,1,10]),('Lower','LC',[1,2,3,4],[1149,1460,1475,2125],[12,1,1,10]),('Lower','C',[1,2,3],[1149,1200,2400],[8,36,4]),('Upper','RC',[0,0,0,0],[1149,1460,1475,2125],[12,1,1,10]),('Upper','C',[1,2,3],[1149,1200,2400],[36,4,18]),('Upper','LC',[4,3,1,2],[2125,1475,1149,1460],[10,1,12,1])]
for kind,shape,indices,lengths,quantities in groups:
 for index,length,qty in zip(indices,lengths,quantities):
  lower=kind=='Lower';width=200 if lower else 671
  prefix='PJ25-031-pp19-Al.' if lower else 'PJ25-031-PP19-al.'
  code=f'{prefix}{kind}-Border-{shape}-{index:02d}'
  r={k:'' for k in m['columns']}
  r.update(no=str(22+len(rows)),description=f'AL.2.0mm.thk.Sheet {width}x{length}mm. ({code})',materialCode='1',material=m['materials']['1'],thickness='2.0',width=str(width),length=str(length),qty=qty,unit='ชิ้น',specialColor='NS-1S-E0114' if lower else 'SA-50611',paintType=('' if shape=='RC' else 'PE or PC') if lower else 'WET-P or SP',brand='CORNEL' if lower else 'THAI PAINT',sides='1 ด้าน',remark='PP19 LOWER BORDER' if lower else 'PP19 UPPER BORDER')
  rows.append(r)
assert len(rows)==22 and sum(r['qty'] for r in rows)==202
before=[r for r in records if int(r['no'])<22];after=[r for r in records if int(r['no'])>49]
m['current']=before+rows+after
for i,r in enumerate(m['current'],1):r['no']=str(i)
m['document']=copy.deepcopy(m['current'])
m['pageCount']=max(old['pageCount'],math.ceil(len(m['current'])/20));m['headers']['pageNumber']='1/'+str(m['pageCount'])
result=put_model(text,m)
out=root/'outputs/rfq_26109_border_updated_20261206';out.mkdir(parents=True,exist_ok=True)
target=out/source.name
target.write_text(result,encoding='utf-8')
assert read_model(result)['current'][:21]==old['current'][:21]
for a,b in zip(after,[r for r in old['current'] if str(r.get('no','')).isdigit() and int(r['no'])>49]):assert {k:v for k,v in a.items() if k!='no'}=={k:v for k,v in b.items() if k!='no'}
print(json.dumps({'output':str(target),'newItems':len(m['current']),'replacementQuantity':202,'pages':m['pageCount']},ensure_ascii=False))
