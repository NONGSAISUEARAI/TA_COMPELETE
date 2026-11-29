from pathlib import Path
import sys, json, re, copy, shutil, collections

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'skills/rfq-html/scripts'))
from create_rfq import read_model,put_model
target=root/'outputs/pp17_pp18_pp19_header_20261130/BU2-DE-26xxx_PP17-PP18-PP19 ALL BORDER + AC.html'
text=target.read_text(encoding='utf-8')
before=read_model(text)
model=copy.deepcopy(before)
mapping_path=root/'outputs/pp17_pp18_pp19_all_border_ac_20261129/source_mapping.json'
mapping=json.loads(mapping_path.read_text(encoding='utf-8'))
assert len(mapping['rows'])==len(model['current'])==90
counts=collections.Counter()
for row,entry in zip(model['current'],mapping['rows']):
    assert int(row['no'])==entry['item'] and '('+entry['code']+')' in row['description']
    station=re.search(r'PP\d+',entry['sheet'],re.I)[0].upper()
    station_in_code=re.search(r'PP\d+',entry['code'],re.I)
    if station_in_code:assert station_in_code[0].upper()==station
    assert not row['remark'], 'Review existing remark before replacing'
    row['unit']='ชิ้น'
    row['remark']=station
    counts[station]+=1
assert dict(counts)=={'PP17':34,'PP18':32,'PP19':24}
model['document']=copy.deepcopy(model['current'])
for old,new in zip(before['current'],model['current']):
    assert {k:v for k,v in old.items() if k not in ['unit','remark']}=={k:v for k,v in new.items() if k not in ['unit','remark']}
assert model['headers']==before['headers']
backup=target.parent/'history'/(target.stem+'-before-units-stations-20261129.html')
backup.parent.mkdir(exist_ok=True)
if backup.exists():raise FileExistsError(backup)
shutil.copy2(target,backup)
target.write_text(put_model(text,model),encoding='utf-8')
saved=read_model(target.read_text(encoding='utf-8'))
assert all(r['unit']=='ชิ้น' and r['remark'] in counts for r in saved['current'])
assert sum(float(r['qty'] or 0) for r in saved['current'])==649 and saved['pageCount']==5
mapping['unit']='ชิ้น'
mapping['stationRemarkBasis']='part-code station; source sheet for codes without station'
(target.parent/'source_mapping.json').write_text(json.dumps(mapping,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'file':str(target),'unit':'ชิ้น','stationItems':dict(counts),'quantity':649,'pages':5},ensure_ascii=False))
