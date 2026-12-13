from pathlib import Path
import sys,json,copy,hashlib
root=Path(__file__).resolve().parents[1];sys.path.insert(0,str(root/'skills/rfq-html/scripts'))
from create_rfq import read_model,put_model
source=Path(json.loads((root/'outputs/rfq_26111_corrected_20261213/update_audit.json').read_text(encoding='utf-8'))['source'])
text=source.read_text(encoding='utf-8');m=read_model(text);old=copy.deepcopy(m)
for no in (35,37,38):
 r=m['current'][no-1];assert r['no']==str(no) and r['length']=='464' and 'IV01' in r['description']
 r['length']='454';r['description']=r['description'].replace('x464mm.','x454mm.')
m['document']=copy.deepcopy(m['current'])
assert sum(float(r['qty']) for r in m['current'])==170 and len(m['current'])==53
assert m['cellFontScales']==old['cellFontScales'] and m['headers']==old['headers']
out=root/'outputs/rfq_26111_height454_20261213';out.mkdir(exist_ok=True,parents=True);output=out/source.name;output.write_text(put_model(text,m),encoding='utf-8')
(out/'update_audit.json').write_text(json.dumps(dict(source=str(source),sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(),output=str(output),rows=m['current']),ensure_ascii=False,indent=2),encoding='utf-8')
qa=(root/'tmp/check_26111_20261213.cjs').read_text(encoding='utf-8').replace('outputs/rfq_26111_corrected_20261213','outputs/rfq_26111_height454_20261213')
qa=qa.replace("assert.deepEqual(errors,[]);", "assert.deepEqual(errors,[]);const download=p.waitForEvent('download');await p.locator('#save-pdf').click();await(await download).saveAs(path.join(dir,'BU2-DE-26111_height454.pdf'));",1)
(root/'tmp/check_26111_height454.cjs').write_text(qa,encoding='utf-8')
cloud=(root/'tmp/cloud_26111_pdf.py').read_text(encoding='utf-8')
start=cloud.index("source=Path(");end=cloud.index('\nhtml=',start)
cloud=cloud[:start]+"source=root/'outputs/rfq_26111_height454_20261213/BU2-DE-26111_height454.pdf'"+cloud[end:]
cloud=cloud.replace('(37,37)]','(37,38)]').replace("35:'1120x464',37:'1330x464'","35:'1120x454',37:'1330x454',38:'1380x454'")
(root/'tmp/cloud_26111_height454.py').write_text(cloud,encoding='utf-8')
print('Updated rows 35,37,38: 464 -> 454; totals 53 items / 170 units unchanged')
