;;; TA_GENERATE_FILTER_LIST.lsp -- AutoCAD / AutoCAD Core Console
;;; (TA:generate_filter_list root main components settings skip-existing)
;;; skip-existing: T skips existing layers entirely; NIL updates them.
;;; Row: (suffix color linetype vp-color vp-linetype)
;;; Color: ACI 1..255 or (R G B), each channel an integer 0..255.
;;; NIL / omitted property leaves the existing property unchanged.
;;; New layers start with ACI 7 and Continuous. No lineweight is assigned.
;;; Root is a filter only; layer names are (main)_(component)_suffix.
;;; CUT/MAIN/SUB_COLOR_n share the corresponding *_COLOR_1 role filter.
;;; VP overrides apply in the active floating layout viewport. Outside one,
;;; global settings and filters still apply; VP overrides are skipped/reported.
;;; Errors roll back this call. One U reverses a successful call.
;;; Last result/error: TA-LG:LastResult / TA-LG:LastError.


;presetting 
  
  (defun TA:generate_filter_list_tester ()

    (setq components:FL-SYMBOL
      '(
        "SECTION-SYM"
        "SLOPE-SYM"
        "GRIDLINE"
        "GRID-BUBBLE"
        "HIDDENlINE"
        "DIMS"
        "LEVEL"
        "INDICATOR"
        "BREAKER"
        "GROUND"
        "TITTLE-BLOCK"
      )
    )
    (setq components:CKST-FRAMING
      '(
        "FASTERN"
        "STEEL-BEAMM"
        "STEEL-COLUMN"
        "STEEL-BRACKET"
      )
    )
    (setq components:FL-APSG
      '(
        "DOOR_FRAME"
        "FASTERN"
        "ACESSORIES"
      )
    )
    (setq components:CKST-RC
      '(
        "FASTERN"
        "BEAM"
        "FLOOR"
        "COL"
        "FINISH"
        "PRECAST"
      )
    )

    (setq TA:layer-settings-preset
      (list
        ;     Suffix           ACI   Linetype        VP ACI  VP Linetype
        (list "CUT_COLOR_1"     1     "Continuous"   1       "Continuous")
        (list "CUT_COLOR_2"     2     "Continuous"   2       "Continuous")
        (list "CUT_COLOR_3"     3     "Continuous"   3       "Continuous")
        (list "CUT_COLOR_4"     4     "Continuous"   4       "Continuous")
        (list "CUT_COLOR_5"     5     "Continuous"   5       "Continuous")
        (list "CUT_COLOR_6"     6     "Continuous"   6       "Continuous")
        (list "CUT_COLOR_7"     7     "Continuous"   7       "Continuous")
        (list "CUT_COLOR_8"     8     "Continuous"   8       "Continuous")
        (list "CUT_COLOR_9"     9     "Continuous"   9       "Continuous")
        (list "CUT_COLOR_251"   251   "Continuous"   251     "Continuous")

        (list "MAIN_COLOR_1"    1     "Continuous"   1       "Continuous")
        (list "MAIN_COLOR_2"    2     "Continuous"   2       "Continuous")
        (list "MAIN_COLOR_3"    3     "Continuous"   nil     nil)
        (list "MAIN_COLOR_4"    4     "Continuous"   nil     nil)
        (list "MAIN_COLOR_5"    5     "Continuous"   nil     nil)
        (list "MAIN_COLOR_6"    6     "Continuous"   nil     nil)
        (list "MAIN_COLOR_7"    7     "Continuous"   nil     nil)
        (list "MAIN_COLOR_8"    8     "Continuous"   nil     nil)
        (list "MAIN_COLOR_9"    9     "Continuous"   nil     nil)
        (list "MAIN_COLOR_251"  251   "Continuous"   nil     nil)

        (list "SUB_COLOR_1"     1     "Continuous"   nil     nil)
        (list "SUB_COLOR_2"     2     "Continuous"   nil     nil)
        (list "SUB_COLOR_3"     3     "Continuous"   nil     nil)
        (list "SUB_COLOR_4"     4     "Continuous"   nil     nil)
        (list "SUB_COLOR_5"     5     "Continuous"   nil     nil)
        (list "SUB_COLOR_6"     6     "Continuous"   nil     nil)
        (list "SUB_COLOR_7"     7     "Continuous"   nil     nil)
        (list "SUB_COLOR_8"     8     "Continuous"   nil     nil)
        (list "SUB_COLOR_9"     9     "Continuous"   nil     nil)
        (list "SUB_COLOR_251"   251   "Continuous"   nil     nil)

        (list "HATCH_"         251   "Continuous"   nil     nil)
        (list "WIPEOUT_"       250   "Continuous"   nil     nil)
        (list "HIDDEN_"        251   "HIDDEN"       251     "HIDDEN")
        (list "SYMBOL_"        251   "Continuous"   nil     nil)
        (list "DEF_SUB"        250   "Continuous"   nil     nil)
        (list "TEXT"           3     "Continuous"   3       "Continuous")
      )
    )

    (TA:generate_filter_list
      "PPLINE-FAMELINE"
      "FL-OBJECT-APSG-DOOR"
      components:FL-APSG
      TA:layer-settings-preset
      T
    )
    (TA:generate_filter_list "PPLINE-FAMELINE" "CKST-RC-OBJECT"
      components:CKST-RC
      TA:layer-settings-preset
      T
    )

    (princ)
  )
  (defun C:TA:generate_filter_FL-SYMBOL (/ components:FL-APSG TA:layer-settings-preset)
    (setq components:FL-SYMBOL
      '(
        "SECTION-SYM"
        "SLOPE-SYM"
        "GRIDLINE"
        "GRID-BUBBLE"
        "BUBBLE-DETAIL"
        "HIDDENlINE"
        "DIMS"
        "LEVEL"
        "INDICATOR"
        "BREAKER"
        "GROUND"
        "TITTLE-BLOCK"
      )
    )

    (setq TA:layer-settings-preset
      (list
        ;     Suffix           ACI   Linetype        VP ACI  VP Linetype
        (list "CUT_COLOR_1"     1     "Continuous"   1       "Continuous")
        (list "CUT_COLOR_2"     2     "Continuous"   2       "Continuous")
        (list "CUT_COLOR_3"     3     "Continuous"   3       "Continuous")
        (list "CUT_COLOR_4"     4     "Continuous"   4       "Continuous")
        (list "CUT_COLOR_5"     5     "Continuous"   5       "Continuous")
        (list "CUT_COLOR_6"     6     "Continuous"   6       "Continuous")
        (list "CUT_COLOR_7"     7     "Continuous"   7       "Continuous")
        (list "CUT_COLOR_8"     8     "Continuous"   8       "Continuous")
        (list "CUT_COLOR_9"     9     "Continuous"   9       "Continuous")
        (list "CUT_COLOR_251"   251   "Continuous"   251     "Continuous")

        (list "MAIN_COLOR_1"    1     "Continuous"   1       "Continuous")
        (list "MAIN_COLOR_2"    2     "Continuous"   2       "Continuous")
        (list "MAIN_COLOR_3"    3     "Continuous"   nil     nil)
        (list "MAIN_COLOR_4"    4     "Continuous"   nil     nil)
        (list "MAIN_COLOR_5"    5     "Continuous"   nil     nil)
        (list "MAIN_COLOR_6"    6     "Continuous"   nil     nil)
        (list "MAIN_COLOR_7"    7     "Continuous"   nil     nil)
        (list "MAIN_COLOR_8"    8     "Continuous"   nil     nil)
        (list "MAIN_COLOR_9"    9     "Continuous"   nil     nil)
        (list "MAIN_COLOR_251"  251   "Continuous"   nil     nil)

        (list "SUB_COLOR_1"     1     "Continuous"   nil     nil)
        (list "SUB_COLOR_2"     2     "Continuous"   nil     nil)
        (list "SUB_COLOR_3"     3     "Continuous"   nil     nil)
        (list "SUB_COLOR_4"     4     "Continuous"   nil     nil)
        (list "SUB_COLOR_5"     5     "Continuous"   nil     nil)
        (list "SUB_COLOR_6"     6     "Continuous"   nil     nil)
        (list "SUB_COLOR_7"     7     "Continuous"   nil     nil)
        (list "SUB_COLOR_8"     8     "Continuous"   nil     nil)
        (list "SUB_COLOR_9"     9     "Continuous"   nil     nil)
        (list "SUB_COLOR_251"   251   "Continuous"   nil     nil)

        (list "HATCH_"         251   "Continuous"   nil     nil)
        (list "WIPEOUT_"       250   "Continuous"   nil     nil)
        (list "HIDDEN_"        251   "HIDDEN"       251     "HIDDEN")
        (list "SYMBOL_"        251   "Continuous"   nil     nil)
        (list "DEF_SUB"        250   "Continuous"   nil     nil)
        (list "TEXT"           3     "Continuous"   3       "Continuous")
      )
    )

    (TA:generate_filter_list
      "PPLINE-FAMELINE"
      "FL-OBJECT-SYMBOL"
      components:FL-SYMBOL
      TA:layer-settings-preset
      T
    )
    

    (princ)
  )
  (defun C:TA:generate_filter_FL-ASPG (/ components:FL-APSG TA:layer-settings-preset)
    (setq components:FL-APSG
      '(
        "FRAME"
        "FASTERN"
        "ACESSORIES"
        "BRACE"
        "OUTTER-BLADE"
        "INNER-BLADE"
        "TRIM"
      )
    )

    (setq TA:layer-settings-preset
      (list
        ;     Suffix           ACI   Linetype        VP ACI  VP Linetype
        (list "CUT_COLOR_1"     1     "Continuous"   1       "Continuous")
        (list "CUT_COLOR_2"     2     "Continuous"   2       "Continuous")
        (list "CUT_COLOR_3"     3     "Continuous"   3       "Continuous")
        (list "CUT_COLOR_4"     4     "Continuous"   4       "Continuous")
        (list "CUT_COLOR_5"     5     "Continuous"   5       "Continuous")
        (list "CUT_COLOR_6"     6     "Continuous"   6       "Continuous")
        (list "CUT_COLOR_7"     7     "Continuous"   7       "Continuous")
        (list "CUT_COLOR_8"     8     "Continuous"   8       "Continuous")
        (list "CUT_COLOR_9"     9     "Continuous"   9       "Continuous")
        (list "CUT_COLOR_251"   251   "Continuous"   251     "Continuous")

        (list "MAIN_COLOR_1"    1     "Continuous"   1       "Continuous")
        (list "MAIN_COLOR_2"    2     "Continuous"   2       "Continuous")
        (list "MAIN_COLOR_3"    3     "Continuous"   nil     nil)
        (list "MAIN_COLOR_4"    4     "Continuous"   nil     nil)
        (list "MAIN_COLOR_5"    5     "Continuous"   nil     nil)
        (list "MAIN_COLOR_6"    6     "Continuous"   nil     nil)
        (list "MAIN_COLOR_7"    7     "Continuous"   nil     nil)
        (list "MAIN_COLOR_8"    8     "Continuous"   nil     nil)
        (list "MAIN_COLOR_9"    9     "Continuous"   nil     nil)
        (list "MAIN_COLOR_251"  251   "Continuous"   nil     nil)

        (list "SUB_COLOR_1"     1     "Continuous"   nil     nil)
        (list "SUB_COLOR_2"     2     "Continuous"   nil     nil)
        (list "SUB_COLOR_3"     3     "Continuous"   nil     nil)
        (list "SUB_COLOR_4"     4     "Continuous"   nil     nil)
        (list "SUB_COLOR_5"     5     "Continuous"   nil     nil)
        (list "SUB_COLOR_6"     6     "Continuous"   nil     nil)
        (list "SUB_COLOR_7"     7     "Continuous"   nil     nil)
        (list "SUB_COLOR_8"     8     "Continuous"   nil     nil)
        (list "SUB_COLOR_9"     9     "Continuous"   nil     nil)
        (list "SUB_COLOR_251"   251   "Continuous"   nil     nil)

        (list "HATCH_"         251   "Continuous"   nil     nil)
        (list "WIPEOUT_"       250   "Continuous"   nil     nil)
        (list "HIDDEN_"        251   "HIDDEN"       251     "HIDDEN")
        (list "SYMBOL_"        251   "Continuous"   nil     nil)
        (list "DEF_SUB"        250   "Continuous"   nil     nil)
        (list "TEXT"           3     "Continuous"   3       "Continuous")
      )
    )

    (TA:generate_filter_list
      "PPLINE-FAMELINE"
      "FL-OBJECT-APSG-LV"
      components:FL-APSG
      TA:layer-settings-preset
      T
    )
    

    (princ)
  )

;

;Lisp code preload
  ;; Findfile - Modified from Lee Mac
  ;; fnm - [str] File name
  ;; dir - [str/list] Root directory or list of root directories
  ;; Returns: Full filename if found, otherwise nil.

  (defun LM:findfile ( fnm dir )
    (setq dir (vl-string-right-trim "\\" (vl-string-translate "/" "\\" dir)))
    (cond
        (   (findfile (strcat dir "\\" fnm)))
        (   (vl-some '(lambda ( x ) (LM:findfile fnm (strcat dir "\\" x)))
                (vl-remove "." (vl-remove ".." (vl-directory-files dir nil -1)))
            )
        )
    )
  )
  (defun LM:multifindfile ( fnm dir )
    (cond
      ;; Multiple directories
      ((listp dir)
        (vl-some
          '(lambda ( x )
            (LM:findfile fnm x)
          )
          dir
        )
      )

      ;; Single directory
      ((= (type dir) 'STR)
        (setq dir
          (vl-string-right-trim "\\"
            (vl-string-translate "/" "\\" dir)
          )
        )
        (cond
          ((not (vl-file-directory-p dir)) nil)

          ((findfile (strcat dir "\\" fnm)))

          ((vl-some
            '(lambda ( x )
              (LM:findfile fnm (strcat dir "\\" x))
            )
            (vl-remove "." 
              (vl-remove ".." 
                (vl-directory-files dir nil -1)
              )
            )
          ))
        )
      )
    )
  )
  (load (LM:multifindfile "TA_LAYER_FILTER_TREE.lsp" 
         (list 
           "C:\\Users\\tawan.t\\Documents\\GitHub\\TA_COMPELETE\\GPT CODE"
           "C:\\TA\\TA_COMPELETE\\GPT CODE\\AUTOLISP LAYER IMPORT EXPORT CREATE FILTER TREE"
         )
        )
  )
;
;CORE_FUNCTION

  (if (not (boundp 'TA:layer-project-directory))
    (setq TA:layer-project-directory
      "C:/TA/TA_COMPELETE/GPT CODE/AUTOLISP LAYER IMPORT EXPORT CREATE FILTER TREE/"
    )
  )
  (if (not (boundp 'TA:linetype-files))
    (setq TA:linetype-files '("acadiso.lin" "acad.lin"))
  )

  (defun TA-LG:load-file (name / path)
    (if (setq path
          (cond ((findfile (strcat (vl-string-right-trim "/\\" TA:layer-project-directory) "/" name)))
                ((findfile name))))
      (load path)
      (TA-LG:fail (strcat "Cannot find " name ". Check TA:layer-project-directory."))
    )
  )

  (defun TA-LG:fail (message)
    (setq TA-LG:LastError message)
    (exit)
  )

  (defun TA-LG:valid-name-p (name / code valid)
    (setq valid (and (= (type name) 'STR) (/= name "") (snvalid name 0)))
    ;; A comma separates command-line layer lists even when accepted elsewhere.
    (if valid
      (foreach code (vl-string->list name)
        (if (or (< code 32) (member code '(44 124))) (setq valid nil))
      )
    )
    valid
  )

  (defun TA-LG:segment (name / inner)
    (if (not (= (type name) 'STR)) (TA-LG:fail "Root, main and component names must be strings."))
    (setq inner (vl-string-trim " " name))
    (if (and (> (strlen inner) 1)
            (= (substr inner 1 1) "(")
            (= (substr inner (strlen inner)) ")"))
      (setq inner (substr inner 2 (- (strlen inner) 2)))
    )
    (if (or (= (vl-string-trim " " inner) "")
            (vl-string-search "(" inner) (vl-string-search ")" inner))
      (TA-LG:fail (strcat "Use one nonempty (...) segment: " name))
    )
    (setq name (strcat "(" inner ")"))
    (if (not (TA-LG:valid-name-p name)) (TA-LG:fail (strcat "Invalid name: " name)))
    name
  )

  (defun TA-LG:color-p (color)
    (or (null color)
        (and (= (type color) 'INT) (<= 1 color 255))
        (and (listp color) (= (length color) 3)
            (vl-every '(lambda (n) (and (= (type n) 'INT) (<= 0 n 255))) color)))
  )

  (defun TA-LG:check-row (row / suffix prop)
    (if (not (and (listp row) (<= 1 (length row) 5)))
      (TA-LG:fail "Each setting must be (suffix color linetype vp-color vp-linetype)."))
    (setq suffix (car row))
    (if (not (and (TA-LG:valid-name-p suffix)
                  (not (vl-string-search "(" suffix))
                  (not (vl-string-search ")" suffix))))
      (TA-LG:fail "Layer suffix must be a valid name without parentheses."))
    (if (not (and (TA-LG:color-p (nth 1 row)) (TA-LG:color-p (nth 3 row))))
      (TA-LG:fail (strcat "Invalid ACI/RGB color in " suffix)))
    (foreach prop (list (nth 2 row) (nth 4 row))
      (if (and prop (not (TA-LG:valid-name-p prop)))
        (TA-LG:fail (strcat "Invalid linetype in " suffix)))
    )
    row
  )

  (defun TA-LG:role-suffix (suffix / stem position number)
    (setq position (vl-string-search "_COLOR_" (strcase suffix)))
    (if position
      (progn
        (setq stem (strcase (substr suffix 1 position))
              number (substr suffix (+ position 8)))
        (if (and (member stem '("CUT" "MAIN" "SUB")) (/= number "")
                (vl-every '(lambda (c) (<= 48 c 57)) (vl-string->list number)))
          (strcat (substr suffix 1 (+ position 7)) "1")
          suffix
        )
      )
      suffix
    )
  )

  (defun TA-LG:plan-member (plan path name / entry)
    (if (setq entry (assoc path plan))
      (if (not (member name (cdr entry)))
        (subst (append entry (list name)) entry plan)
        plan
      )
      (append plan (list (list path name)))
    )
  )

  (defun TA-LG:make-plan (root main components settings / component row suffix name
                        component-name role-name path definitions filters seen)
    (setq root (TA-LG:segment root) main (TA-LG:segment main))
    (if (not (and (listp components) components (listp settings) settings))
      (TA-LG:fail "Components and settings must be nonempty lists."))
    (foreach row settings (TA-LG:check-row row))
    (foreach component components
      (setq component (TA-LG:segment component)
            component-name (strcat main "_" component)
            path (list root main component-name))
      (foreach row settings
        (setq suffix (car row)
              name (strcat component-name "_" suffix)
              role-name (strcat component-name "_" (TA-LG:role-suffix suffix)))
        (if (not (and (TA-LG:valid-name-p name) (TA-LG:valid-name-p role-name)))
          (TA-LG:fail (strcat "Invalid or overlong generated name: " name)))
        (if (member (strcase name) seen)
          (TA-LG:fail (strcat "Duplicate component/layer setting: " name)))
        (setq seen (cons (strcase name) seen)
              definitions (cons (list name (nth 1 row) (nth 2 row) (nth 3 row) (nth 4 row)) definitions)
              filters (TA-LG:plan-member filters (list root) name)
              filters (TA-LG:plan-member filters (list root main) name)
              filters (TA-LG:plan-member filters path name)
              filters (TA-LG:plan-member filters (append path (list role-name)) name))
      )
    )
    (list (reverse definitions) filters)
  )

  (defun TA-LG:filter-order (/ result)
    (setq result (TA:GetLayerFilterOrder))
    (if TA-LF:LastError (TA-LG:fail (strcat "Cannot read filters: " TA-LF:LastError)))
    result
  )

  (defun TA-LG:filter-existing-plan (plan / row definitions skipped-keys entry members filters name)
    ;; Remove skipped layers from both the property work and filter work.
    ;; Empty branches are omitted, so an all-existing call changes nothing.
    (foreach row (car plan)
      (if (tblsearch "LAYER" (car row))
        (setq TA-LG:skipped-layers (cons (car row) TA-LG:skipped-layers)
              skipped-keys (cons (strcase (car row)) skipped-keys))
        (setq definitions (cons row definitions))))
    (foreach entry (cadr plan)
      (setq members nil)
      (foreach name (cdr entry)
        (if (not (member (strcase name) skipped-keys)) (setq members (cons name members))))
      (if members (setq filters (cons (cons (car entry) (reverse members)) filters))))
    (setq TA-LG:skipped-layers (reverse TA-LG:skipped-layers))
    (list (reverse definitions) (reverse filters))
  )

  (defun TA-LG:same-path-p (a b)
    (equal (mapcar 'strcase a) (mapcar 'strcase b))
  )

  (defun TA-LG:filter-at (path order / matches item name)
    ;; -LAYER addresses filters by name, so ambiguous names must be rejected.
    (setq name (strcase (last path)))
    (foreach item order
      (if (= name (strcase (last (car item)))) (setq matches (cons item matches))))
    (if (> (length matches) 1) (TA-LG:fail (strcat "Ambiguous filter name: " name)))
    (if matches
      (progn
        (setq item (car matches))
        (if (not (TA-LG:same-path-p path (car item)))
          (TA-LG:fail (strcat "Filter already exists under another parent: " name)))
        (if (/= (cadr item) "AcLyLayerGroup")
          (TA-LG:fail (strcat "Existing filter is not a group: " name)))
        item
      )
    )
  )

  (defun TA-LG:validate-plan (plan / entry row name record names key old)
    (setq old (TA-LG:filter-order))
    (foreach entry (cadr plan)
      (setq name (last (car entry)) key (strcase name))
      (if (and (setq record (assoc key names))
              (not (TA-LG:same-path-p (cdr record) (car entry))))
        (TA-LG:fail (strcat "Generated filter names collide: " name)))
      (setq names (cons (cons key (car entry)) names))
      (TA-LG:filter-at (car entry) old)
    )
    (foreach row (car plan)
      (setq name (car row))
      (if (setq record (tblsearch "LAYER" name))
        (if (/= 0 (logand 16 (cdr (assoc 70 record))))
          (TA-LG:fail (strcat "Cannot edit an xref layer: " name))))
    )
    plan
  )

  (defun TA-LG:ensure-linetype (name / files file caught)
    (setq files TA:linetype-files)
    (while (and name (not (tblsearch "LTYPE" name)) files)
      (if (setq file (findfile (car files)))
        (setq caught (vl-catch-all-apply 'command-s (list "_.-LINETYPE" "_Load" name file ""))))
      (setq files (cdr files))
    )
    (if (and name (not (tblsearch "LTYPE" name)))
      (TA-LG:fail (strcat "Cannot load linetype: " name ". Check TA:linetype-files.")))
  )

  (defun TA-LG:put-dxf (code value data / old)
    (if (setq old (assoc code data))
      (subst (cons code value) old data)
      (append data (list (cons code value))))
  )

  (defun TA-LG:set-properties (row / name entity data color line negative)
    (setq name (car row) color (nth 1 row) line (nth 2 row))
    (if (not (setq entity (tblobjname "LAYER" name)))
      (progn
        (if (not (entmake (list '(0 . "LAYER") '(100 . "AcDbSymbolTableRecord")
                                '(100 . "AcDbLayerTableRecord") (cons 2 name)
                                '(70 . 0) '(62 . 7) '(6 . "Continuous"))))
          (TA-LG:fail (strcat "Cannot create layer: " name)))
        (setq entity (tblobjname "LAYER" name)
              TA-LG:created (1+ TA-LG:created))
      )
      (setq TA-LG:existing (1+ TA-LG:existing))
    )
    (setq data (entget entity))
    (if color
      (progn
        (setq negative (< (cdr (assoc 62 data)) 0)
              data (vl-remove-if '(lambda (pair) (member (car pair) '(420 430))) data))
        (if (= (type color) 'INT)
          (setq data (TA-LG:put-dxf 62 (if negative (- color) color) data))
          (setq data (TA-LG:put-dxf 420
                      (+ (* 65536 (car color)) (* 256 (cadr color)) (caddr color)) data)))
      )
    )
    (if line (setq data (TA-LG:put-dxf 6 (cdr (assoc 2 (tblsearch "LTYPE" line))) data)))
    (if (and (or color line) (not (entmod data)))
      (TA-LG:fail (strcat "Cannot update layer properties: " name)))
  )

  (defun TA-LG:literal-pattern (text / code result)
    (setq result "")
    (foreach code (vl-string->list text)
      (setq result (strcat result
        (if (member code '(35 64 46 42 63 126 91 93 96 44)) "`" "")
        (chr code))))
    result
  )

  (defun TA-LG:active-layout-viewport-p ()
    (and (= (getvar "TILEMODE") 0) (> (getvar "CVPORT") 1))
  )

  (defun TA-LG:set-vp (row / pattern color line)
    (setq pattern (TA-LG:literal-pattern (car row)) color (nth 3 row) line (nth 4 row))
    (if (or color line)
      (if (TA-LG:active-layout-viewport-p)
        (progn
    (if color
      (if (= (type color) 'INT)
        (command-s "_.VPLAYER" "_Color" (itoa color) pattern "_Current" "")
        (command-s "_.VPLAYER" "_Color" "_Truecolor"
          (strcat (itoa (car color)) "," (itoa (cadr color)) "," (itoa (caddr color)))
          pattern "_Current" "")))
    (if line (command-s "_.VPLAYER" "_Ltype" line pattern "_Current" ""))
        )
        (setq TA-LG:vp-skipped (1+ TA-LG:vp-skipped))
      )
    )
  )

  (defun TA-LG:pattern-batches (names / name pattern batch batches)
    (setq batch "")
    (foreach name names
      (setq pattern (TA-LG:literal-pattern name))
      (if (and (/= batch "") (> (+ (strlen batch) (strlen pattern) 1) 240))
        (setq batches (cons batch batches) batch ""))
      (setq batch (strcat batch (if (= batch "") "" ",") pattern)))
    (if (/= batch "") (setq batches (cons batch batches)))
    (reverse batches)
  )

  (defun TA-LG:ensure-filter (entry / path name parent parent-path parent-filter existing members missing pattern)
    (setq path (car entry) name (last path)
          existing (TA-LG:filter-at path (TA-LG:filter-order)))
    (if (not existing)
      (progn
        ;; -LAYER filter names are case-sensitive. Use the actual saved name
        ;; even when the caller supplied a differently capitalized path.
        (setq parent "")
        (if (> (length path) 1)
          (progn
            (setq parent-path (reverse (cdr (reverse path)))
                  parent-filter (TA-LG:filter-at parent-path (TA-LG:filter-order)))
            (if (not parent-filter)
              (TA-LG:fail (strcat "Parent filter was not found: " (last parent-path))))
            (setq parent (last (car parent-filter)))
          )
        )
        (command-s "_.-LAYER" "_Filter" "_New" "_Group" parent "" name "")
        (setq existing (TA-LG:filter-at path (TA-LG:filter-order)))
        (if (not existing) (TA-LG:fail (strcat "Cannot create filter: " name)))
        (setq TA-LG:filters-created (1+ TA-LG:filters-created))
      )
    )
    (setq name (last (car existing))
          members (mapcar 'strcase (caddr existing)))
    (foreach pattern (cdr entry)
      (if (not (member (strcase pattern) members)) (setq missing (cons pattern missing))))
    (foreach pattern (TA-LG:pattern-batches (reverse missing))
      (command-s "_.-LAYER" "_Filter" "_Edit" name "_Add" pattern "_eXit" ""))
    (setq members (mapcar 'strcase (caddr (TA-LG:filter-at path (TA-LG:filter-order)))))
    (foreach name (cdr entry)
      (if (not (member (strcase name) members))
        (TA-LG:fail (strcat "Filter member was not added: " name))))
  )

  (defun TA-LG:rollback ()
    (command-s "_.UNDO" "_End")
    (command-s "_.U")
  )

  (defun TA:generate_filter_list (root main components settings skip-existing / plan caught echo undo-open row entry types line cleanup original-error)
    (setq TA-LG:LastError nil TA-LG:LastResult nil
          TA-LG:skipped-layers nil
          TA-LG:created 0 TA-LG:existing 0 TA-LG:filters-created 0 TA-LG:vp-skipped 0
          echo (getvar "CMDECHO"))
    (setq caught
      (vl-catch-all-apply
        '(lambda ()
          (if (not (member skip-existing '(T nil)))
            (TA-LG:fail "skip-existing must be T or nil."))
          (if (/= (logand (getvar "CMDACTIVE") 1) 0)
            (TA-LG:fail "Finish the active AutoCAD command before generating layers."))
          (if (/= (logand (getvar "UNDOCTL") 3) 1)
            (TA-LG:fail "Enable full UNDO before running (UNDO / Control / All)."))
          (if (/= (logand (getvar "UNDOCTL") 8) 0)
            (TA-LG:fail "Finish the existing UNDO group before running."))
          (setq plan (TA-LG:make-plan root main components settings))
          (if skip-existing (setq plan (TA-LG:filter-existing-plan plan)))
          (if (car plan)
            (progn
          (if (not (member 'TA:GETLAYERFILTERORDER (atoms-family 0)))
            (TA-LG:load-file "TA_LAYER_FILTER_TREE.lsp"))
          (setq plan (TA-LG:validate-plan plan))
          (setvar "CMDECHO" 0)
          (command-s "_.UNDO" "_Begin")
          (setq undo-open T)
          (foreach row (car plan)
            (foreach line (list (nth 2 row) (if (TA-LG:active-layout-viewport-p) (nth 4 row)))
              (if (and line (not (member (strcase line) types)))
                (progn
                  (TA-LG:ensure-linetype line)
                  (setq types (cons (strcase line) types))))))
          (foreach row (car plan) (TA-LG:set-properties row) (TA-LG:set-vp row))
          (foreach entry (cadr plan) (TA-LG:ensure-filter entry))
          (command-s "_.REGEN")
          (command-s "_.UNDO" "_End")
          (setq undo-open nil)
            )
          )
          (list (cons 'CREATED TA-LG:created) (cons 'EXISTING TA-LG:existing)
                (cons 'SKIPPED (length TA-LG:skipped-layers))
                (cons 'SKIPPED-LAYERS TA-LG:skipped-layers)
                (cons 'FILTERS-CREATED TA-LG:filters-created)
                (cons 'VP-SKIPPED TA-LG:vp-skipped)
                (cons 'LAYERS (mapcar 'car (car plan))))
        )
        nil
      )
    )
    (if (vl-catch-all-error-p caught)
      (if (not TA-LG:LastError) (setq TA-LG:LastError (vl-catch-all-error-message caught))))
    (if undo-open
      (progn
        ;; Cleanup must not throw past CMDECHO restoration or hide the
        ;; original failure when AutoCAD refuses an UNDO operation.
        (setq original-error TA-LG:LastError
              cleanup (vl-catch-all-apply 'TA-LG:rollback nil)
              TA-LG:LastError original-error
              undo-open nil)
        (if (vl-catch-all-error-p cleanup)
          (setq TA-LG:LastError
            (strcat original-error " | Rollback failed: "
              (vl-catch-all-error-message cleanup) ". Changes may remain.")))
      )
    )
    (setvar "CMDECHO" echo)
    (if (vl-catch-all-error-p caught)
      (progn
        (if (not TA-LG:LastError) (setq TA-LG:LastError (vl-catch-all-error-message caught)))
        (princ (strcat "\nTA layers: " TA-LG:LastError))
        nil
      )
      (progn
        (setq TA-LG:LastResult caught)
        (princ (strcat "\nTA layers: created " (itoa TA-LG:created)
          ", existing " (itoa TA-LG:existing)
          ", skipped " (itoa (length TA-LG:skipped-layers))
          ", new filters " (itoa TA-LG:filters-created) "."))
        (if (> TA-LG:vp-skipped 0)
          (princ (strcat "\nTA layers: VP overrides skipped for " (itoa TA-LG:vp-skipped)
            " layers (no active Layout viewport). Run again inside the target viewport to apply VP overrides.")))
        caught
      )
    )
  )

  (princ "\nTA:generate_filter_list loaded.")
  (princ)
;
