from pathlib import Path
import copy, hashlib, html, json, re

folder = Path('C:/TA/PPLINE CKST/C1-C2_Finishes-Reflected Ceiling Plan/Generic/NEW SUM C1/C1 C10/CAD/C10 ทำราคา')
base = 'BU2-DE-26110_โครงการ MRT PURPLE LINE 4 STATION (PP17 - PP20) PP18 C10 AL.BORDER+ACESSORIES+HOOK ON'
source = folder / (base + '_ไม่มี Al-plate.html')
original_hash = hashlib.sha256(source.read_bytes()).hexdigest()
text = source.read_text(encoding='utf-8')
pattern = re.compile(r'(<script\b[^>]*\bid="template-model"[^>]*>)(.*?)(</script>)', re.S)
model = json.loads(pattern.search(text).group(2))
before = copy.deepcopy(model)
assert len(model['current']) == 149
assert [r['no'] for r in model['current'][:15]] == list(map(str, range(1, 16)))
assert model['current'][0]['description'] == 'BK-07'
assert model['current'][14]['description'] == 'STEEL-BK-50x50'
assert not any(re.search(r'PJ25-031-Al-plate-', r['description'], re.I) for r in model['current'])
rows = copy.deepcopy(model['current'][15:])
for n, row in enumerate(rows, 1):
    row['no'] = str(n)
model['current'] = rows
model['document'] = copy.deepcopy(rows)
assert model['original'] == model['new'] == []
model['pageCount'] = (len(rows) + 19) // 20
model['pageChecks'] = model['pageChecks'][:model['pageCount']]
model['headers']['pageNumber'] = f"1/{model['pageCount']}"
name = base + '_ไม่มี Al-plate และอุปกรณ์'
model['fileNaming'].update(baseName=name, manual=True)
model['downloadFilename'] = name + '.html'
result = pattern.sub(lambda m: m.group(1) + json.dumps(model, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c') + m.group(3), text, count=1)
result = re.sub(r'<title>.*?</title>', lambda _: '<title>' + html.escape(name) + '</title>', result, count=1, flags=re.S)
result = re.sub(r'(<option value="document">).*?(</option>)', lambda m: m.group(1) + 'ใบขอราคา 134 รายการ' + m.group(2), result, count=1, flags=re.S)
result = re.sub(r'(<span\b[^>]*data-header="pageNumber"[^>]*>).*?(</span>)', lambda m: m.group(1) + '1/7' + m.group(2), result, flags=re.S)
dest = Path(__file__).resolve().parents[1] / 'outputs/rfq_26110' / (name + '.html')
with dest.open('x', encoding='utf-8') as f:
    f.write(result)
saved = json.loads(pattern.search(dest.read_text(encoding='utf-8')).group(2))
assert len(rows) == 134 and saved['current'] == saved['document'] == rows
without_no = lambda r: {k: v for k, v in r.items() if k != 'no'}
assert [without_no(r) for r in rows] == [without_no(r) for r in before['current'][15:]]
assert len([r for r in rows if re.search(r'(Upper|Lower)-Border', r['description'], re.I)]) == 26
assert len([r for r in rows if 'PANEL-SET-D-' in r['description']]) == 105
assert saved['pageCount'] == len(saved['pageChecks']) == 7
assert rows[0]['description'].endswith('(PJ25-031-PP18-al.Upper-Border-RC-01)')
assert rows[-1]['description'].endswith('(PJ25-031-PP18-Al.PANEL-SET-B-001)')
scripts = lambda s: {k: v for k, v in re.findall(r'<script\b[^>]*id="([^"]+)"[^>]*>(.*?)</script>', s, re.S) if k != 'template-model'}
assert scripts(text) == scripts(result)
assert hashlib.sha256(source.read_bytes()).hexdigest() == original_hash
qty = sum(float(r['qty']) for r in rows if str(r.get('qty', '')).strip())
assert qty == 772
print(json.dumps({'output': str(dest), 'items': len(rows), 'removed': 15, 'pages': saved['pageCount'], 'quantity': qty, 'blankQuantityRows': [r['no'] for r in rows if not str(r.get('qty', '')).strip()], 'bordersKept': 26, 'originalUnchanged': True, 'exportScriptsUnchanged': True}, ensure_ascii=False, indent=2))
