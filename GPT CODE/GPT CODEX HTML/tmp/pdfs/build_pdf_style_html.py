from pathlib import Path
from html import escape
import json
import re
import pdfplumber

source=Path('output/pdf/AIS_VoiceUsageDetails_removed_0846465529.pdf')
old=Path('output/html/AIS_VoiceUsageDetails_dynamic.html')
data=json.loads(re.search(r'<script id="usage-data" type="application/json">(.*?)</script>',old.read_text(encoding='utf-8'),re.S)[1])
pages=[]
group=-1
kind=''
with pdfplumber.open(source) as pdf:
    for page in pdf.pages:
        table=page.find_tables()[0]
        extracted=table.extract()
        widths=[c[2]-c[0] for c in table.rows[0].cells]
        parts=['<section class="page"><table><colgroup>'+''.join(f'<col style="width:{w:.5f}pt">' for w in widths)+'</colgroup><tbody>']
        for cells,geometry in zip(extracted,table.rows):
            cells=[v or '' for v in cells]
            height=geometry.bbox[3]-geometry.bbox[1]
            attrs=''
            cls=''
            if cells[0].startswith('โทรพื้นที่เดียวกัน'):
                group+=1
                kind='โทรพื้นที่เดียวกัน'
                cls='summary'
                attrs=f' data-summary="{group}" data-kind="{kind}"'
            elif cells[0].startswith('โทรพื้นที่ติดกัน'):
                kind='โทรพื้นที่ติดกัน'
                cls='summary'
                attrs=f' data-summary="{group}" data-kind="{kind}"'
            elif re.fullmatch(r'\d{2}/\d{2}/\d{4}',cells[0]):
                attrs=f' data-group="{group}" data-kind="{kind}"'
            elif cells[0]=='วันที่':
                cls='head'
            parts.append(f'<tr class="{cls}" style="height:{height:.5f}pt"{attrs}>')
            for i,text in enumerate(cells):
                tag='th' if cls=='head' else 'td'
                parts.append(f'<{tag} class="c{i}">{escape(text)}</{tag}>')
            parts.append('</tr>')
        parts.append('</tbody></table>')
        if page.page_number==2:
            parts.append('<div class="notes">หมายเหตุ:<br>- สำหรับแพ็กเกจที่คิดค่าบริการเป็นวินาที หน่วยแสดงตามการใช้งานจริงเฉพาะการใช้งานภายในประเทศ ไม่รวมบริการเสริมและการโทรต่างประเทศ และการคิดอัตราค่าโทรเป็นไปตามรูปแบบโปรโมชั่นหรือแพ็กเกจที่ท่านใช้งาน</div>')
        parts.append(f'<div class="page-number">Page:{page.page_number}/2</div></section>')
        pages.append(''.join(parts))

html='''<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>รายละเอียดการใช้บริการโทรศัพท์</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#e5e5e5;font-family:"DB Heavent","Tahoma",Arial,sans-serif;color:#000}.page{width:595.27559pt;height:841.88976pt;padding:16pt;position:relative;background:#fff;margin:18px auto;box-shadow:0 1px 8px #0002;overflow:hidden}table{width:563.27559pt;table-layout:fixed;border-collapse:collapse;font-size:3.8pt;line-height:1.05;border:0.3pt solid #aaa}th,td{border:0.25pt solid #ccc;padding:0 2pt;font-weight:400;white-space:nowrap;vertical-align:middle;text-align:center;overflow:visible}tr.head{border-top:0.5pt solid #777;border-bottom:0.5pt solid #777;font-size:4.1pt}th{height:15.19pt}td.c0{text-align:center}td.c7,td.c8,td.c9{text-align:right;padding-right:8pt}.summary td{border-left:0;border-right:0}.summary .c0{text-align:left;font-weight:bold;padding-left:1pt}.summary{border-top:0.4pt solid #777}.summary .c7{font-weight:400}.notes{font-size:4.1pt;line-height:1.8;margin-top:9pt}.page-number{position:absolute;left:16pt;bottom:16pt;font-size:4pt;color:#777}.auto-note{font-size:9px;color:#666;max-width:794px;margin:10px auto 20px;padding:0 10px;line-height:1.7}noscript{display:block;padding:12px;background:#fff4ce}
@media print{@page{size:A4 portrait;margin:0}body{background:#fff}.page{margin:0;box-shadow:none;break-after:page}.page:last-of-type{break-after:auto}.auto-note{display:none}}
</style></head><body><noscript>กรุณาเปิด JavaScript เพื่ออัปเดตวันที่ย้อนหลัง 3 เดือน</noscript>__PAGES__
<div class="auto-note">สำเนา HTML ปรับวันที่อัตโนมัติ: แสดง 3 เดือนปฏิทินเต็มก่อนเดือนที่เปิดไฟล์ วันที่แสดงไม่ใช่วันที่โทรจริงในต้นฉบับ ยอดรวมคำนวณจากรายการที่เหลือ · <span id="opened"></span></div>
<script id="usage-data" type="application/json">__DATA__</script>
<script>
'use strict';
const usage=JSON.parse(document.getElementById('usage-data').textContent);
const pad=n=>String(n).padStart(2,'0');
function monthRows(now,offset){
 const start=new Date(now.getFullYear(),now.getMonth()-offset-1,1);
 const lastDay=new Date(start.getFullYear(),start.getMonth()+1,0).getDate();
 const rows=usage.filter(r=>r.month===offset).map(r=>{const day=Math.min(r.day,lastDay);return {...r,day,date:pad(day)+'/'+pad(start.getMonth()+1)+'/'+start.getFullYear()}}).sort((a,b)=>a.day-b.day||a.cells[0].localeCompare(b.cells[0]));
 return {start,lastDay,rows};
}
function render(now=new Date()){
 for(let month=0;month<3;month++){
  const {rows}=monthRows(now,month);
  for(const kind of ['โทรพื้นที่เดียวกัน','โทรพื้นที่ติดกัน']){
   const records=rows.filter(r=>r.kind===kind);
   const slots=document.querySelectorAll('tr[data-group="'+month+'"][data-kind="'+kind+'"]');
   slots.forEach((slot,i)=>{const r=records[i];[r.date,...r.cells].forEach((value,j)=>slot.children[j].textContent=value)});
   const summary=document.querySelector('tr[data-summary="'+month+'"][data-kind="'+kind+'"]');
   if(summary){const totals=records.reduce((t,r)=>{const u=r.cells[6];t[0]+=(Number((u.match(/(\\d+)ชม/)||[])[1])||0)*60+(Number((u.match(/(\\d+)นาที/)||[])[1])||0);t[1]+=Number(r.cells[7])||0;t[2]+=Number(r.cells[8])||0;return t},[0,0,0]);summary.children[7].textContent=totals[0]>=60?Math.floor(totals[0]/60)+'ชม.'+totals[0]%60+'นาที':totals[0]+'นาที';summary.children[8].textContent=totals[1].toFixed(2);summary.children[9].textContent=totals[2].toFixed(2)}
  }
 }
 document.getElementById('opened').textContent='เปิดไฟล์เมื่อ '+now.toLocaleDateString('th-TH');
}
window.addEventListener('pageshow',()=>render());render();
</script></body></html>'''.replace('__PAGES__',''.join(pages)).replace('__DATA__',json.dumps(data,ensure_ascii=False).replace('<','\\u003c'))
old.write_text(html,encoding='utf-8')
print(f'Updated {old.resolve()} | 2 A4 pages | {len(data)} records')
