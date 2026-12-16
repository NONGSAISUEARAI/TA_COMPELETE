# TA Hatch From Boundary

คำสั่งสร้าง Associative Hatch จาก closed boundary โดยเลือกได้สองวิธี:

1. Preset `1–5` กำหนด Annotation Scale, Hatch, Layer และ Color ใน LISP
2. Preset `0` กำหนด Scale/Hatch/Color ใน LISP และหา Layer HATCH จาก **Layer Filter ของวัตถุที่เลือก**

รองรับ AutoCAD 2026 / Windows x64 / .NET 8

## Build

```powershell
./build.ps1
```

หากเครื่องติดตั้ง AutoCAD 2025 ให้ระบุ reference/runtime ของเครื่อง เช่น:

```powershell
./build.ps1 -AutoCADPath 'C:\Program Files\Autodesk\AutoCAD 2025' -RuntimePath 'C:\Program Files\dotnet\shared\Microsoft.NETCore.App\8.0.21'
```

ผลลัพธ์อยู่ที่ `bin/TA_HATCH_FROM_BOUNDARY_v11.dll` และ
`bin/TA_HATCH_PRESETS.json`

## โหลดและใช้งานผ่าน LISP

1. ใช้ `APPLOAD` โหลด `TA_HATCH_FROM_BOUNDARY.lsp` โปรแกรมจะค้น, `NETLOAD`
   และตรวจ DLL/API รุ่นปัจจุบันทันที
2. ตรวจว่า Layer ของ Boundary และ Layer HATCH ปลายทางอยู่ในกลุ่ม Layer Filter เดียวกัน
3. รัน `TAHB`
4. เลือก closed Polyline, Circle, Ellipse หรือ Spline
5. เลือก LISP preset หรือเลือก `0` เพื่อหา Layer HATCH ในกลุ่มของ Boundary แต่ละชิ้น

สามารถเลือก Boundary ไว้ก่อนรัน `TAHB` ได้ โปรแกรมจะอ่าน Pickfirst/Implied
Selection เทียบเท่า `(ssget "_I")` โดยอัตโนมัติ ถ้าไม่มี closed boundary ที่ใช้ได้
จึงจะเปิดให้เลือก Boundary ตามปกติ

คำสั่ง:

- `TAHB` หรือ `TAHATCHBOUNDARY` — สร้าง Hatch
- `TAHATCHPRESETS` — แสดงรายการ preset ที่กำหนดใน LISP
- `TAHATCHFILTERTREE` — อ่าน Filter Tree เป็น List และแสดงกลุ่ม/Layer HATCH โดยไม่แก้วัตถุ
- `TAHATCHLAYERCHECK` — เลือกวัตถุเพื่อดู Layer ต้นทาง กลุ่มที่พบ และ Layer HATCH/ปลายทางที่ล็อก

### ตรวจข้อมูล Filter Tree ก่อนสร้าง Hatch

รัน `TAHATCHFILTERTREE` เพื่ออ่านข้อมูลปัจจุบันของ DWG เก็บใน `*TA-HB-FILTER-TREE*`.
เป็น association list ที่ใช้ string keys; `LAYERS` คือสมาชิกตรงของ Filter,
`MEMBER-LAYERS` รวมสมาชิกกลุ่มลูก, `HATCH-LAYERS` คือปลายทางที่ใช้ได้
และ `BLOCKED-HATCH-LAYERS` คือ HATCH ที่ล็อกหรือ dependent.

โครงสร้างตัวอย่าง (ย่อ):

```lisp
(("NAME" "All")
 ("CHILDREN"
   (("NAME" "PP18")
    ("PATH" "All/PP18")
    ("TYPE" "GROUP")
    ("SYSTEM" "NO")
    ("LAYERS" "PP18-PANEL" "PP18-HATCH")
    ("MEMBER-LAYERS" "PP18-PANEL" "PP18-HATCH")
    ("HATCH-LAYERS" "PP18-HATCH")
    ("BLOCKED-HATCH-LAYERS")
    ("CHILDREN"))))
```

ค้นกลุ่มของ Layer ที่ต้องการจาก List โดยตรง:

```lisp
(TA-HB:filter-nodes-for-layer
  *TA-HB-FILTER-TREE*
  "010 - ASPG_FRAMING_CUT_COLOR_4")
```

หรือรัน `TAHATCHLAYERCHECK` แล้วเลือกวัตถุนั้น เพื่อแสดงผลอ่านง่าย.
TAHB/MAH แบบ OBJECT-FILTER สร้าง snapshot ของทั้งต้นไม้ครั้งเดียวก่อนเลือกปลายทาง
แล้วค้นจาก snapshot นี้สำหรับทุก source Layer; ไม่สแกน Filter Tree ใหม่ทีละวัตถุ.
หลังคำสั่งจบจะส่ง snapshot ที่ใช้จริงกลับมาใน `*TA-HB-FILTER-TREE*`.
การรันครั้งใหม่สร้าง snapshot ใหม่เสมอ ไม่ใช้ข้อมูลเก่าข้าม DWG/รอบคำสั่ง.

LISP จะอ่าน `*TA-HB-SEARCH-ROOTS*` จากบนลงล่าง ตรวจว่าแต่ละ Directory
มีอยู่จริง แล้วค้น DLL รุ่นที่กำหนดใน `*TA-HB-DLL-NAME*` ที่ `root\bin`,
ตัว root และโฟลเดอร์ลูก ถ้าไม่พบหรือ `NETLOAD`/API check ไม่ผ่านจะไปยัง
Directory รายการถัดไปผ่าน Sub Function `TA-HB:find-dll-from-list`
โดยไม่โหลด DLL รุ่นเก่าเป็น fallback

เมื่อต้องการค้นไฟล์จาก Path List โดยไม่สั่งโหลด สามารถเรียก Generic Sub Function:

```lisp
(TA:FindFileFromPaths_ *TA-HB-SEARCH-ROOTS* *TA-HB-DLL-NAME*)
```

หลังตรวจ Search Roots ครบแล้วจึงตรวจ path ที่เคยโหลดสำเร็จ, ตำแหน่ง LISP,
`*TA-HB-ROOT*`, `TA_HB_ROOT` และ AutoCAD Support File Search Path หากยังไม่สำเร็จ
จะเปิดหน้าต่างให้เลือก DLL เอง หากย้าย package สามารถกำหนด root ก่อนโหลด:

```lisp
(setq *TA-HB-ROOT* "D:/CAD/TA_HATCH_FROM_BOUNDARY")
```

เมื่อ DLL โหลดและผ่านการตรวจ API แล้ว โปรแกรมจะจำ path เต็มไว้ใน
`TA_HB_DLL_PATH` และจำ package root ไว้ใน `TA_HB_ROOT` ของ AutoCAD Profile
ครั้งถัดไปจึงค้นจากตำแหน่งเดิมได้ หากค้นพบไฟล์แต่โหลดไม่ได้ โปรแกรมจะเปิดหน้าต่าง
ให้เลือก DLL รุ่นปัจจุบันเองหนึ่งครั้ง

หาก AutoCAD บล็อก DLL ด้วย `SECURELOAD` ให้เพิ่มเฉพาะโฟลเดอร์ `bin` นี้ใน
Options > Files > Trusted Locations (`TRUSTEDPATHS`) แล้วโหลดใหม่ โปรแกรมจะไม่ลด
ค่าความปลอดภัยหรือแก้ Trusted Locations ให้อัตโนมัติ

หาก AutoCAD เคยโหลด DLL รุ่นเก่า ตัวโหลดล่าสุดจะเลือก
`TA_HATCH_FROM_BOUNDARY_v11.dll` ซึ่งใช้ชื่อ Assembly และคำสั่งภายในคนละชื่อ
จึงไม่ชนกับรุ่นเก่า หากเครื่องยังปฏิเสธการโหลด ให้ปิด AutoCAD ทุกหน้าต่าง เปิดใหม่
แล้ว APPLOAD ไฟล์ LISP รุ่นล่าสุด

## พฤติกรรม

- Preset `0` อ่านกลุ่มของ Layer วัตถุจาก `Database.LayerFilters.Root` ทั้งต้นไม้
- รองรับทั้ง Group Filter และ Property Filter
- LISP preset กำหนด Annotation Scale, Pattern/Scale/Angle, Layer และ Color
- ถ้า Layer ใน preset ยังไม่มี โปรแกรมจะสร้าง Layer ให้
- Color รองรับ `BYLAYER`, `BYBLOCK`, `ACI:n` และ `RGB:r,g,b`
- Preset `0` ไม่ค้นหา Hatch ต้นแบบ; หลังเลือก Boundary จะแสดง Pattern Preset
  ซึ่งจับคู่ Pattern/Scale/Angle ไว้แล้ว
- Preset `0`: Layer ของ Boundary → กลุ่ม Layer Filter ที่มี Layer นั้น → Layer ที่ชื่อมี `HATCH`
  ภายในกลุ่ม (รวมกลุ่มย่อย) แยกตาม Layer ของแต่ละ Boundary ไม่ใช้ CLAYER หรือ Current Filter
- ใช้ Group Filter ก่อน Property Filter และเลือกกลุ่มที่อยู่ลึกสุด; ข้าม Filter ระบบ เช่น All Used Layers
  ถ้ามีหลายกลุ่มระดับเดียวกันหรือหลาย Layer HATCH จะถามให้เลือก และจำผลต่อ source Layer ในรอบนั้น
- หากกลุ่มที่เลือกไม่มี Layer HATCH ที่ไม่ล็อกและไม่ dependent จะหยุดทั้งชุด
  โดยไม่ใช้ HATCH จากกลุ่มอื่นหรือสร้าง Layer ชื่อ OBJECT-FILTER
- boundary หนึ่งวัตถุสร้าง Hatch หนึ่งตัว และตั้ง `Associative = true`
- รองรับ Boundary ที่เลือกไว้ล่วงหน้าผ่าน Pickfirst/`(ssget "_I")`
- preset แบบ Annotative เพิ่มหลาย Annotation Scale ให้ Hatch เดียวได้
- ถ้า Scale ยังไม่มีใน DWG โปรแกรมจะสร้างจาก `paperUnits`/`drawingUnits`
- ถ้ามี Scale ชื่อเดียวกันแต่ ratio ต่างกัน จะใช้ค่าเดิมใน DWG และแจ้ง warning
- Gradient Hatch ยังไม่ใช้เป็นต้นแบบในรุ่นนี้

## TA_match-hatch_MAH — เปลี่ยน Hatch ที่เลือกจริง (V11)

คำสั่งนี้รวมอยู่ใน `TA_HATCH_FROM_BOUNDARY.lsp` แล้ว ใช้ `APPLOAD` โหลดไฟล์เดียว
สำหรับทั้ง `TAHB` และ `TA_match-hatch_MAH` และโหลด z-main ที่มี
`TA:choose_list_v4` กับ `TA:list-to-Text` ก่อน แล้วรัน `TA_match-hatch_MAH`:

1. รับ Hatch จาก Pickfirst (`ssget "_I"`) ถ้าไม่มีจึงให้เลือก Hatch ใหม่
2. เลือกแหล่ง Preset: `0 = Use TAHB Preset`, `1+` เป็น Preset เฉพาะ MAH
3. เมื่อเลือก `0` โปรแกรมจะแสดงเมนู TAHB ต่อและนำ Pattern, Scale, Angle,
   Layer, Color, Annotative และ Annotation Scales มาครบชุด; TAHB Preset `0`
   จะแสดง Pattern Preset ให้เลือกด้วย
4. เมื่อเลือก Preset เฉพาะ MAH จึงเลือก Layer: `0 = Keep Layer`,
   `1 = User Input`, `2+` เป็นชื่อ Layer จาก `*TA-HBC-LAYER-OPTIONS*`

`User Input` ใช้ DLL v11 อ่านสมาชิก Current Layer Filter รวม Filter ลูก แล้วกรอง
ชื่อที่มี `HATCH` (ไม่แยกตัวพิมพ์เล็กใหญ่) มาให้เลือกผ่าน `TA:choose_list_v4`;
ถ้าไม่มีรายการจะกลับไปเลือกเมนู Layer โดยใช้ loader ของ TAHB หา DLL v11
และเปิดให้เลือก DLL เมื่อจำเป็น

ค่าตั้งต้นและข้อความเมนูอยู่ส่วน `MAH PRESETTING` ต้นไฟล์
`TA_HATCH_FROM_BOUNDARY.lsp`; รายการตั้งค่าทั้งหมด
ใช้ `(list ...)` ตัวอย่าง Preset ที่ใส่ไว้แก้ไขได้ตามมาตรฐานงาน

เมื่อเลือกครบจะเก็บข้อมูลใน `*TA-HBC-LAST-REQUEST*` ชั่วคราว
(HATCHES, LAYER, PRESET-SOURCE, PRESET) แล้วส่งให้ DLL V11 Apply ทันที:

- MAH `0`: เปลี่ยน Pattern, Scale, Angle, Layer, Color และ Annotative/Scales
  ตาม TAHB Preset; `OBJECT-FILTER` จะหา Layer HATCH จากกลุ่มของ Hatch ต้นทางแต่ละตัวก่อน Apply
- MAH `1..N`: เปลี่ยน Scale, Annotative/Scales และ Layer ที่เลือก
  โดยรักษา Pattern, Angle และ Color เดิม; `Keep Layer` เก็บ Layer แยกของแต่ละ Hatch
- แก้ Hatch เดิมโดยไม่สร้างทับ จึงรักษา ObjectId, boundary loops และ Associativity
- แบบ Annotative ใช้ชุด Annotation Scales ตาม Preset แทนชุดเดิม
- Apply ทั้งชุดใน transaction เดียว; หากผิดพลาดจะย้อนการแก้ Hatch ทั้งชุด
  Layer ใหม่ที่สร้างใน transaction จะถูกย้อนด้วย และ Undo ครั้งเดียวคืนทั้งชุดได้
- ปฏิเสธ Hatch ใน Layer ที่ล็อก/dependent, วัตถุนอก Current Space และ Gradient
- สำเร็จแสดง `MAH applied: N hatch(es)`; ล้มเหลวไม่แสดงข้อความว่าสำเร็จ
- ล้าง request หลัง Apply หรือยกเลิก; ต้อง APPLOAD LISP ล่าสุดและโหลด
  `bin/TA_HATCH_FROM_BOUNDARY_v11.dll` ไม่ใช้ V7 สำหรับ Apply

### การทดสอบ V11

ทดสอบผ่าน AutoCAD 2025 Core Console ในแบบเปล่า โดยไม่แก้ DWG งานจริง:
ชุด regression: คำสั่ง MAH จริง, MAH preset, Full TAHB preset, Current Filter ของเมนู MAH,
annotation contexts, non-annotative SOLID,
การคง ObjectId/Associativity, Undo ทั้งชุด และ rollback เมื่อ PAT ผิดหรือ Layer ล็อก
ดู `tests/smoke.scr`, `tests/MahSmokeTests.cs` และ `tests/smoke-results.txt`.
ชุด `tests/object-filter.scr` ตรวจ Layer Filter จากวัตถุสองกลุ่ม, กลุ่มย่อย,
Current Filter ที่ไม่เกี่ยวข้อง, Undo, กลุ่มที่ไม่มี HATCH, ปลายทางล็อก และเมนูเลือกเมื่อมีหลายตัวเลือก
V11 ผ่านรวม 44 checks (object-filter/tree 24 และ regression 20) ใน AutoCAD 2025 Core Console
ผลชุดใหม่อยู่ใน `tests/object-filter-results.txt`
AutoCAD 2026 ยังไม่ได้ทดสอบ runtime บนเครื่องนี้

### Preset ของคำสั่ง TAHB เดิม

แก้ตัวแปร `*TA-HB-PRESETS*` ที่ด้านบนของ `TA_HATCH_FROM_BOUNDARY.lsp`
ไม่ต้อง Build DLL ใหม่ แล้ว APPLOAD ไฟล์ LISP อีกครั้ง

Preset หมายเลข `0` แยกอยู่ใน `*TA-HB-CURRENT-FILTER-PRESET*` โดยแก้
`ANNOTATIVE`, `SCALES`, `PATTERN-PRESETS` และ
`COLOR` ได้ใน LISP ส่วน `(LAYER . "OBJECT-FILTER")` ให้โปรแกรมหา Layer HATCH
จากกลุ่ม Layer Filter ของวัตถุที่เลือกโดยอัตโนมัติ

รายการย่อยของ `PATTERN-PRESETS` ใช้รูปแบบ:

```lisp
("ชื่อที่แสดง" "PatternType" "PatternName" Scale AngleDegrees)
```

ตัวอย่าง:

```lisp
(PATTERN-PRESETS
  ("ANSI35 x25" "PreDefined" "ANSI35" 25.0 0.0)
  ("ANSI31 x10" "PreDefined" "ANSI31" 10.0 0.0)
  ("C06 CUSTOM x1" "CustomDefined" "000_C06" 1.0 0.0)
)
```

ลำดับ Preset `0` คือ `เลือก Boundary → เลือก 0 → เลือก Pattern Preset` โดย LISP
ใช้ตัวแปร Global `run_no` จดจำหมายเลข Pattern Preset ล่าสุดสำหรับการกด Enter
และยังจำรายการหลังปิด–เปิด AutoCAD ผ่านค่า `TA_HB_LAST_FILTER_PATTERN`
ใน AutoCAD profile

หมายเลข Preset หลักที่เลือกจากหน้า `TAHB` ก็ถูกจำเช่นกัน กด Enter ครั้งถัดไปจะใช้
หมายเลขล่าสุด และยังจำหลังปิด–เปิด AutoCAD ผ่านค่า `TA_HB_LAST_PRESET_INDEX`

ชื่อ Pattern และ Scale เก็บคู่กันในบรรทัดเดียว เช่น
`(PATTERN "ANSI35" 25.0)` เพื่อให้แต่ละลายมี Scale ประจำของตัวเอง

ตัวอย่าง preset หลายสเกล:

```lisp
("DETAIL ANSI31 - 1:20 + 1:50"
  (ANNOTATIVE . T)
  (SCALES ("1:20" 1.0 20.0) ("1:50" 1.0 50.0))
  (PATTERN-TYPE . "PreDefined")
  (PATTERN "ANSI31" 10.0)
  (PATTERN-ANGLE . 45.0)
  (LAYER . "HATCH-DETAIL")
  (COLOR . "RGB:255,0,0")
)
```

Preset `0` เริ่มต้นใส่ Annotation Scale `1:1`, `1:2`, `1:5`, `1:10`, `1:15`,
`1:20` และ `1:25` ให้ Hatch ทุกตัวที่สร้าง

ถ้าใช้ Custom PAT ให้เพิ่มโฟลเดอร์ที่เก็บ `.pat` ใน AutoCAD Support File Search Path
เพื่อให้ AutoCAD สร้าง Hatch ใหม่จาก Pattern นั้นได้

ลายผสม Metric `TA_ARCONC_ANSI31_GAP004` คงพิกัด PAT ตั้งต้นซึ่งมีระยะ
เส้นทแยง `39.6875` แล้วใช้ Preset Hatch Scale `0.00100787401574803`
(`0.04 / 39.6875`) ทำให้ระยะจริงเหลือ `0.04` และย่อทุกส่วนของ AR-CONC
พร้อมกัน ไฟล์อยู่โฟลเดอร์เดียวกับ LISP และต้องเพิ่มโฟลเดอร์นี้ใน
AutoCAD Support File Search Path ก่อนใช้

## V11: กลุ่ม role พี่น้องจาก Tree งานจริง

หาก Layer ต้นทางอยู่ในกลุ่ม CUT/MAIN/SUB ที่ไม่มี HATCH ให้เลือก HATCH
จากกลุ่มพี่น้องชื่อมี HATCH ภายใต้แม่เดียวกันเท่านั้น เช่น
FRAMING/CUT_COLOR_1 → FRAMING/HATCH_ ไม่ข้ามไป EXTR หรือ ACCESSORIES.
หาก HATCH พี่น้องล็อกหรือหายไป ให้หยุดทั้งชุด.
List เพิ่ม PARENT-PATH และ SIBLING-HATCH-LAYERS เพื่อให้ตรวจความสัมพันธ์นี้ได้.
V11 ทดสอบผ่าน 55 checks (sibling-filter 11, object-filter 24, smoke 20)
ใน AutoCAD 2025 Core Console. ผลอยู่ใน tests/sibling-filter-results.txt.
