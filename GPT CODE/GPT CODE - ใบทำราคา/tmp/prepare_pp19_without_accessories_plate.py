from pathlib import Path
import copy, hashlib, html, json, re

folder = Path('C:/TA/PPLINE CKST/C1-C2_Finishes-Reflected Ceiling Plan/Generic/NEW SUM C1/C1 C10/CAD/C10 ทำราคา')
base = 'BU2-DE-26109_โครงการ MRT PURPLE LINE 4 STATION (PP17 - PP20) PP19 C10 AL.BORDER+ACESSORIES'
source = folder / (base + '.html')
original_hash = hashlib.sha256(source.read_bytes()).hexdigest()
text = source.read_text(encoding='utf-8')
pattern = re.compile(r'(<script\b[^>]*\bid="template-model"[^>]*>)(.*?)(</script>)', re.S)
before = json.loads(pattern.search(text).group(2))
model = copy.deepcopy(before)
assert len(model['current']) == 47
assert model['current'][0]['description'] == 'BK-07'
assert model['current'][20]['description'] == 'STEEL-BK-50x50'
plate = re.compile(r'\bPJ25-031-Al-plate-(\d+)\b', re.I)
removed_plates = [r for r in model['current'][21:] if plate.search(r['description'])]
assert {int(plate.search(r['description']).group(1)) for r in removed_plates} == {13, 14}
rows = [copy.deepcopy(r) for r in model['current'][21:] if not plate.search(r['description'])]
for n, row in enumerate(rows, 1):
    row['no'] = str(n)
assert len(rows) == 24
model['current'] = rows
model['document'] = copy.deepcopy(rows)
assert model['original'] == model['new'] == []
model['pageCount'] = 2
model['pageChecks'] = model['pageChecks'][:2]
model['headers']['pageNumber'] = '1/2'
name = base + '_ไม่มี Al-plate และอุปกรณ์'
model['fileNaming'].update(baseName=name, manual=True)
model['downloadFilename'] = name + '.html'
result = pattern.sub(lambda m: m.group(1) + json.dumps(model, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c') + m.group(3), text, count=1)
result = re.sub(r'<title>.*?</title>', lambda _: '<title>' + html.escape(name) + '</title>', result, count=1, flags=re.S)
result, count = re.subn(r'(<option value="document">).*?(</option>)', lambda m: m.group(1) + 'ใบขอราคา 24 รายการ' + m.group(2), result, count=1, flags=re.S)
assert count == 1
result = re.sub(r'(<span\b[^>]*data-header="pageNumber"[^>]*>).*?(</span>)', lambda m: m.group(1) + '1/2' + m.group(2), result, flags=re.S)
outdir = Path(__file__).resolve().parents[1] / 'outputs/rfq_26109'
outdir.mkdir(parents=True, exist_ok=True)
dest = outdir / (name + '.html')
with dest.open('x', encoding='utf-8') as f:
    f.write(result)
saved = json.loads(pattern.search(dest.read_text(encoding='utf-8')).group(2))
assert saved['current'] == saved['document'] == rows
assert [r['no'] for r in rows] == list(map(str, range(1, 25)))
without_no = lambda r: {k: v for k, v in r.items() if k != 'no'}
expected = [r for r in before['current'][21:] if not plate.search(r['description'])]
assert [without_no(r) for r in rows] == [without_no(r) for r in expected]
borders = [r for r in rows if re.search(r'(Upper|Lower)-Border', r['description'], re.I)]
panels = [r for r in rows if 'Alu.hook on Panel' in r['description']]
assert len(borders) == 22 and len(panels) == 2
assert len(saved['pageChecks']) == saved['pageCount'] == 2
scripts = lambda s: {k: v for k, v in re.findall(r'<script\b[^>]*id="([^"]+)"[^>]*>(.*?)</script>', s, re.S) if k != 'template-model'}
assert scripts(text) == scripts(result)
assert hashlib.sha256(source.read_bytes()).hexdigest() == original_hash
qty = sum(float(r['qty']) for r in rows if r.get('qty') is not None and str(r['qty']).strip())
assert qty == 578
print(json.dumps({'output': str(dest), 'items': len(rows), 'accessoriesRemoved': 21, 'platesRemoved': len(removed_plates), 'bordersKept': len(borders), 'panelsKept': len(panels), 'pages': saved['pageCount'], 'quantity': qty, 'originalUnchanged': True, 'exportScriptsUnchanged': True}, ensure_ascii=False, indent=2))
