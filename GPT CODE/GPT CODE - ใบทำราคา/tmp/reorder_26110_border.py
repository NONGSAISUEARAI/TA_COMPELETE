from pathlib import Path
import sys,re,json,copy,hashlib,collections
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'skills/rfq-html/scripts'))
from create_rfq import read_model,put_model
source=Path('C:/TA/PPLINE CKST/C1-C2_Finishes-Reflected Ceiling Plan/Generic/NEW SUM C1/C1 C10/CAD/C10 ทำราคา/BU2-DE-26110_โครงการ MRT PURPLE LINE 4 STATION (PP17 - PP20) PP18 C10 AL.BORDER+ACESSORIES+HOOK ON.html')
text=source.read_text(encoding='utf-8-sig');before=read_model(text);m=copy.deepcopy(before)
slots=[i for i,r in enumerate(m['current']) if str(r.get('no','')).isdigit() and 16<=int(r['no'])<=41]
assert len(slots)==26
order=[('Upper','RC'),('Upper','LC'),('Upper','C'),('Lower','RC'),('Lower','LC'),('Lower','C')]
def key(r):
 match=re.search(r'(Upper|Lower)-Border-(RC|LC|C)-(\d+)',r['description'])
 assert match
 return order.index((match[1],match[2])),int(match[3])
rows=sorted([m['current'][i] for i in slots],key=key)
strip=lambda r:json.dumps({k:v for k,v in r.items() if k!='no'},sort_keys=True,ensure_ascii=False)
assert collections.Counter(map(strip,rows))==collections.Counter(strip(before['current'][i]) for i in slots)
for number,(i,r) in enumerate(zip(slots,rows),16):r['no']=str(number);m['current'][i]=r
m['document']=copy.deepcopy(m['current'])
for i,(old,new) in enumerate(zip(before['current'],m['current'])):
 if i not in slots:assert old==new
assert sum(float(r['qty']) for r in rows)==178
out=root/'outputs/rfq_26110_border_sorted_20261206';out.mkdir(parents=True,exist_ok=True)
target=out/source.name;target.write_text(put_model(text,m),encoding='utf-8')
(out/'update_audit.json').write_text(json.dumps({'source':str(source),'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'output':str(target),'mapping':[{'item':int(r['no']),'description':r['description'],'qty':r['qty'],'length':r['length'],'width':r['width']} for r in rows]},ensure_ascii=False,indent=2),encoding='utf-8')
print('Sorted 26 records; quantities, codes and all rows outside 16-41 preserved.')
