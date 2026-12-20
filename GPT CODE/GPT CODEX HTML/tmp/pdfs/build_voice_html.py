import json
import re
from pathlib import Path
import pdfplumber

source = Path('output/pdf/AIS_VoiceUsageDetails_removed_0846465529.pdf')
rows = []
month = -1
kind = ''
with pdfplumber.open(source) as pdf:
    for page in pdf.pages:
        for row in page.extract_tables()[0]:
            row = [(v or '').strip() for v in row]
            if row[0].startswith('โทรพื้นที่เดียวกัน'):
                month += 1
                kind = 'โทรพื้นที่เดียวกัน'
            elif row[0].startswith('โทรพื้นที่ติดกัน'):
                kind = 'โทรพื้นที่ติดกัน'
            elif re.fullmatch(r'\d{2}/\d{2}/\d{4}', row[0]):
                rows.append({'month': month, 'day': int(row[0][:2]), 'sourceDate': row[0], 'kind': kind, 'cells': row[1:]})
assert month == 2
assert all('084-646-5529' not in str(r) for r in rows)
data = json.dumps(rows, ensure_ascii=False).replace('<', '\\u003c')
html = '''<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>รายละเอียดการใช้บริการโทรศัพท์รายเดือน</title>
<style>
:root{font-family:Tahoma,"Leelawadee UI",Arial,sans-serif;color:#233426;background:#f4f6f2;font-size:14px}*{box-sizing:border-box}body{margin:0}header{background:#fff;border-bottom:4px solid #94c529}header>div,main,footer{max-width:1440px;margin:auto;padding:24px 32px}.brand{color:#527e10;font-size:13px;font-weight:bold;letter-spacing:2px}h1{font-size:clamp(23px,3vw,34px);margin:12px 0}header p{color:#6b756c;margin:0;line-height:1.8}.toolbar{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:20px;flex-wrap:wrap}.date{font-weight:bold}.actions{display:flex;gap:8px}button{font:inherit;border:1px solid #d8e1d0;background:white;padding:10px 18px;border-radius:8px;cursor:pointer;color:#34422c}button:hover{background:#edf5df}button.primary{background:#88b92a;border-color:#88b92a;color:#182c03}.notice{background:#edf3e4;border-left:4px solid #86ad39;padding:14px 18px;color:#4c5e3c;line-height:1.9;margin-bottom:24px;border-radius:4px}.month{background:white;border:1px solid #e0e5dc;border-radius:12px;overflow:hidden;margin-bottom:24px}.month-heading{padding:20px 22px;display:flex;justify-content:space-between;gap:12px;align-items:center;border-bottom:1px solid #e0e5dc;flex-wrap:wrap}.month h2{font-size:20px;margin:0 0 6px}.period{color:#75806e;font-size:12px}.count{background:#f0f6e7;padding:8px 13px;border-radius:20px;color:#527124}.summary{display:grid;grid-template-columns:repeat(3,1fr);background:#fafbf8;border-bottom:1px solid #e0e5dc}.stat{padding:17px 22px;border-right:1px solid #e0e5dc}.stat:last-child{border:0}.stat span{display:block;font-size:12px;color:#76806f;margin-bottom:8px}.stat strong{font-size:21px;font-weight:600}.table-wrap{overflow:auto}table{border-collapse:collapse;width:100%;min-width:1120px;font-size:12px;white-space:nowrap}th{font-weight:500;text-align:left;background:#f0f3ec;color:#53604a;padding:12px 10px;border-bottom:1px solid #d9e2d1}td{padding:10px;border-bottom:1px solid #edf0e9}tbody tr:nth-child(even){background:#fcfdfb}tbody tr:hover{background:#f1f7e8}.num{text-align:right;font-variant-numeric:tabular-nums}.phone{font-weight:600;color:#3c592b}footer{font-size:12px;color:#7b8576;line-height:1.9;padding-top:0}.empty{padding:40px;text-align:center}noscript{display:block;padding:24px;background:#fff4ce}button:focus-visible{outline:3px solid #4c790e;outline-offset:3px}
@media(max-width:600px){header>div,main,footer{padding:20px 16px}.stat{padding:14px 10px}.stat strong{font-size:17px}.stat span{font-size:11px}.month-heading{padding:18px 14px}.notice{font-size:12px}.actions{width:100%}.actions button{flex:1}}
@media print{@page{size:A4 landscape;margin:10mm}:root{background:white;font-size:10px}header{border-bottom:2px solid #7fa32d}header>div,main,footer{padding:10px 0;max-width:none}.actions{display:none}.notice{font-size:10px;margin:8px 0}.month{border-radius:0;break-before:page;border:0}.month:first-child{break-before:auto}.month-heading{padding:10px 0}.summary .stat{padding:8px}.stat strong{font-size:15px}table{min-width:0;font-size:8px;width:100%}th,td{padding:5px 3px}thead{display:table-header-group}tr{break-inside:avoid}.table-wrap{overflow:visible}footer{font-size:9px}.count{background:none}}
</style>
</head>
<body>
<header><div><div class="brand">VOICE USAGE / MONTHLY REPORT</div><h1>รายละเอียดการใช้บริการโทรศัพท์</h1><p>รายการรายเดือน · ย้อนหลัง 3 เดือนปฏิทิน</p></div></header>
<main>
<div class="toolbar"><div class="date" id="opened"></div><div class="actions"><button id="refresh" type="button">อัปเดตวันที่</button><button class="primary" id="print" type="button">พิมพ์ / บันทึก PDF</button></div></div>
<div class="notice"><strong>สำเนาแสดงวันที่แบบปรับอัตโนมัติ</strong><br>วันที่ในรายการถูกปรับจาก PDF เพื่อแสดง 3 เดือนเต็มก่อนเดือนที่เปิดไฟล์ โดยนำกลุ่มรายการ 3 รอบเดิมมาแสดงเดือนละกลุ่ม คงเลขวัน เวลา และรายละเอียดอื่นไว้ หากเลขวันเกินจำนวนวันของเดือนจะใช้วันสุดท้ายของเดือน วันที่เหล่านี้ไม่ใช่วันที่โทรจริงตามต้นฉบับ และยอดรวมคำนวณจากรายการที่แสดง</div>
<noscript>กรุณาเปิด JavaScript ในเบราว์เซอร์ เพื่อแสดงรายการและคำนวณเดือนย้อนหลัง</noscript>
<div id="months" aria-live="polite"></div>
</main>
<footer>ไฟล์ HTML นี้เปิดได้โดยไม่ต้องเชื่อมต่ออินเทอร์เน็ต ใช้วันที่และเขตเวลาของอุปกรณ์ ณ เวลาที่เปิดไฟล์หรือกดอัปเดตวันที่<br>หมายเหตุจากเอกสาร: สำหรับแพ็กเกจที่คิดค่าบริการเป็นวินาที หน่วยแสดงตามการใช้งานจริงเฉพาะการใช้งานภายในประเทศ ไม่รวมบริการเสริมและการโทรต่างประเทศ และการคิดอัตราค่าโทรเป็นไปตามรูปแบบโปรโมชั่นหรือแพ็กเกจที่ท่านใช้งาน</footer>
<script id="usage-data" type="application/json">__DATA__</script>
<script>
'use strict';
const usage = JSON.parse(document.getElementById('usage-data').textContent);
const labels = ['วันที่','เวลา','หมายเลขปลายทาง','เครือข่าย','ต้นทาง','ปลายทาง','บริการเสริม','หน่วย','ค่าบริการที่ใช้จริง (บาท)','ค่าบริการที่เรียกเก็บ (บาท)','Extension'];
const money = n => n.toLocaleString('th-TH',{minimumFractionDigits:2,maximumFractionDigits:2});
const pad = n => String(n).padStart(2,'0');
function monthRows(now, offset) {
  const start = new Date(now.getFullYear(),now.getMonth()-offset-1,1);
  const lastDay = new Date(start.getFullYear(),start.getMonth()+1,0).getDate();
  const rows = usage.filter(r=>r.month===offset).map(r=>{
    const day = Math.min(r.day,lastDay);
    return {...r,day,date:pad(day)+'/'+pad(start.getMonth()+1)+'/'+start.getFullYear()};
  }).sort((a,b)=>b.day-a.day || b.cells[0].localeCompare(a.cells[0]));
  return {start,lastDay,rows};
}
function el(tag,text,className){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e;}
function render(now = new Date()) {
  document.getElementById('opened').textContent='วันที่เปิดไฟล์: '+now.toLocaleDateString('th-TH',{day:'numeric',month:'long',year:'numeric'});
  const container=document.getElementById('months');container.replaceChildren();
  for(let offset=0;offset<3;offset++){
    const {start,lastDay,rows}=monthRows(now,offset);
    const section=el('section',undefined,'month');
    const heading=el('div',undefined,'month-heading');
    const name=el('div');name.append(el('h2',start.toLocaleDateString('th-TH',{month:'long',year:'numeric'})),el('div','01/'+pad(start.getMonth()+1)+'/'+start.getFullYear()+' – '+pad(lastDay)+'/'+pad(start.getMonth()+1)+'/'+start.getFullYear(),'period'));
    heading.append(name,el('span',rows.length+' รายการ','count'));section.append(heading);
    const totals=rows.reduce((t,r)=>{const u=r.cells[6];t[0]+=(Number((u.match(/(\\d+)ชม/)||[])[1])||0)*60+(Number((u.match(/(\\d+)นาที/)||[])[1])||0);t[1]+=Number(r.cells[7])||0;t[2]+=Number(r.cells[8])||0;return t},[0,0,0]);
    const summary=el('div',undefined,'summary');
    [['หน่วยการใช้งานรวม',totals[0]+' นาที'],['ค่าบริการที่ใช้จริง',money(totals[1])+' บาท'],['ค่าบริการที่เรียกเก็บ',money(totals[2])+' บาท']].forEach(([label,value])=>{const stat=el('div',undefined,'stat');stat.append(el('span',label),el('strong',value));summary.append(stat)});section.append(summary);
    const wrap=el('div',undefined,'table-wrap');wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','ตารางรายการเดือน'+start.toLocaleDateString('th-TH',{month:'long',year:'numeric'}));
    const table=el('table');const head=el('thead');const hr=el('tr');labels.forEach((label,i)=>{const th=el('th',label,[7,8,9].includes(i)?'num':'');th.scope='col';hr.append(th)});head.append(hr);table.append(head);
    const body=el('tbody');rows.forEach(r=>{const tr=el('tr');tr.title=r.kind;[r.date,...r.cells].forEach((value,i)=>tr.append(el('td',value,[7,8,9].includes(i)?'num':i===2?'phone':'')));body.append(tr)});table.append(body);wrap.append(table);section.append(wrap);container.append(section);
  }
}
document.getElementById('refresh').addEventListener('click',()=>render());
document.getElementById('print').addEventListener('click',()=>window.print());
window.addEventListener('pageshow',()=>render());
render();
</script>
</body></html>'''.replace('__DATA__', data)
output = Path('output/html/AIS_VoiceUsageDetails_dynamic.html')
output.parent.mkdir(parents=True, exist_ok=True)
output.write_text(html, encoding='utf-8')
print(f'Created {output.resolve()} | {len(rows)} rows | monthly groups: {[sum(r["month"] == i for r in rows) for i in range(3)]}')
