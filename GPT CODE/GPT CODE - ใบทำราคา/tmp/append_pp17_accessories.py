from pathlib import Path
import sys, json, copy, shutil, re, collections, argparse, math
import openpyxl

root=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument('--station', choices=['PP17','PP18','PP19'], default='PP17')
args=parser.parse_args()
settings={'PP17':{'ranges':[(16,31,'PANEL'),(53,59,'UPPER&LOWER BORDER')],'items':23,'quantity':17021.93},
          'PP18':{'ranges':[(95,107,'PANEL'),(137,143,'UPPER&LOWER BORDER')],'items':20,'quantity':32259},
          'PP19':{'ranges':[(150,167,'PANEL'),(200,206,'UPPER&LOWER BORDER')],'items':25,'quantity':8999}}
config=settings[args.station]
sys.path.insert(0,str(root/'skills/rfq-html/scripts'))
from create_rfq import read_model,put_model
target=root/'outputs/pp17_pp18_pp19_header_20261130/BU2-DE-26xxx_PP17-PP18-PP19 ALL BORDER + AC.html'
text=target.read_text(encoding='utf-8')
before=read_model(text)
model=copy.deepcopy(before)
actual_before=sum(bool(str(r.get('description','')).strip()) for r in model['current'])
assert not any(r.get('remark')=='Acessories '+args.station for r in model['current']), 'Station accessories already added'
start_index=math.ceil(len(model['current'])/20)*20
first_number=actual_before+1
source=Path('C:/TA/PPLINE CKST/C1-C2_Finishes-Reflected Ceiling Plan/Generic/NEW SUM C1/C1 C10/CAD/C10 MATERIAL TAKEOFF/MATTERIAL TAKE OFF - โครงการ MRT PUPRLE LINE 4 STATION (PP17-PP20) BELOW GROUND - C10 REV01.xlsm')
sheet=openpyxl.load_workbook(source,read_only=True,data_only=True)['MATERAIL TAKE OFF REV01']
material_codes={'GALVANIZED STEEL SHEET':'7','ALUMINIUM EXTRUSION':'5'}
accessories=[];mapping=[];unknown=[]
for start,end,group in config['ranges']:
    for rowno,raw in enumerate(sheet.iter_rows(min_row=start,max_row=end,values_only=True),start):
        name=str(raw[2]).strip()
        code=str(raw[4] or '').strip()
        material=str(raw[3] or '').strip()
        mat_code=material_codes.get(material,'')
        row={key:'' for key in model['columns']}
        number=first_number+len(accessories)
        row.update(no=str(number),description=name+(f' ({code})' if code and code!=name else ''),
                   materialCode=mat_code,material=model['materials'].get(mat_code,''),
                   thickness=str(raw[8]) if raw[8] is not None else '',
                   length=str(raw[7]) if raw[7] is not None else '',
                   qty=raw[11],unit='ชิ้น',remark='Acessories '+args.station)
        length_in_name=re.search(r'(?:LENGTH[-= ]*|\bL\s*=\s*)(\d+(?:\.\d+)?)',name,re.I)
        if length_in_name and not row['length']:row['length']=length_in_name[1]
        # No generic template code represents hot-dip tube/profile or unspecified
        # stainless steel grade. Preserve the supplied material in the description.
        if material and not mat_code and material.upper() not in name.upper():
            row['description']+=' '+material
        if not mat_code:unknown.append(number)
        accessories.append(row)
        mapping.append({'item':number,'modelIndex':start_index+len(accessories)-1,'source':str(source),
                        'sheet':sheet.title,'row':rowno,'group':group,'sourceMaterial':material,
                        'sourceCode':code,'lengthBasis':'name' if length_in_name and raw[7] is None else 'LENGTH column'})
assert len(accessories)==config['items']
assert abs(sum(r['qty'] for r in accessories)-config['quantity'])<1e-8
# Preserve the unused slots at the end of the existing group.
padding=[{key:'' for key in model['columns']} for _ in range(start_index-len(model['current']))]
model['current']=model['current']+padding+accessories
model['document']=copy.deepcopy(model['current'])
model['pageCount']=math.ceil(len(model['current'])/20)
model['pageChecks'] += [copy.deepcopy(model['defaultChecks']) for _ in range(model['pageCount']-len(model['pageChecks']))]
model['headers']['pageNumber']='1/'+str(model['pageCount'])
total_items=actual_before+len(accessories)
result=put_model(text,model).replace(f'ใบขอราคา {len(model["current"])} รายการ',f'ใบขอราคา {total_items} รายการ')
# Explicit page breaks reserve empty slots; numbering follows actual records.
old="row.no=String(section==='primary'?page*20+r+1:r+1);"
new="row.no=String(section==='primary'?model.current.slice(0,page*20+r+1).filter(hasData).length:r+1);"
if old in result:result=result.replace(old,new,1)
else:assert new in result
backup=target.parent/'history'/(target.stem+'-before-'+args.station.lower()+'-accessories-20261129.html')
backup.parent.mkdir(exist_ok=True)
if backup.exists():raise FileExistsError(backup)
shutil.copy2(target,backup)
target.write_text(result,encoding='utf-8')
saved=read_model(target.read_text(encoding='utf-8'))
assert saved['current'][:len(before['current'])]==before['current']
assert all(not r['description'] and not r['no'] for r in saved['current'][len(before['current']):start_index])
assert [r['no'] for r in saved['current'][start_index:]]==list(map(str,range(first_number,total_items+1)))
audit_path=target.parent/'source_mapping.json'
audit=json.loads(audit_path.read_text(encoding='utf-8'))
audit['rows']+=mapping
audit['accessories'+args.station]={'firstPage':start_index//20+1,'items':len(accessories),
                        'quantity':config['quantity'],'missingMaterialCodeItems':unknown,
                        'fractionalQuantityItems':[int(r['no']) for r in accessories if float(r['qty'])%1]}
if args.station=='PP17':audit['accessoriesPP17']['codeToVerify']={'item':107,'value':'ST 1x12'}
audit_path.write_text(json.dumps(audit,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'file':str(target),'accessories':len(accessories),'firstPage':start_index//20+1,
                  'itemRange':[first_number,total_items],'totalItems':total_items,
                  'pages':model['pageCount'],'unknownMaterialCodeItems':unknown},ensure_ascii=False))
