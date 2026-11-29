from pathlib import Path
import shutil

root = Path(__file__).resolve().parents[2]
targets = [root / 'ฟอร์มกลาง/BU2-DE-26xxx-MASTER.html',
           root / 'outputs/pp17_all_border_ac_updated_20261129/BU2-DE-26xxx_PP17 ALL BORDER + AC.html']
script = Path(__file__).with_name('html_save.js').read_text(encoding='utf-8')
for target in targets:
    text = target.read_text(encoding='utf-8')
    assert 'id="rfq-html-save"' not in text
    backup = target.parent / 'history' / (target.stem + '-before-save-as-20261129.html')
    backup.parent.mkdir(parents=True, exist_ok=True)
    if not backup.exists():
        shutil.copy2(target, backup)
    old = '<button type="button" id="save">บันทึก HTML</button>'
    new = '<button type="button" id="save" title="บันทึกทับไฟล์ที่เลือกไว้; ครั้งแรกหลังเปิดต้องเลือกไฟล์ (Ctrl+S)">Save</button><button type="button" id="save-as" title="เลือกชื่อและตำแหน่งบันทึกใหม่ (Ctrl+Shift+S)">Save As</button>'
    assert old in text
    text = text.replace(old, new, 1)
    start = text.index("document.getElementById('save').addEventListener('click',()=>{")
    end = text.index('const fileNameInput=', start)
    old_handler = text[start:end]
    body = old_handler.split("  const saveBase=exportFileBase();", 1)[1].split('  const blob=new Blob', 1)[0]
    body = body.replace("'#save-pdf,#save-excel'", "'#save,#save-as,#save-pdf,#save-excel'")
    body = body.replace("saved.querySelector('#file-save-status').textContent='';", "saved.querySelector('#file-save-status').textContent='';saved.querySelector('#save').title='บันทึกทับไฟล์ที่เลือกไว้; ครั้งแรกหลังเปิดต้องเลือกไฟล์ (Ctrl+S)';")
    serializer = "function rfqSerializeHtml(){\n  exportFileBase();\n" + body + "  return '<!doctype html>\\n'+saved.outerHTML;\n}\n\n"
    text = text[:start] + serializer + text[end:]
    text = text.replace('</body></html>', '<script id="rfq-html-save">\n' + script + '\n</script>\n</body></html>', 1)
    target.write_text(text, encoding='utf-8')
    print(target.name)
shutil.copy2(targets[0], root / 'skills/rfq-html/assets/BU2-DE-26xxx-MASTER.html')
