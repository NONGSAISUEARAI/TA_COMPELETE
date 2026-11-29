from pathlib import Path
import sys, json, re, copy, shutil
import openpyxl

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'skills/rfq-html/scripts'))
from create_rfq import read_model,put_model
target=root/'outputs/pp17_pp18_pp19_all_border_ac_20261129/BU2-DE-26xxx_PP17-PP18-PP19 ALL BORDER + AC.html'
text=target.read_text(encoding='utf-8')
model=read_model(text)
before=copy.deepcopy(model)
updates=[]
for row in model['current']:
    if str(row.get('length','')).strip(): continue
    dimensions=re.search(r'([\d.]+)x([\d.]+)mm',row['description'])
    if not dimensions:raise ValueError('No dimensions in item '+row['no'])
    row['length']=dimensions[2]
    updates.append({'item':int(row['no']),'length':dimensions[2],'basis':'part name; user confirmed'})
assert len(updates)==11
model['document']=copy.deepcopy(model['current'])
for old,new in zip(before['current'],model['current']):
    assert {k:v for k,v in old.items() if k!='length'}=={k:v for k,v in new.items() if k!='length'}
backup=target.parent/'history'/(target.stem+'-before-lengths-from-names-20261129.html')
backup.parent.mkdir(exist_ok=True)
if backup.exists():raise FileExistsError(backup)
shutil.copy2(target,backup)
target.write_text(put_model(text,model),encoding='utf-8')
saved=read_model(target.read_text(encoding='utf-8'))
assert all(str(r['length']).strip() for r in saved['current'])
assert sum(r['qty'] for r in saved['current'])==649 and len(saved['current'])==90 and saved['pageCount']==5
mapping_path=target.parent/'source_mapping.json'
mapping=json.loads(mapping_path.read_text(encoding='utf-8'))
mapping['resolvedLengthConflicts']=[{**c,'resolution':'use length from part name; user confirmed','resolvedLength':next(u['length'] for u in updates if u['item']==c['item'])} for c in mapping.pop('lengthConflicts')]
mapping['lengthConflicts']=[]
mapping_path.write_text(json.dumps(mapping,ensure_ascii=False,indent=2),encoding='utf-8')
source=openpyxl.load_workbook(mapping['source'],read_only=True,data_only=True)
missing_spec=[]
for entry in mapping['rows']:
    if not source[entry['sheet']].cell(entry['row'],11).value:missing_spec.append(entry['item'])
print(json.dumps({'filledLengths':updates,'missingUnits':sum(not r['unit'] for r in saved['current']),
 'missingPaintType':mapping['missingPaintTypeItems'],'duplicateCodes':mapping['duplicateCodes'],
 'missingSpecCount':len(missing_spec),'headers':saved['headers']},ensure_ascii=False))
