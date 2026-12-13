from pathlib import Path
import re,json,collections,sys
root=Path(__file__).resolve().parents[1]
source=Path('C:/Users/popul/.codex/attachments/68326a9f-5b38-4cb4-b77d-945642b82c99/ข้อความที่วาง.txt')
groups=collections.OrderedDict();zeros=0;count=0;source_qty=0
for line_number,line in enumerate(source.read_text(encoding='utf-8-sig').splitlines(),1):
 if not line.strip():continue
 cells=line.split('\t');assert len(cells)==4
 if cells==['0']*4:zeros+=1;continue
 for offset in [0,2]:
  raw_name=cells[offset];qty=int(cells[offset+1])
  pattern=r'(PL-\d+V)\s+SIZE"?\s*(\d+)x(\d+)mm\.\s*(CONNER-VAR|TYP-VAR|CONNER|TYP)\s+(RAL-\d+)\s+(.+)'
  match=re.fullmatch(pattern,raw_name);assert match,raw_name
  product,width,length,kind,color,location=match.groups()
  key=(product,int(width),int(length),kind,color,location)
  item=groups.setdefault(key,{'product':product,'width':int(width),'length':int(length),'kind':kind,'color':color,'location':location,'qty':0,'sources':[]})
  item['qty']+=qty;item['sources'].append({'line':line_number,'side':'left' if offset==0 else 'right','raw':raw_name,'qty':qty})
  count+=1;source_qty+=qty
# Preserve location order and first appearance within each location. Standard rows
# precede their VAR rows, so both parts of each location can be reviewed together.
locations=['PP18 ENT2','PP18 ENT4','PP19 ENT1','IV01','VS01']
items=sorted(groups.values(),key=lambda x:(locations.index(x['location']),'-VAR' in x['kind']))
assert sum(r['qty'] for r in items)==source_qty==166
out=root/'tmp/26111-preview';out.mkdir(parents=True,exist_ok=True)
(out/'grouped.json').write_text(json.dumps(items,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'rawRecords':count,'groups':len(items),'quantity':source_qty,'zeroRows':zeros},ensure_ascii=False))
for i,r in enumerate(items,1):print(i,r['location'],r['product'],str(r['width'])+'x'+str(r['length']),r['kind'],r['qty'])
