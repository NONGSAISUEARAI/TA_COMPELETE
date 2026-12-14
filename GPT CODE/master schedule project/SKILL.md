---
name: master-schedule-project
description: Maintain the local Master Schedule HTML application, its embedded project data, hierarchy rollups, ribbon tools, and Excel export. Use for changes in this project, including its legacy drawing groups.
metadata:
  updated: "2026-12-14"
  timezone: Asia/Bangkok
---

# Master Schedule Project

## เพิ่มงานด่วน (2026-12-14)

- แท็บ `quickadd` เป็นหน้าแยกใน Ribbon หนึ่งงานต่อหนึ่งแถว ทุกช่องและปุ่มแนวนอน ปุ่ม Move อยู่ขวาสุด มีตารางเตรียมงานแยกตาม groupId รองรับ Description LV3 / Activity LV4 และหมวดเอกสาร legacy ด้วย treeLevel()
- quickAddRows เป็น staging ในหน่วยความจำและ localStorage key master-schedule-quick-add:<projectId> รวมไม่เกิน 500 แถว ไม่ใส่ลง state/schedule-data/snapshot หรือ CSV/XLSX การกรอก/ตรวจ/คัดลอก/ลบ staging ไม่เรียก changed()
- Move เท่านั้นที่สร้าง task ด้วย ID ใหม่ ตรวจ Editor/กำลังเซฟ/โครงการ/Product/แม่/ระดับ/treeLocked และ hiddenByTreeLock ซ้ำขณะย้าย ห้ามข้ามหมวดหรือเพิ่ม LV5 ถ้าชื่อซ้ำให้ผู้ใช้ติ๊กยอมรับก่อน ไม่จับคู่หรือรวมข้อมูลเดิมเงียบ ๆ
- หลัง Move เรียงต้นไม้ อัปเดต WBS/changed() เอาแถวสำเร็จออกและคงแถวอื่น ถ้าย้ายใต้ Description ที่เดิมเป็น leaf ให้รักษา Plan/Actual แม่เป็น manual แยกชุดตามข้อมูลเดิม ไม่คัดลอก owner/วัน/%/สี/ไฟล์แม่ให้ลูก ไม่สำเนา pjCode/projectWorks/product/drawingGroup ลงงานฐานข้อมูลลูก
- TSV paste อ่านจากช่องที่เริ่มวาง ตรวจความกว้างและจำนวนทั้งชุดก่อนรับเข้าร่าง รองรับวันที่ ISO หรือ dd/mm/yyyy พร้อมปี พ.ศ. ค่าไม่ทราบใช้ null เมื่อ Move แยกจาก 0; ไม่สร้างวัน/% ให้เอง จับคู่ ID ก่อนชื่อและปฏิเสธชื่อแม่กำกวม
- refreshQuickAddRole ไม่วาดแถวใหม่ระหว่างพิมพ์เพียงเพราะ Auto-save กำลังทำงาน หน้าจอเล็กปล่อยเลื่อนทั้งแถวเพื่อไม่ให้คอลัมน์ตรึงทับช่องกรอก ทดสอบด้วย tests/QuickAdd.test.cjs; ต้องแยก VM/fake DOM จากการตรวจเบราว์เซอร์จริง
- ข้อมูลขณะพัฒนา 3 โครงการ / 106 งานย่อย คง JSON เดิมทุกตัวอักษร; ยึดข้อมูลจริงใหม่กว่าเสมอ สำรอง backups/before-quick-add-2026-12-14T02-16-42-940Z/

## Universal tree controls (2026-12-02)

- Keep the quick star and lock controls in fixed 24px slots. Hover/focus may change opacity only, never width, minimum width, margin, or surrounding layout. Render the lock with monochrome CSS strokes rather than a colored emoji.
- Treat hierarchy level as universal UI structure: group/project = LV1, direct task = LV2, then LV3 and LV4 by following `parentId`. Use `treeLevel()` for stars, locks, view hierarchy and copy/paste compatibility. Keep `databaseLevel()` only for database-specific field semantics and Excel mappings.
- `treeLocked: true` is allowed on LV1–LV3. A locked record remains visible but descendants must not be rendered or revealed by expand, search, filters, weekly tracking, or summary Tree. This is UI visibility only; preserve descendants in state, HTML import/export and Excel/CSV export. Viewer may see the locked icon but only Editor may change it.
- Direct row controls in Editor are `คัดลอกแผน`, `คัดลอกแผนทั้งหมด`, and `วางแผน`. Copy-all applies to LV2–LV3, LV4 copies only itself, paste requires the same `treeLevel()`, stages data in the edit dialog and requires Save. Generate new IDs for copied descendants and never copy `followMode` or `treeLocked`.
- Follow stars work for all project models. LV1–LV3 may choose self/subtree; LV4 is self-only and may exclude itself from inherited subtree tracking.

อัปเดตล่าสุด: **14 ธันวาคม 2569 (2026-12-14)** · เขตเวลา **Asia/Bangkok**

ใช้เอกสารนี้กับโปรเจกต์ `master schedule project` ตรวจโค้ดปัจจุบันก่อนแก้ เพราะผู้ใช้อาจบันทึกข้อมูลใหม่จากหน้าเว็บระหว่างงานได้ วันที่ด้านบนเป็นวันที่ตรวจและปรับเอกสาร ไม่ใช่วันรายงานของโครงการ

## ไฟล์และข้อมูลต้นทาง

- `Master_Schedule.html` คือแอปหลัก รวม HTML, CSS, JavaScript และข้อมูลจริงไว้ในไฟล์เดียว
- ข้อมูลอยู่ใน `<script id="schedule-data" type="application/json">` ประกอบด้วย `project`, `groups`, `tasks` และ metadata การบันทึก
- `Master_Schedule_iPad_Viewer.html` และไฟล์ชื่อมี revision/timestamp เป็นคนละสำเนา อย่าสันนิษฐานว่าแก้แอปหลักแล้วสำเนาอื่นเปลี่ยนตาม
- `Open_Master_Schedule.cmd` เปิด `Local_File_Helper.ps1` สำหรับใช้งานไฟล์อ้างอิงในเครื่อง ผ่าน `127.0.0.1:48731` ค่าเริ่มต้น; helper ไม่ใช่บริการ GitHub Pages
- `Export_MasterSchedule_CSV.bas` เป็นตัวช่วยส่ง CSV จาก Excel ต้องตรวจความเข้ากันได้เมื่อเปลี่ยน schema ส่งออก
- `backups/` เก็บสำเนาก่อนแก้, `tests/` เก็บ regression tests, `.work/` มีสคริปต์ทดลองและ browser QA; อย่าถือว่าไฟล์ใน `.work/` ทุกไฟล์ยังตรงกับรุ่นล่าสุด

เมื่อแก้โค้ด ให้เก็บ JSON ข้อมูลเดิมตรงตามต้นฉบับ เมื่อแก้ข้อมูล ให้เปลี่ยนเฉพาะรายการและช่องที่ผู้ใช้ระบุ สำรองไฟล์ก่อนเปลี่ยนข้อมูลจริง และตรวจ diff ทั้งส่วนโค้ดกับข้อมูล อย่าเขียนทับการบันทึกล่าสุดด้วยข้อมูลจาก backup หรือ fixture เก่า

## โครงสร้างงานสองรูปแบบ

| รูปแบบ | วิธีระบุ | ข้อควรระวัง |
| --- | --- | --- |
| ฐานข้อมูล LV1–LV4 | `databaseModel: 'project-product-work-v1'` ที่ group | LV1 โครงการ → LV2 Product / Group Drawing → LV3 Description → LV4 Activity |
| โครงสร้างเดิม | ไม่มี `databaseModel` ดังกล่าว | มี `groups`, งาน `nodeType: 'section'` และงานลูก; `databaseLevel()` อาจคืน 0 แม้แสดงอยู่ระดับที่ 2 ในตาราง |

**MRT PURPLE LINE STANDARD DRAWING C1** เป็นกลุ่มโครงสร้างเดิม: group ID `mrt-purple-line-std-dwg-c1` และมี C02–C10 ใต้กลุ่ม ห้ามทดสอบเฉพาะ LV2 แบบฐานข้อมูลแล้วสรุปว่ารองรับกลุ่มนี้ ใช้ `taskProgressModeSupported()`, `manualHeadingProgress()` และโครงสร้าง parent จริงประกอบการตรวจ

`id`, `groupId`, `parentId` เป็นตัวเชื่อมถาวร ส่วน WBS คำนวณจากตำแหน่งและเปลี่ยนเมื่อย้ายลำดับ อย่าใช้ชื่อหรือ WBS แทน ID ถาวร หลีกเลี่ยงแปลงโครงสร้างเดิมเป็นฐานข้อมูลโดยอัตโนมัติ

## ผลงานและวันที่ที่ต้องรักษา

### เปอร์เซ็นต์ผลงาน

- LV4 กรอกเปอร์เซ็นต์เอง 0–100 จำนวนเต็ม; ช่องว่างเก็บเป็น `null`
- LV3 มี LV4: `lv3ActivityProgress()` เฉลี่ยเปอร์เซ็นต์ของ LV4 ให้น้ำหนักเท่ากัน ช่องที่ยังไม่กรอกคิดเป็น 0 ไม่ขึ้นกับจำนวนวัน; ไม่มี LV4 ให้กรอกเอง
- LV2: `progressMode: 'auto' | 'manual'` ค่าเริ่มต้น auto โดย `lv2ChildProgress()` ใช้เปอร์เซ็นต์ที่สรุปแล้วของงานลูกโดยตรง ให้น้ำหนักเท่ากัน ไม่รอวันที่ครบ
- หัวข้อเดิมและ group รองรับโหมดใส่เองด้วย `manualHeadingProgress()`; group เดิมในโหมด auto สรุปจากหัวข้องานลูกโดยตรง
- ค่าเฉลี่ยครบ 100 ได้เมื่อทุกงานครบ 100 เท่านั้น; การปัดเศษค่าเฉลี่ยที่ยังไม่ครบถูกจำกัดสูงสุด 99; ไม่มีงานลูกในโหมด auto คืน `null`
- โหมด manual ต้องทำงานทั้งใน dialog และ inline cell พร้อมตรวจ 0–100, สถานะงาน, สีตัวอักษร, บันทึกและเปิด HTML กลับมา หัวข้อที่ไม่มีงานลูกแต่ใส่เองครบ 100 ต้องไม่แสดงป้าย “รอเพิ่มงานย่อย”
- `progressOf()` ยังใช้การถ่วงน้ำหนักตามวันในบางส่วน เช่นภาพรวมโครงการ อย่าเหมารวมว่าสรุปทุกระดับใช้สูตรเดียวกัน

### Plan และ Actual

- Plan ใช้ `dateMode`, `planStart`, `planEnd`; Actual ใช้ `actualDateMode`, `actualStart`, `actualEnd` แยกกัน
- LV3 auto ใช้วันที่ LV4 ที่มี: Start แรกสุดและ End หลังสุด ตรวจแต่ละขอบแยกกัน ไม่ต้องครบทุกงาน
- LV2 auto ใช้วันที่สรุปของ LV3 โดยตรง จึงรับวันที่จาก LV4 ผ่าน LV3 และเคารพวันที่ที่กำหนดเองของ LV3 ได้ ใช้กับหัวข้อเดิมที่รองรับด้วย
- `availableChildDates()`, `availablePlanChildDates()`, `actualDatesOf()`, `summarizeRecord()` และ `summarizeTask()` เป็นจุดตรวจหลัก
- วันที่ manual ของหัวข้อมีลำดับความสำคัญเหนือวันที่งานลูก ปุ่ม “ใช้วันที่จากงานย่อย” / “ใช้ Actual จากงานย่อย” คืนโหมด auto และต้องเก็บโหมดนี้หลังบันทึก
- ไม่ต้องรอวันที่ครบเพื่อแสดงวันที่ที่มีอยู่ แต่ต้องมีวันเริ่มและวันจบที่ถูกต้องจึงคำนวณระยะเวลาได้ ข้อความไม่มีวันที่ไม่ใช่สถานะกำลังประมวลผล
- เก็บวันที่ในข้อมูลเป็น ISO `YYYY-MM-DD`; ระยะเวลาทำงานนับจันทร์–เสาร์ ไม่รวมอาทิตย์ อย่าใช้ timezone ของเครื่องแทนวันรายงานหรือ Asia/Bangkok โดยไม่ตรวจ

## ตารางและ Ribbon

- Viewer ดู/ค้นหา/กรอง/ส่งออกได้; Editor จึงแก้ข้อมูลได้ รหัสปลดล็อกหกตัวเป็นเพียง UI guard ของแอป ไม่ใช่ระบบสิทธิ์บนเซิร์ฟเวอร์
- หน้าเปิดใหม่ต้องเรียก `setTableExpanded(true)` หลัง render เพื่อเริ่มด้วยตารางเต็มจอ ทั้ง Viewer และ Editor; ผู้ใช้ออกได้เฉพาะปุ่ม “กลับมุมมองปกติ” ส่วน `Esc` ต้องไม่เปลี่ยน `tableExpanded` และยังปล่อยให้ dialog จัดการ `Esc` เอง การเปลี่ยนมุมมองนี้ต้องไม่แก้ state/dirty/draft/Auto-save
- Ribbon ปัจจุบัน: ภาพรวม, แผนงาน, ค้นหา/กรอง, มุมมอง, ปฏิทิน, สรุปสถานการณ์, รูปแบบ, นำเข้า–ส่งออก ดู `RIBBON_TABS` เป็นหลัก
- แท็บเครื่องมือใช้ความสูงคงที่ตามขนาดหน้าจอ เพื่อไม่ให้ตารางขยับเมื่อสลับแท็บ คลิกแท็บที่เปิดซ้ำเพื่อย่อ และคลิกอีกครั้งเพื่อเปิด
- “สรุปสถานการณ์” เป็นหน้าแยก ไม่ใช่แผงเครื่องมือความสูงคงที่ของ Ribbon; ตัวเลือกแยกตามโครงการ/ภาพรวม/รายสัปดาห์ต้องซ้อนอยู่ใน `summary-submenu` ใต้แท็บสรุปหลัก ไม่วางเป็นแถวค้างใน `ribbon-panel-summary` เลือกแล้วพับเมนู คลิกนอกเมนูหรือ `Esc` พับได้ และ `ArrowDown` เปิดพร้อมโฟกัสรายการที่เลือก มีการติดตาม `followMode: 'self' | 'subtree' | 'exclude'` และสรุปรายสัปดาห์อ้างอิงวันรายงาน มุมมอง “เรื่องต้องติดตามอาทิตย์นี้” ต้องใช้รูปแบบตารางงานและค่าเริ่มต้นแสดงเฉพาะรายการที่ `isFollowed()` เป็นจริง; checkbox Tree เติมเฉพาะโครงการ/หัวข้อแม่ที่จำเป็นต่อเส้นทาง ไม่เติมงานพี่น้อง และเมื่อเอาเครื่องหมายถูกออกต้องกลับเป็นเฉพาะรายการดาวโดยไม่แก้ state/dirty/draft/Auto-save
- ตาราง “เรื่องต้องติดตามอาทิตย์นี้” ต้องใช้ `table-layout: fixed` กับ `colgroup` ให้หัวตารางตรงกับข้อมูล รักษาการจัดชิดซ้ายของชื่อ/ผู้รับผิดชอบ/เหตุผล และกึ่งกลางของ WBS/วันที่/ตัวเลข/สถานะ; คอลัมน์ Description, owner, Start, End, เหตุผล และ Gantt ลากปรับได้ ใช้ลูกศรซ้าย/ขวาได้ จำค่าด้วย localStorage เป็น view preference เท่านั้น และต้องมีปุ่มคืนค่าเริ่มต้น ห้ามทำให้ state/dirty/draft/Auto-save เปลี่ยน
- แท็บ **มุมมอง** มีปุ่ม `#show-followed-only` เป็นไอคอนดาวถัดจาก LV4 ใช้กรองเฉพาะ `isFollowed()` โดยคงโครงการและบรรพบุรุษที่จำเป็นต่อ Tree ซ่อนงานพี่น้องที่ไม่ติดดาว รองรับ `self`, `subtree` และ `exclude`; สถานะปุ่มเป็น view state ไม่จำข้ามการเปิดไฟล์ และห้ามแก้ state/dirty/draft/Auto-save หรือขอบเขต Export
- ปุ่มดาวด่วนและแม่กุญแจอยู่ต่อจากชื่อใน `db-title-main` ตามลำดับ ดาว → กุญแจ ใช้ขาว–ดำแบบเส้นบาง ไม่มีวงกลม เส้นขอบ พื้นหลัง แสงเรือง หรืออีโมจิสี และต้องจองพื้นที่กดคงที่ 24×24 ทั้งสถานะปกติ/hover/focus/active ห้ามกลับไปใช้ `width:0`, เปลี่ยน `min-width`, margin หรือ transition ที่เปลี่ยน geometry เพราะจะทำให้ชื่อและไอคอนข้างกันกระโดด รายการยังไม่เลือกใช้ opacity ต่ำ ส่วนรายการที่ติดตามหรือล็อกใช้สีขาวทึบ; ในโหมดตารางเต็มจอต้องยกเว้น `dialog` จาก `inert` เพื่อให้หน้าต่างเลือกขอบเขตกดได้
- แม่กุญแจ LV1–LV3 วาดด้วย CSS stroke สีเดียว (`currentColor`) โดยสถานะปลดล็อกเอียงเฉพาะห่วงกุญแจภายในช่องเดิม ห้ามใช้ `🔒`/`🔓` เพราะรูปร่างและสีขึ้นกับระบบปฏิบัติการและทำให้ alignment ต่างกัน; LV4 ไม่มีปุ่มกุญแจเพราะไม่มีรายการลูก
- `followMode: 'self' | 'subtree' | 'exclude'`: `subtree` ของ LV2/LV3 ต้องแสดงดาวบนลูกทุกระดับและล้าง `exclude` เก่าของลูกเมื่อผู้ใช้เลือก “งานย่อยทั้งหมด” ใหม่; LV4 ที่รับดาวสืบทอดกดดาวเพื่อตั้ง `exclude` เฉพาะตัวเองได้โดยไม่กระทบแม่หรือพี่น้อง กดอีกครั้งเพื่อล้างข้อยกเว้นและกลับมารับดาวสืบทอด ห้ามคัดลอกสถานะดาวไปกับสำเนาแผนงาน
- Ctrl+คลิก Start/End เพื่อเลือกแก้วันที่หลายรายการ; Ctrl+C / Ctrl+V รองรับวันที่และตาราง Start/End จาก Excel อย่ากลับไปใช้ Shift+คลิก
- คลิกแถบ Plan/Actual เลือกสีแยกกันได้ และ Ctrl+คลิกเลือกหลายแถบ; `planBarColor`, `actualBarColor`, `barColor` มีหน้าที่ต่างกัน
- คลิกแถวเลือกสีพื้นหลังและใช้แถบรูปแบบด้านบน ไม่เพิ่มปุ่มสีรายแถว; สีพื้นหลังเก็บใน `rowColor`
- กฎสีตัวอักษรงานเลยกำหนด (`project.overdueTextRule`) กับงานครบ 100% (`project.completedTextRule`) เปิด–ปิดและกำหนดสีแยกกัน รักษาค่าที่ผู้ใช้บันทึกไว้
- แถบ Plan/Actual ต่อเนื่องข้ามอาทิตย์ แม้ระยะเวลางานยังไม่นับอาทิตย์; Actual แสดงความคืบหน้าและป้ายเปอร์เซ็นต์ ตารางปฏิทินรุ่นนี้ซ่อนเส้นแนวตั้ง แต่ยังมีแถบสีวันหยุด
- ตัวกรองรองรับคำค้น/WBS/รายละเอียด, โครงการ, หมวดงาน, ผู้รับผิดชอบหลายคน, ผลงาน, กำหนดเวลา, ช่วง Plan ทับซ้อน, ระดับงาน, พื้นที่และสถานะ แสดงแถวแม่ประกอบ และแยกจำนวนรายการที่ตรงจริงกับจำนวนแถวที่แสดง
- “ใกล้ครบกำหนด” ใช้ภายใน 7 วันจากวันรายงาน; filter เป็น view state ไม่ควรแก้ task data หรือทำให้ไฟล์ dirty

## บันทึก นำเข้า และ Excel

- การแก้ในหน้าจอกับ draft ในเบราว์เซอร์ยังไม่เท่ากับบันทึกลง HTML ใช้ `changed()`, `snapshot()`, การบันทึกไฟล์ และ import validation ตามหน้าที่เดิม
- รักษา field เพิ่มเติมใน `project` เช่นกฎสี เมื่อบันทึก dialog อย่าสร้าง object ทับจน metadata หาย
- Export Excel มี `level: 'leaf' | '3' | '4'`: แบบเดิม, LV3 เท่านั้น, LV4 เท่านั้น ผ่าน `excelExportRecords(groupId, level)` และ `buildExcelWorkbook()`
- LV3 export ต้องรวม Description ที่มี LV4 และใช้ค่าที่สรุปแล้ว; LV4 export เก็บ Description แม่และ Activity แยกคอลัมน์ พร้อม ID ถาวรและ Plan/Actual สองแถวต่อรายการ
- ตรวจ layout ปัจจุบันก่อนแก้: Description อยู่ E, Activity ถัดไป F, Start/End M/N, ผลงาน R เฉพาะแถว Actual, ปฏิทินเริ่ม Z ไม่ใช่ Y หลังเพิ่มคอลัมน์ผลงานแล้ว
- เปลี่ยนคอลัมน์ Excel ต้องตรวจสูตร, references, conditional formatting, autoFilter, freeze panes, metadata และ CSV import/export ร่วมกัน อย่าถือว่า Excel กับ CSV ใช้ลำดับคอลัมน์เดียวกัน
- ระดับที่ไม่มีข้อมูลต้องแจ้งและปิดการดาวน์โหลด; ตรวจไฟล์ XLSX ที่ได้จริง ไม่ใช่เพียงชื่อหรือข้อความ preview
- เคยเติม owner ว่างเป็น `Tawan` และ action ว่างเป็น `ดำเนินการ` ตามคำสั่งผู้ใช้เฉพาะครั้ง ไม่ใช่ข้อกำหนดให้เติมทุกครั้งหรือเขียนทับค่าที่มีอยู่
- แจ้งให้ชัดว่าแก้ไฟล์ local หรือเผยแพร่แล้วจริง การแก้ HTML ในเครื่องไม่เปลี่ยน GitHub Pages อัตโนมัติ

## วิธีตรวจงาน

`tests/helpers/schedule-harness.cjs` ส่งออก `boot(html)` และ `dataPattern` สำหรับรัน app logic ใน VM/fake DOM ไม่ใช่ browser จริง ใช้ fixture ในหน่วยความจำและเทียบข้อมูลก่อน–หลัง อย่าแก้ JSON จริงเพื่อให้ test ผ่าน

เลือกทดสอบตามส่วนที่แก้ เช่น:

```powershell
node --test tests/LV2AutoProgress.test.cjs tests/LV2ProgressMode.test.cjs tests/LegacyProgressMode.test.cjs
node --test tests/LV2PlanDates.test.cjs tests/LV2ActualDates.test.cjs tests/LV3PartialDates.test.cjs tests/LV3Progress.test.cjs
node --test tests/ExcelLevels.test.cjs tests/ExcelProgressColumn.test.cjs tests/ExcelGanttReferenceStyle.test.cjs
node --test tests/SearchFilter.test.cjs tests/SummaryTracking.test.cjs tests/ContinuousBarsProgress.test.cjs tests/HTMLTimelineGrid.test.cjs
node --test tests/UniversalTreeControls.test.cjs tests/SummaryTracking.test.cjs tests/PlanClipboard.test.cjs
```

สำหรับ save/import ให้เพิ่ม `tests/HTMLImport.test.cjs`; สำหรับสีเลือก `RowColor`, `TimelineColor`, `OverdueText`, `CompletedText`; สำหรับวันหลายรายการเลือก `BatchDates`, `DateClipboard` ตามงาน

จำนวนงานและข้อมูลจริงเปลี่ยนได้ บาง test รุ่นเก่าเทียบกับ backup หรือ fixture เก่า จึงต้องแยก stale expectation ออกจาก regression ของโค้ด ห้ามอ้างว่าชุดทดสอบทั้งหมดผ่านถ้ายังไม่ได้รัน

เมื่อแก้ UI หรือมีผู้ใช้แจ้งว่าทำไม่ได้ ให้ลองผ่าน browser กับแถว/กลุ่มที่แจ้งจริง รวมการกดบันทึกและเปิด HTML กลับมา ก่อนสรุปผล ตรวจทั้งโครงสร้างฐานข้อมูลและโครงสร้างเดิมตามขอบเขตงาน ใช้ข้อมูลจำลองใน browser โดยไม่บันทึกทับข้อมูลจริง

เมื่อแก้เอกสารนี้ครั้งต่อไป ให้ตรวจฟังก์ชันและ tests ปัจจุบันอีกครั้ง และปรับวันที่อัปเดตด้านบนตามวันที่ทำงานจริง
