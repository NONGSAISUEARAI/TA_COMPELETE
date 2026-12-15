;;; TA_HATCH_FROM_BOUNDARY.lsp
;;; LISP entry point for the managed hatch command.
;;;
;;; Commands:
;;;   TAHB / TAHATCHBOUNDARY - create associative hatch from closed boundaries
;;;   TAHATCHPRESETS         - list annotation-scale presets and config path
;;;   TAHATCHFILTERTREE      - inspect Layer Filter Tree as a read-only List
;;;   TAHATCHLAYERCHECK      - inspect source object's filters/HATCH candidates
;;;   TA_match-hatch_MAH     - apply preset to existing Hatches

(vl-load-com)

;;; DLL search starting folders. Edit/add paths for this machine.
;;; Subfolders of each listed root are searched when direct lookup fails.
(setq *TA-HB-SEARCH-ROOTS*
  '(
     "C:/Users/tawan.t/Documents/GitHub/TA_COMPELETE/GPT CODE/TA_HATCH_FROM_BOUNDARY/bin"
     "C:/Users/tawan.t/Documents/GitHub/TA_COMPELETE/GPT CODE/TA_HATCH_FROM_BOUNDARY/bin"
   )
  
)
(defun TA:FindFileInFolder_ (folder_ filename_ / found_ subfolder_)
  (if (and (= (type folder_) 'STR)
           (= (type filename_) 'STR)
           (vl-file-directory-p folder_))
    (progn
      (setq found_ (findfile (strcat folder_ "/" filename_)))
      (if (not found_)
        (foreach subfolder_ (vl-directory-files folder_ nil -1)
          (if (and (not found_) (not (member subfolder_ '("." ".."))))
            (setq found_
              (TA:FindFileInFolder_ (strcat folder_ "/" subfolder_) filename_)
            )
          )
        )
      )
    )
  )
  found_
)

;;; Generic List-based file finder shared with the loader pattern used by
;;; Maviewport.lsp. Missing/non-string folders are skipped in List order.
(defun TA:FindFileFromPaths_ (path_list_ filename_ / found_ path_)
  (if (and (listp path_list_) (= (type filename_) 'STR))
    (foreach path_ path_list_
      (if (and (not found_) (= (type path_) 'STR))
        (setq found_ (TA:FindFileInFolder_ path_ filename_)))))
  found_
)

;;; Only this DLL version is valid for the API used by this LISP.
(setq *TA-HB-DLL-NAME* "TA_HATCH_FROM_BOUNDARY_v11.dll")

;;; ================================================================
;;; MAH PRESETTING - edit then APPLOAD again.
;;; Layer menu: 0 = Keep Layer, 1 = User Input, 2+ = this list.
;;; User Input reads Current Layer Filter, including child filters.
;;; ================================================================
(setq *TA-HBC-LAYER-OPTIONS*
  (list
    "HATCH"
    "HATCH-DETAIL"
    "009 - AHP_06_PANEL_HATCH_"))
(setq *TA-HBC-DEFAULT-LAYER-INDEX* 0)
(setq *TA-HBC-FILTER-LAYER-PATTERN* "*HATCH*")
(setq *TA-HBC-LAYER-PROMPT* "Match Hatch Layer?")
(setq *TA-HBC-USER-LAYER-PROMPT* "Select HATCH Layer from Current Filter")
(setq *TA-HBC-PRESET-PROMPT* "Select Hatch conversion preset")
(setq *TA-HBC-TAHB-PRESET-LABEL* "Use TAHB Preset")
(setq *TA-HBC-DEFAULT-PRESET-INDEX* 0)

;;; These presets specify scale/annotation only: original Pattern and Angle
;;; are preserved.
;;; SCALES items: (name paper-units drawing-units).
(setq *TA-HBC-PRESETS*
  (list
    (list "SC 0.10 - Annotative 1:50"
      (cons 'PATTERN-SCALE 0.10)
      (cons 'ANNOTATIVE T)
      (cons 'SCALES (list (list "1:50" 1.0 50.0))))
    (list "SC 1.00 - Annotative 1:20 + 1:50"
      (cons 'PATTERN-SCALE 1.0)
      (cons 'ANNOTATIVE T)
      (cons 'SCALES
        (list (list "1:20" 1.0 20.0) (list "1:50" 1.0 50.0))))))
(setq *TA-HBC-DEFAULT-PRESET* "SC 0.10 - Annotative 1:50")

;;; Each menu remembers its own value for Enter and APPLOAD in this drawing.
(if (not (boundp '*TA-HBC-LAST-LAYER-INDEX*))
  (setq *TA-HBC-LAST-LAYER-INDEX* *TA-HBC-DEFAULT-LAYER-INDEX*))
(if (not (boundp '*TA-HBC-LAST-USER-LAYER*))
  (setq *TA-HBC-LAST-USER-LAYER* nil))
(if (not (boundp '*TA-HBC-LAST-PRESET*))
  (setq *TA-HBC-LAST-PRESET* *TA-HBC-DEFAULT-PRESET*))
(if (not (boundp '*TA-HBC-LAST-PRESET-INDEX*))
  (setq *TA-HBC-LAST-PRESET-INDEX* *TA-HBC-DEFAULT-PRESET-INDEX*))

(defun TA-HB:non-empty-string-p (value)
  (and (eq (type value) 'STR) (> (strlen value) 0))
)

;;; ================================================================
;;; PRESET MEMORY SETTINGS
;;;
;;; Current remembered values:
;;;   *TA-HB-LAST-PRESET-INDEX*   = main Preset number (0..N)
;;;   *TA-HB-LAST-FILTER-PATTERN* = Pattern Preset label for Preset 0
;;;
;;; The DEFAULT values are used only when no remembered value exists.
;;; The ENV names store the values in the AutoCAD profile so they remain
;;; available after AutoCAD is closed and opened again.
;;; ================================================================
(setq *TA-HB-DEFAULT-PRESET-INDEX* 1)
(setq *TA-HB-DEFAULT-FILTER-PATTERN* "ANSI35 x25")
(setq *TA-HB-PRESET-MEMORY-ENV* "TA_HB_LAST_PRESET_INDEX")
(setq *TA-HB-PATTERN-MEMORY-ENV* "TA_HB_LAST_FILTER_PATTERN")

;;; ================================================================
;;; USER PRESETS - edit this list to match your CAD standard.
;;;
;;; PATTERN-TYPE: "PreDefined", "CustomDefined" or "UserDefined"
;;; PATTERN     : (PATTERN "name" scale) keeps each pattern with its scale
;;; PATTERN-PRESETS item: ("label" "type" "name" scale angle-degrees)
;;; COLOR       : "BYLAYER", "BYBLOCK", "ACI:1" or "RGB:255,0,0"
;;; ANGLE       : degrees
;;; SCALES      : ("scale name" paper-units drawing-units)
;;; One preset may contain more than one annotation scale.
;;; ================================================================

;;; PRESET 0 - Find the selected object's Layer Filter, then use its HATCH
;;; layer. Resolve each source layer independently; do not use Current Layer
;;; or the currently selected Filter. Pattern/scale/color remain preset values.
(setq *TA-HB-CURRENT-FILTER-PRESET*
  '("OBJECT FILTER - ANSI35"
    (SOURCE . "OBJECT-FILTER")
    (ANNOTATIVE . T)
    (SCALES
      ("1:1"  1.0 1.0)
      ("1:2"  1.0 2.0)
      ("1:4"  1.0 4.0)
      ("1:5"  1.0 5.0)
      ("1:10" 1.0 10.0)
      ("1:15" 1.0 15.0)
      ("1:20" 1.0 20.0)
      ("1:25" 1.0 25.0)
      ("1:30" 1.0 30.0)
      ("1:40" 1.0 40.0)
      ("1:50" 1.0 50.0)
      ("1:75" 1.0 75.0)
      ("1:100" 1.0 100.0)
      ("1:500" 1.0 500.0)
    )
    (PATTERN-PRESETS
      ("DOTS0.5" "PreDefined" "DOTS" 0.5 0.0)
      ("DOTS1" "PreDefined" "DOTS" 1 0.0)
      ("ANSI31 x10" "PreDefined" "ANSI31" 0.10 0.0)
      ("ANSI32 x10" "PreDefined" "ANSI32" 0.20 0.0)
      ("C06 CUSTOM x1" "CustomDefined" "000_C06" 1.0 0.0)
      ("SOLID x1" "PreDefined" "SOLID" 1.0 0.0)
    )
    (LAYER . "OBJECT-FILTER")
    (COLOR . "BYLAYER")
  )
)

;;; Retains the last Pattern Preset while this AutoCAD session is open and
;;; persists it in the AutoCAD profile for the next session.
(if (not (boundp '*TA-HB-LAST-FILTER-PATTERN*))
  (setq *TA-HB-LAST-FILTER-PATTERN*
    (cond
      ((getenv *TA-HB-PATTERN-MEMORY-ENV*))
      (T *TA-HB-DEFAULT-FILTER-PATTERN*))))

;;; Retains the last main Preset number (0..N) and persists it in the
;;; AutoCAD profile. exchoice is also updated for compatibility with the
;;; user's earlier preset-memory code.
(if (not (boundp '*TA-HB-LAST-PRESET-INDEX*))
  (setq *TA-HB-LAST-PRESET-INDEX*
    (cond
      ((and (boundp 'exchoice)
            (member (type exchoice) '(INT REAL)))
        (fix exchoice))
      ((getenv *TA-HB-PRESET-MEMORY-ENV*)
        (atoi (getenv *TA-HB-PRESET-MEMORY-ENV*)))
      (T *TA-HB-DEFAULT-PRESET-INDEX*))))
(setq exchoice *TA-HB-LAST-PRESET-INDEX*)

(setq *TA-HB-PRESETS*
  '(
    ("C06 PANEL - 1:50"
      (ANNOTATIVE . T)
      (SCALES ("1:50" 1.0 50.0))
      (PATTERN-TYPE . "PreDefined")
      (PATTERN "ANSI35" 25.0)
      (PATTERN-ANGLE . 0.0)
      (LAYER . "009 - AHP_06_PANEL_HATCH_")
      (COLOR . "BYLAYER")
    )
    ("C06 CUSTOM - 1:50"
      (ANNOTATIVE . T)
      (SCALES ("1:50" 1.0 50.0))
      (PATTERN-TYPE . "CustomDefined")
      (PATTERN "000_C06" 1.0)
      (PATTERN-ANGLE . 0.0)
      (LAYER . "009 - AHP_06_PANEL_HATCH_")
      (COLOR . "BYLAYER")
    )
    ("GENERAL ANSI31 - 1:100"
      (ANNOTATIVE . T)
      (SCALES ("1:100" 1.0 100.0))
      (PATTERN-TYPE . "PreDefined")
      (PATTERN "ANSI31" 25.0)
      (PATTERN-ANGLE . 0.0)
      (LAYER . "HATCH")
      (COLOR . "ACI:8")
    )
    ("SOLID - NON ANNOTATIVE"
      (ANNOTATIVE . nil)
      (SCALES)
      (PATTERN-TYPE . "PreDefined")
      (PATTERN "SOLID" 1.0)
      (PATTERN-ANGLE . 0.0)
      (LAYER . "HATCH")
      (COLOR . "BYLAYER")
    )
    ("DETAIL ANSI31 - 1:20 + 1:50"
      (ANNOTATIVE . T)
      (SCALES ("1:20" 1.0 20.0) ("1:50" 1.0 50.0))
      (PATTERN-TYPE . "PreDefined")
      (PATTERN "ANSI31" 10.0)
      (PATTERN-ANGLE . 45.0)
      (LAYER . "HATCH-DETAIL")
      (COLOR . "RGB:255,0,0")
    )
  )
)

(defun TA-HB:get (key preset)
  (cdr (assoc key (cdr preset)))
)

;;; Preferred format: (PATTERN "name" scale)
;;; Legacy format remains supported:
;;;   (PATTERN . "name") (PATTERN-SCALE . scale)
(defun TA-HB:pattern-name (preset / data value)
  (setq data (assoc 'PATTERN (cdr preset))
        value (cdr data))
  (if (listp value) (car value) value)
)

(defun TA-HB:pattern-scale (preset / data value legacy)
  (setq data (assoc 'PATTERN (cdr preset))
        value (cdr data)
        legacy (TA-HB:get 'PATTERN-SCALE preset))
  (if (and (listp value) (cadr value))
    (cadr value)
    legacy)
)

(defun TA-HB:join (items separator / result item)
  (setq result "")
  (foreach item items
    (setq result
      (strcat result (if (= result "") "" separator) item))
  )
  result
)

(defun TA-HB:scale-names (preset / result scale)
  (setq result nil)
  (foreach scale (TA-HB:get 'SCALES preset)
    (setq result (append result (list (car scale)))))
  (if result (TA-HB:join result ", ") "Non-annotative")
)

(defun TA-HB:pack-scales (preset / result scale)
  (setq result nil)
  (foreach scale (TA-HB:get 'SCALES preset)
    (setq result
      (append result
        (list
          (strcat
            (car scale) "|"
            (rtos (cadr scale) 2 8) "|"
            (rtos (caddr scale) 2 8))))))
  (if result (TA-HB:join result ";") "")
)

(defun TA-HB:pack-pattern-presets (preset / result item)
  (setq result nil)
  (foreach item (TA-HB:get 'PATTERN-PRESETS preset)
    (setq result
      (append result
        (list
          (strcat
            (car item) "|"
            (cadr item) "|"
            (caddr item) "|"
            (rtos (cadddr item) 2 8) "|"
            (rtos (nth 4 item) 2 8))))))
  (if result (TA-HB:join result ";") "")
)

(defun TA-HB:pack-pattern-item (item)
  (strcat
    (nth 0 item) "|"
    (nth 1 item) "|"
    (nth 2 item) "|"
    (rtos (nth 3 item) 2 8) "|"
    (rtos (nth 4 item) 2 8))
)

(defun TA-HB:pattern-number-from-label (items label / index result item)
  (setq index 1
        result nil)
  (foreach item items
    (if (= (strcase (car item)) (strcase label))
      (setq result index))
    (setq index (1+ index)))
  result
)

;;; run_no is intentionally global. It retains the Hatch list number while
;;; AutoCAD is open. The selected label is also saved in the AutoCAD profile.
(defun TA-HB:choose-pattern-preset (/ items maximum index item selected)
  (setq items
    (TA-HB:get 'PATTERN-PRESETS *TA-HB-CURRENT-FILTER-PRESET*)
        maximum (length items))
  (if (or (not (boundp 'run_no))
          (not (member (type run_no) '(INT REAL)))
          (< run_no 1)
          (> run_no maximum))
    (setq run_no
      (cond
        ((TA-HB:pattern-number-from-label
           items *TA-HB-LAST-FILTER-PATTERN*))
        (1.0))))

  (princ "\nHatch presets:")
  (setq index 1)
  (foreach item items
    (princ
      (strcat
        "\n  " (itoa index)
        " = " (nth 0 item)
        " | Pattern: " (nth 2 item)
        " | Scale: " (rtos (nth 3 item) 2 8)
        " | Angle: " (rtos (nth 4 item) 2 8)))
    (setq index (1+ index)))

  (initget 6)
  (setq run_no
    (cond
      ((getint
         (strcat
           "\nspecify Hatch NUMBER\n<"
           (rtos (setq run_no (cond (run_no) (1.0))) 2 0)
           "> : ")))
      (run_no)))

  (if (and run_no (<= 1 run_no) (<= run_no maximum))
    (progn
      (setq selected (nth (1- (fix run_no)) items)
            *TA-HB-LAST-FILTER-PATTERN* (car selected))
      (setenv *TA-HB-PATTERN-MEMORY-ENV*
              *TA-HB-LAST-FILTER-PATTERN*)
      selected)
    (progn
      (princ "\nTAHB: หมายเลข Hatch ไม่ถูกต้อง.")
      nil))
)

(defun TA-HB:select-boundaries (/ filter selection)
  (setq filter
    '((0 . "LWPOLYLINE,POLYLINE,CIRCLE,ELLIPSE,SPLINE")))
  (setq selection (ssget "_I" filter))
  (if (not selection)
    (progn
      (princ "\nเลือก closed boundary: ")
      (setq selection (ssget filter))))
  selection
)

(defun TA-HB:print-preset (index preset)
  (princ
    (strcat
      "\n  " (itoa index) " = " (car preset)
      " | SC: " (TA-HB:scale-names preset)
      " | Hatch: " (TA-HB:pattern-name preset)
      " | Layer: " (TA-HB:get 'LAYER preset)
      " | Color: " (TA-HB:get 'COLOR preset)))
)

(defun TA-HB:list-presets (/ index preset)
  (princ "\nTA Hatch LISP presets:")
  (princ
    (strcat
      "\n  0 = " (car *TA-HB-CURRENT-FILTER-PRESET*)
      " | SC: " (TA-HB:scale-names *TA-HB-CURRENT-FILTER-PRESET*)
      " | Pattern presets: "
        (itoa (length (TA-HB:get 'PATTERN-PRESETS *TA-HB-CURRENT-FILTER-PRESET*)))
      " | Last: " *TA-HB-LAST-FILTER-PATTERN*
      " | Layer: OBJECT-FILTER"
      " | Color: " (TA-HB:get 'COLOR *TA-HB-CURRENT-FILTER-PRESET*)))
  (setq index 1)
  (foreach preset *TA-HB-PRESETS*
    (TA-HB:print-preset index preset)
    (setq index (1+ index)))
  (princ)
)

(defun TA-HB:choose-preset (/ index input choice maximum)
  (setq maximum (length *TA-HB-PRESETS*))
  (if (or (< *TA-HB-LAST-PRESET-INDEX* 0)
          (> *TA-HB-LAST-PRESET-INDEX* maximum))
    (setq *TA-HB-LAST-PRESET-INDEX* *TA-HB-DEFAULT-PRESET-INDEX*))
  (princ
    (strcat
      "\n  0 = " (car *TA-HB-CURRENT-FILTER-PRESET*)
      " | SC: " (TA-HB:scale-names *TA-HB-CURRENT-FILTER-PRESET*)
      " | Pattern presets: "
        (itoa (length (TA-HB:get 'PATTERN-PRESETS *TA-HB-CURRENT-FILTER-PRESET*)))
      " | Last: " *TA-HB-LAST-FILTER-PATTERN*
      " | Layer: OBJECT-FILTER"
      " | Color: " (TA-HB:get 'COLOR *TA-HB-CURRENT-FILTER-PRESET*)))
  (setq index 1)
  (foreach preset *TA-HB-PRESETS*
    (TA-HB:print-preset index preset)
    (setq index (1+ index)))
  (initget 4)
  (setq input
    (getint
      (strcat "\nspecify Hatch Preset <"
              (itoa *TA-HB-LAST-PRESET-INDEX*) "> : ")))
  (setq choice
    (if input input *TA-HB-LAST-PRESET-INDEX*))
  (cond
    ((= choice 0)
      (setq *TA-HB-LAST-PRESET-INDEX* choice
            exchoice choice)
      (setenv *TA-HB-PRESET-MEMORY-ENV* (itoa choice))
      'CURRENT-FILTER)
    ((and (<= 1 choice) (<= choice (length *TA-HB-PRESETS*)))
      (setq *TA-HB-LAST-PRESET-INDEX* choice
            exchoice choice)
      (setenv *TA-HB-PRESET-MEMORY-ENV* (itoa choice))
      (nth (1- choice) *TA-HB-PRESETS*))
    (T
      (princ "\nTAHB: หมายเลข preset ไม่ถูกต้อง.")
      nil)
  )
)

(defun TA-HB:send-preset (preset / result)
  (setq result
    (TA_HATCH_SET_LISP_PRESET_V11
      (car preset)
      (TA-HB:pattern-name preset)
      (TA-HB:get 'PATTERN-TYPE preset)
      (TA-HB:pattern-scale preset)
      (TA-HB:get 'PATTERN-ANGLE preset)
      (TA-HB:get 'LAYER preset)
      (TA-HB:get 'COLOR preset)
      (if (TA-HB:get 'ANNOTATIVE preset) 1 0)
      (TA-HB:pack-scales preset)))
  result
)

(defun TA-HB:send-current-filter-preset (pattern-item / preset result)
  (setq preset *TA-HB-CURRENT-FILTER-PRESET*)
  (setq result
    (TA_HATCH_SET_FILTER_PRESET_V11
      (car preset)
      (TA-HB:get 'COLOR preset)
      (if (TA-HB:get 'ANNOTATIVE preset) 1 0)
      (TA-HB:pack-scales preset)
      (TA-HB:pack-pattern-item pattern-item)
      (car pattern-item)))
  result
)

(defun TA-HB:remember-last-pattern (/ result)
  (setq result
    (vl-catch-all-apply 'TA_HATCH_GET_LAST_PATTERN_V11 '()))
  (if (and (not (vl-catch-all-error-p result))
           (eq (type result) 'STR))
    (progn
      (setq *TA-HB-LAST-FILTER-PATTERN* result)
      (setenv *TA-HB-PATTERN-MEMORY-ENV* result)))
  result
)

(defun TA-HB:root (/ here)
  (cond
    ((and (boundp '*TA-HB-ROOT*)
          (eq (type *TA-HB-ROOT*) 'STR)
          (vl-file-directory-p *TA-HB-ROOT*))
      *TA-HB-ROOT*)
    ((setq here (findfile "TA_HATCH_FROM_BOUNDARY.lsp"))
      (vl-filename-directory here))
    ((and (setq here (getenv "TA_HB_ROOT"))
          (vl-file-directory-p here))
      here)
    (T nil)
  )
)

(defun TA-HB:dll-path-in-root (root / clean found)
  ;; One list item is handled completely before the next item is checked.
  ;; A missing directory or a directory without the current DLL returns nil.
  (if (and (TA-HB:non-empty-string-p root)
           (vl-file-directory-p root))
    (progn
      (setq clean (vl-string-right-trim "\\/" root)
            found
              (cond
                ((findfile (strcat clean "\\bin\\" *TA-HB-DLL-NAME*)))
                ((findfile (strcat clean "\\" *TA-HB-DLL-NAME*)))
                (T (TA:FindFileInFolder_ clean *TA-HB-DLL-NAME*))))
      found)
    nil)
)

(defun TA-HB:net-api-ready-p (/ result)
  ;; An older DLL may expose an earlier command but not the v11 commands and
  ;; its matching LispFunction entry points.
  (and
    (getcname "TAHATCHBOUNDARYNET11")
    (getcname "TAHATCHMATCHNET11")
    (not
      (vl-catch-all-error-p
        (setq result
          (vl-catch-all-apply 'TA_HATCH_CLEAR_LISP_PRESET_V11 '()))))
    result
  )
)

(defun TA-HB:remember-dll-path (path / folder)
  ;; Remember only a DLL whose NETLOAD and API readiness checks succeeded.
  (if (and (TA-HB:non-empty-string-p path) (findfile path))
    (progn
      (setq folder (vl-filename-directory path))
      (setenv "TA_HB_DLL_PATH" path)
      (if (= (strcase (vl-filename-base folder)) "BIN")
        (setq folder (vl-filename-directory folder)))
      (setq *TA-HB-ROOT* folder)
      (setenv "TA_HB_ROOT" folder)))
  path
)

(defun TA-HB:try-load-dll (path / result)
  ;; Finding a file is not success. Continue only when NETLOAD exposes the
  ;; current command and its matching LispFunction entry points.
  (if (and (TA-HB:non-empty-string-p path) (findfile path))
    (progn
      (setq result
        (vl-catch-all-apply 'vl-cmdf (list "_.NETLOAD" path)))
      (if (TA-HB:net-api-ready-p)
        (progn
          (TA-HB:remember-dll-path path)
          T)
        nil))
    nil)
)

;;; Search a caller-supplied Path List in order. Unlike a filename-only
;;; finder, a Hatch DLL counts as found only after NETLOAD and the current
;;; CommandMethod/LispFunction readiness checks both succeed. If either check
;;; fails, continue with the next Path in the List.
(defun TA-HB:find-dll-from-list (path-list / root path loaded-path)
  (if (listp path-list)
    (foreach root path-list
      (if (not loaded-path)
        (progn
          ;; Call the generic List finder with this one Root so a failed
          ;; NETLOAD/API check can continue at the next Root in path-list.
          (setq path
            (TA:FindFileFromPaths_
              (list root)
              *TA-HB-DLL-NAME*))
          (if (and path (TA-HB:try-load-dll path))
            (setq loaded-path path))))))
  loaded-path
)

(defun TA-HB:ensure-net
  (/ path old-dll-loaded loaded saved here profile-root)
  (cond
    ((TA-HB:net-api-ready-p) T)
    (T
      (setq old-dll-loaded
        (or (getcname "TAHATCHBOUNDARYNET10")
            (getcname "TAHATCHBOUNDARYNET9")
            (getcname "TAHATCHBOUNDARYNET8")
            (getcname "TAHATCHBOUNDARYNET7")
            (getcname "TAHATCHBOUNDARYNET6")
            (getcname "TAHATCHBOUNDARYNET5")
            (getcname "TAHATCHBOUNDARYNET4")
            (getcname "TAHATCHBOUNDARYNET3")
            (getcname "TAHATCHBOUNDARYNET2")
            (getcname "TAHATCHBOUNDARYNET")))

      ;; Search the caller-configured List through one reusable Sub Function.
      ;; The returned value is the first DLL path that also passed API checks.
      (setq path (TA-HB:find-dll-from-list *TA-HB-SEARCH-ROOTS*)
            loaded (TA-HB:non-empty-string-p path))

      ;; Fallback 1: the exact DLL path that previously loaded successfully.
      (setq saved (getenv "TA_HB_DLL_PATH"))
      (if (and (not loaded)
               (TA-HB:non-empty-string-p saved)
               (= (strcase (vl-filename-base saved))
                  (strcase (vl-filename-base *TA-HB-DLL-NAME*))))
        (setq loaded (TA-HB:try-load-dll (findfile saved))))

      ;; Fallback 2: the folder containing the discoverable LISP file.
      (setq here (findfile "TA_HATCH_FROM_BOUNDARY.lsp"))
      (if (and (not loaded) here)
        (progn
          (setq path
            (TA-HB:dll-path-in-root (vl-filename-directory here)))
          (if path
            (setq loaded (TA-HB:try-load-dll path)))))

      ;; Fallback 3: an in-session package root, then the saved profile root.
      (if (and (not loaded)
               (boundp '*TA-HB-ROOT*)
               (TA-HB:non-empty-string-p *TA-HB-ROOT*))
        (progn
          (setq path (TA-HB:dll-path-in-root *TA-HB-ROOT*))
          (if path
            (setq loaded (TA-HB:try-load-dll path)))))
      (setq profile-root (getenv "TA_HB_ROOT"))
      (if (and (not loaded) (TA-HB:non-empty-string-p profile-root))
        (progn
          (setq path (TA-HB:dll-path-in-root profile-root))
          (if path
            (setq loaded (TA-HB:try-load-dll path)))))

      ;; Fallback 4: AutoCAD Support File Search Path.
      (if (not loaded)
        (progn
          (setq path (findfile *TA-HB-DLL-NAME*))
          (if path
            (setq loaded (TA-HB:try-load-dll path)))))

      ;; Last fallback: let the user choose the current DLL explicitly.
      (if (not loaded)
        (progn
          (setq path
            (getfiled
              (strcat "Select " *TA-HB-DLL-NAME*)
              *TA-HB-DLL-NAME* "dll" 0))
          (if path
            (setq loaded (TA-HB:try-load-dll path)))))

      (cond
        (loaded T)
        (old-dll-loaded
          (princ
            "\nTAHB: AutoCAD is still using the old DLL. Close and restart AutoCAD, APPLOAD this LISP again, then run TAHB." )
          nil)
        (T
          (princ
            "\nTAHB: updated DLL was not loaded. Check TRUSTEDPATHS and the DLL path.")
          nil)
      )
    )
  )
)

(defun c:TAHATCHBOUNDARY (/ preset boundary-selection pattern-item)
  (setq *TA-HB-FILTER-TREE* nil)
  (if (setq boundary-selection (TA-HB:select-boundaries))
    (if (TA-HB:ensure-net)
      (progn
        (TA_HATCH_CLEAR_LISP_PRESET_V11)
        (if (setq preset (TA-HB:choose-preset))
          (cond
            ((eq preset 'CURRENT-FILTER)
              (if (setq pattern-item (TA-HB:choose-pattern-preset))
                (if (TA-HB:send-current-filter-preset pattern-item)
                  (progn
                    (sssetfirst nil boundary-selection)
                    (vl-cmdf "_.TAHATCHBOUNDARYNET11")
                    (TA-HB:remember-last-pattern)
                    (setq *TA-HB-FILTER-TREE* (TA_HATCH_GET_LAST_FILTER_TREE_V11))))))
            ((TA-HB:send-preset preset)
              (sssetfirst nil boundary-selection)
              (vl-cmdf "_.TAHATCHBOUNDARYNET11"))
          )
        )
      )
      (princ "\nTAHB: TA Hatch .NET API is not ready."))
  )
  (princ)
)

(defun c:TAHB ()
  (c:TAHATCHBOUNDARY)
)

(defun c:TAHATCHPRESETS ()
  (TA-HB:list-presets)
  (princ)
)

;;; A detached, read-only list of the actual DWG Layer Filter Tree.
(defun TA-HB:refresh-filter-tree ()
  (setq *TA-HB-FILTER-TREE* nil)
  (if (TA-HB:ensure-net)
    (setq *TA-HB-FILTER-TREE* (TA_HATCH_GET_FILTER_TREE_V11)))
  *TA-HB-FILTER-TREE*
)

(defun TA-HB:print-filter-tree (node indent / child)
  (if (or (= indent "") (= (cadr (assoc "SYSTEM" node)) "NO"))
    (princ
      (strcat "\n" indent (cadr (assoc "NAME" node))
        " [" (cadr (assoc "TYPE" node)) "]"
        " | Layers: " (itoa (length (cdr (assoc "LAYERS" node))))
        " | HATCH: " (TA-HB:join (cdr (assoc "HATCH-LAYERS" node)) ", ")
        " | Sibling HATCH: " (TA-HB:join (cdr (assoc "SIBLING-HATCH-LAYERS" node)) ", ")
        " | Blocked: " (TA-HB:join (cdr (assoc "BLOCKED-HATCH-LAYERS" node)) ", "))))
  (foreach child (cdr (assoc "CHILDREN" node))
    (TA-HB:print-filter-tree child (strcat indent "  ")))
)

(defun TA-HB:filter-nodes-for-layer (tree layer / result child)
  (if (and (= (cadr (assoc "SYSTEM" tree)) "NO")
           (member (strcase layer)
             (mapcar 'strcase (cdr (assoc "MEMBER-LAYERS" tree)))))
    (setq result (list tree)))
  (foreach child (cdr (assoc "CHILDREN" tree))
    (setq result (append result (TA-HB:filter-nodes-for-layer child layer))))
  result
)

(defun c:TAHATCHFILTERTREE ()
  (if (TA-HB:refresh-filter-tree)
    (progn
      (TA-HB:print-filter-tree *TA-HB-FILTER-TREE* "")
      (princ "\nFilter Tree saved in *TA-HB-FILTER-TREE*. No objects changed.")))
  (princ)
)

(defun c:TAHATCHLAYERCHECK (/ entity layer nodes node)
  (if (setq entity (car (entsel "\nSelect object to inspect its Layer Filter/HATCH layers: ")))
    (if (TA-HB:refresh-filter-tree)
      (progn
        (setq layer (cdr (assoc 8 (entget entity))))
        (setq nodes (TA-HB:filter-nodes-for-layer *TA-HB-FILTER-TREE* layer))
        (princ (strcat "\nSource Layer: " layer))
        (foreach node nodes
          (princ (strcat "\n  Filter: " (cadr (assoc "PATH" node))
            " | HATCH: " (TA-HB:join (cdr (assoc "HATCH-LAYERS" node)) ", ")
            " | Sibling HATCH: " (TA-HB:join (cdr (assoc "SIBLING-HATCH-LAYERS" node)) ", ")
            " | Blocked: " (TA-HB:join (cdr (assoc "BLOCKED-HATCH-LAYERS" node)) ", "))))
        (if (not nodes) (princ "\nNo custom Layer Filter contains this Layer.")))))
  (princ)
)

(defun TA-HBC:select-hatches (/ selection)
  (setq selection (ssget "_I" (list (cons 0 "HATCH"))))
  (if (not selection)
    (progn
      (princ "\nSelect existing Hatches: ")
      (setq selection (ssget (list (cons 0 "HATCH"))))))
  selection
)

(defun TA-HBC:filter-hatch-layers (/ result name layers)
  (if (TA-HB:ensure-net)
    (progn
      (setq result
        (vl-catch-all-apply 'TA_HATCH_GET_FILTER_LAYERS_V11 (list)))
      (if (eq (type result) 'STR)
        (setq result (list result)))
      (if (vl-catch-all-error-p result)
        (princ (strcat "\nMAH: " (vl-catch-all-error-message result)))
        (foreach name result
          (if (and (eq (type name) 'STR)
                   (wcmatch (strcase name)
                            (strcase *TA-HBC-FILTER-LAYER-PATTERN*)))
            (setq layers (cons name layers)))))))
  (if layers (acad_strlsort layers))
)

(defun TA-HBC:choose-layer-index (/ options maximum previous text n value)
  ;; Main menu is zero-based. Leave the shared, one-based v4 unchanged.
  (setq options (append (list "Keep Layer" "User Input")
                        *TA-HBC-LAYER-OPTIONS*)
        maximum (1- (length options))
        previous *TA-HBC-LAST-LAYER-INDEX*)
  (if (not (and (eq (type previous) 'INT)
                (<= 0 previous) (<= previous maximum)))
    (setq previous *TA-HBC-DEFAULT-LAYER-INDEX*))
  (if (not (and (eq (type previous) 'INT)
                (<= 0 previous) (<= previous maximum)))
    (setq previous 0))
  (setq text (strcat "\n" *TA-HBC-LAYER-PROMPT*) n 0)
  (foreach value options
    (setq text (strcat text "\n" (itoa n) " = " value)
          n (1+ n)))
  (setq text (strcat text "\n<" (itoa previous) "> : ") value nil)
  (while (null value)
    (initget 4)
    (setq value (getint text))
    (cond
      ((null value) (setq value previous))
      ((> value maximum)
        (princ (strcat "\nEnter a number from 0 to " (itoa maximum) "."))
        (setq value nil))))
  value
)

(defun TA-HBC:choose-layer (/ index layers target done)
  (while (not done)
    (setq index (TA-HBC:choose-layer-index))
    (cond
      ((= index 0) (setq done T))
      ((= index 1)
        (if (setq layers (TA-HBC:filter-hatch-layers))
          (progn
            (setq target
              (TA:choose_list_v4 layers *TA-HBC-USER-LAYER-PROMPT*
                                 *TA-HBC-LAST-USER-LAYER*))
            (if target
              (setq *TA-HBC-LAST-USER-LAYER* target done T)))
          (princ "\nMAH: No matching HATCH layers returned. Choose another Layer option.")))
      (T
        ;; Missing preset layers are created later by the Apply transaction.
        (setq target (nth (- index 2) *TA-HBC-LAYER-OPTIONS*) done T))))
  (setq *TA-HBC-LAST-LAYER-INDEX* index)
  (list (cons 'MODE (if (= index 0) "KEEP" "MATCH"))
        (cons 'SOURCE (cond ((= index 0) "KEEP")
                            ((= index 1) "CURRENT-FILTER") (T "PRESET")))
        (cons 'TARGET target))
)

(defun TA-HBC:choose-preset-index (/ options maximum previous text n value)
  ;; 0 delegates to the shared TAHB preset system; 1..N use MAH presets.
  (setq options
          (append
            (list *TA-HBC-TAHB-PRESET-LABEL*)
            (mapcar 'car *TA-HBC-PRESETS*))
        maximum (1- (length options))
        previous *TA-HBC-LAST-PRESET-INDEX*)
  (if (not (and (eq (type previous) 'INT)
                (<= 0 previous) (<= previous maximum)))
    (setq previous *TA-HBC-DEFAULT-PRESET-INDEX*))
  (if (not (and (eq (type previous) 'INT)
                (<= 0 previous) (<= previous maximum)))
    (setq previous 0))
  (setq text (strcat "\n" *TA-HBC-PRESET-PROMPT*) n 0)
  (foreach value options
    (setq text (strcat text "\n" (itoa n) " = " value)
          n (1+ n)))
  (setq text (strcat text "\n<" (itoa previous) "> : ") value nil)
  (while (null value)
    (initget 4)
    (setq value (getint text))
    (cond
      ((null value) (setq value previous))
      ((> value maximum)
        (princ (strcat "\nEnter a number from 0 to " (itoa maximum) "."))
        (setq value nil))))
  value
)

(defun TA-HBC:tahb-preset-record
  (preset pattern-item
    / label pattern-type pattern-name pattern-scale pattern-angle)
  ;; Convert either a Full TAHB preset or Current-Filter + selected Pattern
  ;; into one complete MAH request record. No drawing object is changed here.
  (if pattern-item
    (setq label (strcat "TAHB: " (car preset) " / " (nth 0 pattern-item))
          pattern-type (nth 1 pattern-item)
          pattern-name (nth 2 pattern-item)
          pattern-scale (nth 3 pattern-item)
          pattern-angle (nth 4 pattern-item))
    (setq label (strcat "TAHB: " (car preset))
          pattern-type (TA-HB:get 'PATTERN-TYPE preset)
          pattern-name (TA-HB:pattern-name preset)
          pattern-scale (TA-HB:pattern-scale preset)
          pattern-angle (TA-HB:get 'PATTERN-ANGLE preset)))
  (list
    label
    (cons 'SOURCE "TAHB")
    (cons 'TAHB-PRESET-NAME (car preset))
    (cons 'PATTERN-TYPE pattern-type)
    (cons 'PATTERN pattern-name)
    (cons 'PATTERN-SCALE pattern-scale)
    (cons 'PATTERN-ANGLE pattern-angle)
    (cons 'LAYER (TA-HB:get 'LAYER preset))
    (cons 'COLOR (TA-HB:get 'COLOR preset))
    (cons 'ANNOTATIVE (TA-HB:get 'ANNOTATIVE preset))
    (cons 'SCALES (TA-HB:get 'SCALES preset)))
)

(defun TA-HBC:choose-tahb-preset (/ selected pattern-item)
  (setq selected (TA-HB:choose-preset))
  (cond
    ((eq selected 'CURRENT-FILTER)
      (if (setq pattern-item (TA-HB:choose-pattern-preset))
        (TA-HBC:tahb-preset-record
          *TA-HB-CURRENT-FILTER-PRESET* pattern-item)))
    ((and selected (listp selected))
      (TA-HBC:tahb-preset-record selected nil))
  )
)

(defun TA-HBC:layer-from-tahb-preset (preset / layer source)
  (setq layer (cdr (assoc 'LAYER (cdr preset)))
        source
          (if (and (eq (type layer) 'STR)
                   (= (strcase layer) "CURRENT-FILTER"))
            "CURRENT-FILTER"
            "TAHB-PRESET"))
  (list
    (cons 'MODE "MATCH")
    (cons 'SOURCE source)
    (cons 'TARGET layer))
)

(defun TA-HBC:apply-request
  (request / selection layer-choice preset full target accepted result)
  (setq *TA-HB-FILTER-TREE* nil)
  (if (TA-HB:ensure-net)
    (progn
      (setq selection (cdr (assoc 'HATCHES request)))
      (setq layer-choice (cdr (assoc 'LAYER request)))
      (setq preset (cdr (assoc 'PRESET request)))
      (setq full (= (cdr (assoc 'PRESET-SOURCE request)) "TAHB"))
      (setq target
        (if (= (cdr (assoc 'MODE layer-choice)) "KEEP")
          ""
          (cdr (assoc 'TARGET layer-choice))))
      (setq accepted
        (TA_HATCH_SET_MATCH_PRESET_V11
          selection
          (if full 1 0)
          target
          (if full (TA-HB:get 'PATTERN-TYPE preset) "PreDefined")
          (if full (TA-HB:get 'PATTERN preset) "")
          (TA-HB:get 'PATTERN-SCALE preset)
          (if full (TA-HB:get 'PATTERN-ANGLE preset) 0.0)
          (if full (TA-HB:get 'COLOR preset) "BYLAYER")
          (if (TA-HB:get 'ANNOTATIVE preset) 1 0)
          (TA-HB:pack-scales preset)
          (car preset)))
      (if accepted
        (progn
          (vl-cmdf "_.TAHATCHMATCHNET11")
          (setq result (TA_HATCH_GET_MATCH_RESULT_V11))
          (setq *TA-HB-FILTER-TREE* (TA_HATCH_GET_LAST_FILTER_TREE_V11))))))
  result
)

(defun c:TA_match-hatch_MAH
  (/ *error* selection layer-choice preset-index preset-label preset source)
  (defun *error* (message)
    (setq *TA-HBC-LAST-REQUEST* nil)
    (vl-catch-all-apply 'TA_HATCH_CLEAR_LISP_PRESET_V11 '())
    (if (and message
             (not (wcmatch (strcase message) "*CANCEL*,*QUIT*,*BREAK*")))
      (princ (strcat "\nMAH: " message)))
    (princ))
  ;; An interrupted run must not leave a previous request ready for use.
  (setq *TA-HBC-LAST-REQUEST* nil)
  (if (setq selection (TA-HBC:select-hatches))
    (cond
      ((not (and (member "TA:CHOOSE_LIST_V4" (atoms-family 1))
                 (member "TA:LIST-TO-TEXT" (atoms-family 1))))
        (princ "\nMAH: Load z-main containing TA:choose_list_v4 and TA:list-to-Text first."))
      (T
        ;; Menu 0 imports all TAHB fields. Local MAH presets retain the
        ;; original Pattern/Angle behavior and use the separate Layer menu.
        (setq preset-index (TA-HBC:choose-preset-index)
              *TA-HBC-LAST-PRESET-INDEX* preset-index)
        (if (= preset-index 0)
          (progn
            (setq preset (TA-HBC:choose-tahb-preset))
            (if preset
              (setq layer-choice (TA-HBC:layer-from-tahb-preset preset))))
          (progn
            (setq preset (nth (1- preset-index) *TA-HBC-PRESETS*))
            (if preset
              (setq layer-choice (TA-HBC:choose-layer)))))
        (if (and preset layer-choice)
          (progn
            (setq preset-label (car preset)
                  source (cdr (assoc 'SOURCE (cdr preset)))
                  *TA-HBC-LAST-PRESET* preset-label
                  *TA-HBC-LAST-REQUEST*
                    (list
                      (cons 'HATCHES selection)
                      (cons 'LAYER layer-choice)
                      (cons 'PRESET-SOURCE (if source source "MAH"))
                      (cons 'PRESET preset)))
            (if (not (TA-HBC:apply-request *TA-HBC-LAST-REQUEST*))
              (princ "\nMAH: No Hatch changes were applied."))
            (setq *TA-HBC-LAST-REQUEST* nil))))))
  (princ)
)

;;; Load and verify the managed API as soon as this LISP finishes loading.
;;; Command functions are defined first so a failed DLL lookup does not leave
;;; the LISP file only partially evaluated; TAHB can retry ensure-net later.
(if (TA-HB:ensure-net)
  (princ "\nTA Hatch DLL/API ready.")
  (princ "\nTA Hatch DLL/API not ready; TAHB will retry when invoked."))

(princ "\nTA Hatch loaded. TAHB creates hatch; TA_match-hatch_MAH updates Hatches. TAHATCHFILTERTREE / TAHATCHLAYERCHECK inspect layer routing.")
(princ)




