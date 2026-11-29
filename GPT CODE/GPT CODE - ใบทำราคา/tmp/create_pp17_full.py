import sys, json, re, hashlib, argparse, math
from pathlib import Path
import openpyxl

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--output-dir', default='outputs/pp17_all_border_ac')
parser.add_argument('--sheet', default='PP17 ALL BORDER + AC')
parser.add_argument('--append-from', type=Path)
parser.add_argument('--file-name')
args = parser.parse_args()
sys.path.insert(0, str(root / 'skills/rfq-html/scripts'))
from create_rfq import create, read_model

source = Path('C:/TA/PPLINE CKST/C1-C2_Finishes-Reflected Ceiling Plan/Generic/NEW SUM C1/C1 C10/CAD/C10 ทำราคา/FOR GP.xlsm')
sheet = openpyxl.load_workbook(source, read_only=True, data_only=True)[args.sheet]
source_hash = hashlib.sha256(source.read_bytes()).hexdigest()
rows, mapping, conflicts = [], [], []
for rowno, values in enumerate(sheet.iter_rows(min_row=3, values_only=True), 3):
    if not values[5]:
        continue
    code = str(values[5]).replace('\\P', '')
    name = re.sub(r'\s+', ' ', str(values[6]).replace('\\P', ' ')).strip()
    dimensions = re.search(r'([\d.]+)x([\d.]+)mm', name)
    thickness = re.search(r'AL\.([\d.]+)mm\.thk', name, re.I)
    finish = re.fullmatch(r'(.+?)\s*\((.+)\)', values[12])
    mill_finish = str(values[12] or '').strip().upper() == 'MILL FINISH'
    source_length = re.search(r'[\d.]+', str(values[8] or ''))
    length = dimensions[2] if dimensions else ''
    if dimensions and source_length and float(length) != float(source_length[0]):
        conflicts.append({'row':rowno, 'code':code, 'nameLength':length, 'lengthColumn':values[8], 'sheet':sheet.title, 'item':len(rows)+1})
        length = ''
    rows.append(dict(description=f'{name} ({code})', materialCode='1',
                     thickness=thickness[1] if thickness else '',
                     width=dimensions[1] if dimensions else '', length=length,
                     specialColor='' if mill_finish else finish[1].strip() if finish else values[12] or '',
                     paintType=finish[2].strip() if finish else '',
                     brand=values[13] or '', sides='1 ด้าน' if values[14]=='ONE SIDE PAINT' else values[14] or '',
                     qty=values[7]))
    mapping.append({'item':len(rows),'sheet':sheet.title,'row':rowno,'handle':values[0],'code':code,'sourceFinish':values[12]})
new_count = len(rows)
previous_rows = []
headers = {'documentNo':'BU2-DE-26xxx', 'job':'PJ25-031'}
checks = {'quote':True}
if args.append_from:
    previous = read_model(args.append_from.read_text(encoding='utf-8'))
    old_mapping = json.loads((args.append_from.parent/'source_mapping.json').read_text(encoding='utf-8'))
    assert old_mapping['sourceSha256'] == source_hash, 'Source changed since previous sheets; review before appending'
    previous_rows = previous['current']
    offset = len(previous_rows)
    rows = previous_rows + rows
    mapping = old_mapping['rows'] + [{**r,'item':r['item']+offset} for r in mapping]
    conflicts = old_mapping['lengthConflicts'] + [{**c,'item':c['item']+offset} for c in conflicts]
    headers = previous['headers']
    checks = previous['defaultChecks']
master = root / 'ฟอร์มกลาง/BU2-DE-26xxx-MASTER.html'
before = hashlib.sha256(master.read_bytes()).hexdigest()
payload = dict(headers=headers,
               fileName=args.file_name or 'BU2-DE-26xxx_' + args.sheet,
               checks=checks, rows=rows)
result, report = create(master.read_text(encoding='utf-8'), payload)
out = root / args.output_dir
out.mkdir(parents=True, exist_ok=True)
file = out / (payload['fileName'] + '.html')
if file.exists():
    raise FileExistsError(file)
file.write_text(result, encoding='utf-8')
model = read_model(file.read_text(encoding='utf-8'))
assert len(model['current']) == len(mapping)
assert sum(r['qty'] for r in model['current']) == sum(float(r[7]) for r in sheet.iter_rows(min_row=3,values_only=True) if r[5]) + sum(float(r['qty']) for r in previous_rows)
for old,new in zip(previous_rows,model['current']):
    assert {k:v for k,v in old.items() if k!='no'} == {k:v for k,v in new.items() if k!='no'}
assert model['pageCount'] == max(1, math.ceil(len(mapping) / 20))
assert before == hashlib.sha256(master.read_bytes()).hexdigest()
assert source_hash == hashlib.sha256(source.read_bytes()).hexdigest()
code_items = {}
for r in mapping:
    code_items.setdefault(r['code'].upper(),[]).append(r['item'])
duplicates = {code:items for code,items in code_items.items() if len(items)>1}
missing_paint = [r['no'] for r in model['current'] if r['specialColor'] and not r['paintType']]
(out/'source_mapping.json').write_text(json.dumps({'source':str(source),'sourceSha256':source_hash,'rows':mapping,'lengthConflicts':conflicts,'duplicateCodes':duplicates,'missingPaintTypeItems':missing_paint},ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'file':str(file), **report, 'newItems':new_count,'lengthConflicts':conflicts,'duplicateCodes':duplicates,'missingPaintTypeItems':missing_paint}, ensure_ascii=False))
