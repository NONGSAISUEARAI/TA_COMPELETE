# TA_FILTER_FROM_OBJECT

ชุดนี้ใช้ DLL จึงเก็บไฟล์ที่ทำงานร่วมกันไว้ด้วยกัน:

- `TA_FILTER_FROM_OBJECT.lsp` — โหลดด้วย APPLOAD แล้วเรียก `TAHF` ตัว LISP จะค้นหาและ NETLOAD ให้
- `TA_FILTER_FROM_OBJECT.dll` — เก็บไว้กับ LISP หรือในโฟลเดอร์ค้นหาที่กำหนด
- `TA_FILTER_FROM_OBJECT.cs` — ซอร์สโค้ดของ DLL ไม่ต้องโหลดเข้า AutoCAD

คำสั่ง `TAHF` / `TAFILTERFROMOBJECT` ใช้คลิกวัตถุเพื่อเลือก Current Filter
คำสั่ง `TAFILTERLAYERS` ใช้แสดงสมาชิกของ Current Group Filter

แก้รายการ `*TA-FFO-SEARCH-ROOTS*` ช่วงต้นไฟล์เพื่อเพิ่มตำแหน่ง DLL ได้หลายเครื่อง
ตัวโหลดใช้ `TA:FindFileInFolder_` / `TA:FindFileFromPaths_` แบบเดียวกับ TA_HATCH_FROM_BOUNDARY:
ค้นแต่ละโฟลเดอร์และโฟลเดอร์ย่อยตามลำดับ ถ้าโหลดไม่ได้จะลองรายการถัดไป
จากนั้นจึงลองพาธที่เคยโหลดสำเร็จ โฟลเดอร์ LISP, Support Path และให้เลือกไฟล์เป็นลำดับสุดท้าย
จะจำพาธหลังโหลดและตรวจ API สำเร็จแล้วเท่านั้น

DLL ต้องตรงกับเวอร์ชัน AutoCAD ที่ใช้งาน การพบไฟล์ไม่รับประกันว่า NETLOAD จะสำเร็จ
