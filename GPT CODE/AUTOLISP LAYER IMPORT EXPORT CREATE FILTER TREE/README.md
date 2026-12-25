# Layer / Filter generator

โหลด `TA_GENERATE_FILTER_LIST.lsp` และ `TA_LAYER_PRESETS.lsp` ด้วย APPLOAD
ตัวสร้างจะโหลด `TA_LAYER_FILTER_TREE.lsp` ให้เมื่อเรียกใช้งานครั้งแรก
การโหลดไฟล์อย่างเดียวไม่สร้าง Layer หรือ Filter

```lisp
(setq components '("(SECTION-SYM)" "(DIMS)"))

(TA:generate_filter_list
  "(PPLINE-FAMELINE)"
  "(000 - PART-SYMBOL)"
  components
  TA:layer-settings-preset
  T
)
```

สร้างตาม Components และ Settings ที่ส่งเข้ามาเท่านั้น ไม่มีคำสั่งสร้างชุดเดิมทั้งหมด
argument สุดท้าย `T` = ข้าม Layer ที่มีชื่ออยู่แล้วทั้งหมด (ไม่แก้ Properties/VP และไม่เพิ่มเข้า Filter)
ใช้ `nil` เพื่ออัปเดต Layer เดิมตามค่าที่ส่งเข้ามาเหมือนก่อนหน้า ต้องใส่ argument นี้ทุกครั้ง
หากข้ามทั้งหมด จะไม่มีการสร้าง Filter หรือเปิดกลุ่ม UNDO
ถ้ามี LISP เก่าที่ประกาศ `TA:generate_filter_list` ชื่อเดียวกัน ให้โหลดตัวใหม่นี้ทีหลัง

แต่ละรายการใน Preset:

```lisp
;     ชื่อท้าย Layer    สี RGB       ชนิดเส้น       สี VP          ชนิดเส้น VP
(list "MAIN_COLOR_1"   '(255 0 0)   "Continuous"  '(200 100 100)  "Continuous")
(list "MAIN_COLOR_2"   2            "Continuous"  nil             nil)
(list "HIDDEN_"        251          "HIDDEN"      nil             nil)
```

- สีรองรับ ACI 1–255 หรือ RGB `(R G B)` จำนวนเต็ม 0–255
- `nil` / ไม่ระบุช่องนั้น: คงค่าเดิม Layer ใหม่เริ่มด้วยสี 7 และ Continuous
- เพิ่มความหนาเส้นปกติและ VP ได้ในช่องที่ 6 และ 7 หน่วยมิลลิเมตร เช่น `(list "TEXT" '(0 255 0) "Continuous" nil nil 0.25 0.13)` ใช้ค่ามาตรฐาน AutoCAD และใส่ `nil` หรือเว้นช่องท้ายเพื่อคงค่าเดิม
- ใน Model หรือ Paper Space ที่ยังไม่ได้เข้า Viewport จะสร้าง Layer/Filter และตั้งค่าปกติ พร้อมแจ้งว่าข้ามค่า VP ไป
- ถ้าต้องการตั้งค่า VP ให้เข้า Viewport ของ Layout แล้วเรียกซ้ำ ค่า VP จะมีผลเฉพาะ Viewport นั้น
- ชื่อ Layer เป็น `(000 - PART-SYMBOL)_(SECTION-SYM)_MAIN_COLOR_1` โดย Root ใช้เป็น Filter เท่านั้น
- MAIN/SUB/CUT ทุกสีอยู่ใน Role Filter `*_COLOR_1` ของหมวดนั้นเหมือนแนวเดิม
- ใช้ Layer และ Filter เดิมเมื่อรันซ้ำ เพิ่มสมาชิกโดยเก็บสมาชิกเดิมไว้
- รับชื่อ Filter ที่ต่างกันเฉพาะตัวพิมพ์ได้ โดยใช้ชื่อจริงที่บันทึกไว้ตอนสั่ง AutoCAD
- โหลด Linetype ที่ยังไม่มีจาก `TA:linetype-files` ค่าเริ่มต้นคือ `acadiso.lin`, `acad.lin`
- ผลล่าสุดอยู่ใน `TA-LG:LastResult` พร้อม `SKIPPED`, `SKIPPED-LAYERS` และ `VP-SKIPPED`; ข้อผิดพลาดอยู่ใน `TA-LG:LastError`
- จัดกลุ่ม UNDO ต่อการเรียก และย้อนกลับเมื่อเกิดข้อผิดพลาดระหว่างแก้ไข
- หากย้อนกลับไม่ได้ จะแจ้งข้อผิดพลาดเดิมพร้อมข้อความ `Rollback failed` และคืนค่า `CMDECHO`

ถ้าย้ายโปรเจกต์ ให้ตั้ง `TA:layer-project-directory` เป็นโฟลเดอร์ใหม่
เมื่อแก้ Preset ให้โหลดไฟล์ Preset อีกครั้งก่อนเรียกตัวสร้าง

## Integration checks

`tests/generate_filter_list_test.lsp` ทดสอบใน drawing ที่ใช้สำหรับทดสอบเท่านั้น
`tests/run.scr` ปิด UNDO Auto grouping เฉพาะ session ทดสอบ Core Console
เพื่อไม่ให้ script สร้างกลุ่ม UNDO ซ้อนกับตัวสร้าง จากนั้นโหลดชุดทดสอบและปิด drawing โดยไม่บันทึก
ผลการรัน AutoCAD 2025 Core Console อยู่ใน `tests/core-console.log`
