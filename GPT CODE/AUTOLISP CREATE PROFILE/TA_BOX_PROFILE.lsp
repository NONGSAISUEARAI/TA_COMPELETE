;;; TA_BOX_PROFILE.lsp
;;; Draft 01 - aluminium box and square steel box profile tools.
;;; AutoCAD 2021+ / Visual LISP

(vl-load-com)

(setq *ta-box-version* "0.1.0")

(setq *ta-box-root*
  (cond
    ((and (boundp '*load-truename*) *load-truename*)
      (vl-filename-directory *load-truename*))
    ((findfile "TA_BOX_PROFILE.lsp")
      (vl-filename-directory (findfile "TA_BOX_PROFILE.lsp")))
    (T nil)))

;; --------------------------------------------------------------------------
;; Configuration
;; --------------------------------------------------------------------------

(setq *ta-box-layers*
  '(("TA-ALU"      4 "Continuous" 0.25)
    ("TA-STL"      1 "Continuous" 0.30)
    ("TA-ALU-SEC"  4 "Continuous" 0.25)
    ("TA-ALU-LONG" 4 "Continuous" 0.25)
    ("TA-STL-SEC"  1 "Continuous" 0.30)
    ("TA-STL-LONG" 1 "Continuous" 0.30)
    ("TA-BOX-ANNO" 7 "Continuous" 0.18)))

(setq *ta-box-definitions*
  '(("ALU"   . "TA_BOX_ALU_DYN")
    ("STEEL" . "TA_BOX_STEEL_DYN")))

;; Dynamic-property aliases.  The first matching property is used.
(setq *ta-box-length-properties* '("LENGTH" "DISTANCE1" "DISTANCE"))
(setq *ta-box-view-properties*   '("VIEW" "VISIBILITY1" "VISIBILITY"))

;; --------------------------------------------------------------------------
;; General helpers
;; --------------------------------------------------------------------------

(defun ta:doc ()
  (vla-get-ActiveDocument (vlax-get-acad-object)))

(defun ta:space (/ doc)
  (setq doc (ta:doc))
  (if (= 1 (getvar "CVPORT"))
    (vla-get-PaperSpace doc)
    (vla-get-ModelSpace doc)))

(defun ta:variant-value (value prototype)
  (vlax-make-variant value (vlax-variant-type prototype)))

(defun ta:3dpoint (point)
  (vlax-3d-point (list (car point) (cadr point) (if (caddr point) (caddr point) 0.0))))

(defun ta:dxf-put (code value data / item)
  (if (setq item (assoc code data))
    (subst (cons code value) item data)
    (append data (list (cons code value)))))

(defun ta:ensure-layer (name color ltype lineweight / data)
  ;; DXF table editing also works in AcCoreConsole, where the Layers ActiveX
  ;; collection may not yet be initialised for a new unnamed drawing.
  (if (setq data (tblsearch "LAYER" name))
    (progn
      (setq data (ta:dxf-put 62 color data))
      (setq data (ta:dxf-put 6 ltype data))
      (setq data (ta:dxf-put 370 (fix (* lineweight 100.0)) data))
      (entmod data))
    (entmake
      (list '(0 . "LAYER")
            '(100 . "AcDbSymbolTableRecord")
            '(100 . "AcDbLayerTableRecord")
            (cons 2 name)
            '(70 . 0)
            (cons 62 color)
            (cons 6 ltype)
            (cons 370 (fix (* lineweight 100.0))))))
  (tblsearch "LAYER" name))

(defun ta:ensure-layers (/ spec)
  (foreach spec *ta-box-layers*
    (apply 'ta:ensure-layer spec))
  T)

(defun ta:block-name (material)
  (cdr (assoc (strcase material) *ta-box-definitions*)))

(defun ta:library-file (name / candidate)
  (cond
    ((tblsearch "BLOCK" name) name)
    ((and *ta-box-root*
          (setq candidate
            (findfile (strcat *ta-box-root* "\\" name ".dwg"))))
      candidate)
    ((setq candidate (findfile (strcat name ".dwg"))) candidate)
    ((setq candidate
       (getfiled (strcat "Select dynamic-block library: " name ".dwg")
                 (if *ta-box-root* *ta-box-root* "") "dwg" 0))
      (setq *ta-box-root* (vl-filename-directory candidate))
      candidate)))

(defun ta:effective-name (block)
  (if (vlax-property-available-p block 'EffectiveName)
    (vla-get-EffectiveName block)
    (vla-get-Name block)))

(defun ta:box-block-p (block / name)
  (and block
       (= "AcDbBlockReference" (vla-get-ObjectName block))
       (setq name (strcase (ta:effective-name block)))
       (member name (mapcar '(lambda (pair) (strcase (cdr pair))) *ta-box-definitions*))))

(defun ta:get-dynamic-properties (block)
  (if (= :vlax-true (vla-get-IsDynamicBlock block))
    (vlax-invoke block 'GetDynamicBlockProperties)))

(defun ta:find-dynamic-property (block names / result)
  (if (setq result (ta:get-dynamic-properties block))
    (vl-some
      '(lambda (property)
         (if (member (strcase (vla-get-PropertyName property))
                     (mapcar 'strcase names))
           property))
      result)))

(defun ta:set-dynamic-property (block names value / property old result)
  (if (setq property (ta:find-dynamic-property block names))
    (progn
      (setq old (vla-get-Value property))
      (setq result
        (vl-catch-all-apply
          'vla-put-Value
          (list property (ta:variant-value value old))))
      (not (vl-catch-all-error-p result)))))

(defun ta:get-dynamic-property-value (block names / property)
  (if (setq property (ta:find-dynamic-property block names))
    (vlax-variant-value (vla-get-Value property))))

(defun ta:set-attribute (block tag value / attribute)
  (if (= :vlax-true (vla-get-HasAttributes block))
    (foreach attribute (vlax-invoke block 'GetAttributes)
      (if (= (strcase tag) (strcase (vla-get-TagString attribute)))
        (progn
          (vla-put-TextString attribute (vl-princ-to-string value))
          (vla-put-Layer attribute "TA-BOX-ANNO"))))))

(defun ta:get-attribute (block tag / found attribute)
  (if (= :vlax-true (vla-get-HasAttributes block))
    (foreach attribute (vlax-invoke block 'GetAttributes)
      (if (= (strcase tag) (strcase (vla-get-TagString attribute)))
        (setq found (vla-get-TextString attribute)))))
  found)

(defun ta:set-box-attributes (block material section thickness length view)
  (ta:set-attribute block "MATERIAL" material)
  (ta:set-attribute block "SECTION" section)
  (ta:set-attribute block "THK" (rtos thickness 2 2))
  (ta:set-attribute block "LENGTH" (rtos length 2 0))
  (ta:set-attribute block "VIEW" view)
  block)

(defun ta:select-box (message / selection object)
  (setq selection (entsel message))
  (if selection
    (progn
      (setq object (vlax-ename->vla-object (car selection)))
      (if (ta:box-block-p object)
        object
        (progn (prompt "\nSelected object is not a TA box-profile block.") nil)))))

;; --------------------------------------------------------------------------
;; Static prototype geometry
;; These definitions are deliberately simple.  TBXBUILD creates geometry that
;; can be converted to dynamic blocks in Block Editor.  The runtime commands
;; below will use LENGTH/Distance1 and VIEW/Visibility1 when those properties
;; exist.
;; --------------------------------------------------------------------------

(defun ta:make-lwpoly (layer points closed / data)
  (setq data
    (append
      (list '(0 . "LWPOLYLINE")
            '(100 . "AcDbEntity")
            (cons 8 layer)
            '(100 . "AcDbPolyline")
            (cons 90 (length points))
            (cons 70 (if closed 1 0)))
      (mapcar '(lambda (point) (cons 10 point)) points)))
  (entmakex data))

(defun ta:make-line (layer start end)
  (entmakex
    (list '(0 . "LINE")
          '(100 . "AcDbEntity")
          (cons 8 layer)
          '(100 . "AcDbLine")
          (cons 10 start)
          (cons 11 end))))

(defun ta:make-attdef (layer point height tag prompt default invisible)
  (entmakex
    (list '(0 . "ATTDEF")
          '(100 . "AcDbEntity")
          (cons 8 layer)
          '(100 . "AcDbText")
          (cons 10 point)
          (cons 40 height)
          (cons 1 default)
          '(50 . 0.0)
          '(41 . 1.0)
          '(51 . 0.0)
          (cons 7 (getvar "TEXTSTYLE"))
          '(100 . "AcDbAttributeDefinition")
          (cons 280 0)
          (cons 3 prompt)
          (cons 2 tag)
          (cons 70 (if invisible 1 0))
          '(73 . 0)
          '(74 . 0)
          (cons 280 1))))

(defun ta:begin-block (name)
  (entmake
    (list '(0 . "BLOCK")
          '(100 . "AcDbEntity")
          '(8 . "0")
          '(100 . "AcDbBlockBegin")
          (cons 2 name)
          '(70 . 2)
          '(10 0.0 0.0 0.0))))

(defun ta:end-block ()
  (entmake '((0 . "ENDBLK") (100 . "AcDbEntity") (8 . "0")
             (100 . "AcDbBlockEnd"))))

(defun ta:make-box-definition (name material prefix size thickness default-length / sec-layer long-layer inner)
  (if (tblsearch "BLOCK" name)
    nil
    (progn
      (setq sec-layer  (strcat prefix "-SEC")
            long-layer (strcat prefix "-LONG")
            inner (- size (* 2.0 thickness)))
      (ta:begin-block name)

      ;; SECTION geometry: square hollow section, insertion point at lower-left.
      (ta:make-lwpoly sec-layer
        (list (list 0.0 0.0) (list size 0.0)
              (list size size) (list 0.0 size)) T)
      (ta:make-lwpoly sec-layer
        (list (list thickness thickness)
              (list (+ thickness inner) thickness)
              (list (+ thickness inner) (+ thickness inner))
              (list thickness (+ thickness inner))) T)

      ;; LENGTH geometry: the right-hand end is intended for a Stretch action.
      ;; It initially overlaps the section; visibility states separate the views.
      (ta:make-lwpoly long-layer
        (list (list 0.0 0.0) (list default-length 0.0)
              (list default-length size) (list 0.0 size)) T)
      (ta:make-line long-layer
        (list 0.0 thickness 0.0)
        (list default-length thickness 0.0))
      (ta:make-line long-layer
        (list 0.0 (- size thickness) 0.0)
        (list default-length (- size thickness) 0.0))

      ;; Data attributes remain on their own annotation layer.
      (ta:make-attdef "TA-BOX-ANNO" (list 0.0 (+ size 15.0) 0.0)
        5.0 "MATERIAL" "Material" material T)
      (ta:make-attdef "TA-BOX-ANNO" (list 0.0 (+ size 22.0) 0.0)
        5.0 "SECTION" "Section" (strcat (rtos size 2 0) "x" (rtos size 2 0)) T)
      (ta:make-attdef "TA-BOX-ANNO" (list 0.0 (+ size 29.0) 0.0)
        5.0 "THK" "Thickness" (rtos thickness 2 2) T)
      (ta:make-attdef "TA-BOX-ANNO" (list 0.0 (+ size 36.0) 0.0)
        5.0 "LENGTH" "Length" (rtos default-length 2 0) T)
      (ta:make-attdef "TA-BOX-ANNO" (list 0.0 (+ size 43.0) 0.0)
        5.0 "VIEW" "View" "LENGTH" T)
      (ta:end-block)
      T)))

(defun c:TBXBUILD (/ created)
  (ta:ensure-layers)
  (setq created nil)
  (if (ta:make-box-definition
        "TA_BOX_ALU_DYN" "ALUMINIUM" "TA-ALU" 50.0 2.0 1000.0)
    (setq created T))
  (if (ta:make-box-definition
        "TA_BOX_STEEL_DYN" "STEEL" "TA-STL" 50.0 2.3 1000.0)
    (setq created T))
  (if created
    (prompt
      "\nPrototype definitions created. Add VIEW visibility and LENGTH stretch in BEDIT.")
    (prompt "\nPrototype definitions already exist."))
  (princ))

(defun c:TBXDEMO (/ block)
  (ta:ensure-layers)
  (if (not (tblsearch "BLOCK" "TA_BOX_ALU_DYN"))
    (c:TBXBUILD))
  (setq block
    (ta:insert-box "TA_BOX_ALU_DYN" '(0.0 0.0 0.0) 0.0 "TA-ALU"))
  (ta:set-box-attributes block "ALUMINIUM" "50x50" 2.0 1000.0 "LENGTH")
  (setq block
    (ta:insert-box "TA_BOX_STEEL_DYN" '(0.0 -100.0 0.0) 0.0 "TA-STL"))
  (ta:set-box-attributes block "STEEL" "50x50" 2.3 1000.0 "LENGTH")
  (vla-Regen (ta:doc) 1)
  (prompt "\nInserted aluminium and steel prototype references.")
  (princ))

;; --------------------------------------------------------------------------
;; Runtime commands
;; --------------------------------------------------------------------------

(defun ta:insert-box (name point rotation layer / block source)
  (if (setq source (ta:library-file name))
    (progn
      (setq block
        (vla-InsertBlock
          (ta:space)
          (ta:3dpoint (trans point 1 0))
          source 1.0 1.0 1.0 rotation))
      (vla-put-Layer block layer)
      block)))

(defun c:TBX (/ *error* oldattreq material view length point angle name layer block
                 section thickness length-set view-set)
  (defun *error* (message)
    (if oldattreq (setvar "ATTREQ" oldattreq))
    (if (and message (not (wcmatch (strcase message) "*CANCEL*,*QUIT*")))
      (prompt (strcat "\nError: " message)))
    (princ))

  (ta:ensure-layers)
  (initget "Aluminium Steel")
  (setq material (getkword "\nMaterial [Aluminium/Steel] <Aluminium>: "))
  (if (null material) (setq material "Aluminium"))
  (setq material (if (= (strcase material) "STEEL") "STEEL" "ALU"))

  (initget "Section Length")
  (setq view (getkword "\nView [Section/Length] <Length>: "))
  (if (null view) (setq view "Length"))
  (setq view (strcase view))

  (initget 6)
  (setq length (getdist "\nLength <1000>: "))
  (if (null length) (setq length 1000.0))

  (setq point (getpoint "\nInsertion point: "))
  (if point
    (progn
      (setq angle (getangle point "\nRotation <0>: "))
      (if (null angle) (setq angle 0.0))
      (setq name (ta:block-name material)
            layer (if (= material "ALU") "TA-ALU" "TA-STL")
            section "50x50"
            thickness (if (= material "ALU") 2.0 2.3)
            oldattreq (getvar "ATTREQ"))
      (setvar "ATTREQ" 0)
      (setq block (ta:insert-box name point angle layer))
      (if block
        (progn
          (setq length-set
            (ta:set-dynamic-property block *ta-box-length-properties* length))
          (setq view-set
            (ta:set-dynamic-property block *ta-box-view-properties* view))
          (ta:set-box-attributes block
            (if (= material "ALU") "ALUMINIUM" "STEEL")
            section thickness length view)
          (vla-Update block))
        (prompt "\nDynamic-block library file was not selected."))
      (setvar "ATTREQ" oldattreq)
      (if (and block (not length-set))
        (prompt "\nNote: LENGTH dynamic property not found; attribute was set only."))
      (if (and block (not view-set))
        (prompt "\nNote: VIEW visibility property not found; attribute was set only."))))
  (princ))

(defun c:TBXL (/ block length success)
  (if (setq block (ta:select-box "\nSelect TA box-profile block: "))
    (progn
      (initget 6)
      (setq length (getdist "\nNew length: "))
      (if length
        (progn
          (setq success
            (ta:set-dynamic-property block *ta-box-length-properties* length))
          (ta:set-attribute block "LENGTH" (rtos length 2 0))
          (vla-Update block)
          (if (not success)
            (prompt "\nLENGTH dynamic property not found; attribute was set only."))))))
  (princ))

(defun c:TBXV (/ block current target success)
  (if (setq block (ta:select-box "\nSelect TA box-profile block: "))
    (progn
      (setq current
        (ta:get-dynamic-property-value block *ta-box-view-properties*))
      (setq target
        (if (and current (= (strcase (vl-princ-to-string current)) "SECTION"))
          "LENGTH"
          "SECTION"))
      (setq success
        (ta:set-dynamic-property block *ta-box-view-properties* target))
      (ta:set-attribute block "VIEW" target)
      (vla-Update block)
      (if success
        (prompt (strcat "\nView changed to " target "."))
        (prompt "\nVIEW visibility property not found; attribute was set only."))))
  (princ))

(defun c:TBXINFO (/ block property value allowed)
  (if (setq block (ta:select-box "\nSelect TA box-profile block: "))
    (progn
      (prompt (strcat "\nBlock: " (ta:effective-name block)))
      (if (= :vlax-true (vla-get-IsDynamicBlock block))
        (foreach property (ta:get-dynamic-properties block)
          (setq value (vlax-variant-value (vla-get-Value property)))
          (prompt
            (strcat "\n  " (vla-get-PropertyName property)
                    " = " (vl-princ-to-string value))))
        (prompt "\n  This definition is not dynamic yet."))))
  (princ))

(prompt
  (strcat "\nTA Box Profile " *ta-box-version*
          " loaded. Commands: TBXBUILD, TBXDEMO, TBX, TBXL, TBXV, TBXINFO."))
(princ)

