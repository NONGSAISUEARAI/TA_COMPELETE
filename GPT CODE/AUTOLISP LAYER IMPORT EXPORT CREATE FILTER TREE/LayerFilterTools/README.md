# Layer Filter tools

ชุดที่ใช้ DLL แยกไว้ในโฟลเดอร์ `TA_FILTER_FROM_OBJECT/` พร้อม LISP และซอร์ส C#
ส่วน `TA_HIGHLIGHT_LAYER_FILTER.lsp` อยู่ในโฟลเดอร์นี้และไม่ต้องใช้ DLL

โหลดตามลำดับใน AutoCAD:

1. APPLOAD `../TA_LAYER_FILTER_TREE.lsp` จากโฟลเดอร์หลักของโปรเจกต์
2. NETLOAD `TA_FILTER_FROM_OBJECT/TA_FILTER_FROM_OBJECT.dll`
3. APPLOAD `TA_FILTER_FROM_OBJECT/TA_FILTER_FROM_OBJECT.lsp`
4. APPLOAD `TA_HIGHLIGHT_LAYER_FILTER.lsp` ถ้าต้องการใช้คำสั่ง Highlight

| คำสั่ง | การทำงาน |
|---|---|
| `TAHF` / `TAFILTERFROMOBJECT` | คลิกวัตถุเพื่อเลือก Current Filter ที่สัมพันธ์กับ Layer |
| `TAFILTERLAYERS` | แสดงสมาชิกของ Current Group Filter |
| `TAHFFOLDER` / `TAHIGHLIGHTFILTER` | เลือกโฟลเดอร์ Filter แล้ว Highlight วัตถุที่สัมพันธ์กัน |
| `TAHFCLEAR` | ล้างการเลือก Highlight |

`TA_FILTER_FROM_OBJECT/TA_FILTER_FROM_OBJECT.cs` เป็นซอร์สของ DLL ไม่ต้องโหลดเข้า AutoCAD
ไฟล์เครื่องมือทั้งสี่คงเนื้อหาเดิมจากตำแหน่งต้นทาง
