from pathlib import Path
import re, shutil, sys

root = Path(__file__).resolve().parents[2]
targets = [root / 'ฟอร์มกลาง/BU2-DE-26xxx-MASTER.html',
           root / 'outputs/pp17_all_border_ac_updated_20261129/BU2-DE-26xxx_PP17 ALL BORDER + AC.html']
css = '''
/* Keep document controls in view; the complete strip can auto-hide. */
.rfq-tools{position:sticky;top:0;z-index:800;transform:translateY(0);transition:transform .2s ease;background:#fff;box-shadow:0 2px 7px #0001}
.rfq-tools-content{max-height:85vh;max-height:85dvh;overflow:auto}
.rfq-tools.tools-auto-hide.tools-collapsed{transform:translateY(-100%)}
.toolbar .toolbar-auto-hide{white-space:nowrap;cursor:pointer}
.show-toolbar{display:none;position:absolute;top:100%;right:18px;padding:5px 12px;border:1px solid #8daac3;border-top:0;border-radius:0 0 6px 6px;background:#f5faff;color:#193d5a;font:12px Tahoma,Arial,sans-serif;cursor:pointer;box-shadow:0 2px 5px #0002}
.tools-auto-hide.tools-collapsed .show-toolbar{display:block}
@media(prefers-reduced-motion:reduce){.rfq-tools{transition:none}}
@media print{.rfq-tools{display:none!important}}
'''
script = Path(__file__).with_name('sticky_toolbar.js').read_text(encoding='utf-8')
for target in targets:
    text = target.read_text(encoding='utf-8')
    if 'id="rfq-sticky-toolbar"' in text:
        raise ValueError(f'Already updated: {target}')
    backup = target.parent / 'history' / (target.stem + '-before-sticky-toolbar-20261129.html')
    backup.parent.mkdir(parents=True, exist_ok=True)
    if not backup.exists():
        shutil.copy2(target, backup)
    header = re.search(r'<header class="toolbar">[\s\S]*?</header>', text)
    settings = re.search(r'<section class="file-settings"[\s\S]*?</section>', text)
    assert header and settings
    label = '<label class="toolbar-auto-hide" title="ซ่อนแถบเมื่อเลื่อนลง แสดงเมื่อเลื่อนขึ้นหรือชี้ที่ขอบบน"><input type="checkbox" id="toolbar-auto-hide">ซ่อนอัตโนมัติ</label>'
    new_header = header[0].replace('<span class="summary"', label + '<span class="summary"', 1)
    assert label in new_header
    wrapper = '<div id="rfq-tools" class="rfq-tools"><div class="rfq-tools-content">\n' + new_header + '\n' + settings[0] + '\n</div><button type="button" id="show-toolbar" class="show-toolbar" aria-controls="rfq-tools-content" aria-expanded="true">แสดงแถบเครื่องมือ ▾</button></div>'
    wrapper = wrapper.replace('class="rfq-tools-content"', 'id="rfq-tools-content" class="rfq-tools-content"', 1)
    text = text.replace(settings[0], '', 1).replace(header[0], wrapper, 1)
    text = text.replace('</style></head>', css + '</style></head>', 1)
    needle = "const saved=document.documentElement.cloneNode(true);"
    assert needle in text
    text = text.replace(needle, needle + "\n  saved.querySelector('#rfq-tools').classList.remove('tools-collapsed');saved.querySelector('#show-toolbar').setAttribute('aria-expanded','true');", 1)
    text = text.replace('</body></html>', '<script id="rfq-sticky-toolbar">\n' + script + '\n</script>\n</body></html>', 1)
    target.write_text(text, encoding='utf-8')
    print(target.name)
shutil.copy2(targets[0], root / 'skills/rfq-html/assets/BU2-DE-26xxx-MASTER.html')
