from pathlib import Path
import sys,json,hashlib,copy
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'skills/rfq-html/scripts'))
from create_rfq import read_model,put_model
previous=json.loads((root/'outputs/rfq_26111_updated_20261211/update_audit.json').read_text(encoding='utf-8'))
source=Path(previous['source']);old=read_model(source.read_text(encoding='utf-8'))
template=(root/'ฟอร์มกลาง/BU2-DE-26xxx-MASTER.html').read_text(encoding='utf-8');model=read_model(template)
for key in ['columns','edges','rowTops','secondaryRowTops','materials']:
 assert model[key]==old[key],key
for key in ['headers','current','document','original','new','secondary','pageCount','pageChecks','defaultChecks','mode','fileNaming','downloadFilename','documentTitle','cellFontScales']:
 if key in old:model[key]=copy.deepcopy(old[key])
assert len(model['current'])==51
assert sum(float(r['qty'] or 0) for r in model['current'])==166
assert model['headers']['documentNo']=='BU2-DE-26111'
out=root/'outputs/rfq_26111_cell_font_20261211';out.mkdir(parents=True,exist_ok=True)
output=out/source.name;output.write_text(put_model(template,model),encoding='utf-8')
assert read_model(output.read_text(encoding='utf-8'))['current']==old['current']
audit=dict(source=str(source),sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(),output=str(output),rows=model['current'],headers=model['headers'],items=51,quantity=166,pages=model['pageCount'],warnings=previous['warnings'])
(out/'update_audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2),encoding='utf-8')
qa=(root/'tmp/check_26111_final.cjs').read_text(encoding='utf-8').replace('outputs/rfq_26111_updated_20261211','outputs/rfq_26111_cell_font_20261211')
qa=qa.replace("assert.equal(await p.locator('.paper').count(),3);", """assert.equal(await p.locator('.paper').count(),3);
assert.equal(await p.locator('#font-pick').count(),1);
const first=p.locator('[data-section="primary"] [data-row="0"][data-column="description"]').first();
await first.locator('..').click();await p.locator('#font-larger').click();
assert.ok(Math.abs(await first.evaluate(e=>parseFloat(getComputedStyle(e).fontSize))-4.914)<.001);
assert.equal(await p.locator('[data-section="primary"] [data-row="1"][data-column="description"]').first().evaluate(e=>parseFloat(getComputedStyle(e).fontSize)),4.68);
await p.locator('#font-reset').click();assert.equal(await first.evaluate(e=>parseFloat(getComputedStyle(e).fontSize)),4.68);
assert.deepEqual(await p.evaluate(()=>model.headers),a.headers);
""")
(root/'tmp/check_26111_cell_font.cjs').write_text(qa,encoding='utf-8')
print(json.dumps({k:audit[k] for k in ['output','items','quantity','pages']},ensure_ascii=False))
