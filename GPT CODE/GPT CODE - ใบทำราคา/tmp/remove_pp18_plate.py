from pathlib import Path
import copy, hashlib, html, json, re

source = Path('C:/TA/PPLINE CKST/C1-C2_Finishes-Reflected Ceiling Plan/Generic/NEW SUM C1/C1 C10/CAD/C10 ทำราคา/BU2-DE-26110_โครงการ MRT PURPLE LINE 4 STATION (PP17 - PP20) PP18 C10 AL.BORDER+ACESSORIES+HOOK ON.html')
source_hash = hashlib.sha256(source.read_bytes()).hexdigest()
text = source.read_text(encoding='utf-8')
pattern = re.compile(r'(<script\b[^>]*\bid="template-model"[^>]*>)(.*?)(</script>)', re.S)
model = json.loads(pattern.search(text).group(2))
before = copy.deepcopy(model)
plate = re.compile(r'\bPJ25-031-Al-plate-(\d+)\b', re.I)
removed = [r for r in model['current'] if plate.search(r['description'])]
assert len(model['current']) == 157
assert len(removed) == 8
assert {int(plate.search(r['description']).group(1)) for r in removed} == set(range(5, 13))
rows = [copy.deepcopy(r) for r in model['current'] if not plate.search(r['description'])]
for no, row in enumerate(rows, 1):
    row['no'] = str(no)
model['current'] = rows
model['document'] = copy.deepcopy(rows)
assert model['original'] == model['new'] == []
name = source.stem + '_ไม่มี Al-plate'
model['fileNaming']['baseName'] = name
model['fileNaming']['manual'] = True
model['downloadFilename'] = name + '.html'
result = pattern.sub(lambda m: m.group(1) + json.dumps(model, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c') + m.group(3), text, count=1)
result = re.sub(r'<title>.*?</title>', lambda _: '<title>' + html.escape(name) + '</title>', result, count=1, flags=re.S)
result = re.sub(r'(<option value="document">).*?(</option>)', lambda m: m.group(1) + 'ใบขอราคา 149 รายการ' + m.group(2), result, count=1, flags=re.S)
outdir = Path(__file__).resolve().parents[1] / 'outputs/rfq_26110'
outdir.mkdir(parents=True, exist_ok=True)
dest = outdir / (name + '.html')
with dest.open('x', encoding='utf-8') as f:
    f.write(result)
saved = json.loads(pattern.search(dest.read_text(encoding='utf-8')).group(2))
assert len(saved['current']) == 149 and saved['current'] == saved['document']
assert [r['no'] for r in saved['current']] == list(map(str, range(1, 150)))
without_no = lambda r: {k: v for k, v in r.items() if k != 'no'}
assert [without_no(r) for r in saved['current']] == [without_no(r) for r in before['current'] if not plate.search(r['description'])]
border = lambda rows: [without_no(r) for r in rows if re.search(r'(Upper|Lower)-Border', r['description'], re.I)]
assert len(border(saved['current'])) == 26
assert border(saved['current']) == border(before['current'])
for key in ['headers', 'pageCount', 'pageChecks', 'defaultChecks', 'secondary', 'materials']:
    assert saved[key] == before[key]
scripts = lambda s: dict(re.findall(r'<script\b[^>]*id="([^"]+)"[^>]*>(.*?)</script>', s, re.S))
old_scripts, new_scripts = scripts(text), scripts(result)
assert {k: v for k, v in old_scripts.items() if k != 'template-model'} == {k: v for k, v in new_scripts.items() if k != 'template-model'}
assert hashlib.sha256(source.read_bytes()).hexdigest() == source_hash
qty = sum(float(r['qty']) for r in rows if str(r.get('qty', '')).strip())
blank = [r['no'] for r in rows if r.get('qty') is None or str(r['qty']).strip() == '']
print(json.dumps({'output': str(dest), 'sourceHash': source_hash, 'items': len(rows), 'removedPlateItems': len(removed), 'keptBorderItems': len(border(rows)), 'quantity': qty, 'blankQuantityRows': blank, 'pages': saved['pageCount'], 'originalUnchanged': True, 'exportScriptsUnchanged': True}, ensure_ascii=False, indent=2))
