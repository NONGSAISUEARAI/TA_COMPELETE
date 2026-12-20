from pathlib import Path
import re

path = Path('output/html/AIS_VoiceUsageDetails_dynamic.html')
html = path.read_text(encoding='utf-8')
html, count = re.subn(r'<div class="auto-note">.*?</div>', '', html, flags=re.S)
assert count == 1
html = re.sub(r" document.getElementById\('opened'\).textContent=.*?;\n", '', html)
html = re.sub(r'\.auto-note\{[^}]*\}', '', html)
assert all(text not in html for text in ['เปิดไฟล์เมื่อ', 'สำเนา HTML', 'วันที่แสดงไม่ใช่', "getElementById('opened')"])
assert 'function render(' in html and 'monthRows(now,month)' in html
path.write_text(html, encoding='utf-8')
print('Footer removed; monthly date updates preserved.')
