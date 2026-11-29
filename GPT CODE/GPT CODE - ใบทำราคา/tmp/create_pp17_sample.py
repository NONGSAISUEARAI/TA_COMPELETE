import sys, json, re, hashlib
from pathlib import Path
import openpyxl

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'skills/rfq-html/scripts'))
from create_rfq import create, read_model

source = Path('C:/TA/PPLINE CKST/C1-C2_Finishes-Reflected Ceiling Plan/Generic/NEW SUM C1/C1 C10/CAD/C10 ทำราคา/FOR GP.xlsm')
sheet = openpyxl.load_workbook(source, read_only=True, data_only=True)['PP17 ALL BORDER + AC']
rows = []
for values in sheet.iter_rows(min_row=3, max_row=12, values_only=True):
    code = str(values[5]).replace('\\P', '')
    name = str(values[6]).replace('\\P', ' ').strip()
    dimensions = re.search(r'([\d.]+)x([\d.]+)mm', name)
    finish = re.fullmatch(r'(.+?)\s*\((.+)\)', values[12])
    rows.append(dict(description=f'{name} ({code})', materialCode='1',
                     thickness='2.0', width=dimensions[1], length=dimensions[2],
                     specialColor=finish[1].strip(), paintType=finish[2].strip(),
                     brand=values[13], sides='1 ด้าน', qty=values[7]))
master = root / 'ฟอร์มกลาง/BU2-DE-26xxx-MASTER.html'
before = hashlib.sha256(master.read_bytes()).hexdigest()
payload = dict(headers={'documentNo':'BU2-DE-26xxx', 'job':'PJ25-031'},
               fileName='ตัวอย่างใบขอราคา_PP17 ALL BORDER + AC_10 รายการ',
               checks={'quote':True}, rows=rows)
result, report = create(master.read_text(encoding='utf-8'), payload)
out = root / 'outputs/pp17_sample_10'
out.mkdir(parents=True, exist_ok=True)
file = out / (payload['fileName'] + '.html')
file.write_text(result, encoding='utf-8')
model = read_model(file.read_text(encoding='utf-8'))
assert len(model['current']) == 10 and sum(r['qty'] for r in model['current']) == 28
assert model['pageCount'] == 1
assert before == hashlib.sha256(master.read_bytes()).hexdigest()
print(json.dumps({'file':str(file), **report}, ensure_ascii=False))
