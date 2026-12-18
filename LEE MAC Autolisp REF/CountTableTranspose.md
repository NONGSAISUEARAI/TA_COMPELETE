# สลับแถว–คอลัมน์ของ Table เดิม

1. วาง `CountV1-6.lsp` และ `CountTableTranspose.dll` ไว้ด้วยกัน แล้ว APPLOAD ไฟล์ LISP ใหม่
2. เรียก `TA:table-transpose` แล้วคลิก AutoCAD Table ที่ต้องการ
3. เซลล์ `(แถว, คอลัมน์)` จะย้ายเป็น `(คอลัมน์, แถว)` ใน Table เดิม ตำแหน่งและ Handle เดิม
4. เรียกซ้ำเพื่อสลับกลับ หรือใช้ `U` ครั้งเดียวเพื่อคืนสภาพเดิมทั้งหมด

ข้อความ ค่าตัวเลข รูปแบบเซลล์ Preview และ Merge ย้ายตามเซลล์ ไม่มีการนับหรือกรอง Block ใหม่ ขนาดช่องคำนวณใหม่ให้รองรับเนื้อหาและขนาด Preview จริง จึงไม่รับประกันว่าการเรียกซ้ำจะคืนความกว้าง/ความสูงเดิม ใช้ Undo หากต้องการคืนขนาดเดิมด้วย

Merge ของหัวตารางที่เดิมพาดทั้งแถวจะกลายเป็น Merge ตามแนวตั้งในคอลัมน์แรก ข้อความยังตั้งตรง ตัวเลขลำดับเดิมย้ายไปด้วยกัน ไม่สร้างลำดับใหม่

DLL ที่แนบ build สำหรับ **AutoCAD 2026 บน Windows x64 (.NET 8)** ตัวโหลดค้นหา DLL ใน support path, ข้าง LISP, ตำแหน่งที่จำไว้ หรือ checkout ปัจจุบัน หากไม่พบจะให้เลือกไฟล์หนึ่งครั้งแล้วจำพาธ ไม่แก้ SECURELOAD หรือ Trusted Paths ของผู้ใช้

ตารางที่ผูก External Data Link หรือมีสูตรจะถูกปฏิเสธก่อนแก้ไข เพื่อไม่ให้การอ้างอิงผิดหลังสลับแถว/คอลัมน์ คำสั่งใช้ transaction เดียว หากแก้ไม่สำเร็จ AutoCAD จะยกเลิกการเปลี่ยนแปลงนั้น

## Build และตรวจสอบ

```powershell
& 'LEE MAC Autolisp REF/tests/build-transpose.ps1'
& 'LEE MAC Autolisp REF/tests/build-transpose.ps1' -IncludeTests
node 'LEE MAC Autolisp REF/tests/prepare-count-core.mjs'
```

เรียก Core Console ด้วย `tests/run-table-transpose.scr` เพื่อตรวจ Table จริง เนื้อหา/ตัวเลข/Attribute literal รูปแบบ Preview สเกล/มุม/Auto-fit ขนาดช่อง Merge Handle ตำแหน่ง สลับกลับ ปฏิเสธสูตร และคำสั่ง LISP พร้อม Undo ครั้งเดียว ใช้ `tests/run-transpose-loader.scr` ตรวจการโหลด production DLL ครั้งแรกและการเรียกซ้ำ ทั้งสอง script คืน SECURELOAD และปิด drawing โดยไม่บันทึก

การทดสอบนี้ใช้ native Table ใน AutoCAD Core Console ยังไม่ได้ตรวจหน้าตาด้วยการคลิกใน drawing ของผู้ใช้
