from pathlib import Path
import json,hashlib,shutil,datetime,sys
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'skills/rfq-html/scripts'))
from create_rfq import read_model
audit=json.loads((root/'outputs/rfq_26111_cell_font_20261211/update_audit.json').read_text(encoding='utf-8'))
source=Path(audit['source']);master=root/'ฟอร์มกลาง/BU2-DE-26xxx-MASTER.html'
css='''<style id="rfq-header-focus">
@media screen {
  .text-anchor .ink[contenteditable="true"]:focus {
    outline: .35px solid #568edf;
    outline-offset: 0;
  }
}
</style>
'''
def patch(text):
 assert 'id="rfq-header-focus"' not in text
 return text.replace('</head>',css+'</head>',1)
stamp=datetime.datetime.now().strftime('%Y%m%d-%H%M%S')
shutil.copy2(master,master.parent/'history'/(master.stem+'-before-thin-focus-'+stamp+'.html'))
text=master.read_text(encoding='utf-8');fixed=patch(text);assert read_model(text)==read_model(fixed);master.write_text(fixed,encoding='utf-8')
shutil.copy2(master,root/'skills/rfq-html/assets/BU2-DE-26xxx-MASTER.html')
out=root/'outputs/rfq_26111_thin_focus_20261211';out.mkdir(exist_ok=True,parents=True)
text=source.read_text(encoding='utf-8');fixed=patch(text);assert read_model(text)==read_model(fixed)
output=out/source.name;output.write_text(fixed,encoding='utf-8')
(out/'update_audit.json').write_text(json.dumps(dict(source=str(source),sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(),output=str(output)),ensure_ascii=False,indent=2),encoding='utf-8')
print('Patched master, portable master, and prepared 26111; document data unchanged')
