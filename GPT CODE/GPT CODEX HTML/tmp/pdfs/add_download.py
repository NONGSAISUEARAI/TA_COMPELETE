from pathlib import Path
from datetime import datetime
import re

source=Path('output/html/AIS_VoiceUsage.html')
html=source.read_text(encoding='utf-8')
css='''
.secret-download{position:absolute;left:16pt;bottom:3pt;width:65pt;height:11pt;padding:0;border:0;background:transparent;color:transparent;font:5pt Tahoma,sans-serif;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}.secret-download:hover,.secret-download:focus-visible{color:#888;outline:0.4pt dotted #ccc}.secret-download:disabled{cursor:wait}@media print{.secret-download{display:none}}
'''
html=html.replace('</style>',css+'</style>')
target='<div class="page-number">Page:2/2</div>'
assert html.count(target)==1
html=html.replace(target,target+'<button type="button" class="secret-download" id="download-pdf" aria-label="ดาวน์โหลด PDF" title="ดาวน์โหลด PDF">ดาวน์โหลด PDF</button>')
html=html.replace('</body>', '<script>\n'+Path('tmp/pdfs/pdf_download.js').read_text(encoding='utf-8')+'\n</script></body>')
name='AIS_VoiceUsageDetails_'+datetime.now().strftime('%m%Y')+'-month_trailing_data.html'
output=source.with_name(name)
output.write_text(html,encoding='utf-8')
assert '084-646-5529' not in html
print(output.resolve())
