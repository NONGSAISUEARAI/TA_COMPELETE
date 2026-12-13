from pathlib import Path
import sys,json,copy,hashlib
root=Path(__file__).resolve().parents[1];sys.path.insert(0,str(root/'skills/rfq-html/scripts'))
from create_rfq import read_model,put_model
source=Path('C:/TA/PPLINE CKST/C1&C2_0121-1 Update (29.01.26) PPedit/MRT ABOVE GROUND ขอราคา/BU2-DE-26111/BU2-DE-26111_โครงการ MRT PURPLE LINE 4 STATION (ABOVE GROUND) - PERFORMANCE -LOUVER PANEL.html')
text=source.read_text(encoding='utf-8');m=read_model(text);before=copy.deepcopy(m)
assert len(m['current'])==51 and sum(float(r['qty']) for r in m['current'])==166
entries=[]
for i,old in enumerate(m['current']):
 r=copy.deepcopy(old);n=int(r['no'])
 changes={16:('1550','1520'),20:('1550','1520'),28:('1100','1120'),33:('1100','1120'),34:('1300','1330')}
 if n in changes:
  a,b=changes[n];assert r['width']==a
  r['width']=b;r['description']=r['description'].replace(a+'x',b+'x',1)
 if n==29:
  assert r['qty']==5 and '125, 151' in r['description']
  r['qty']=3;r['description']=r['description'].replace('125, 151','125');r['remark']=r['remark'].replace('125, 151','125')
  entries.append((i,r))
  split=copy.deepcopy(old);split.update(width='1330',qty=2,description=old['description'].replace('1300x','1330x').replace('125, 151','151'),remark=old['remark'].replace('125, 151','151'))
  entries.append((i,split))
  added=copy.deepcopy(split);added.update(width='1440',qty=4,description='PL-1065V Vertical Single Bank Louver 1440x1147mm. / TYPE 179+180 IV01 (CONNER)',remark='TYPE 179+180 IV01 (CONNER)')
  entries.append((None,added))
 else:entries.append((i,r))
# Keep the existing station/type groups, sorting the affected IV01 short corner pieces by width.
indices=[k for k,(_,r) in enumerate(entries) if 'IV01 (CONNER)' in r['remark'] and int(r['length'])<1000]
sorted_entries=sorted([entries[k] for k in indices],key=lambda e:(int(e[1]['width']),int(e[1]['length'])))
for k,e in zip(indices,sorted_entries):entries[k]=e
scales={k:v for k,v in m.get('cellFontScales',{}).items() if ':primary:' not in k}
for j,(oldindex,r) in enumerate(entries):
 r['no']=str(j+1)
 if oldindex is not None:
  prefix=f'{oldindex//20}:primary:{oldindex%20}:'
  for k,v in m.get('cellFontScales',{}).items():
   if k.startswith(prefix):scales[f'{j//20}:primary:{j%20}:'+k[len(prefix):]]=v
m['cellFontScales']=scales;m['current']=[r for _,r in entries];m['document']=copy.deepcopy(m['current'])
assert len(m['current'])==53 and sum(r['qty'] for r in m['current'])==170
assert m['headers']==before['headers'] and m['secondary']==before['secondary']
assert all('1550x' not in r['description'] for r in m['current'])
out=root/'outputs/rfq_26111_corrected_20261213';out.mkdir(exist_ok=True,parents=True);output=out/source.name
output.write_text(put_model(text,m),encoding='utf-8')
audit=dict(source=str(source),sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(),output=str(output),rows=m['current'],headers=m['headers'],fontScales=scales)
(out/'update_audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2),encoding='utf-8')
qa=(root/'tmp/check_26111_final.cjs').read_text(encoding='utf-8').replace('26-1209-1414-0_26.1209.1414.0','26-1210-742-0_26.1210.742.0').replace('outputs/rfq_26111_updated_20261211','outputs/rfq_26111_corrected_20261213').replace('rows.length,51','rows.length,53').replace('i<51','i<53')
(root/'tmp/check_26111_20261213.cjs').write_text(qa,encoding='utf-8')
print('Prepared 53 items, 170 units, 3 pages; user font sizes remapped with rows')
