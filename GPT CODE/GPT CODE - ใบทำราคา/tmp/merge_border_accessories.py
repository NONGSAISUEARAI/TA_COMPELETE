from pathlib import Path
import sys, json, copy, shutil
import openpyxl

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'skills/rfq-html/scripts'))
from create_rfq import read_model,put_model
target=root/'outputs/pp17_pp18_pp19_header_20261130/BU2-DE-26xxx_PP17-PP18-PP19 ALL BORDER + AC.html'
text=target.read_text(encoding='utf-8')
before=read_model(text)
assert sum(bool(r.get('description')) for r in before['current'])==133
source=Path('C:/TA/PPLINE CKST/C1-C2_Finishes-Reflected Ceiling Plan/Generic/NEW SUM C1/C1 C10/CAD/C10 MATERIAL TAKEOFF/MATTERIAL TAKE OFF - โครงการ MRT PUPRLE LINE 4 STATION (PP17-PP20) BELOW GROUND - C10 REV01.xlsm')
sheet=openpyxl.load_workbook(source,read_only=True,data_only=True)['MATERAIL TAKE OFF REV01']
specs=[
 {'name':'HOT-DIP GALVANIZED STEEL 25X50','rows':[53,142,205],'quantities':[268,189,134],'code':'','thickness':'2','length':'6000'},
 {'name':'STEEL-BK-50x50','rows':[54,143,206],'quantities':[496,184,428],'code':'7','thickness':'2'},
 {'name':'Alu Bracket for PANEL (TYPE-A) (MN-U2862A)','rows':[55,137,200],'quantities':[1488,368,321],'code':'5'},
 {'name':'Alu Bracket for PANEL (TYPE-B) (MN-U2865A)','rows':[56,138,201],'quantities':[1488,368,321],'code':'5'},
 {'name':'EXPANSION BOLT 04 (EB-04)','rows':[57,139,202],'quantities':[248,184,214],'code':''},
 {'name':'RIVET 4-4','rows':[58,140,203],'quantities':[2728,2944,2568],'code':''},
 {'name':'SELF-DRILLING No8 3/4 (PH-ST # 8 x 3/4) STAINLESS STEEL','rows':[59,141,204],'quantities':[2976,1104,321],'code':''},
]
model=copy.deepcopy(before)
new_rows=[];mapping=[]
for index,spec in enumerate(specs,91):
    row={k:'' for k in model['columns']}
    row.update(no=str(index),description=spec['name'],materialCode=spec['code'],
               material=model['materials'].get(spec['code'],''),thickness=spec.get('thickness',''),
               length=spec.get('length',''),qty=sum(spec['quantities']),unit='ชิ้น',
               remark='Acessories PP17 PP18 PP19')
    provenance=[]
    for station,rowno,qty in zip(['PP17','PP18','PP19'],spec['rows'],spec['quantities']):
        raw=next(sheet.iter_rows(min_row=rowno,max_row=rowno,values_only=True))
        if index!=96:assert raw[11]==qty
        provenance.append({'station':station,'sheet':sheet.title,'row':rowno,'originalQty':raw[11],
                           'qty':qty,'sourceName':raw[2],'sourceMaterial':raw[3],'sourceCode':raw[4]})
    mapping.append({'item':index,'modelIndex':100+len(new_rows),'source':str(source),'sources':provenance})
    new_rows.append(row)
assert [r['qty'] for r in new_rows]==[591,1108,2177,2177,646,8240,4401]
assert sum(r['qty'] for r in new_rows)==19340
assert [sum(spec['quantities'][i] for spec in specs) for i in range(3)]==[9692,5341,4307]
model['current']=model['current'][:90]+[{k:'' for k in model['columns']} for _ in range(10)]+new_rows
model['document']=copy.deepcopy(model['current'])
model['pageCount']=6
model['pageChecks']=model['pageChecks'][:6]
model['headers']['pageNumber']='1/6'
result=put_model(text,model).replace('ใบขอราคา 107 รายการ','ใบขอราคา 97 รายการ')
backup=target.parent/'history'/(target.stem+'-before-border-accessories-merged-20261129.html')
if backup.exists():raise FileExistsError(backup)
shutil.copy2(target,backup)
target.write_text(result,encoding='utf-8')
saved=read_model(target.read_text(encoding='utf-8'))
assert saved['current'][:90]==before['current'][:90]
assert [r['no'] for r in saved['current'] if r.get('description')]==list(map(str,range(1,98)))
assert sum(float(r['qty'] or 0) for r in saved['current'])==19989
audit_path=target.parent/'source_mapping.json'
audit=json.loads(audit_path.read_text(encoding='utf-8'))
audit['rows']=[r for r in audit['rows'] if r['item']<=90]+mapping
for key in ['accessoriesPP17','accessoriesPP18']:audit.pop(key,None)
audit['mergedBorderAccessories']={'firstPage':6,'items':7,'quantity':19340,
 'stationTotals':{'PP17':9692,'PP18':5341,'PP19':4307},
 'quantityCorrectionNote':str(target.parent/'หมายเหตุปรับจำนวน_RIVET 4-4_PP17-PP19.txt'),
 'codeDifferencesToVerify':{'91':['ST 1x12','ST 1x2'],'92':['BK-50x50','BK-50-50']}}
audit_path.write_text(json.dumps(audit,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'file':str(target),'accessoryItems':7,'accessoryQuantity':19340,
 'totalItems':97,'totalQuantity':19989,'pages':6},ensure_ascii=False))
