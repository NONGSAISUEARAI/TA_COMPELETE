;;; TA_ADD_ATTRIBUTE.lsp - add missing Attributes without Block Editor.
;;; Commands: TAADDATT / TA_ADD_ATTRIBUTE.
(vl-load-com)

;;; ================================================================
;;; DLL PRESETTING
;;; ================================================================
(setq *TA-ADDATT-SEARCH-ROOTS*
  (list
    "C:/TA/TA_COMPELETE"
    "C:/Users/tawan.t/Documents/GitHub/TA_COMPELETE/GPT CODE/"))
(setq *TA-ADDATT-DLL-NAME* "TA_ADD_ATTRIBUTE_v1.dll")
(setq *TA-ADDATT-DLL-PATH-ENV* "TA_ADDATT_DLL_PATH_V1")

;;; ================================================================
;;; ATTRIBUTE PRESETTING
;;; POSITION is in Block Definition coordinates; ROTATION is in degrees.
;;; More than one Attribute can belong to each preset.
;;; Existing definitions and existing attribute values are never reset.
;;; ================================================================
(setq *TA-ADDATT-PRESETS*
  (list
    (list "PANEL DATA"
      (cons 'UPDATE-SCOPE "Selected")
      (cons 'IF-TAG-EXISTS "Skip")
      (cons 'ATTRIBUTES
        (list
          (list (cons 'TAG "PANEL_CODE")
            (cons 'PROMPT "Specify panel code")
            (cons 'DEFAULT "")
            (cons 'POSITION (list 0.0 0.0 0.0))
            (cons 'HEIGHT 2.5)
            (cons 'ROTATION 0.0)
            (cons 'JUSTIFY "MiddleCenter")
            (cons 'STYLE "Standard")
            (cons 'LAYER "0")
            (cons 'COLOR "BYLAYER")
            (cons 'INVISIBLE T)
            (cons 'CONSTANT nil)
            (cons 'PRESET nil)
            (cons 'VERIFY nil)
            (cons 'LOCK-POSITION T)
          )
          (list (cons 'TAG "PANEL_NAME")
            (cons 'PROMPT "Specify panel width")
            (cons 'DEFAULT "")
            (cons 'POSITION (list 0.0 -4.0 0.0))
            (cons 'HEIGHT 2.5)
            (cons 'ROTATION 0.0)
            (cons 'JUSTIFY "MiddleCenter")
            (cons 'STYLE "Standard")
            (cons 'LAYER "0")
            (cons 'COLOR "BYLAYER")
            (cons 'INVISIBLE T)
            (cons 'CONSTANT nil)
            (cons 'PRESET nil)
            (cons 'VERIFY nil)
            (cons 'LOCK-POSITION T)
          )
        )
      )
    )
  )
)

(setq *TA-ADDATT-DEFAULT-PRESET* "PANEL DATA")
(setq *TA-ADDATT-SCOPE-OPTIONS* (list "Selected" "All"))
(setq *TA-ADDATT-POSITION-OPTIONS*
  (list "Use Preset Position" "Pick Position"))
(setq *TA-ADDATT-DEFAULT-POSITION* "Use Preset Position")
(setq *TA-ADDATT-PRESET-PROMPT* "Select Attribute preset")
(setq *TA-ADDATT-SCOPE-PROMPT* "Update existing block references")
(setq *TA-ADDATT-POSITION-PROMPT* "Attribute position")

(if (not (boundp '*TA-ADDATT-LAST-PRESET*))
  (setq *TA-ADDATT-LAST-PRESET* *TA-ADDATT-DEFAULT-PRESET*))
(if (not (boundp '*TA-ADDATT-LAST-SCOPE*))
  (setq *TA-ADDATT-LAST-SCOPE* nil))
(if (not (boundp '*TA-ADDATT-LAST-POSITION*))
  (setq *TA-ADDATT-LAST-POSITION* *TA-ADDATT-DEFAULT-POSITION*))

;;; Use the shared function if loaded; keep this file independently loadable.
(if (not (boundp 'TA:find-in-tree))
  (defun TA:find-in-tree (root filename / found sub folders)
    (if (and (eq (type root) 'STR) (vl-file-directory-p root))
      (progn
        (setq root (strcat (vl-string-right-trim "\\/" root) "/")
              found (findfile (strcat root filename)))
        (if (not found)
          (progn
            (setq folders (vl-catch-all-apply 'vl-directory-files (list root nil -1)))
            (if (not (vl-catch-all-error-p folders))
              (foreach sub folders
                (if (and (not found) (not (member sub (list "." ".."))))
                  (setq found (TA:find-in-tree (strcat root sub) filename)))))))))
    found))

(defun TA-AA:ready-p (/ result)
  (setq result
    (vl-catch-all-apply '(lambda () (TA_ADDATT_READY_V1)) (list)))
  (and (not (vl-catch-all-error-p result)) result))

(defun TA-AA:try-load (path / result)
  (if (and path (findfile path))
    (progn
      (setq result (vl-catch-all-apply 'vl-cmdf (list "_.NETLOAD" path)))
      (if (TA-AA:ready-p)
        (progn (setenv *TA-ADDATT-DLL-PATH-ENV* path) T)))))

(defun TA-AA:find-dll-in-root (root / clean)
  ;; Still use TA:find-in-tree, but try known package subfolders first so
  ;; broad repository roots do not require a walk through unrelated files.
  (if (and (eq (type root) 'STR) (vl-file-directory-p root))
    (progn
      (setq clean (vl-string-right-trim "\\/" root))
      (cond
        ((TA:find-in-tree (strcat clean "/bin") *TA-ADDATT-DLL-NAME*))
        ((TA:find-in-tree (strcat clean "/TA_ADD_ATTRIBUTE/bin") *TA-ADDATT-DLL-NAME*))
        ((TA:find-in-tree (strcat clean "/GPT CODE/TA_ADD_ATTRIBUTE/bin") *TA-ADDATT-DLL-NAME*))
        ((TA:find-in-tree root *TA-ADDATT-DLL-NAME*))))))

(defun TA-AA:ensure-net (/ root path loaded saved here)
  (if (TA-AA:ready-p)
    T
    (progn
      (foreach root *TA-ADDATT-SEARCH-ROOTS*
        (if (not loaded)
          (progn
            (setq path (TA-AA:find-dll-in-root root))
            (if path (setq loaded (TA-AA:try-load path))))))
      (if (and (not loaded) (setq saved (getenv *TA-ADDATT-DLL-PATH-ENV*)))
        (setq loaded (TA-AA:try-load (findfile saved))))
      (if (and (not loaded) (setq here (findfile "TA_ADD_ATTRIBUTE.lsp")))
        (setq loaded
          (TA-AA:try-load
            (TA:find-in-tree (vl-filename-directory here) *TA-ADDATT-DLL-NAME*))))
      (if (not loaded)
        (setq loaded (TA-AA:try-load (findfile *TA-ADDATT-DLL-NAME*))))
      (if (not loaded)
        (setq loaded
          (TA-AA:try-load
            (getfiled (strcat "Select " *TA-ADDATT-DLL-NAME*)
                      *TA-ADDATT-DLL-NAME* "dll" 0))))
      (if (not loaded)
        (princ "\nTAADDATT: DLL unavailable. Check path/TRUSTEDPATHS and restart AutoCAD if a previous DLL is loaded."))
      loaded)))

(defun TA-AA:get (key data) (cdr (assoc key data)))

(defun TA-AA:choose (options title previous / index text n value)
  (if (not options) (error "Menu options are empty."))
  (if (and (boundp 'TA:choose_list_v4) (boundp 'TA:list-to-Text))
    (TA:choose_list_v4 options title previous)
    (progn
      ;; Local fallback uses the same three-argument/string-memory contract.
      (setq index (vl-position previous options)
            index (if index (1+ index) 1)
            text (strcat "\n" title) n 0)
      (foreach value options
        (setq text (strcat text "\n" (itoa (setq n (1+ n))) " = " value)))
      (setq text (strcat text "\n<" (itoa index) "> : ") value nil)
      (while (null value)
        (initget 6)
        (setq value (getint text))
        (cond
          ((null value) (setq value index))
          ((> value (length options))
            (princ "\nNumber is outside the menu range.") (setq value nil))))
      (nth (1- value) options))))

(defun TA-AA:pack-attribute (data / p)
  (setq p (TA-AA:get 'POSITION data))
  (if (not (and (= (length p) 3) (vl-every 'numberp p)))
    (error "Each Attribute POSITION must contain three numbers."))
  (list
    (TA-AA:get 'TAG data) (TA-AA:get 'PROMPT data) (TA-AA:get 'DEFAULT data)
    (car p) (cadr p) (caddr p)
    (TA-AA:get 'HEIGHT data) (TA-AA:get 'ROTATION data)
    (TA-AA:get 'JUSTIFY data) (TA-AA:get 'STYLE data)
    (TA-AA:get 'LAYER data) (TA-AA:get 'COLOR data)
    (if (TA-AA:get 'INVISIBLE data) 1 0)
    (if (TA-AA:get 'CONSTANT data) 1 0)
    (if (TA-AA:get 'PRESET data) 1 0)
    (if (TA-AA:get 'VERIFY data) 1 0)
    (if (TA-AA:get 'LOCK-POSITION data) 1 0)))

(defun c:TA_ADD_ATTRIBUTE (/ *error* selection label preset scope mode anchor result)
  (defun *error* (message)
    (setq *TA-ADDATT-LAST-RESULT* nil)
    (if (and message (not (wcmatch (strcase message) "*CANCEL*,*QUIT*,*BREAK*")))
      (princ (strcat "\nTAADDATT: " message)))
    (princ))
  (setq *TA-ADDATT-LAST-RESULT* nil
        selection (ssget "_I" (list (cons 0 "INSERT"))))
  (if (not selection)
    (progn (princ "\nSelect blocks to add Attributes: ")
           (setq selection (ssget (list (cons 0 "INSERT"))))))
  (if selection
    (progn
      (setq label (TA-AA:choose (mapcar 'car *TA-ADDATT-PRESETS*)
                               *TA-ADDATT-PRESET-PROMPT* *TA-ADDATT-LAST-PRESET*)
            preset (cdr (assoc label *TA-ADDATT-PRESETS*))
            *TA-ADDATT-LAST-PRESET* label
            scope (TA-AA:choose *TA-ADDATT-SCOPE-OPTIONS* *TA-ADDATT-SCOPE-PROMPT*
                    (if *TA-ADDATT-LAST-SCOPE* *TA-ADDATT-LAST-SCOPE*
                      (TA-AA:get 'UPDATE-SCOPE preset)))
            *TA-ADDATT-LAST-SCOPE* scope
            mode (TA-AA:choose *TA-ADDATT-POSITION-OPTIONS*
                              *TA-ADDATT-POSITION-PROMPT* *TA-ADDATT-LAST-POSITION*)
            *TA-ADDATT-LAST-POSITION* mode)
      (if (= mode "Pick Position")
        (setq anchor (getpoint "\nPick first Attribute position (relative to first selected block): ")))
      (if (or (/= mode "Pick Position") anchor)
        (if (TA-AA:ensure-net)
          (progn
            (setq result
              (TA_ADDATT_APPLY_V1 selection scope (TA-AA:get 'IF-TAG-EXISTS preset)
                (mapcar 'TA-AA:pack-attribute (TA-AA:get 'ATTRIBUTES preset))
                (if anchor (trans anchor 1 0) nil))
              *TA-ADDATT-LAST-RESULT* result)
            (if (= (car result) 1)
              (princ (strcat "\nTAADDATT: Added " (itoa (nth 1 result))
                " definition(s), " (itoa (nth 2 result)) " reference Attribute(s); kept "
                (itoa (nth 3 result)) " existing Attribute(s)."))
              (princ (strcat "\nTAADDATT: " (nth 4 result)))))
          (princ "\nTAADDATT: no changes made.")))))
  (princ))

(defun c:TAADDATT () (c:TA_ADD_ATTRIBUTE))
(princ "\nTA_ADD_ATTRIBUTE loaded. Run TAADDATT or TA_ADD_ATTRIBUTE.")
(princ)
