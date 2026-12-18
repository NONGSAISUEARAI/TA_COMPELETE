# TA:text-attbox

งานนี้แยกจาก Table converter ที่พักไว้ ใช้หนึ่งชุดที่เลือกไว้ล่วงหน้าเป็นหนึ่ง Block

1. วาง `TA_TextAttBox.lsp` และ `TextSelectionAttributeBoxV3.dll` คู่กัน แล้ว APPLOAD ไฟล์ LISP (รุ่น V3 ใช้ DLL แยก จึงโหลดเพิ่มได้แม้ DLL รุ่นแรกยังอยู่ในหน่วยความจำ)
2. แก้ `ta:text-attbox-tags` บนสุดไฟล์ตามลำดับช่องที่ต้องการ แล้วโหลด LISP ใหม่
3. เลือก TEXT / MTEXT และกรอบ Polyline ไว้ก่อนเรียกคำสั่ง
4. พิมพ์ `TA:text-attbox` โปรแกรมใช้ `ssget "_I"` กับตัวกรอง TEXT, MTEXT, LWPOLYLINE และ POLYLINE

อ่านตำแหน่งข้อความตาม **UCS ปัจจุบัน** จากบนลงล่าง และซ้ายไปขวาภายในบรรทัด แล้วจับคู่กับ Tag ลำดับ 1, 2, 3 ของ preset ไม่ใช้ลำดับ entity ที่ได้จาก selection set Polyline เป็นกรอบ จึงไม่กินลำดับ Tag

```lisp
(setq ta:text-attbox-block-name "TA_ATTBOX")
(setq ta:text-attbox-tags
 '("HEADER_NO_VAL" "HEADER_PART_CODE" "HEADER_COUNT"
   "VAL_NO" "VAL_PART_CODE" "VAL_COUNT"))
(setq ta:text-attbox-line-tolerance nil)
(setq ta:text-attbox-replace 1)
```

ชื่อ Block จาก preset ใช้เป็นชื่อหลัก ตรวจเงื่อนไข reuse จาก **จำนวน TEXT+MTEXT รวม เทียบกับจำนวน ATT ที่แก้ค่าได้ใน Definition เดิมเท่านั้น** ไม่ตรวจกรอบ ตำแหน่ง ฟอนต์ ชนิดข้อความ หรือชื่อ Tag (Block Dynamic/Xref ยังไม่ใช้เป็นแม่แบบ)

จำนวนตรง: ใช้ Definition เดิม รวมกรอบและรูปแบบ ATT เดิม แล้วใส่ค่าใหม่ โดยจับคู่ชื่อ Tag กับ preset ถ้าตรงครบ หากชื่อไม่ตรงครบจะใช้ลำดับ ATT ใน Definition เดิมและแสดงข้อความแจ้งที่ command line ชื่อ Tag ของ Block เดิมไม่ถูกแก้ และ instance เดิมไม่เปลี่ยนค่า

จำนวนไม่ตรง: ลอง `TA_ATTBOX_1`, `TA_ATTBOX_2` ตามลำดับ พบชื่อที่จำนวนตรงก็ใช้ซ้ำ พบชื่อว่างก็สร้างใหม่ Constant ATT เป็นค่าคงที่ จึงไม่รวมเป็นช่องรับ Value ใหม่

- `line-tolerance = nil` หรือ `0` ใช้ครึ่งหนึ่งของค่ากลางความสูงข้อความ เลขบวกกำหนดความต่าง Y สูงสุดที่จะถือว่าอยู่บรรทัดเดียวกัน
- `replace = 1` แทนที่วัตถุที่เลือกด้วย Block ในตำแหน่งเดิม ใช้ `U` ครั้งเดียวคืนต้นฉบับได้; `0` สร้าง Block ซ้อนโดยเก็บต้นฉบับไว้
- ต้องมีจำนวน Tag เท่ากับจำนวน TEXT/MTEXT และชื่อ Tag ต้องไม่ซ้ำ โปรแกรมหยุดก่อนแก้ drawing เมื่อไม่ตรงกัน
- TEXT หนึ่งชิ้นเป็น Attribute แบบบรรทัดเดียว MTEXT หนึ่งชิ้นเป็น Attribute หลายบรรทัด ชื่อ Tag แปลงเป็นตัวใหญ่ ค่าข้อความคงตามต้นฉบับ รวมศูนย์นำหน้า/หลายบรรทัด/รูปแบบข้อความ
- คงตำแหน่ง ฟอนต์ Alignment มุม และรูป Polyline การแปลงใช้ transaction เดียว และไม่บันทึก drawing อัตโนมัติ
- ถ้าเรียงผิดบรรทัด ให้ปรับ `line-tolerance` ตามระยะห่างจริงก่อนแปลง โปรแกรมแสดงคู่ Tag = Value ที่ command line

รองรับ AutoCAD 2026 Windows x64 (.NET 8) ใช้ DLL ชื่อใหม่ ไม่เขียนทับ DLL ของงาน Table ที่พักไว้

## ตรวจสอบ

`tests/build-text-attbox.ps1 -IncludeTests` build ชุด native tests; ไม่ใส่ switch จะ build production DLL รัน `tests/run-text-attbox.scr` ด้วย AutoCAD Core Console เพื่อตรวจ selection ที่ป้อนผ่าน `sssetfirst` และรับจริงด้วย `ssget _I` รวมการเรียง UCS, Tag/Value, ชนิด Attribute, รูปแบบ/ตำแหน่ง, Polyline, จำนวน Tag ไม่ตรง, Tag ซ้ำ, replace/keep และ Undo

ยังไม่ได้ทดสอบการคลิกเมาส์ใน drawing ของผู้ใช้ งาน Table ที่พักไว้บันทึกสถานะใน `CountTableRowAttributeBox.PAUSED.md`
