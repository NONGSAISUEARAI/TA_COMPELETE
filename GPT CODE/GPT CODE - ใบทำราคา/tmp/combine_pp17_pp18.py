from pathlib import Path
import sys, json, hashlib

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'skills/rfq-html/scripts'))
from create_rfq import create,read_model

sources=[root/'outputs/pp17_all_border_ac_updated_20261129/BU2-DE-26xxx_PP17 ALL BORDER + AC.html',
         root/'outputs/pp18_all_border_ac_20261129/BU2-DE-26xxx_PP18 ALL BORDER + AC.html']
models=[read_model(p.read_text(encoding='utf-8')) for p in sources]
rows=[r for m in models for r in m['current']]
assert len(rows)==66 and sum(r['qty'] for r in rows)==431
master=root/'ฟอร์มกลาง/BU2-DE-26xxx-MASTER.html'
before=hashlib.sha256(master.read_bytes()).hexdigest()
name='BU2-DE-26xxx_PP17-PP18 ALL BORDER + AC'
payload={'headers':models[0]['headers'],'rows':rows,'checks':models[0]['defaultChecks'],'fileName':name}
text,report=create(master.read_text(encoding='utf-8'),payload)
out=root/'outputs/pp17_pp18_all_border_ac_20261129'
out.mkdir(parents=True,exist_ok=True)
target=out/(name+'.html')
with target.open('x',encoding='utf-8') as f:f.write(text)
m=read_model(target.read_text(encoding='utf-8'))
assert [r['no'] for r in m['current']]==list(map(str,range(1,67)))
assert m['pageCount']==4
for i,(before_row,after_row) in enumerate(zip(rows,m['current']),1):
    assert {k:v for k,v in before_row.items() if k!='no'}=={k:v for k,v in after_row.items() if k!='no'}
assert hashlib.sha256(master.read_bytes()).hexdigest()==before
mapping=[];conflicts=[];offset=0
for source in sources:
    original=json.loads((source.parent/'source_mapping.json').read_text(encoding='utf-8'))
    mapping.extend([{**r,'item':r['item']+offset} for r in original['rows']])
    for c in original['lengthConflicts']:
        match=next(r for r in original['rows'] if r['row']==c['row'])
        conflicts.append({**c,'sheet':match['sheet'],'item':match['item']+offset})
    offset+=len(original['rows'])
(out/'source_mapping.json').write_text(json.dumps({'source':original['source'],'sourceSha256':original['sourceSha256'],'rows':mapping,'lengthConflicts':conflicts},ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'file':str(target),**report,'blankLengthItems':[c['item'] for c in conflicts]},ensure_ascii=False))
