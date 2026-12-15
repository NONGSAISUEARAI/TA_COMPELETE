---
name: autolisp-layer-filter-tools
description: Maintain this project's AutoLISP layer generator, layer presets, saved filter hierarchy reader, and DLL-backed current-filter tools. Use for changes or troubleshooting involving TA:generate_filter_list, TAHF, TAFILTERLAYERS, or their project files.
---

# AutoLISP Layer / Filter Tools

ใช้กับไฟล์ในโปรเจกต์นี้ อ่านโค้ดล่าสุดก่อนแก้ เพราะผู้ใช้แก้ Preset และตัวอย่างในไฟล์เองด้วย
รายละเอียดการใช้งานทั่วไปอยู่ใน [README.md](README.md)

## ไฟล์ที่เกี่ยวข้อง

| งาน | ไฟล์ |
|---|---|
| สร้าง Layer / Group Filter | `TA_GENERATE_FILTER_LIST.lsp` |
| ค่าเริ่มต้นของ Layer | `TA_LAYER_PRESETS.lsp` |
| อ่านโครงสร้าง Filter ที่บันทึกใน DWG | `TA_LAYER_FILTER_TREE.lsp` |
| ย้ายวัตถุไปยัง Layer ของ Component | `TA_DYE_LAYER_GROUP_REV02.lsp` |
| เลือกวัตถุจากโฟลเดอร์ Filter | `LayerFilterTools/TA_HIGHLIGHT_LAYER_FILTER.lsp` |
| เลือก Current Filter จากวัตถุ / อ่านสมาชิก Current Filter | `LayerFilterTools/TA_FILTER_FROM_OBJECT/TA_FILTER_FROM_OBJECT.lsp` |
| ส่วน .NET ของ Current Filter | `TA_FILTER_FROM_OBJECT.dll` และ `.cs` ในโฟลเดอร์เดียวกับ LISP |

เก็บชุดที่มี DLL แยกในโฟลเดอร์ของชุดนั้น พร้อม LISP และซอร์ส C#
ไฟล์นอกโปรเจกต์ที่ผู้ใช้ให้ดูเป็นตัวอย่างใช้สำหรับอ้างอิง แก้สำเนาในโปรเจกต์ตามขอบเขตงานที่สั่ง

## ตัวสร้าง Layer และ Preset

API ปัจจุบันต้องรับ 5 arguments:

```lisp
(TA:generate_filter_list
  "(PPLINE-FAMELINE)"
  "(000 - PART-SYMBOL)"
  '("(SECTION-SYM)" "(DIMS)")
  TA:layer-settings-preset
  T
)
```

- Argument สุดท้าย `T`: ข้าม Layer ที่มีชื่ออยู่แล้วทั้ง Properties, VP และการเพิ่มเข้า Filter
- Argument สุดท้าย `nil`: อัปเดต Layer เดิมตามค่าที่ส่งเข้าไป
- ถ้าข้ามทั้งหมด ต้องไม่มีการสร้าง Filter หรือเปิดกลุ่ม UNDO เพิ่ม
- สร้างเฉพาะรายการที่ส่งเข้า API ไม่เพิ่มชุดสร้าง Layer ทั้งโครงการโดยอัตโนมัติ
- `TA:generate_filter_list_tester` เป็นตัวอย่างส่วนตัวของผู้ใช้ คงไว้และไม่เรียกใช้หรือแก้ไข เว้นแต่ผู้ใช้สั่งให้ทำกับส่วนนี้โดยตรง

ใช้ Preset แบบตำแหน่ง หนึ่งบรรทัดต่อ Layer ตามที่ผู้ใช้เลือก:

```lisp
;     ชื่อท้าย Layer   สี          ชนิดเส้น       สี VP  ชนิดเส้น VP
(list "MAIN_COLOR_1"  1           "Continuous"  1      "Continuous")
(list "MAIN_COLOR_2"  '(255 255 0) "Continuous"  nil    nil)
```

- ช่องสีทั้งสองรองรับ ACI 1–255 หรือ RGB `(R G B)` จำนวนเต็ม 0–255
- Preset ปัจจุบันของ CUT / MAIN / SUB ใช้ ACI ตามเลขท้ายชื่อ อย่าเปลี่ยนสีที่ผู้ใช้ตั้งเองโดยอาศัยชื่อเพียงอย่างเดียว เว้นแต่งานนั้นขอให้จัดสีตาม suffix
- ไม่เพิ่มช่องความหนาเส้นใน Preset หรือเขียนทับ Lineweight ระหว่างสร้าง/อัปเดต
- `nil` หรือช่องที่ไม่ได้ระบุคงค่าเดิม; Layer ใหม่เริ่มด้วย ACI 7 และ Continuous
- ใช้ `()` แยกช่วงชื่อ Main และ Component เพื่อรองรับการแทนชื่อเฉพาะช่วงในอนาคต ไม่เปลี่ยนเป็น `[]` เอง
- Root ใช้เป็น Filter เท่านั้น ชื่อ Layer เป็น `(main)_(component)_suffix`
- สีต่าง ๆ ของ CUT / MAIN / SUB รวมใน Role Filter `*_COLOR_1` ของ Component นั้น
- ใน Model หรือ Paper Space ที่ยังไม่ได้เข้า Viewport ให้สร้างตามค่าปกติ พร้อมรายงานการข้าม VP
- ค่า VP มีผลเฉพาะ Viewport ของ Layout ที่กำลังใช้งาน หากต้องการตั้ง VP ให้ Layer ที่สร้างแล้ว ต้องเรียกซ้ำใน Viewport โดยใช้ argument สุดท้าย `nil`
- ชื่อ Filter ที่ส่งให้ `-LAYER` ต้องใช้ตัวพิมพ์ตรงกับชื่อจริงใน drawing แม้ขั้นตอนตรวจการมีอยู่จะไม่แยกตัวพิมพ์

ตรวจผลผ่าน `TA-LG:LastResult` และ `TA-LG:LastError` โดยผลมีจำนวน `SKIPPED`, รายการ `SKIPPED-LAYERS` และจำนวน `VP-SKIPPED`
รักษาการคืนค่า `CMDECHO` และการรายงานข้อผิดพลาดเดิมเมื่อ rollback ล้มเหลว

## Current Filter และ DLL

- `TAHF` / `TAFILTERFROMOBJECT`: คลิกวัตถุแล้วเลือก Current Filter ที่สัมพันธ์กับ Layer
- `TAFILTERLAYERS`: แสดงสมาชิกโดยตรงของ Current Group Filter และเก็บใน `TA-FFO:last-filter-layers`
- `(TA-FFO:current-filter-layers)`: คืน Lisp list ของสมาชิกโดยตรง ไม่รวมกลุ่มลูกโดยปริยาย
- `TAHFFOLDER` / `TAHIGHLIGHTFILTER`: เลือกโฟลเดอร์แล้ว Highlight วัตถุ; คำสั่งนี้ไม่ได้ตั้ง Current Filter
- `TAHFCLEAR`: ล้างการเลือก Highlight
- `TAFILTERTREE`: แสดงโครงสร้าง Filter ที่บันทึกไว้; การอ่าน Tree ไม่ใช่การอ่านโหนดที่กำลังเลือกใน Layer Manager

เมื่อตรวจปัญหาโหลด DLL ให้อ่าน [คู่มือชุด Current Filter](LayerFilterTools/TA_FILTER_FROM_OBJECT/README.md) และตรวจ `*TA-FFO-SEARCH-ROOTS*`
ตัวโหลดใช้ `TA:FindFileInFolder_` / `TA:FindFileFromPaths_` ค้นโฟลเดอร์และโฟลเดอร์ย่อยตามรายการ
ถ้าพาธหนึ่งโหลดหรือเช็ก API ไม่ผ่าน ให้ลองรายการถัดไป และจำพาธหลังยืนยัน API แล้วเท่านั้น
อย่าใช้ `or` เพื่อคืนค่าพาธใน AutoLISP เพราะจะได้ `T`; ใช้ `cond` หรือเก็บพาธด้วย `setq`

แยกผลว่า “พบไฟล์” กับ “NETLOAD/API ใช้งานได้” ให้ชัดเจน
ในการทดสอบก่อนหน้า DLL เดิมอ้างอิง `accoremgd 25.1.0.0` แต่ Core Console ที่มีในเครื่องเป็น AutoCAD 2025 จึงโหลดไม่ผ่าน
ตรวจ DLL และรุ่น AutoCAD ล่าสุดก่อนสรุปว่าปัญหานี้ยังอยู่หรือแก้แล้ว ผู้ใช้ยังไม่ได้ยืนยันรุ่นที่จะใช้สำหรับ rebuild

## การตรวจงาน

ใช้การตรวจที่สัมพันธ์กับส่วนที่แก้ ไม่เรียกตัวอย่าง `tester` ของผู้ใช้เพื่อทดสอบ

- ตัวสร้าง: `tests/generate_filter_list_test.lsp` ผ่าน `tests/run.scr` บน drawing สำหรับทดสอบเท่านั้น
- Core Console: ชุดทดสอบปิด UNDO Auto grouping ใน session ทดสอบ เพื่อให้ทดสอบกลุ่ม UNDO ได้ และปิด drawing โดยไม่บันทึก
- ตัวโหลด: `tests/filter_loader_test.lsp` ผ่าน `tests/filter-loader.scr` ตรวจการค้นหาและ fallback โดยจำลอง NETLOAD บางกรณี ผลผ่านชุดนี้ไม่ยืนยันว่า DLL จริงโหลดได้
- อ่านพาธใน test scripts ก่อนรันเมื่อโปรเจกต์ย้ายตำแหน่ง และรายงานเฉพาะสิ่งที่ตรวจจริง

ขอบเขตปัจจุบันมีตัวสร้าง ตัวอ่าน และเครื่องมือ Current Filter อย่าสรุปว่ามี Import/Export เพียงเพราะชื่อโฟลเดอร์โปรเจกต์มีคำนั้น
