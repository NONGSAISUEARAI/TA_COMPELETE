from pathlib import Path
import re

path = Path('output/html/AIS_VoiceUsageDetails_122026-month_trailing_data.html')
html = path.read_text(encoding='utf-8')
html, count = re.subn(
    r'\.secret-download\{.*?@media print\{\.secret-download\{display:none\}\}',
    '.secret-download{position:absolute;left:16pt;bottom:3pt;width:16pt;height:8pt;padding:0;border:0.4pt solid #bbb;border-radius:1pt;background:transparent;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}.secret-download:hover,.secret-download:focus-visible{border-color:#777;outline:0.4pt solid #999;outline-offset:1pt}.secret-download:disabled{cursor:wait}@media print{.secret-download{display:none}}',
    html,
    flags=re.S,
)
assert count == 1
html, count = re.subn(
    r'(<button\b[^>]*id="download-pdf"[^>]*)(>).*?</button>',
    lambda m: re.sub(r' title="[^"]*"', '', m[1]) + '></button>',
    html,
    flags=re.S,
)
assert count == 1
assert re.search(r'id="download-pdf"[^>]*></button>', html)
assert 'title="ดาวน์โหลด PDF"' not in html
path.write_text(html, encoding='utf-8')
print('Updated: small outlined button, no visible text or tooltip; download handler preserved.')
