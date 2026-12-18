---
name: ta-blk-count
description: พัฒนา แก้ปัญหา และอธิบาย AutoLISP TA:blk-count ใน CountV1-6.lsp รวมการกรองและรวมยอดตามหมวดที่เลือก ตาราง Preview และ presetting ตามกติกาของโปรเจกต์ TA_COMPELETE ใช้เมื่อทำงานกับคำสั่งนี้ ไม่ใช่การแก้ตาราง Excel ทั่วไป
---

# TA Block Count

ดูแลคำสั่ง `TA:blk-count` โดยยึดกติกาที่ตกลงกับผู้ใช้ และตรวจโค้ดปัจจุบันก่อนสรุปพฤติกรรมหรือเปลี่ยนการทำงาน

## ไฟล์และคำสั่ง

- Repository ที่ใช้อยู่: `C:/Users/tawan.t/Documents/GitHub/TA_COMPELETE`
- Source: `LEE MAC Autolisp REF/CountV1-6.lsp`
- Tests: `LEE MAC Autolisp REF/tests/`
- `TA:blk-count`: เลือกวัตถุ กรอง และสร้างรายงาน
- `BLKCOUNT`: นับ Block แบบพื้นฐาน
- `BLKCOUNTSETTINGS`: ตั้งรูปแบบผลลัพธ์ Table/Text/CSV/Command line และหัวตาราง

ถ้า workspace ย้าย ให้หาไฟล์ข้างต้นจาก repository ปัจจุบัน ไม่สร้าง source สำเนาใหม่โดยไม่จำเป็น รักษาเครดิต Lee Mac และเก็บ `CountV1-5.lsp` ไว้เป็นต้นฉบับอ้างอิง

อ่าน `; presetting` ทุกครั้งก่อนแก้ ผู้ใช้ปรับค่าเองระหว่างแชตได้ อย่าเขียนทับสเกล มุม ความกว้าง หรือการเปิด–ปิดคอลัมน์ที่ไม่เกี่ยวกับงานที่ขอ

## หลักการกรองและ Count ที่สำคัญ

ใช้แนวคิดกรองตารางแบบ Excel: รับหลาย Block หลายชื่อเป็นชุดตั้งต้น แล้วใช้เฉพาะเงื่อนไขที่ผู้ใช้เลือกจำกัดรายการที่จะนำมานับ

- เลือก Lookup อย่างเดียว: รวมตามค่า Lookup ที่เลือก ข้ามชื่อ Block ได้
- เลือก Dynamic อย่างเดียว: รวมตามค่า Dynamic Parameter ที่เลือก ข้ามชื่อ Block ได้
- เลือก Attribute อย่างเดียว: รวมตามค่า Tag ที่เลือก ข้ามชื่อ Block ได้
- เลือกหลายหมวด: รวมเมื่อชุดค่าของ **ทุกหมวดที่เลือก** ตรงกันทั้งหมด
- หมวดที่ไม่ได้เลือกต้องไม่กลายเป็นเงื่อนไขแยก Count โดยอัตโนมัติ
- Name filter ใช้จำกัดชื่อวัตถุในชุดข้อมูล ไม่บังคับแยกยอดของ Lookup/Dynamic/Attribute ตามชื่อ
- เมื่อไม่เลือกหมวด Lookup/Dynamic/Attribute ให้นับตามชื่อ Block ตามการนับพื้นฐาน
- Name, No., Preview, ความกว้างช่อง และสเกล เป็นข้อมูลประกอบ/การแสดงผล ไม่ใช่ grouping key

ตัวอย่างทดสอบสำคัญ: Block 6 ตัวต่างชื่อกัน และมีค่าในหมวดอื่นต่างกัน แต่ Attribute ที่เลือกเหมือนกัน ต้องได้ **1 แถว Count = 6** ใช้หลักเดียวกันกับ Lookup และ Dynamic

เมื่อรวมหลายชื่อไว้ในแถวเดียว ช่อง Name แสดงรายชื่อ Block ที่ร่วมยอดนั้น ส่วน Preview ใช้ Block ตัวแทนหนึ่งตัว เก็บ source reference ของตัวแทนไว้เพื่อสร้างภาพตาม Scale/state จริง

อย่าแก้ปัญหา Count ด้วยการ Merge เซลล์เพียงอย่างเดียว การรวมยอดกับการ Merge เพื่อจัดหน้าตาเป็นคนละส่วน

## การเลือกตัวกรอง

- Lookup, Dynamic และ Attribute ใช้รายการหมายเลขผ่าน `getint` สองขั้น: เลือกชื่อ Property/Tag แล้วเลือกค่า
- ขั้นเลือกชื่อ: `0 = Back`; ขั้นเลือกค่า: `0 = All` โดย Property/Tag นั้นต้องมีอยู่ใน Block
- จำด้วยชื่อและค่าจริง ไม่จำด้วยลำดับรายการ เก็บความจำแต่ละหมวดแยกกัน
- Dynamic รวบรวม AllowedValues และค่าปัจจุบันจากวัตถุที่เลือก เพื่อรองรับค่าต่อเนื่อง เช่น Distance
- Attribute รวม Tag/ค่าจากหลาย Block รวมถึง editable และ constant attributes; ค่าว่างยังเป็นค่าที่เลือกและนับได้
- ค่า Attribute จากรายการเป็นข้อความจริง ไม่ตีความ `*` หรือ `?` ที่อยู่ในค่าเป็น wildcard และไม่แปลงรหัสที่มีศูนย์นำหน้าเป็นตัวเลข
- Name ใช้ Include/Exclude เลือกหลายชื่อด้วยการ toggle หมายเลข; `0` คืนเป็นทุกชื่อ
- Layer/Visibility ในโค้ดปัจจุบันยังใช้ข้อความ pattern อย่าอ้างว่ามีเมนูรายการแล้วหากยังไม่ได้เพิ่ม

ตัวกรองต่างหมวดทำงานแบบ AND และต้องรักษาชุดตั้งต้นไว้ เพื่อให้ผู้ใช้กลับมาแก้การกรองได้

## โครงสร้างข้อมูลและตาราง

อ่าน implementation ปัจจุบันของ `count:reportfields`, `count:buildfilterreport` และ `count:accumulatereportrow` ก่อนเปลี่ยนการรวมยอด

รูปแบบแถวที่ใช้:

```text
(value-or-values quantity preview-record display-names source-ename names-list)
```

รายงานหลายหมวดเก็บค่าจริงเป็น list แยกสมาชิก ไม่เชื่อมหัวคอลัมน์หรือข้อมูลด้วย `|` แล้วใส่ลงเซลล์เดียว

ลำดับคอลัมน์ที่เปิดใช้งาน:

```text
No. / Name / Preview / Lookup: ชื่อ / Dynamic: ชื่อ / Attribute: Tag / Count
```

แสดงเฉพาะหมวดที่เลือก แต่ละหมวดต้องมีคอลัมน์ของตัวเอง ทั้งใน Table และข้อมูลส่งออก

ใช้ `count:reportheaders`, `count:reportcolumnkinds`, `count:reportcells`, `count:tabletextrows` และ `count:reporttextrows` ให้สอดคล้องกัน เมื่อซ่อนคอลัมน์ ตรวจ index ของ Preview และช่วง Merge Name ด้วย ห้ามสมมติว่า Name อยู่คอลัมน์ 0 เสมอ เพราะอาจมี No. นำหน้า

No. รัน 1..N หลัง Sort และไม่ใช้เป็น Count ตารางเรียงชื่อ/ข้อมูลชื่อประกอบก่อน แล้วเรียงค่าของหมวดที่เลือก โดยรักษาทุกแถวเมื่อ sort key เท่ากัน

## Presetting ที่รองรับ

วางค่าแก้ไขได้ใต้คอมเมนต์ `; presetting` บนสุด ใช้ค่าปัจจุบันในไฟล์ ไม่บังคับตัวอย่างให้เป็นค่าใหม่ของผู้ใช้

| ตัวแปร | ความหมาย |
|---|---|
| `count:table-scale` | เลขบวก = สเกลตาราง/ตัวอักษร; `nil` ตามตัวคูณ Preview; ถ้า Preview เป็น `nil` หรือ `0` ให้ใช้ 1.0 |
| `count:merge-name-cells` | `T` Merge เซลล์ Name ที่ติดกันและมีข้อความเดียวกัน; `nil` ไม่ Merge; ทำเมื่อแสดง Name เท่านั้น |
| `count:preview_scale` | เลขบวก = ขนาด Preview สุดท้าย; `nil` auto-fit ตามช่อง; `0` ปิดคอลัมน์ Preview |
| `count:preview_rotation` | `T` ตามมุมจริงของตัวแทน; ตัวเลข = มุมสัมบูรณ์เป็นองศา เช่น 0, 90, -45 |
| `count:decimal_precision` | จำนวนเต็ม 0..12 ปัดตัวเลขก่อนกรอง/รวมแถว/แสดงผล; `nil` เทียบค่าจริง |
| `count:show_name` | `0` ปิด, `1` เปิด Name; ไม่มีผลต่อยอดหรือเงื่อนไขรวมแถว |
| `count:show_number` | `0` ปิด, `1` เปิด No. ซ้ายสุด |
| `count:column_widths` | alist ความกว้างตามชนิดคอลัมน์; `nil` อัตโนมัติ หรือเลขบวกเป็นความกว้างสุดท้าย |

`T` ไม่ใช่ค่า Preview scale ที่รองรับ อย่าสับสนกับ `preview_rotation = T` โค้ด scale ที่ไม่ถูกต้องปัจจุบันจะแจ้งแล้ว fallback เป็น 1.0

ค่าจาก `count:defaults` เช่นชื่อหัวตาราง/ชนิดผลลัพธ์ อาจถูก `.cfg` ที่บันทึกไว้ override แต่ preset ตัวแปรแยกข้างต้นอ่านจาก LISP โดยตรง

### Preview และหน่วย

กติกาขนาดจริงอิงแบบที่ **1 drawing unit = 1 mm** ไม่เปลี่ยนหน่วยของแบบต้นฉบับเอง

- `preview_scale = 1.0`: Block ยาว 1900 มม. แสดงยาว 1900 หน่วย
- `preview_scale = 0.1`: แสดงยาว 190 หน่วย
- สเกลตัวเลขกำหนดขนาด Preview หลังสเกลตารางแล้ว จึงไม่คูณ `table-scale` ซ้ำ
- โหมด `nil` ให้ภาพ fit ช่อง และขนาดเปลี่ยนตามช่อง/สเกลตาราง
- ใช้สำเนาของ reference ตัวแทนเพื่อคง dynamic state, Scale, mirroring และมุม โดยไม่เปลี่ยนวัตถุต้นฉบับ
- ถ้ากำหนดมุมเป็นตัวเลข ให้แปลงองศาเป็น radians และคำนวณ bounding box หลังหมุน
- Preview แบบขนาดจริงต้องมีช่องรองรับขนาดพร้อม margins อย่าหดภาพเพื่อให้เข้า width ที่เล็กกว่าสเกลที่ผู้ใช้กำหนด

การปัดทศนิยมใช้เฉพาะค่าตัวเลขที่นำมากรอง/รวมยอด ไม่ปัด geometry, Preview scale, rotation หรือ Count และไม่ปัดข้อความ Attribute เช่น `"001900.00"`

### ความกว้างแต่ละคอลัมน์

ใช้ key ตามชนิดคอลัมน์ ไม่ใช้ตำแหน่งหรือชื่อหัวที่ผู้ใช้แก้ได้:

```lisp
(setq count:column_widths
 '((number . nil) (name . nil) (preview . nil)
   (lookup . nil) (dynamic . nil) (attribute . nil) (count . nil)))
```

เลขบวก เช่น `(attribute . 80)` หมายถึงความกว้างสุดท้าย 80 หน่วยหลัง table-scale แล้ว ไม่คูณซ้ำ

ค่า `nil` คำนวณรายคอลัมน์ดังนี้:

```text
N = จำนวนตัวอักษรมากที่สุดในหัวคอลัมน์และข้อมูลทุกแถว
H = ความสูงตัวอักษร Data จาก Table Style × สเกลตารางที่ resolve แล้ว
P = ระยะขอบแนวนอนของเซลล์ × 2
ความกว้างอัตโนมัติ = (N + 2) × H + P
```

เป็นการประมาณจากจำนวนตัวอักษร **ไม่ใช่การวัดฟอนต์จริง** คอลัมน์ Preview ใช้ไม่น้อยกว่า `12 × H` ด้วย ทุกคอลัมน์ต้องไม่ต่ำกว่า minimum width ที่ AutoCAD ยอมรับ และ Preview ขนาดจริงอาจขยายเพิ่มเพื่อรองรับ bounding box × preview_scale พร้อม margins

ตัวอย่าง: N=12, H=2.5×3=7.5, margin ด้านละ 1 ได้ `(12+2)×7.5+2 = 107` หน่วย

## ตรวจและส่งมอบการแก้ไข

### Table เดิมแบบแนวนอน

`TA:table-transpose` ใน LISP รับ `entsel` ก่อนส่ง ename เข้า native command `TA:table-transpose-core` จาก `CountTableTranspose.dll` เพื่อให้ AutoCAD สร้าง Undo marker ตามคำสั่งปกติ อย่าใช้ command/pause วนรับ input จาก native prompt และอย่าเปลี่ยนไปแก้ฐานข้อมูลผ่าน LispFunction โดยตรง เพราะจะไม่ได้ undo marker แยกจากคำสั่งก่อนหน้า

ใช้ `CountTableTranspose.cs` เป็น implementation เดียว ทั้ง production และ native tests สลับเซลล์/รูปแบบ/Merge ใน Table เดิมผ่าน snapshot ก่อน CopyFrom กลับ คง Handle/ตำแหน่ง จัดขนาดช่องใหม่ และปฏิเสธสูตร/Data Link ก่อนแก้ไข รายละเอียดการติดตั้ง/ข้อจำกัดอยู่ใน `../../CountTableTranspose.md` ต้องแนบ DLL คู่ LISP (AutoCAD 2026 / .NET 8) ตรวจด้วย `tests/build-transpose.ps1 -IncludeTests`, `tests/run-table-transpose.scr` และ `tests/run-transpose-loader.scr` โดยเตรียม core-generated ด้วย script เดิมก่อน

### ชุดตรวจเดิม

เลือกตรวจตามส่วนที่เปลี่ยน ใช้ชุดเดิมใน repository แทนการสร้างตัวนับหรือ renderer สำเนาอีกระบบ

- Syntax/เตรียม native tests: `node "LEE MAC Autolisp REF/tests/prepare-count-core.mjs"`
- ตัวกรอง การจำค่า การรวมยอด คอลัมน์และ preset: `tests/run-count-lookup.scr` ใน AutoCAD Core Console
- เรขาคณิต Preview/สเกล/มุม/ความกว้างจริง: build `tests/build-preview-tests.ps1` แล้วรัน `tests/run-preview-geometry.scr`
- AutoCAD ที่มีอยู่: `C:/Program Files/Autodesk/AutoCAD 2026/accoreconsole.exe` ใช้ `/s` ระบุ script และ `/l en-US` ให้สอดคล้องกับชุดทดสอบ

ตรวจผล PASS/FAIL และข้อความ error ไม่สรุปจาก exit code อย่างเดียว เพราะ Core Console อาจคืน 0 แม้ LISP error ชุด core ใช้ mock เฉพาะ COM บางส่วน ส่วน geometry tests ใช้ native managed Table จึงไม่ใช่หลักฐานว่า production ActiveX หรือหน้าตาใน Drawing ของผู้ใช้ถูกทดสอบครบแล้ว

Regression ที่ต้องรักษาเมื่อแก้ grouping: หมวดเดียวรวมข้ามชื่อได้, หลายหมวดใช้ tuple ของค่าที่เลือกเท่านั้น, Name filter จำกัด input แต่ไม่แบ่งยอด, การซ่อน Name/Preview/No. ไม่เปลี่ยน Count, Attribute literal/ค่าว่าง/ศูนย์นำหน้าไม่ถูกแปลง และทศนิยมที่ปัดเท่ากันรวมกันได้

ถ้าแตะตาราง ตรวจจำนวน headers/เซลล์/ชนิดคอลัมน์ให้ตรงกัน รวมกรณีเปิด–ปิด No., Name, Preview และการ Merge เฉพาะ Name อย่า Merge Preview หรือ No. โดยพลาด index

เมื่อส่งมอบ ให้บอก preset หรือพฤติกรรมที่เปลี่ยน อ้างไฟล์จริง แยกสิ่งที่ทดสอบแล้วออกจากสิ่งที่ยังไม่ตรวจ และแจ้งว่าต้องโหลด LISP ใหม่ก่อนสร้างตารางใหม่ ตารางเดิมไม่อัปเดตเอง
