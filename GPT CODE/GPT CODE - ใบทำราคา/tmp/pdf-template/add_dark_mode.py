from pathlib import Path
import shutil, re, json

root=Path(__file__).resolve().parents[2]
targets=[root/'ฟอร์มกลาง/BU2-DE-26xxx-MASTER.html',
         root/'ฟอร์มกลาง/IT3-M3-YYYY-xxxx-MASTER_daft2.html',
         root/'outputs/pp17_pp18_pp19_header_20261130/BU2-DE-26xxx_PP17-PP18-PP19 ALL BORDER + AC.html']
css=Path(__file__).with_name('dark_mode.css').read_text(encoding='utf-8')
script=Path(__file__).with_name('dark_mode.js').read_text(encoding='utf-8')
def model(text):
    return json.loads(re.search(r'<script\b[^>]*\bid="template-model"[^>]*>([\s\S]*?)</script>',text)[1])
for target in targets:
    text=target.read_text(encoding='utf-8')
    assert 'id="rfq-dark-mode"' not in text
    before=model(text)
    backup=target.parent/'history'/(target.stem+'-before-dark-mode-20261206.html')
    backup.parent.mkdir(exist_ok=True)
    if backup.exists():raise FileExistsError(backup)
    shutil.copy2(target,backup)
    text=re.sub(r'<html\b', '<html data-rfq-theme="dark"',text,count=1)
    # Initialize the saved preference before the first paint.
    text=text.replace('<style>', '<script id="rfq-dark-mode">\n'+script+'\n</script>\n<style>',1)
    style_end=text.index('</style>')
    text=text[:style_end]+css+'\n'+text[style_end:]
    button='<button type="button" id="dark-mode" aria-pressed="true" title="เปลี่ยนเป็นโหมดสว่าง">ดาร์กโหมด</button>'
    text,count=re.subn(r'(<button\b[^>]*id="edit")',lambda m:button+'\n'+m[1],text,count=1)
    assert count==1
    assert model(text)==before
    with target.open('w',encoding='utf-8') as f:f.write(text)
    print(target.name)
shutil.copy2(targets[0],root/'skills/rfq-html/assets/BU2-DE-26xxx-MASTER.html')
