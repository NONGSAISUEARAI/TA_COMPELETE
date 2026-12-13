from pathlib import Path
root=Path(__file__).resolve().parents[1]
section='''## ปรับฟอนต์แยกช่องและกรอบโฟกัส (อัปเดต 11/12/2026)

ใช้ฟอร์มกลาง BU2-DE ล่าสุดที่ปรับฟอนต์เฉพาะช่องได้ ทั้งข้อมูลในตารางบน/ล่างและหัวเอกสาร ไม่ใช้การปรับขนาดทั้งเอกสารแทนความต้องการนี้

- คลิกช่องตารางหนึ่งช่อง แล้วใช้ A− / A+ หรือกรอกเปอร์เซ็นต์ 50–150%; ปุ่มลด/เพิ่มเปลี่ยนครั้งละ 5% ปุ่มคืนค่ากลับ 100% เฉพาะช่องที่เลือก
- เลือกหลายช่องตารางผ่านปุ่มเลือกช่องปรับฟอนต์ แล้วลากคลุม, Ctrl+คลิก หรือ Shift+คลิกตามระบบเลือกเซลล์เดิม ถ้าช่องที่เลือกมีหลายขนาด ให้ช่องเปอร์เซ็นต์แสดงว่างและข้อความ “หลายขนาด”; ปุ่มลด/เพิ่มปรับจากขนาดเดิมของแต่ละช่อง
- คลิกข้อความหัวเอกสาร เช่น ชื่อโครงการ ชื่อลูกค้า เลขใบขอ JO วันที่ ผู้ขอ และผู้ตรวจ แล้วใช้ตัวปรับเดียวกันได้ ขนาดหัวข้อเดียวกันต้องตรงกันทุกหน้า โดยไม่เปลี่ยนขนาดหัวข้ออื่น
- เก็บค่าเฉพาะช่องที่ต่างจาก 100% ใน `model.cellFontScales`: ตารางใช้ key `page:section:row:column` และหัวเอกสารใช้ `header:<ชื่อช่อง>` รักษาค่านี้เมื่อแก้ข้อมูล สร้างหน้า บันทึก และเปิด HTML ใหม่ ถ้าย้ายหรือเรียงรายการใหม่ ต้องย้ายค่าฟอนต์ให้ตรงกับช่องของรายการนั้น ไม่ปล่อยให้ติดกับรายการอื่นตามตำแหน่งเดิม
- คง `rfqFontScale`, `rfqSetFontScale`, `rfqApplyHeaderFonts` และ event `rfq-cell-selection-change`; หลังสร้างหน้าต้องคืนค่าฟอนต์ของตารางและหัวเอกสารก่อนคำนวณ baseline/fit ข้อความ
- การปรับฟอนต์มีผลกับหน้าจอ พิมพ์ และ PDF จาก DOM ส่วน Excel คงฟอนต์ต้นแบบ Excel เดิม เส้นตารางและหัวตารางคงรูปแบบเดิม ข้อความยาวยังใช้กลไกย่อแนวนอนให้พอดีช่อง
- กรอบดำรอบหัวเอกสารขณะแก้ข้อความเป็น focus outline ของเบราว์เซอร์ ให้ใช้ CSS ด้านล่างแทน ไม่ปรับความหนาเส้นตารางเพื่อแก้ปัญหานี้ Edge ปัด outline ที่เล็กกว่า 1px ขึ้น จึงใช้ box-shadow เพื่อให้ได้เส้นบาง .35px จริง

```css
@media screen {
  .paper .text-anchor .ink[contenteditable="true"]:focus {
    outline: none;
    box-shadow: 0 0 0 .35px #568edf;
    outline-offset: 0;
  }
}
```

เมื่อแก้กลไก ให้ตรวจช่องเดียวไม่กระทบช่องอื่น, Ctrl/Shift และหลายขนาด, คืนค่าเฉพาะที่เลือก, หัวข้อเดียวกันทุกหน้า, เพิ่มหน้า, Save/เปิดใหม่ และ PDF ต้องคงข้อมูลเดิม ทดสอบด้วยข้อมูลชั่วคราวโดยไม่ใส่ข้อมูลทดสอบลงแม่แบบ ส่งงาน HTML ตามปกติ

'''
for file in ['skills/rfq-html/SKILL.md','ฟอร์มกลาง/SKILL.md']:
 p=root/file;s=p.read_text(encoding='utf-8')
 a=s.index('## ปรับขนาดฟอนต์เฉพาะช่อง');b=s.index('## การแสดงตัวอย่างในแชต',a)
 s=s[:a]+section+s[b:]
 lines=s.splitlines();lines=[line for line in lines if not line.startswith('ช่องหัวเอกสาร เช่น project/customer/documentNo/')]
 p.write_text('\n'.join(lines).rstrip()+'\n',encoding='utf-8')
p=root/'SKILL.md';s=p.read_text(encoding='utf-8')
heading='## ฟอนต์แยกช่องในฟอร์มกลาง BU2-DE'
if heading not in s:
 s+='\n'+heading+'\n\nใช้กติกาล่าสุดที่ [ฟอร์มกลาง/SKILL.md](ฟอร์มกลาง/SKILL.md) หัวข้อ “ปรับฟอนต์แยกช่องและกรอบโฟกัส”: ปรับแต่ละช่องในตารางและหัวเอกสารได้ จำค่าหลัง Save/เปิดใหม่ และใช้กรอบโฟกัสสีฟ้าบาง .35px แทนกรอบดำของเบราว์เซอร์\n'
p.write_text(s,encoding='utf-8')
for file in ['skills/rfq-html/SKILL.md','ฟอร์มกลาง/SKILL.md']:
 s=(root/file).read_text(encoding='utf-8');assert s.count('## ปรับฟอนต์แยกช่องและกรอบโฟกัส')==1;assert 'header:<ชื่อช่อง>' in s and 'box-shadow: 0 0 0 .35px' in s
print('Updated root, shared master, and rfq-html SKILL.md; no HTML/document data changed')
