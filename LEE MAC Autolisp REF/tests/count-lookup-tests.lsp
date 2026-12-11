;; Run with run-count-lookup.scr in AutoCAD Core Console.
;; Native getint is exercised by the script; COM discovery is stubbed.
(setq ct:failed 0 ct:passed 0)
(setq count:decimal_precision 2)
(setq count:show_name 1)
(setq count:show_number 0)
(defun ct:check ( label condition )
    (if condition
        (progn (setq ct:passed (1+ ct:passed)) (princ (strcat "\nPASS " label)))
        (progn (setq ct:failed (1+ ct:failed)) (princ (strcat "\nFAIL " label)))))
(ct:check "exact literal wildcard value" (not (count:lookupvalueequal "A*" "ABC")))
(ct:check "case insensitive value" (count:lookupvalueequal "Type-A" "TYPE-A"))
(ct:check "numeric value" (count:lookupvalueequal 100 100.0))
(ct:check "typed value" (not (count:lookupvalueequal "100" 100)))
(ct:check "value union" (equal '("A" "B") (count:appendvalue "B" (count:appendvalue "a" '("A" "B")))))
(setq ct:records (count:addlookuprecord "Size" '("A" "B") nil))
(setq ct:records (count:addlookuprecord "Size" '("B" "C") ct:records))
(ct:check "one property across block names" (= 1 (length ct:records)))
(ct:check "merge allowed values" (equal '("A" "B" "C") (caddr (car ct:records))))
(setq ct:records (count:addlookuprecord "Other" '("X") ct:records))
(ct:check "all summary" (= " {LOOKUP=Size=All}"
    (count:filterdescription '((lookup "Size" all)))))
(ct:check "integer summary" (= " {LOOKUP=Size=100}"
    (count:filterdescription '((lookup "Size" 100)))))
;; Deterministic catalog; native selectlookup/menuint and preference IO unchanged.
(defun count:lookupcatalog ( sel ) ct:records)
(setq count:savepath (getvar "TEMPPREFIX"))
;; Use an isolated directory below the test workspace, provided by the script.
(setq count:savepath ct:savepath)
;; Upgrade the original block-scoped saved preferences.
(count:writecfg (strcat count:savepath "\\TA_count_V1-6_lookup.cfg")
    (list '((last "BLOCK-A" "SIZE") (("BLOCK-A" "SIZE") . "A"))))
(ct:check "legacy preferences upgraded" (equal "SIZE" (cdr (assoc 'last (count:lookupmemory)))))
(ct:check "legacy value upgraded" (equal "A" (cdr (assoc "SIZE" (count:lookupmemory)))))
(princ "\nTEST select second property; reject 99; choose value 1.")
(setq ct:chosen (count:selectlookup 'selection nil))
(ct:check "numbered property/value" (equal '("Other" "X") ct:chosen))
(ct:check "saved identity" (equal "OTHER" (cdr (assoc 'last (count:lookupmemory)))))
;; Reverse names AND values to prove we remember identities rather than indices.
(setq ct:records (reverse ct:records))
(princ "\nTEST Enter twice should recall Other / X after reorder.")
(setq ct:chosen (count:selectlookup 'selection nil))
(ct:check "reordered default" (equal '("Other" "X") ct:chosen))
(princ "\nTEST accept remembered property and choose All.")
(setq ct:chosen (count:selectlookup 'selection nil))
(ct:check "all selection" (equal '("Other" all) ct:chosen))
(ct:check "all saved" (= 'all (cdr (assoc "OTHER" (count:lookupmemory)))))
(princ "\nTEST Back returns no filter.")
(ct:check "back" (null (count:selectlookup 'selection nil)))
;; Stub only COM discovery: run the actual matching/grouping/report functions.
(defun count:dynamicpairs ( obj ) obj)
(ct:check "specific value match" (count:matchlookup '(("Size" . "A")) '("Size" "A")))
(ct:check "specific value reject" (not (count:matchlookup '(("Size" . "B")) '("Size" "A"))))
(ct:check "All requires selected property" (not (count:matchlookup '(("Other" . "A")) '("Size" all))))
(ct:check "All includes any value" (count:matchlookup '(("Size" . "B")) '("Size" all)))
(ct:check "empty text value exists" (count:matchlookup '(("Size" . "")) '("Size" all)))
;; Native DXF inserts with different names and three evaluated preview records.
(defun ct:makeblock ( name )
    (entmake (list '(0 . "BLOCK") (cons 2 name) '(70 . 0) '(10 0.0 0.0 0.0)))
    (entmake '((0 . "LINE") (10 0.0 0.0 0.0) (11 10.0 0.0 0.0)))
    (entmake '((0 . "ENDBLK"))))
(ct:makeblock "CT-A")
(ct:makeblock "CT-B")
(ct:makeblock "CT-C")
(setq ct:ss (ssadd) ct:data nil)
(foreach ct:spec '(("CT-A" "A") ("CT-B" "A") ("CT-A" "B") ("CT-C" "C") ("CT-B" "B") ("CT-C" "C"))
    (setq ct:e (entmakex (list '(0 . "INSERT") (cons 2 (car ct:spec)) '(10 0.0 0.0 0.0))))
    (ssadd ct:e ct:ss)
    (setq ct:data (cons (list ct:e (cons "Size" (cadr ct:spec))) ct:data)))
(defun count:entitylookupentry ( ent spec )
    (count:lookupentry (cdr (assoc ent ct:data)) spec))
;; Explicit per-name fixture for column rendering, sorting and Name-cell merging.
;; Counting selected fields is tested separately and must NOT group by Name.
(setq ct:report nil ct:fixtureidx 0)
(repeat (sslength ct:ss)
    (setq ct:fixtureent (ssname ct:ss ct:fixtureidx) ct:fixtureidx (1+ ct:fixtureidx)
          ct:report (count:addreportentity
              (car (count:entitylookupentry ct:fixtureent '("Size" all)))
              (cdr (assoc 2 (entget ct:fixtureent))) (count:effectivename ct:fixtureent)
              ct:fixtureent ct:report)))
(ct:check "per-name rendering fixture has 5 rows" (= 5 (length ct:report)))
(ct:check "total counts all 6 across block names" (= 6 (apply '+ (mapcar 'cadr ct:report))))
(ct:check "rendering fixture covers repeated values under different names" (= 2 (length (vl-remove-if-not '(lambda (r) (= "A" (car r))) ct:report))))
(ct:check "same name and value combine" (= 2 (cadr (assoc "C" ct:report))))
(ct:check "representative preview is actual record" (= "CT-C" (caddr (assoc "C" ct:report))))
(ct:check "distinct values have distinct previews" (/= (caddr (assoc "B" ct:report)) (caddr (assoc "C" ct:report))))
(ct:check "CSV/text includes Name Lookup Count"
    (equal '(("CT-A" "A" "1") ("CT-B" "A" "1") ("CT-A" "B" "1") ("CT-C" "C" "2") ("CT-B" "B" "1"))
           (count:reporttextrows ct:report "1" t)))
(setq ct:specific (count:buildreport ct:ss '("Size" "A")))
(ct:check "specific Lookup value combines two block names" (and (= 1 (length ct:specific)) (= 2 (apply '+ (mapcar 'cadr ct:specific)))))
(setq ct:legacy (count:buildreport ct:ss nil))
(ct:check "original Block count mode preserved" (= 3 (length ct:legacy)))
(ct:check "sort tied quantities retains rows" (= 5 (length (vl-sort-i ct:report '(lambda (a b) (< (cadr a) (cadr b)))))))
(ct:check "all names discovered" (equal '("CT-A" "CT-B" "CT-C") (count:blocknames ct:ss)))
(ct:check "include multiple names" (count:matchname "CT-B" '(include "CT-A" "CT-B")))
(ct:check "exclude names" (not (count:matchname "CT-B" '(exclude "CT-B"))))
(ct:check "case insensitive exact name" (count:matchname "CT-A" '(include "ct-a")))
(ct:check "all names" (count:matchname "CT-A" '(all)))
(ct:check "old wildcard names" (count:matchname "CT-A" "CT-*"))
(setq ct:filtered (count:filterselection ct:ss '((name include "CT-A" "CT-C") (lookup "Size" all))))
(ct:check "multiple names AND Lookup" (= 4 (sslength ct:filtered)))
(ct:check "initial selection retains all names" (= 6 (sslength ct:ss)))
(setq ct:filtered (count:filterselection ct:ss '((lookup "Size" "A") (name exclude "CT-A"))))
(ct:check "Lookup AND Name works in reverse order" (= 1 (sslength ct:filtered)))
(ct:check "filtered lookup report Name" (= "CT-B" (cadddr (car (count:buildreport ct:filtered '("Size" "A"))))))
(ct:check "name filter description"
    (= " {NAME=INCLUDE: CT-A, CT-C}" (count:filterdescription '((name include "CT-A" "CT-C")))))
;; Pickfirst accepts the complete mixed-name selection without an extra prompt.
(setq ct:pickfirst (getvar "PICKFIRST"))
(setvar "PICKFIRST" 1)
(sssetfirst nil ct:ss)
(setq ct:selected (count:selectblocks '((0 . "INSERT")) ct:ss))
(ct:check "mixed-name preselection accepted" (= 6 (sslength ct:selected)))
(sssetfirst nil nil)
(setvar "PICKFIRST" ct:pickfirst)
(princ "\nTEST manual ssget accepts All mixed-name inserts, then Enter.")
(setq ct:selected (count:selectblocks '((0 . "INSERT")) ct:ss))
(ct:check "manual mixed-name selection" (= 6 (sslength ct:selected)))
(ct:check "manual selection retains three names" (= 3 (length (count:blocknames ct:selected))))
(princ "\nTEST Name Include 1 and 3, then Enter.")
(setq ct:names (count:selectnames ct:ss nil))
(ct:check "numbered multi-name menu" (equal '(include "CT-A" "CT-C") ct:names))
(princ "\nTEST Name Exclude 2, then Enter.")
(setq ct:names (count:selectnames ct:ss nil))
(ct:check "numbered exclude menu" (equal '(exclude "CT-B") ct:names))
(princ "\nTEST toggle same number twice leaves no included names.")
(setq ct:names (count:selectnames ct:ss nil))
(ct:check "toggle removes name" (equal '(include) ct:names))
(ct:check "no included names matches none" (not (count:matchname "CT-A" ct:names)))
(princ "\nTEST 0 restores All names.")
(setq ct:names (count:selectnames ct:ss '(include "CT-A")))
(ct:check "zero restores all" (equal '(all) ct:names))
(ct:check "Block first then Lookup ascending"
    (equal '(("CT-A" "A" "1") ("CT-A" "B" "1") ("CT-B" "A" "1") ("CT-B" "B" "1") ("CT-C" "C" "2"))
           (count:reporttextrows (count:sortreport (reverse ct:report) "blk" "asc") "1" t)))
(ct:check "Block first then Lookup descending"
    (equal '(("CT-C" "C" "2") ("CT-B" "B" "1") ("CT-B" "A" "1") ("CT-A" "B" "1") ("CT-A" "A" "1"))
           (count:reporttextrows (count:sortreport ct:report "blk" "des") "1" t)))
(ct:check "quantity sort for other outputs preserved"
    (equal '(1 1 1 1 2) (mapcar 'cadr (count:sortreport ct:report "qty" "asc"))))
(ct:check "equal sort keys keep every row"
    (= 6 (length (count:sortreport (append ct:report (list (car ct:report))) "blk" "asc"))))
(setq ct:sorted (count:sortreport ct:report "blk" "asc"))
(ct:check "merge names with title keeps header separate"
    (equal '((2 . 3) (4 . 5)) (count:namemergegroups ct:sorted 2 t)))
(ct:check "merge names without title keeps header separate"
    (equal '((1 . 2) (3 . 4)) (count:namemergegroups ct:sorted 1 t)))
(ct:check "merge preset disabled" (null (count:namemergegroups ct:sorted 2 nil)))
(ct:check "single row never merges" (null (count:namemergegroups (list (car ct:sorted)) 2 t)))
(ct:check "empty report never merges" (null (count:namemergegroups nil 2 t)))
(ct:check "descending names handle trailing multirow group"
    (equal '((3 . 4) (5 . 6)) (count:namemergegroups (reverse ct:sorted) 2 t)))
(ct:check "separated equal names never merge across other blocks"
    (null (count:namemergegroups (list (nth 0 ct:sorted) (nth 2 ct:sorted) (nth 1 ct:sorted)) 2 t)))
;; Dynamic menu has its own catalog and saved preferences, with typed numbers.
(setq ct:dynamicrecords '(("DISTANCE" "Distance" (100 200)) ("FLIP STATE" "Flip state" (0 1))))
(defun count:dynamiccatalog ( sel ) ct:dynamicrecords)
(princ "\nTEST Dynamic Distance, choose value 200.")
(setq ct:dynamicchoice (count:selectdynamic 'selection nil))
(ct:check "Dynamic numbered property and numeric value" (equal '("Distance" 200) ct:dynamicchoice))
(ct:check "Dynamic preference saved" (= 200 (cdr (assoc "DISTANCE" (count:propertymemory 'dynamic)))))
(ct:check "Lookup preference remains independent" (equal "OTHER" (cdr (assoc 'last (count:lookupmemory)))))
(setq ct:dynamicrecords '(("FLIP STATE" "Flip state" (0 1)) ("DISTANCE" "Distance" (200 100))))
(princ "\nTEST Dynamic Enter twice recalls property and value after both lists reorder.")
(ct:check "Dynamic remembers identity after reordering" (equal '("Distance" 200) (count:selectdynamic 'selection nil)))
(princ "\nTEST Dynamic Flip state All.")
(ct:check "Dynamic All selection" (equal '("Flip state" all) (count:selectdynamic 'selection nil)))
(ct:check "Dynamic filter summary" (= " {DYNAMIC=Distance=200}" (count:filterdescription '((dynamic "Distance" 200)))))
;; Add a numeric Dynamic parameter to the six native inserts.
(setq ct:data (mapcar '(lambda ( x )
    (append x (list (cons "Distance" (if (= "CT-B" (count:effectivename (car x))) 200 100))))) ct:data))
(setq ct:dynamicfiltered (count:filterselection ct:ss '((dynamic "Distance" 100))))
(ct:check "Dynamic filters numeric values across names" (= 4 (sslength ct:dynamicfiltered)))
(setq ct:dynamicfiltered (count:filterselection ct:ss '((name include "CT-B") (lookup "Size" "A") (dynamic "Distance" 200))))
(ct:check "Name Lookup Dynamic combine with AND" (= 1 (sslength ct:dynamicfiltered)))
(setq ct:dynamicreport (count:buildparameterreport ct:ss nil '("Distance" all)))
(ct:check "Dynamic All groups by selected value only" (= 2 (length ct:dynamicreport)))
(ct:check "Dynamic All keeps total quantity" (= 6 (apply '+ (mapcar 'cadr ct:dynamicreport))))
(ct:check "Dynamic numeric cell value" (= 200 (car (car (nth 1 ct:dynamicreport)))))
(ct:check "Dynamic report heading" (equal '("Dynamic: Distance")
    (count:reportheadings (count:reportfields '((dynamic "Distance" all))))))
(setq ct:combined (count:buildparameterreport ct:ss '("Size" all) '("Distance" all)))
(ct:check "combined report retains distinct parameter combinations" (= 5 (length ct:combined)))
(ct:check "combined report quantity" (= 6 (apply '+ (mapcar 'cadr ct:combined))))
(ct:check "combined report keeps separate typed values" (equal '("A" 100) (caar ct:combined)))
(ct:check "combined report separate headings" (equal '("Lookup: Size" "Dynamic: Distance")
    (count:reportheadings (count:reportfields '((lookup "Size" all) (dynamic "Distance" all))))))
(ct:check "tuple values distinguish numeric from text"
    (not (count:lookupvalueequal '("A" 100) '("A" "100"))))
(ct:check "Dynamic disabled retains legacy report"
    (equal (count:buildreport ct:ss nil) (count:buildparameterreport ct:ss nil nil)))
;; The production Attribute catalog aggregates Tags/values from all selected refs.
;; Only COM access is replaced; menu, aggregation, filters and preferences are real.
(setq ct:attdata (mapcar '(lambda ( x )
    (append (list (car x))
        (if (/= "CT-C" (count:effectivename (car x)))
            (list (cons "CODE" (if (= "CT-A" (count:effectivename (car x))) "A*" "A1"))))
        '(("NOTE" . "") ("MATERIAL" . "STEEL")))) ct:data))
(defun count:entityattributepairs ( ent ) (cdr (assoc ent ct:attdata)))
(setq ct:attcatalog (count:attributecatalog ct:ss))
(ct:check "Attribute catalog discovers all Tags" (= 3 (length ct:attcatalog)))
(ct:check "Attribute values union across block names" (equal '("A*" "A1") (caddr (assoc "CODE" ct:attcatalog))))
(ct:check "Attribute catalog includes empty value" (equal '("") (caddr (assoc "NOTE" ct:attcatalog))))
(ct:check "Attribute catalog empty selection" (null (count:attributecatalog (ssadd))))
(princ "\nTEST Attribute Tag CODE, choose literal A*.")
(setq ct:attchoice (count:selectattribute ct:ss nil))
(ct:check "Attribute numbered Tag and value" (equal '("CODE" "A*") ct:attchoice))
(ct:check "Attribute saved value" (equal "A*" (cdr (assoc "CODE" (count:propertymemory 'attribute)))))
(princ "\nTEST Attribute Enter twice recalls CODE / A*.")
(ct:check "Attribute recalls selection" (equal '("CODE" "A*") (count:selectattribute ct:ss nil)))
(princ "\nTEST Attribute NOTE choose empty string value.")
(ct:check "Attribute empty value selectable" (equal '("NOTE" "") (count:selectattribute ct:ss nil)))
(princ "\nTEST Attribute CODE All.")
(ct:check "Attribute All selectable" (equal '("CODE" all) (count:selectattribute ct:ss nil)))
(princ "\nTEST Attribute Back.")
(ct:check "Attribute Back returns no change" (null (count:selectattribute ct:ss nil)))
(ct:check "Attribute preferences isolated from Lookup" (equal "OTHER" (cdr (assoc 'last (count:lookupmemory)))))
(ct:check "Attribute preferences isolated from Dynamic"
    (equal "FLIP STATE" (cdr (assoc 'last (count:propertymemory 'dynamic)))))
(ct:check "Attribute All filter summary" (= " {ATTRIBUTE=CODE=All}" (count:filterdescription '((attribute "CODE" all)))))
(ct:check "Attribute matching treats asterisk literally"
    (not (count:matchattributepairs '(("CODE" . "A1")) '("CODE" "A*"))))
(ct:check "Attribute All requires selected Tag"
    (not (count:matchattributepairs '(("NOTE" . "A*")) '("CODE" all))))
(ct:check "Attribute case-insensitive Tag and value"
    (count:matchattributepairs '(("Code" . "Value")) '("CODE" "VALUE")))
(setq ct:attfiltered (count:filterselection ct:ss '((attribute "CODE" "A*"))))
(ct:check "Attribute filters exact selected value" (= 2 (sslength ct:attfiltered)))
(setq ct:attfiltered (count:filterselection ct:ss '((attribute "CODE" all))))
(ct:check "Attribute All excludes blocks without Tag" (= 4 (sslength ct:attfiltered)))
(setq ct:attfiltered (count:filterselection ct:ss '((name include "CT-A") (lookup "Size" "A") (dynamic "Distance" 100) (attribute "CODE" "A*"))))
(ct:check "Attribute Name Lookup Dynamic combine with AND" (= 1 (sslength ct:attfiltered)))
;; Independent columns for all three categories, regardless of selection order.
(setq ct:fields (count:reportfields '((attribute "MATERIAL" all) (dynamic "Distance" all) (lookup "Size" all))))
(ct:check "category columns have fixed order" (equal '(lookup dynamic attribute) (mapcar 'car ct:fields)))
(ct:check "three category table headings"
    (equal '("Name" "Preview" "Lookup: Size" "Dynamic: Distance" "Attribute: MATERIAL" "Count")
           (count:reportheaders ct:fields "1" "1" "Preview" "Block Name" "Count")))
(setq ct:fullreport (count:buildfilterreport ct:ss ct:fields))
(ct:check "three category report total" (= 6 (apply '+ (mapcar 'cadr ct:fullreport))))
(ct:check "three category report distinct rows" (= 5 (length ct:fullreport)))
(ct:check "three categories produce separate text cells"
    (equal '("CT-A" "A" "100" "STEEL" "1")
           (car (count:reporttextrows ct:fullreport "1" t))))
(ct:check "table columns equal text cells plus Preview"
    (= (length (count:reportheaders ct:fields "1" "1" "Preview" "Block Name" "Count"))
       (1+ (length (car (count:reporttextrows ct:fullreport "1" t))))))
(ct:check "table value cells exclude Name and Preview"
    (equal '("A" "100" "STEEL" "1") (car (count:reporttextrows ct:fullreport "1" nil))))
(ct:check "file headings also keep separate categories"
    (equal '("Name" "Lookup: Size" "Dynamic: Distance" "Attribute: MATERIAL" "Count")
           (count:reportheaders ct:fields "0" "1" "Preview" "Block Name" "Count")))
(setq ct:attonlyfields (count:reportfields '((attribute "CODE" all))))
(setq ct:attonlyreport (count:buildfilterreport ct:ss ct:attonlyfields))
(ct:check "Attribute-only report has own column"
    (equal '("Name" "Preview" "Attribute: CODE" "Count")
           (count:reportheaders ct:attonlyfields "1" "1" "Preview" "Block Name" "Count")))
(ct:check "Attribute-only All counts refs with selected Tag" (= 4 (apply '+ (mapcar 'cadr ct:attonlyreport))))
(ct:check "Attribute-only value shown"
    (equal '("CT-A" "A*" "2") (car (count:reporttextrows ct:attonlyreport "1" t))))
(ct:check "unselected categories do not add columns"
    (equal '("Name" "Preview" "Dynamic: Distance" "Count")
           (count:reportheaders (count:reportfields '((dynamic "Distance" all))) "1" "1" "Preview" "Block Name" "Count")))
(ct:check "legacy headings unchanged"
    (equal '("Preview" "Block Name" "Count") (count:reportheaders nil "1" "1" "Preview" "Block Name" "Count")))
(ct:check "legacy optional columns unchanged"
    (equal '("Block Name") (count:reportheaders nil "0" "0" "Preview" "Block Name" "Count")))
;; A literal pipe in a real value must stay inside its own cell.
(setq ct:piperows (count:addreportrow '("A | B" 1900 "MAT") "CT-A" "CT-A" nil))
(ct:check "literal separator in value remains one cell"
    (equal '(("CT-A" "A | B" "1900" "MAT" "1")) (count:reporttextrows ct:piperows "1" t)))
;; Same block and Lookup/Dynamic, different Attribute => two rows, not one.
(setq ct:target (ssname ct:ss 3) ct:oldatt (assoc ct:target ct:attdata))
(setq ct:attdata (subst (list ct:target '("NOTE" . "") '("MATERIAL" . "ALUMINIUM")) ct:oldatt ct:attdata))
(setq ct:fullreport (count:buildfilterreport ct:ss ct:fields))
(ct:check "different Attribute value splits otherwise identical rows" (= 6 (length ct:fullreport)))
(ct:check "splitting Attribute preserves total quantity" (= 6 (apply '+ (mapcar 'cadr ct:fullreport))))
(setq ct:emptyattreport (count:buildfilterreport ct:ss (count:reportfields '((attribute "NOTE" all)))))
(ct:check "empty Attribute cells still count all refs" (= 6 (apply '+ (mapcar 'cadr ct:emptyattreport))))
(ct:check "empty Attribute stays a real blank cell" (equal '("") (caar ct:emptyattreport)))
(ct:check "sort multi-column report Block first"
    (equal '("CT-A" "CT-A" "CT-B" "CT-B" "CT-C" "CT-C")
           (mapcar 'cadddr (count:sortreport (reverse ct:fullreport) "blk" "asc"))))
(ct:check "numeric Dynamic cells sort numerically"
    (equal '(2 10 100)
        (mapcar '(lambda ( x ) (cadar x))
            (count:sortreport '((("A" 100) 1 "CT-A" "CT-A") (("A" 2) 1 "CT-A" "CT-A") (("A" 10) 1 "CT-A" "CT-A")) "blk" "asc"))))
(ct:check "merge ranges still apply only to Name"
    (equal '((2 . 3) (4 . 5) (6 . 7))
        (count:namemergegroups (count:sortreport ct:fullreport "blk" "asc") 2 t)))
(ct:check "real Preview retains representative source reference"
    (eq 'ename (type (nth 4 (car ct:fullreport)))))
(ct:check "source reference preserved when quantities combine"
    (eq 'ename (type (nth 4 (car ct:dynamicreport)))))
(ct:check "1:1 Preview 1900 mm plus margins"
    (equal '(1902.0 52.0) (count:previewcellsize 1900 50 1.0 1.0 1.0) 0.000001))
(ct:check "1:10 Preview 190 mm plus margins"
    (equal '(192.0 7.0) (count:previewcellsize 1900 50 0.1 1.0 1.0) 0.000001))
(ct:check "non-uniform source size kept in cell sizing"
    (equal '(382.0 12.0) (count:previewcellsize 3800 100 0.1 1.0 1.0) 0.000001))
(setq count:preview_scale 1.0)
(ct:check "Preview scale 1:1 accepted" (= 1.0 (count:previewscalefactor)))
(setq count:preview_scale 0.1)
(ct:check "Preview scale 1:10 accepted" (= 0.1 (count:previewscalefactor)))
(setq count:preview_scale nil)
(ct:check "nil restores legacy auto-fit" (null (count:previewscalefactor)))
(setq count:preview_scale 0)
(ct:check "zero Preview scale disables Preview" (and (count:previewdisabledp) (null (count:previewscalefactor))))
(setq count:preview_scale -1)
(ct:check "invalid Preview scale falls back to 1:1" (= 1.0 (count:previewscalefactor)))
(setq count:preview_scale 1.0)
(setq count:table-scale nil count:preview_scale 0.1)
(ct:check "nil table scale follows 1:10 Preview" (= 0.1 (count:tablescalefactor)))
(setq count:preview_scale 2.0)
(ct:check "nil table scale follows enlarged Preview" (= 2.0 (count:tablescalefactor)))
(setq count:preview_scale 1.0)
(ct:check "nil table scale follows 1:1 Preview" (= 1.0 (count:tablescalefactor)))
(setq count:preview_scale nil)
(ct:check "both nil avoid circular scale dependency" (= 1.0 (count:tablescalefactor)))
(setq count:table-scale 2.0 count:preview_scale 0.1)
(ct:check "explicit table scale remains independent" (= 2.0 (count:tablescalefactor)))
(setq count:table-scale -1.0)
(ct:check "invalid explicit table scale falls back safely" (= 1.0 (count:tablescalefactor)))
(setq count:table-scale nil count:preview_scale 1.0)
(setq count:preview_rotation T)
(ct:check "Preview rotation T preserves source mode" (eq T (count:previewrotation)))
(setq count:preview_rotation 0)
(ct:check "Preview rotation zero is explicit horizontal angle" (= 0 (count:previewrotation)))
(setq count:preview_rotation -45)
(ct:check "Preview rotation accepts negative degrees" (= -45 (count:previewrotation)))
(ct:check "90 degrees converts to radians" (equal (/ pi 2.0) (count:rotationradians 90) 0.0000001))
(ct:check "negative degrees normalize clockwise" (equal (* pi 1.75) (count:rotationradians -45) 0.0000001))
(ct:check "full revolutions normalize" (equal 0.0 (count:rotationradians 720) 0.0000001))
(setq count:preview_rotation "90")
(ct:check "invalid rotation setting falls back to source" (eq T (count:previewrotation)))
(setq count:preview_rotation T)
(setq count:decimal_precision 2)
(ct:check "round numeric Dynamic values before comparison"
    (count:lookupvalueequal 1900 1900.0001))
(ct:check "different rounded values remain distinct"
    (not (count:lookupvalueequal 1900.004 1900.006)))
(ct:check "round positive decimal values"
    (equal 1.24 (count:roundvalue 1.2356) 0.0000001))
(ct:check "round negative decimal values"
    (equal -1.24 (count:roundvalue -1.2356) 0.0000001))
(ct:check "numeric output matches grouping precision"
    (= "1900" (count:variantstring 1900.0001)))
(ct:check "fractional output rounds without extra zeros"
    (= "1.24" (count:variantstring 1.2356)))
(ct:check "rounded negative zero displays as zero"
    (= "0" (count:variantstring -0.001)))
(ct:check "menu catalog collapses numeric noise"
    (= 1 (length (count:appendvalue 1900.0001 (count:appendvalue 1900.004 '(1900))))))
(ct:check "text numeric Attribute identities unchanged"
    (not (count:lookupvalueequal "001900.00" "1900")))
(ct:check "text decimal Attribute identities unchanged"
    (not (count:matchattributepairs '(("CODE" . "1900.00")) '("CODE" "1900.0"))))
(ct:check "large values round without FIX overflow"
    (equal 1234567890.12 (count:roundvalue 1234567890.12345) 0.000001))
;; Native six-reference report: all six lengths round to 1900.00 and combine across Name.
(setq ct:originaldata ct:data ct:rounddata nil ct:index 0)
(foreach ct:length '(1900.0 1900.0001 1900.0049 1900.004 1900.0049 1900.0001)
    (setq ct:ent (ssname ct:ss ct:index) ct:index (1+ ct:index)
          ct:values (cdr (assoc ct:ent ct:data))
          ct:rounddata (cons (cons ct:ent (subst (cons "Distance" ct:length)
                                                (assoc "Distance" ct:values) ct:values)) ct:rounddata)))
(setq ct:data ct:rounddata)
(setq ct:roundedfiltered (count:filterselection ct:ss '((dynamic "Distance" 1900))))
(ct:check "rounded Dynamic filter includes all six refs" (= 6 (sslength ct:roundedfiltered)))
(setq ct:roundedreport (count:buildfilterreport ct:ss (count:reportfields '((dynamic "Distance" all)))))
(ct:check "rounded report combines noisy lengths across all names" (= 1 (length ct:roundedreport)))
(ct:check "rounded report count preserved" (= 6 (apply '+ (mapcar 'cadr ct:roundedreport))))
(ct:check "rounded report outputs canonical length and quantity"
    (equal '("CT-A, CT-B, CT-C" "1900" "6") (car (count:reporttextrows ct:roundedreport "1" t))))
(ct:check "remembered raw numeric choice matches new precision"
    (count:entitylookupentry (ssname ct:ss 0) '("Distance" 1900.0001)))
(setq count:decimal_precision 4)
(ct:check "changing precision changes numeric comparison"
    (not (count:lookupvalueequal 1900 1900.0001)))
(setq count:decimal_precision 0)
(ct:check "zero decimal places supported"
    (and (count:lookupvalueequal 1900.49 1900) (count:lookupvalueequal 1900.51 1901)))
(setq count:decimal_precision nil)
(ct:check "nil restores exact numeric comparison"
    (not (count:lookupvalueequal 1900 1900.0001)))
(ct:check "nil report preserves distinct original values"
    (= 4 (length (count:buildfilterreport ct:ss (count:reportfields '((dynamic "Distance" all)))))))
(setq count:decimal_precision -1)
(ct:check "invalid precision safely uses two decimals"
    (count:lookupvalueequal 1900 1900.0001))
(setq ct:data ct:originaldata count:decimal_precision 2)
(setq count:preview_scale 0 count:table-scale nil)
(ct:check "zero overrides visible Preview column" (= "0" (count:previewcolumn "1")))
(ct:check "zero works with a hidden Preview setting" (= "0" (count:previewcolumn "0")))
(ct:check "nil table scale with disabled Preview uses 1:1" (= 1.0 (count:tablescalefactor)))
(ct:check "no Preview filtered table keeps parameter columns"
    (equal '("Name" "Lookup: Size" "Dynamic: Distance" "Attribute: MATERIAL" "Count")
           (count:reportheaders ct:fields (count:previewcolumn "1") "1" "Preview" "Block Name" "Count")))
(ct:check "no Preview legacy table retains name and quantity"
    (equal '("Block Name" "Count")
           (count:reportheaders nil (count:previewcolumn "1") "1" "Preview" "Block Name" "Count")))
(setq count:table-scale 25)
(ct:check "explicit table scale works with disabled Preview" (= 25 (count:tablescalefactor)))
(setq count:preview_scale nil)
(ct:check "nil Preview scale still enables auto-fit column" (= "1" (count:previewcolumn "1")))
(setq count:preview_scale 0.1)
(ct:check "positive Preview scale still shows Preview" (= "1" (count:previewcolumn "1")))
(setq count:preview_scale 1.0 count:table-scale nil)
(setq count:show_name 0)
(ct:check "Name preset zero hides Name" (not (count:shownamep)))
(ct:check "Name hidden disables leading column and Name merging" (not (count:leadingnamep ct:fields)))
(ct:check "Name hidden keeps Preview and separate category headings"
    (equal '("Preview" "Lookup: Size" "Dynamic: Distance" "Attribute: MATERIAL" "Count")
           (count:reportheaders ct:fields "1" "1" "Preview" "Block Name" "Count")))
(ct:check "Name and Preview both hidden keep only data columns"
    (equal '("Lookup: Size" "Dynamic: Distance" "Attribute: MATERIAL" "Count")
           (count:reportheaders ct:fields "0" "1" "Preview" "Block Name" "Count")))
(ct:check "Name hidden text row has only separate values and Count"
    (equal '("A" "100" "STEEL" "1") (car (count:reporttextrows ct:fullreport "1" t))))
(ct:check "Name hidden table header and cell counts align"
    (= (length (count:reportheaders ct:fields "1" "1" "Preview" "Block Name" "Count"))
       (1+ (length (car (count:reporttextrows ct:fullreport "1" t))))))
(ct:check "legacy Block Name also hides"
    (equal '("Preview" "Count") (count:reportheaders nil "1" "1" "Preview" "Block Name" "Count")))
(ct:check "legacy Name and Preview hidden leaves Count"
    (equal '("Count") (count:reportheaders nil "0" "1" "Preview" "Block Name" "Count")))
(ct:check "legacy rows hide block name text"
    (equal '("2") (car (count:reporttextrows ct:legacy "1" nil))))
(ct:check "hiding Name preserves underlying group names"
    (equal '("CT-A" "CT-A" "CT-B" "CT-B" "CT-C" "CT-C")
           (mapcar 'cadddr (count:sortreport (reverse ct:fullreport) "blk" "asc"))))
(setq count:show_name 1)
(ct:check "Name preset one restores Name" (count:leadingnamep ct:fields))
(ct:check "Name preset one restores all headings"
    (equal '("Name" "Preview" "Lookup: Size" "Dynamic: Distance" "Attribute: MATERIAL" "Count")
           (count:reportheaders ct:fields "1" "1" "Preview" "Block Name" "Count")))
;; Regression: Excel-style filtering/counting must use selected fields only.
(setq ct:onlylookup (count:buildfilterreport ct:ss (count:reportfields '((lookup "Size" all)))))
(ct:check "Lookup only combines matching values across block names" (= 3 (length ct:onlylookup)))
(ct:check "Lookup ignores unselected differing Dynamic values"
    (and (= 2 (cadar ct:onlylookup)) (= "CT-A, CT-B" (cadddr (car ct:onlylookup)))))
(ct:check "Lookup grouped source names retained as metadata"
    (equal '("CT-A" "CT-B") (nth 5 (car ct:onlylookup))))
(ct:check "legacy Lookup entry point also combines names"
    (= 3 (length (count:buildreport ct:ss '("Size" all)))))
(setq ct:onlydynamic (count:buildfilterreport ct:ss (count:reportfields '((dynamic "Distance" all)))))
(ct:check "Dynamic only ignores unselected Lookup values and names" (= 2 (length ct:onlydynamic)))
(ct:check "Dynamic value 100 counts four refs across two names" (= 4 (cadar ct:onlydynamic)))
(ct:check "Dynamic representative Preview and source remain available"
    (and (= "CT-A" (caddar ct:onlydynamic)) (eq 'ename (type (nth 4 (car ct:onlydynamic))))))
;; Give all six refs the same chosen Attribute; their other fields still differ.
(setq ct:originalattdata ct:attdata)
(setq ct:attdata (mapcar '(lambda ( x ) (append x '(("CATEGORY" . "SAME")))) ct:attdata))
(setq ct:onlyatt (count:buildfilterreport ct:ss (count:reportfields '((attribute "CATEGORY" all)))))
(ct:check "Attribute only combines all six refs into one row" (= 1 (length ct:onlyatt)))
(ct:check "Attribute only ignores unselected names Lookup Dynamic and other Tags" (= 6 (cadar ct:onlyatt)))
(ct:check "Attribute combined Name lists all contributing names"
    (= "CT-A, CT-B, CT-C" (cadddr (car ct:onlyatt))))
(setq ct:attlookup (count:buildfilterreport ct:ss (count:reportfields '((attribute "CATEGORY" all) (lookup "Size" all)))))
(ct:check "two selected fields group by that tuple only" (= 3 (length ct:attlookup)))
(ct:check "two selected fields preserve total Count" (= 6 (apply '+ (mapcar 'cadr ct:attlookup))))
(setq ct:attdynamic (count:buildfilterreport ct:ss (count:reportfields '((attribute "CATEGORY" all) (dynamic "Distance" all)))))
(ct:check "Attribute plus Dynamic ignores unselected Lookup" (= 2 (length ct:attdynamic)))
(setq ct:allselected (count:buildfilterreport ct:ss
    (count:reportfields '((attribute "CATEGORY" all) (dynamic "Distance" all) (lookup "Size" all)))))
(ct:check "three selected fields retain distinct tuples" (= 5 (length ct:allselected)))
(setq ct:namerestricted (count:filterselection ct:ss '((name include "CT-A" "CT-B") (attribute "CATEGORY" "SAME"))))
(ct:check "Name filter limits input without splitting Attribute Count"
    (= 4 (cadar (count:buildfilterreport ct:namerestricted (count:reportfields '((attribute "CATEGORY" "SAME")))))))
(setq count:show_name 0 count:preview_scale 0)
(ct:check "hidden Name and Preview do not change selected grouping"
    (equal '(("SAME" "6")) (count:reporttextrows (count:buildfilterreport ct:ss
        (count:reportfields '((attribute "CATEGORY" all)))) "1" t)))
(setq count:show_name 1 count:preview_scale 1.0)
(ct:check "shown Name and Preview do not change selected grouping"
    (= 1 (length (count:buildfilterreport ct:ss (count:reportfields '((attribute "CATEGORY" all)))))))
(ct:check "no selected field retains ordinary per-block counting"
    (= 3 (length (count:buildfilterreport ct:ss nil))))
(setq ct:attdata ct:originalattdata)
(setq count:show_number 1 count:show_name 1)
(ct:check "number preset one enables No column" (count:shownumberp))
(ct:check "number header is first before Name and Preview"
    (equal '("No." "Name" "Preview" "Lookup: Size" "Dynamic: Distance" "Attribute: MATERIAL" "Count")
           (count:reportheaders ct:fields "1" "1" "Preview" "Block Name" "Count")))
(setq ct:numbered (count:reporttextrows (count:sortreport ct:report "blk" "asc") "1" t))
(ct:check "numbers begin at one after sorting" (equal '("1" "CT-A" "A" "1") (car ct:numbered)))
(ct:check "numbers run through final row" (equal '("5" "CT-C" "C" "2") (last ct:numbered)))
(ct:check "number is not Count" (and (= "5" (car (last ct:numbered))) (= "2" (last (last ct:numbered)))))
(ct:check "descending sort starts numbering at one"
    (equal '("1" "CT-C" "C" "2")
           (car (count:reporttextrows (count:sortreport ct:report "blk" "des") "1" t))))
(ct:check "Name merge index moves past No" (= 1 (count:namecolumnindex)))
(ct:check "Preview index moves past No and Name" (= 2 (count:previewcolumnindex ct:fields)))
(ct:check "table body cells do not duplicate number"
    (equal '("A" "100" "STEEL" "1") (count:reportcells (car ct:fullreport) "1" nil)))
(ct:check "numbered table headers and text cells align"
    (= (length (count:reportheaders ct:fields "1" "1" "Preview" "Block Name" "Count"))
       (1+ (length (car (count:reporttextrows ct:fullreport "1" t))))))
(setq count:show_name 0)
(ct:check "No remains visible when Name and Preview are hidden"
    (equal '("No." "Lookup: Size" "Dynamic: Distance" "Attribute: MATERIAL" "Count")
           (count:reportheaders ct:fields "0" "1" "Preview" "Block Name" "Count")))
(ct:check "Preview index with hidden Name stays after No" (= 1 (count:previewcolumnindex ct:fields)))
(ct:check "legacy Count-only report includes sequence"
    (equal '("1" "2") (car (count:reporttextrows ct:legacy "1" nil))))
(setq count:show_number 0)
(ct:check "number preset zero disables No column" (not (count:shownumberp)))
(ct:check "Preview without No and Name returns to first column" (= 0 (count:previewcolumnindex ct:fields)))
(ct:check "number setting does not change grouped counts"
    (= 6 (apply '+ (mapcar 'cadr ct:onlylookup))))
(setq count:show_name 1 count:show_number 1)
(setq count:column_widths '((number . 15) (name . 120) (preview . 200)
    (lookup . 80) (dynamic . 60) (attribute . 90) (count . 25)))
(setq ct:kinds (count:reportcolumnkinds ct:fields "1" "1")
      ct:heads (count:reportheaders ct:fields "1" "1" "Preview" "Block Name" "Count")
      ct:cellrows (count:tabletextrows ct:fullreport ct:fields "1" "1"))
(ct:check "width kinds match visible column order"
    (equal '(number name preview lookup dynamic attribute count) ct:kinds))
(ct:check "width helper body has Preview placeholder in correct position"
    (equal '("1" "CT-A" "" "A" "100" "STEEL" "1") (car ct:cellrows)))
(ct:check "width helper headers and cells have same length" (= (length ct:heads) (length (car ct:cellrows))))
(ct:check "independent widths applied in semantic order"
    (equal '(15 120 200 80 60 90 25) (count:columnwidthplan ct:kinds ct:heads ct:cellrows 7.5 2.0)))
(ct:check "explicit widths do not multiply with table text scale"
    (equal '(15 120 200 80 60 90 25) (count:columnwidthplan ct:kinds ct:heads ct:cellrows 75.0 20.0)))
(setq count:show_name 0)
(ct:check "width kinds track hidden Name and Preview"
    (equal '(number lookup dynamic attribute count) (count:reportcolumnkinds ct:fields "0" "1")))
(ct:check "hidden columns do not shift Attribute or Count widths"
    (equal '(15 80 60 90 25)
        (count:columnwidthplan (count:reportcolumnkinds ct:fields "0" "1")
            (count:reportheaders ct:fields "0" "1" "Preview" "Block Name" "Count")
            (count:tabletextrows ct:fullreport ct:fields "0" "1") 7.5 2.0)))
(setq count:show_number 0 count:show_name 1)
(ct:check "normal Block Name reports use Name width preset"
    (equal '(200 120 25)
        (count:columnwidthplan (count:reportcolumnkinds nil "1" "1")
            (count:reportheaders nil "1" "1" "Preview" "Block Name" "Count")
            (count:tabletextrows ct:legacy nil "1" "1") 7.5 2.0)))
(setq count:show_number 1)
(setq count:column_widths nil)
(setq ct:autowidths (count:columnwidthplan ct:kinds ct:heads ct:cellrows 3.0 2.0))
(ct:check "automatic width returns one width per visible column" (= 7 (length ct:autowidths)))
(ct:check "automatic width uses individual text lengths"
    (< (car ct:autowidths) (nth 5 ct:autowidths)))
(ct:check "automatic Preview gets practical image space" (<= 36.0 (nth 2 ct:autowidths)))
(setq count:column_widths '((lookup . 99)))
(ct:check "manual and automatic widths mix"
    (= 99 (nth 3 (count:columnwidthplan ct:kinds ct:heads ct:cellrows 3.0 2.0))))
(setq count:column_widths '((attribute . 0)))
(ct:check "zero column width falls back to auto instead of hiding" (null (count:columnwidthpreset 'attribute)))
(setq count:column_widths nil)
(princ (strcat "\nCOUNT_LOOKUP_TESTS: " (itoa ct:passed) " passed, " (itoa ct:failed) " failed.\n"))
(princ)
