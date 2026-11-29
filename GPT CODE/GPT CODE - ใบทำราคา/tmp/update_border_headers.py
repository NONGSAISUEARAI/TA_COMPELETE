from pathlib import Path
import sys, copy, json, hashlib

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'skills/rfq-html/scripts'))
from create_rfq import read_model,put_model
source=Path('C:/Users/popul/Downloads/BU2-DE-26xxx_PP17-PP18-PP19 ALL BORDER + AC.html')
text=source.read_text(encoding='utf-8-sig')
before=read_model(text)
model=copy.deepcopy(before)
reference=root/'เรียนรู้การทำถาดไฟ/outputs/rfq_26106_sorted_20261125/BU2-DE-26106_โครงการ MRT PURPLE LINE 4 STATION (PP17 - PP20) ถาดไฟ VA และ SOLID.html'
old_headers=read_model(reference.read_text(encoding='utf-8'))['headers']
assert old_headers['job']==model['headers']['job']=='PJ25-031'
model['headers'].update(project=old_headers['project'],customer='CKST',requester=old_headers['requester'],requestDate='30/11/26')
out=root/'outputs/pp17_pp18_pp19_header_20261130'
out.mkdir(parents=True,exist_ok=True)
target=out/source.name
with target.open('x',encoding='utf-8') as f:f.write(put_model(text,model))
saved=read_model(target.read_text(encoding='utf-8'))
assert saved['headers']==model['headers']
assert {k:v for k,v in before.items() if k!='headers'}=={k:v for k,v in saved.items() if k!='headers'}
(out/'header_update.json').write_text(json.dumps({'source':str(source),'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'reference':str(reference),'updatedHeaders':{k:model['headers'][k] for k in ['project','customer','requester','requestDate']}},ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'file':str(target),'headers':saved['headers'],'items':len(saved['current']),'quantity':sum(float(r['qty'] or 0) for r in saved['current'])},ensure_ascii=False))
