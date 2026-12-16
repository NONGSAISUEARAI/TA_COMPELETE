---
name: autocad-ta-hatch-from-boundary
description: Maintain the AutoCAD 2026 TA Hatch From Boundary LISP/C# project, including current-layer-filter presets, remembered Hatch selection, Pickfirst boundaries, annotative scales, versioned DLL builds, and AutoCAD loading behavior.
---

# ดูแล TA Hatch From Boundary

ใช้กับไฟล์ในโฟลเดอร์นี้ อ่าน [TA_HATCH_FROM_BOUNDARY.lsp](TA_HATCH_FROM_BOUNDARY.lsp), [src/HatchCommands.cs](src/HatchCommands.cs) และ [README.md](README.md) ก่อนแก้พฤติกรรม ตรวจค่าจากไฟล์จริงทุกครั้ง เพราะผู้ใช้แก้ Preset ใน LISP เองได้และต้องรักษาค่าเหล่านั้นไว้

โปรเจกต์รองรับ AutoCAD 2026 / Windows x64 / .NET 8 ผู้ใช้เรียกงานผ่านคำสั่ง LISP `TAHB` หรือ `TAHATCHBOUNDARY`; ชื่อคำสั่ง `TAHATCHBOUNDARYNETn` และ LispFunction ใน DLL เป็น API ภายใน

## พฤติกรรมที่ต้องรักษา

- Preset `0` ใช้ Layer ของวัตถุที่เลือกเพื่อหากลุ่ม Layer Filter แล้วใช้ Layer HATCH ในกลุ่มเดียวกัน แยกตาม source Layer; ไม่ใช้ CLAYER หรือ Current Filter และไม่ค้นหา Hatch ต้นแบบ
- ลำดับคำสั่งคือ `เลือก Boundary → เลือก Preset`; หากเลือก Preset `0` จึง `เลือก Hatch/Pattern Preset → สร้าง Hatch`
- Boundary ของทุก Preset รับ Pickfirst ด้วย `(ssget "_I")` ก่อน ถ้าไม่มีจึงใช้ `ssget` ให้เลือกใหม่ เก็บ Selection ไว้ระหว่างถาม Preset แล้วใช้ `sssetfirst` ส่งให้ DLL
- DLL ต้องประกาศ `CommandFlags.UsePickSet`, อ่าน `Editor.SelectImplied()` และตรวจว่า Boundary ปิดและอยู่ใน Current Space ก่อนสร้าง
- รายการ Pattern ของ Preset `0` อยู่ใน `PATTERN-PRESETS` รูปแบบ `("ชื่อแสดง" "PatternType" "PatternName" Scale AngleDegrees)` เช่น `("ANSI35 x25" "PreDefined" "ANSI35" 25.0 0.0)` ค่าตัวแรกเป็นเพียงชื่อรายการ ไม่ใช่ชื่อ Hatch จริง
- Pattern, Scale และ Angle เป็นข้อมูลชุดเดียวกัน ห้ามแยก Scale ออกจากรายการ Pattern จนทำให้เลือกสลับกันได้
- Custom Pattern `TA_ARCONC_ANSI31_GAP004` คงพิกัด PAT ตั้งต้นและระยะเส้นทแยง `39.6875`; Preset ต้องใช้ Hatch Scale `0.00100787401574803` ซึ่งเท่ากับ `0.04 / 39.6875` เพื่อย่อทุกส่วนพร้อมกันและให้ระยะจริง `0.04`; รักษาชื่อไฟล์, ชื่อ Pattern และ `PATTERN-PRESETS` ให้ตรงกัน และต้องเพิ่มโฟลเดอร์โปรเจกต์ใน AutoCAD Support File Search Path
- LISP แสดงหมายเลข Hatch และใช้ Global `run_no` จำหมายเลขล่าสุดใน session การกด Enter ต้องใช้ `run_no` เดิม
- `*TA-HB-LAST-FILTER-PATTERN*` จำชื่อรายการ Pattern และเก็บข้ามการเปิด AutoCAD ด้วย ENV ที่กำหนดใน `*TA-HB-PATTERN-MEMORY-ENV*`
- `*TA-HB-LAST-PRESET-INDEX*` จำหมายเลข Preset หลัก โดยยังอัปเดต `exchoice` เพื่อรองรับโค้ดเดิม และเก็บข้าม session ผ่าน `*TA-HB-PRESET-MEMORY-ENV*`
- Preset `1..N` เป็น Full Preset ใน `*TA-HB-PRESETS*` กำหนด Annotation Scale, Pattern/Scale/Angle, Layer และ Color และไม่ควรถามซ้ำเมื่อข้อมูลครบ
- สีรองรับ `BYLAYER`, `BYBLOCK`, `ACI:n` และ `RGB:r,g,b`; PatternType รองรับ `PreDefined`, `CustomDefined` และ `UserDefined`
- Layer ของ Preset `0` ใช้ `(LAYER . "OBJECT-FILTER")`: อ่านทั้งต้นไม้ ยกเว้น root/Filter ระบบ, ใช้ Group Filter ก่อน Property Filter และใช้กลุ่มที่ลึกสุด หากหลายกลุ่มหรือหลาย Layer HATCH ให้ถาม; หากไม่มี HATCH ที่ไม่ล็อกและไม่ dependent ในกลุ่มให้หยุดทั้งชุด ไม่ fallback ไปกลุ่มอื่น ผลเลือก cache ต่อ source Layer ในรอบคำสั่ง
- Group Filter ต้องตรวจ `LayerGroup.LayerIds.Contains(layer.ObjectId)`; Property Filter ใช้ `filter.Filter(layer)` รวมกลุ่มย่อยผ่าน `FilterTreeMatchesLayer`
- ก่อน Resolve ปลายทางแบบ OBJECT-FILTER ให้ `BuildFilterTree` สร้าง snapshot ทั้งต้นไม้ครั้งเดียวต่อ command ใน transaction เดียว แล้ว Resolve จาก snapshot นี้ ไม่วนประเมิน Filter ใหม่ต่อ source Layer; snapshot ต้องไม่มี live DBObject/LayerFilter หลัง transaction จบ
- `TAHATCHFILTERTREE` และ `TAHATCHLAYERCHECK` เป็นคำสั่งอ่านอย่างเดียว; เก็บ List string-key alist ใน `*TA-HB-FILTER-TREE*` ประกอบด้วย NAME/PATH/TYPE/SYSTEM/LAYERS/MEMBER-LAYERS/HATCH-LAYERS/BLOCKED-HATCH-LAYERS/CHILDREN ต้องแยกสมาชิกตรงกับสมาชิกรวมกลุ่มลูกให้ชัด
- หลัง TAHB/MAH OBJECT-FILTER ให้คืน List จาก snapshot ที่ใช้จริงผ่าน `TA_HATCH_GET_LAST_FILTER_TREE_V11`; สร้าง snapshot ใหม่ทุก command และไม่ใช้ข้าม DWG หาก source group ไม่ชัดให้ใช้คำสั่งตรวจ List ก่อนสรุปชื่อ Layer ปลายทางจากชื่อวัตถุอย่างเดียว
- Boundary หนึ่งชิ้นสร้าง Associative Hatch หนึ่งตัว Preset แบบ Annotative เพิ่ม Annotation Scale หลายรายการให้ Hatch เดียวได้
- เมนู Preset ของ `TA_match-hatch_MAH` ใช้ `0 = Use TAHB Preset`; เมื่อเลือก `0` ให้เลือก TAHB Preset ต่อและบันทึก Pattern, Scale, Angle, Layer, Color, Annotative และ Scales ครบชุดใน `*TA-HBC-LAST-REQUEST*` โดย `PRESET-SOURCE = "TAHB"` ส่วนตัวเลือก `1..N` ยังคงเป็น Preset เฉพาะ MAH และใช้เมนู Layer แยก

ข้อกำหนดเหล่านี้เป็นค่าปัจจุบัน เปลี่ยนได้เมื่อผู้ใช้สั่งเปลี่ยนโดยตรง แต่ห้ามย้อน Preset หรือค่าที่ผู้ใช้แก้เองตามตัวอย่างเก่า

## จุดแก้หลัก

- Preset และตัวแปรจดจำ: ส่วนต้นของ `TA_HATCH_FROM_BOUNDARY.lsp`
- รับหมายเลข Hatch: `TA-HB:choose-pattern-preset`; ต้องคง `run_no` เป็น Global ไม่ใส่ในรายการ local ของ `defun`
- รับ Boundary: `TA-HB:select-boundaries`
- ส่ง Pattern ที่เลือกให้ DLL: `TA-HB:send-current-filter-preset`; ส่งรายการที่เลือกเพียงรายการเดียวเพื่อไม่ให้ C# ถาม Pattern ซ้ำ
- ลำดับคำสั่ง: `c:TAHATCHBOUNDARY`
- รับ Preset จาก LISP: `SetLispPreset`, `SetFilterPreset`
- ตรวจ Pickfirst/Boundary และสร้าง Hatch: `CreateHatchFromBoundary`, `ValidateBoundaries`, `CreateHatchesFromLispPreset`
- หา Layer จากวัตถุ: `ResolveHatchLayerFromObject`, `CollectObjectFilterChoices`, `FilterTreeMatchesLayer`; `ResolveLayerNameFromCurrentFilter` คงไว้สำหรับ API legacy

## สถานะคำสั่ง MAH

- `c:TA_match-hatch_MAH` เลือก Hatch และ Preset/Layer แล้วเรียก `TA-HBC:apply-request` ส่งให้ `TA_HATCH_SET_MATCH_PRESET_V11` และคำสั่ง `TAHATCHMATCHNET11` เปลี่ยน Hatch จริง; อ่านจำนวนสำเร็จจาก `TA_HATCH_GET_MATCH_RESULT_V11`
- เมนู MAH Preset เป็นเลขศูนย์ฐาน: `0 = Use TAHB Preset`, `1..N = *TA-HBC-PRESETS*` และจำเลขล่าสุดใน `*TA-HBC-LAST-PRESET-INDEX*`
- เมื่อเลือก `0` ให้เรียกเมนู TAHB ต่อ ถ้าเป็น TAHB Preset `0` ให้เลือก Pattern Preset ต่อ จากนั้น `TA-HBC:tahb-preset-record` ต้องเก็บ `PATTERN-TYPE`, `PATTERN`, `PATTERN-SCALE`, `PATTERN-ANGLE`, `LAYER`, `COLOR`, `ANNOTATIVE` และ `SCALES` ครบชุด
- TAHB Preset เป็นผู้กำหนด Layer เมื่อเลือก MAH `0`; Preset MAH `1..N` เท่านั้นที่ใช้ `TA-HBC:choose-layer` และรักษา Pattern/Angle เดิม
- Request ต้องมี `HATCHES`, `LAYER`, `PRESET-SOURCE` และ `PRESET`; ล้าง Request เก่าทุกครั้งที่เริ่มใหม่ ยกเลิก หรือ Apply จบ
- MAH ยังพึ่ง `TA:choose_list_v4` และ `TA:list-to-Text` จาก z-main ตามการตรวจปัจจุบัน
- Apply ใน V11 ใช้ transaction เดียวและคำสั่ง native เพื่อ Undo ทั้งชุดได้; รายงานสำเร็จเมื่อ commit แล้วเท่านั้น ต้องคง ObjectId, boundary loops และ Associativity; MAH preset คง Pattern/Angle/Color ส่วน TAHB preset เปลี่ยนครบชุด ตรวจ Layer ล็อก/dependent, Current Space และ Gradient ก่อนแก้ไข
- Annotation Scales ของ Hatch ให้ตรงกับชุดใน Preset; เมื่อเปลี่ยน C# ครั้งต่อไปต้องเพิ่มรุ่นใหม่จาก V11 เพื่อไม่ทับ DLL ที่โหลดค้าง

## Version และการ Build

AutoCAD unload managed assembly ระหว่าง session ไม่ได้ เมื่อแก้ C# ให้เพิ่มหมายเลขรุ่นพร้อมกันทุกจุด เช่น V7 → V11:

- ชื่อ Assembly ใน `TA_HATCH_FROM_BOUNDARY.csproj` และ `build.ps1`
- ชื่อไฟล์ `bin/TA_HATCH_FROM_BOUNDARY_vN.dll`
- `[CommandMethod]` และ `[LispFunction]` ใน C#
- `*TA-HB-DLL-NAME*`, ชื่อที่ LISP เรียก, readiness check และข้อความ file picker
- README

ค้นหาและโหลดเฉพาะ DLL รุ่นที่ตรงกับ API ปัจจุบัน ไม่โหลด DLL รุ่นเก่าเป็น fallback เพราะ readiness check ใช้ API รุ่นปัจจุบันอยู่แล้ว อย่าแก้ C# แล้ว Build ทับชื่อ DLL ที่ AutoCAD อาจโหลดค้างอยู่ การแก้เฉพาะ Preset หรือ logic ใน LISP ไม่ต้อง Build DLL ใหม่

## การค้นหาตำแหน่ง DLL

ยึด `TA:FindFileInFolder_`, `TA:FindFileFromPaths_`, `TA-HB:dll-path-in-root`, `TA-HB:find-dll-from-list`, `TA-HB:try-load-dll` และ `TA-HB:ensure-net` ใน LISP ปัจจุบันเป็นหลัก อย่าย้อนกลับไปใช้ path ตายตัวเพียงตำแหน่งเดียว

- `*TA-HB-DLL-NAME*` ระบุชื่อ DLL รุ่นเดียวที่ตรงกับ API ปัจจุบัน Loader ไม่ค้นหรือ `NETLOAD` รุ่นเก่า
- `*TA-HB-SEARCH-ROOTS*` เป็นรายการโฟลเดอร์ที่ผู้ใช้เรียงลำดับความสำคัญเอง ต้องรักษาค่าปัจจุบันไว้ ตรวจทีละรายการจากบนลงล่าง และข้ามรายการที่ไม่ใช่โฟลเดอร์จริง
- `TA-HB:find-dll-from-list` ต้องรับ Path List เป็น argument และคืน path แรกที่ทั้งค้นพบ, `NETLOAD` สำเร็จ และผ่าน API readiness check; ห้ามย้าย `foreach` กลับไปฝังใน `TA-HB:ensure-net`
- ท้ายไฟล์ LISP ต้องเรียก `TA-HB:ensure-net` หลังประกาศฟังก์ชันทั้งหมด เพื่อค้น, `NETLOAD` และตรวจ API ตั้งแต่ `APPLOAD`; หากไม่สำเร็จให้คำสั่ง `TAHB` เรียกซ้ำได้ภายหลัง
- `TA:FindFileFromPaths_` เป็น Generic Sub Function ที่รับ `(PathList Filename)` และใช้ `TA:FindFileInFolder_` ค้นโฟลเดอร์ลูก ห้ามส่ง Path List เข้า `TA:FindFileInFolder_` โดยตรงเพราะฟังก์ชันนั้นรับ Folder String หนึ่งค่า
- Search List หลักใช้ `TA:FindFileFromPaths_`/`TA:FindFileInFolder_` ค้นชื่อ DLL ในแต่ละ Root และโฟลเดอร์ลูกตามลำดับ List; `TA-HB:dll-path-in-root` ใช้กับ fallback root โดยตรวจ `root\bin\ชื่อ.dll` → `root\ชื่อ.dll` → โฟลเดอร์ลูก
- การพบไฟล์ไม่ได้แปลว่าสำเร็จ ต้อง `NETLOAD` แล้วตรวจ `TA-HB:net-api-ready-p` จาก CommandMethod และ LispFunction รุ่นปัจจุบัน หากโหลดหรือ readiness check ไม่ผ่าน ให้ค้น Root ถัดไป
- หลังตรวจ Search Roots ครบแล้วจึง fallback ตามลำดับ: path เต็ม `TA_HB_DLL_PATH` ที่เคยโหลดสำเร็จ → โฟลเดอร์ LISP → `*TA-HB-ROOT*` → ENV `TA_HB_ROOT` → AutoCAD Support File Search Path ผ่าน `findfile` → `getfiled` ให้ผู้ใช้เลือกเอง
- บันทึกตำแหน่งเฉพาะเมื่อ DLL โหลดและผ่าน readiness check แล้ว: path เต็มลง `TA_HB_DLL_PATH`; package root ลง `*TA-HB-ROOT*` และ `TA_HB_ROOT` ถ้าไฟล์อยู่ใน `bin` ให้บันทึกโฟลเดอร์แม่ของ `bin` เป็น package root
- ถ้าพบคำสั่ง DLL รุ่นเก่าค้างอยู่แต่รุ่นใหม่ไม่พร้อม ให้แจ้งปิด AutoCAD ทุกหน้าต่างแล้วเปิดใหม่ ห้ามพยายาม unload managed assembly
- หาก path ถูกต้องแต่ `NETLOAD` ไม่สำเร็จ ให้ตรวจ `SECURELOAD` และ `TRUSTEDPATHS`; ห้ามลดค่าความปลอดภัยหรือแก้ Trusted Locations ให้อัตโนมัติ

Build จากโฟลเดอร์นี้:

```powershell
./build.ps1
```

## ตรวจงาน

- ตรวจวงเล็บ LISP โดยลบ string/comment ก่อนนับ `(` และ `)`; การนับตัวอักษรดิบทำให้ผลคลาดเคลื่อนจากวงเล็บในข้อความ
- หลัง Build ตรวจว่า DLL รุ่นใหม่มี CommandMethod และ LispFunction ชื่อรุ่นเดียวกับ LISP
- ตรวจว่า LISP ไล่ Search Roots ตามลำดับ, ข้าม root ที่ไม่มีจริง, ไป root ถัดไปเมื่อไม่พบหรือโหลดไม่ผ่าน, ไม่ค้น DLL รุ่นเก่า, บันทึกเฉพาะ path ที่ผ่าน readiness check และ `TA-HB:net-api-ready-p` ตรวจ API รุ่นเดียวกัน
- ตรวจ flow ทุก Preset ว่ารับ Pickfirst/เลือก Boundary ก่อนถาม Preset; สำหรับ Preset `0` ให้ตรวจการกด Enter ที่ `run_no`, เลือกเลขอื่น, Pattern/Scale/Angle ที่ส่งเข้า DLL และไม่มีคำถาม Pattern ซ้ำจาก C#
- ตรวจ Preset `1..N` แยกจาก Preset `0` เพื่อไม่ให้การย้าย prompt ไป LISP กระทบ Full Preset
- ตรวจ MAH แยกสองเส้นทาง: `0` เปลี่ยนตาม TAHB ทุก field และ `1..N` เปลี่ยน Scale/Annotation/Layer โดยรักษา Pattern/Angle/Color; ตรวจ Undo ครั้งเดียวและ rollback ทั้งชุดเมื่อเกิดข้อผิดพลาด
- การทดสอบ AutoCAD จริงให้ APPLOAD LISP ล่าสุด ตรวจ TRUSTEDPATHS แล้วรันในสำเนา DWG; การคอมไพล์ผ่านอย่างเดียวไม่ยืนยัน Layer Filter, annotation context หรือ custom PAT ใน AutoCAD runtime

## การหา HATCH จาก role พี่น้อง (V11)

Tree งานจริงมี CUT/MAIN/SUB เป็น role leaf และ HATCH เป็น sibling ภายใต้แม่เดียวกัน.
เมื่อ source leaf ไม่มี HATCH ให้ใช้ ResolveSiblingHatchChoice/SiblingHatchLayers
เพื่อหาเฉพาะ HATCH sibling ในแม่โดยตรง ไม่ไล่ ancestor กว้างจนข้ามตระกูลสินค้า.
หาก HATCH ที่มีอยู่ล็อก/dependent หรือไม่มี sibling ให้หยุด ไม่ fallback ไปกลุ่มอื่น.
PARENT-PATH และ SIBLING-HATCH-LAYERS ใน List ใช้ตรวจความสัมพันธ์ดังกล่าว.
