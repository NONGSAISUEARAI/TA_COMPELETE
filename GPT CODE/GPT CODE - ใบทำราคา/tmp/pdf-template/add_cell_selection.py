from pathlib import Path
import shutil
import sys

root = Path(__file__).resolve().parents[2]
master = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else root / 'ฟอร์มกลาง/BU2-DE-26xxx-MASTER.html'
backup = master.parent / 'history' / (master.stem + '-before-cell-selection-20261129.html')
backup.parent.mkdir(parents=True, exist_ok=True)
if not backup.exists():
    shutil.copy2(master, backup)
text = master.read_text(encoding='utf-8')
assert 'id="rfq-cell-selection"' not in text
style = '''
/* Cell selection: screen-only highlighting and totals. */
.cell-selection-mode .data-cell{cursor:cell;user-select:none;touch-action:none}
.cell-selection-mode .data-cell .ink{pointer-events:none}
.cell-selection-mode .data-cell:hover{outline:.6px solid #4d87bd;outline-offset:-.6px}
.data-cell.cell-selected{background:#4b9fe34d;outline:.7px solid #2878bd;outline-offset:-.7px;z-index:4}
.cell-selection-status[hidden]{display:none}.cell-selection-status{position:fixed;z-index:950;right:18px;bottom:18px;max-width:calc(100vw - 36px);padding:12px 16px;border:1px solid #8daac3;border-radius:8px;background:#f5faff;box-shadow:0 3px 14px #0002;font:13px Tahoma,Arial,sans-serif;color:#193d5a}
.cell-selection-status .selection-values{display:flex;align-items:center;gap:16px;flex-wrap:wrap}.cell-selection-status strong{font-size:16px}.cell-selection-status p{margin:8px 0 0;font-size:12px;line-height:1.6}.cell-selection-status button{font:12px Tahoma,sans-serif;background:white;border:1px solid #a3b1be;border-radius:4px;padding:5px 9px;cursor:pointer}
@media print{.cell-selection-status{display:none!important}.cell-selection-mode .data-cell,.cell-selection-mode .data-cell:hover,.data-cell.cell-selected{background:transparent!important;outline:none!important}}
'''
text = text.replace('</style></head>', style + '</style></head>', 1)
button = '<button type="button" id="select-cells" aria-pressed="false" aria-controls="cell-selection-status">เลือกเซลล์ / รวมตัวเลข</button>'
text = text.replace('<button type="button" id="unlock-button"', button + '\n\n<button type="button" id="unlock-button"', 1)
panel = '''<aside id="cell-selection-status" class="cell-selection-status" aria-label="ผลรวมเซลล์ที่เลือก" hidden>
  <div class="selection-values" role="status" aria-live="polite" aria-atomic="true"><span>เลือก <b id="selection-count">0</b> ช่อง</span><span>ตัวเลข <b id="selection-numeric-count">0</b> ช่อง</span><strong>ผลรวม <output id="selection-sum">0</output></strong><button type="button" id="clear-cell-selection">ล้างที่เลือก</button></div>
  <p>คลิกหรือลากเพื่อเลือก · Ctrl + คลิก เพิ่ม/ยกเลิกช่อง · Shift + คลิก เลือกช่วง · Esc ล้าง<br>รวมเฉพาะค่าตัวเลขเต็มช่อง ข้ามข้อความและช่องว่าง</p>
</aside>
'''
text = text.replace('<main class="workspace">', panel + '\n<main class="workspace">', 1)
needle = "saved.querySelector('#pages').replaceChildren();saved.querySelector('#edit').setAttribute('aria-pressed','false');"
assert needle in text
text = text.replace(needle, needle + "\n  saved.querySelector('#select-cells').setAttribute('aria-pressed','false');saved.querySelector('#cell-selection-status').hidden=true;saved.querySelector('#pages').classList.remove('cell-selection-mode');for(const id of ['selection-count','selection-numeric-count','selection-sum'])saved.querySelector('#'+id).textContent='0';", 1)
script = Path(__file__).with_name('cell_selection.js').read_text(encoding='utf-8')
text = text.replace('</body></html>', '<script id="rfq-cell-selection">\n' + script + '\n</script>\n</body></html>', 1)
master.write_text(text, encoding='utf-8')
if len(sys.argv) == 1:
    shutil.copy2(master, root / 'skills/rfq-html/assets/BU2-DE-26xxx-MASTER.html')
print('Updated HTML; original preserved in history.')
