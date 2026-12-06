# TA Add Attribute

เพิ่ม Attribute หลายตัวจาก Preset เข้า Block Definition และ Block Reference
โดยไม่เข้า Block Editor ใช้ LISP รับค่ากับ .NET DLL จัดการฐานข้อมูล

## ใช้งาน

1. เก็บโฟลเดอร์นี้พร้อม `bin/TA_ADD_ATTRIBUTE_v1.dll`
2. `APPLOAD` ไฟล์ `TA_ADD_ATTRIBUTE.lsp`
3. เรียก `TAADDATT` หรือ `TA_ADD_ATTRIBUTE`
4. เลือกบล็อก (รองรับ Pickfirst) แล้วเลือก Preset
5. เลือก `Selected` หรือ `All`
6. เลือกใช้ตำแหน่งใน Preset หรือคลิกตำแหน่ง Attribute ตัวแรก

ใช้ `TA:choose_list_v4` และ `TA:list-to-Text` จาก z-main เมื่อโหลดอยู่แล้ว
ถ้ายังไม่มีจะใช้เมนูสำรองภายในไฟล์ โดยจำค่าของแต่ละเมนูแยกกัน

## Presetting

ส่วนต้นของ LISP มี `*TA-ADDATT-PRESETS*` ตัวอย่าง `PANEL DATA` ประกอบด้วย
`PANEL_CODE` และ `PANEL_WIDTH` เพิ่ม Preset หรือ Attribute ในรายการ
`ATTRIBUTES` ได้โดยใช้ `(list ...)`

- ข้อมูล: TAG, PROMPT, DEFAULT
- ตำแหน่ง/ข้อความ: POSITION, HEIGHT, ROTATION (องศา), JUSTIFY, STYLE
- การแสดงผล: LAYER, COLOR (`BYLAYER`, `BYBLOCK`, `ACI:n`, `RGB:r,g,b`)
- โหมด: INVISIBLE, CONSTANT, PRESET, VERIFY, LOCK-POSITION
- ระดับ Preset: UPDATE-SCOPE และ IF-TAG-EXISTS (รุ่นนี้รองรับ `Skip`)

`POSITION` เป็นพิกัดของ Block Definition การคลิกตำแหน่งจะแปลง WCS กลับเข้า
พิกัดของบล็อกตัวแรก และเลื่อน Attribute ทั้งชุดโดยรักษาระยะระหว่างกันไว้
โหมดคลิกใช้ได้เมื่อเลือกบล็อกที่ใช้ Definition เดียวกันเท่านั้น

STYLE ต้องมีอยู่ใน DWG; หาก LAYER ยังไม่มีจะสร้างให้ หาก Tag มีแล้ว จะรักษา
Definition เดิมและค่าของ Attribute เดิมไว้ ส่วน Reference ที่ยังขาด Tag นั้น
จะได้รับค่าเริ่มต้นจาก Definition เดิม ไม่ทับด้วย Preset ใหม่

## ขอบเขตการเปลี่ยนแปลง

- `Selected`: เพิ่ม AttributeReference เฉพาะตัวที่เลือก
- `All`: เพิ่มให้ทุก Reference ของ Definition ที่เลือก รวมใน Layout อื่นและ
  Reference ที่อยู่ภายในบล็อกอื่น ไม่ค้นเข้า Xref
- ทั้งสองโหมดเพิ่ม ATTDEF เข้า Definition ร่วมด้วย จึงมีผลกับ INSERT ใหม่
- CONSTANT เป็นข้อมูลร่วมของ Definition จึงแสดงผ่านทุก Reference แม้เลือก
  Selected และไม่สร้าง AttributeReference แยก
- ไม่ใช้ ATTSYNC และไม่ย้าย/เปลี่ยนค่า Attribute เดิม
- ใช้ Transaction ทั้งชุด หากมีข้อผิดพลาดจะไม่ commit ต้องเปิด Undo recording
  ใน drawing; คำสั่งไม่เปลี่ยนค่าการตั้ง Undo ของผู้ใช้เอง
- หากต้องเพิ่ม Attribute ให้ Reference ที่อยู่บน Layer ล็อก จะยกเลิกทั้งชุด
- ไม่รองรับ Xref, MINSERT หรือ anonymous block ที่ไม่ใช่ dynamic block
- มีเส้นทางรองรับ Dynamic Block โดยแก้ต้นแบบแล้ว UpdateAnonymousBlocks;
  ยังไม่ได้ทดสอบกับชุด Dynamic Action/Visibility ของงานจริง
- ไม่บันทึก DWG ให้อัตโนมัติ ผลล่าสุดอยู่ใน `*TA-ADDATT-LAST-RESULT*`

## ค้น DLL

`*TA-ADDATT-SEARCH-ROOTS*` ตั้งไว้เป็น:

```lisp
(list
  "C:/TA/TA_COMPELETE"
  "C:/Users/tawan.t/Documents/GitHub/TA_COMPELETE/GPT CODE/")
```

ใช้ `TA:find-in-tree` ค้น DLL ตาม Root จากบนลงล่าง โดยตรวจโฟลเดอร์ package
ที่คาดไว้ก่อน แล้วค่อยค้น subfolder ทั้ง Root เมื่อไม่พบ ทดลอง NETLOAD และ
ตรวจ `TA_ADDATT_READY_V1` ก่อนถือว่าสำเร็จ หากไม่ผ่านให้ไป Root ถัดไป
แล้วลอง path ที่จำไว้, โฟลเดอร์ LISP, Support Path และหน้าต่างเลือก DLL
ตามลำดับ บันทึกเฉพาะ path ที่โหลดสำเร็จใน `TA_ADDATT_DLL_PATH_V1`

ใช้ `TA:find-in-tree` ที่มีอยู่แล้วหากโหลดจากงานอื่น มิฉะนั้นจะประกาศให้เอง
ไม่ลด SECURELOAD หรือแก้ TRUSTEDPATHS อัตโนมัติ หาก AutoCAD บล็อก DLL
ให้เพิ่มเฉพาะโฟลเดอร์ `bin` ใน Trusted Locations ตามนโยบายของเครื่อง

## Build และตรวจสอบ

Windows x64 / .NET 8 / AutoCAD 2025–2026 API:

```powershell
./build.ps1
./build.ps1 -Tests
```

ค้น managed references ของ AutoCAD 2026 ก่อน แล้ว 2025 หรือระบุ
`-AutoCADPath` เองได้ การทดสอบในเครื่องนี้ใช้ AutoCAD 2025 Core Console
และ .NET 8 ไม่ใช่การยืนยัน runtime ของ AutoCAD 2026

`tests/run.scr` ทดสอบหลาย Attribute, Selected/All, รันซ้ำ, คงค่าเดิม,
หมุน/Scale/สะท้อน, justification, สี/Layer, คลิกตำแหน่ง, Constant,
การ rollback, ส่ง nested list จาก LISP เข้า DLL และเมนูคำสั่งจริง
`tests/loader.scr` ทดสอบ DLL รุ่น production กับ Root ที่ไม่มีอยู่และการจดจำ path
ทั้งหมดใช้ฐานข้อมูลทดสอบ/แบบว่างแยก ไม่ใช้ DWG งานจริง

เมื่อแก้ C# หลังแจก DLL ให้เพิ่มรุ่นชื่อ Assembly, DLL, LispFunction และชื่อใน
LISP พร้อมกัน เพราะ AutoCAD ไม่สามารถ unload managed assembly ระหว่าง session

